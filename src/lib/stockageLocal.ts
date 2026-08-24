/**
 * Stockage local, dans le téléphone.
 *
 * C'est la source de vérité de l'interface : tout se lit et s'écrit ici, sans
 * réseau. Supabase ne sert qu'à répliquer, en arriere-plan, quand la connexion
 * revient (voir `synchro.ts`). Un supermarché en sous-sol ne doit pas empêcher
 * de cocher un article.
 */

import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Quantite } from './quantites'

export interface PrixReleve {
  id: string
  ean: string | null
  libelle: string
  magasinOsmId: number | null
  magasinNom: string | null
  montantCents: number
  quantite: number | null
  unite: 'g' | 'ml' | 'piece' | null
  enPromotion: boolean
  provenance: 'open-prices' | 'ticket' | 'saisie'
  ticketId: string | null
  releveLe: string
  synchronise: boolean
}

export interface ProduitCache {
  ean: string
  nom: string
  marque: string | null
  nova: number | null
  nutriscore: string | null
  proteines100g: number | null
  halal: 'probable' | 'a-verifier' | 'exclu' | null
  recupereLe: string
}

export interface ArticleListe {
  id: string
  semaine: string
  nom: string
  quantiteTexte: string
  /** Quantités par unité de base : c'est ce qui permet de chiffrer la ligne. */
  quantites: Quantite[]
  rayon: string
  commerce: string
  /** Viande fraîche dont l'abattage détermine le caractere halal. */
  controleHalal: boolean
  /** Ingrédient d'origine, quand l'article remplace un produit hors saison. */
  remplaceA: string | null
  coche: boolean
  cocheLe: string | null
  ordre: number
  synchronise: boolean
}

export interface PortionStock {
  id: string
  recetteSlug: string
  titre: string
  portions: number
  cuisineLe: string
  aConsommerAvant: string | null
  congele: boolean
  synchronise: boolean
}

export interface EntreeJournal {
  id: string
  date: string
  message: string
  detail: string | null
}

interface SchemaCourses extends DBSchema {
  prix: { key: string; value: PrixReleve; indexes: { 'par-libelle': string; 'par-ean': string } }
  produits: { key: string; value: ProduitCache }
  liste: { key: string; value: ArticleListe; indexes: { 'par-semaine': string } }
  congelo: { key: string; value: PortionStock }
  journal: { key: string; value: EntreeJournal }
  reglages: { key: string; value: unknown }
}

const NOM_BASE = 'courses-bon-plan'
const VERSION = 1

let promesse: Promise<IDBPDatabase<SchemaCourses>> | null = null

export function base(): Promise<IDBPDatabase<SchemaCourses>> {
  promesse ??= openDB<SchemaCourses>(NOM_BASE, VERSION, {
    upgrade(db) {
      const prix = db.createObjectStore('prix', { keyPath: 'id' })
      prix.createIndex('par-libelle', 'libelle')
      prix.createIndex('par-ean', 'ean')
      db.createObjectStore('produits', { keyPath: 'ean' })
      const liste = db.createObjectStore('liste', { keyPath: 'id' })
      liste.createIndex('par-semaine', 'semaine')
      db.createObjectStore('congelo', { keyPath: 'id' })
      db.createObjectStore('journal', { keyPath: 'id' })
      db.createObjectStore('reglages')
    },
  })
  return promesse
}

export async function enregistrePrix(prix: PrixReleve): Promise<void> {
  await (await base()).put('prix', prix)
}

export async function prixDe(libelle: string): Promise<PrixReleve[]> {
  const tous = await (await base()).getAllFromIndex('prix', 'par-libelle', libelle)
  return tous.sort((a, b) => b.releveLe.localeCompare(a.releveLe))
}

export async function tousLesPrix(): Promise<PrixReleve[]> {
  return (await base()).getAll('prix')
}

export async function enregistreProduit(produit: ProduitCache): Promise<void> {
  await (await base()).put('produits', produit)
}

export async function produitEnCache(ean: string): Promise<ProduitCache | undefined> {
  return (await base()).get('produits', ean)
}

export async function remplaceListe(semaine: string, articles: ArticleListe[]): Promise<void> {
  const db = await base()
  const tx = db.transaction('liste', 'readwrite')
  const anciens = await tx.store.index('par-semaine').getAllKeys(semaine)
  await Promise.all(anciens.map((cle) => tx.store.delete(cle)))
  await Promise.all(articles.map((a) => tx.store.put(a)))
  await tx.done
}

export async function listeDeLaSemaine(semaine: string): Promise<ArticleListe[]> {
  const articles = await (await base()).getAllFromIndex('liste', 'par-semaine', semaine)
  return articles.sort((a, b) => a.ordre - b.ordre)
}

export async function basculeArticle(id: string, coche: boolean): Promise<ArticleListe | null> {
  const db = await base()
  const article = await db.get('liste', id)
  if (!article) return null
  const maj: ArticleListe = {
    ...article,
    coche,
    cocheLe: coche ? new Date().toISOString() : null,
    synchronise: false,
  }
  await db.put('liste', maj)
  return maj
}

/** Remplace un article par un équivalent de saison, en gardant la trace de l'original. */
export async function substitueArticle(
  id: string,
  nouveauNom: string,
): Promise<ArticleListe | null> {
  const db = await base()
  const article = await db.get('liste', id)
  if (!article) return null
  const maj: ArticleListe = {
    ...article,
    nom: nouveauNom,
    remplaceA: article.remplaceA ?? article.nom,
    synchronise: false,
  }
  await db.put('liste', maj)
  return maj
}

/** Annule une substitution et revient à l'ingrédient de la recette. */
export async function annuleSubstitution(id: string): Promise<ArticleListe | null> {
  const db = await base()
  const article = await db.get('liste', id)
  if (!article?.remplaceA) return null
  const maj: ArticleListe = {
    ...article,
    nom: article.remplaceA,
    remplaceA: null,
    synchronise: false,
  }
  await db.put('liste', maj)
  return maj
}

export async function stock(): Promise<PortionStock[]> {
  const portions = await (await base()).getAll('congelo')
  return portions.sort((a, b) => a.cuisineLe.localeCompare(b.cuisineLe))
}

export async function enregistrePortion(portion: PortionStock): Promise<void> {
  await (await base()).put('congelo', portion)
}

export async function supprimePortion(id: string): Promise<void> {
  await (await base()).delete('congelo', id)
}

/**
 * Journal d'erreurs local. Sur téléphone il n'y a pas de console : sans ça,
 * une panne en magasin ne laisse aucune trace exploitable.
 */
export async function journalise(message: string, detail?: unknown): Promise<void> {
  try {
    await (await base()).put('journal', {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      message,
      detail: detail === undefined ? null : String(detail).slice(0, 2000),
    })
  } catch {
    // Un échec d'écriture du journal ne doit jamais interrompre l'app.
  }
}

export async function journal(): Promise<EntreeJournal[]> {
  const entrees = await (await base()).getAll('journal')
  return entrees.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200)
}

export async function videJournal(): Promise<void> {
  await (await base()).clear('journal')
}

/** Clés de réglage, regroupées pour ne pas les éparpiller en chaînes libres. */
export const REGLAGES = {
  recettesRetenues: 'recettes-retenues',
  modeCourses: 'mode-courses',
  magasinCourant: 'magasin-courant',
  budgetHebdoCents: 'budget-hebdo-cents',
  nbDiners: 'nb-diners',
  minutesMaxParRecette: 'minutes-max-par-recette',
  positionDomicile: 'position-domicile',
} as const

export async function reglage<T>(cle: string): Promise<T | undefined> {
  return (await base()).get('reglages', cle) as Promise<T | undefined>
}

export async function definitReglage(cle: string, valeur: unknown): Promise<void> {
  await (await base()).put('reglages', valeur, cle)
}

/** Le lundi de la semaine d'une date, identifiant d'une liste de courses. */
export function semaineDe(date = new Date()): string {
  const d = new Date(date)
  const jour = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - jour)
  return d.toISOString().slice(0, 10)
}
