/**
 * Budget de la semaine.
 *
 * C'est la fonction que vendent les applications payantes : « un menu qui tient
 * dans 40 € ». Elles s'appuient sur une base de prix des enseignes, achetée.
 * Ici on prend le probleme par l'autre bout : le budget se construit sur les
 * relevés de l'utilisateur — ses tickets, ses scans, Open Prices — et l'app dit
 * franchement ou elle en est de cette construction.
 *
 * D'ou la notion de **couverture** : la part des articles dont on connaît le
 * prix. En dessous de la moitié, aucun total n'est affiché. Annoncer « 38,50 € »
 * en ayant deviné les trois quarts des lignes serait plus nuisible que de ne
 * rien dire, parce que le chiffre serait cru.
 */

import { source, type Sourced } from './provenance'
import type { Quantite } from './quantites'
import type { PrixReleve } from './stockageLocal'
import { normaliseNom } from './texte'

/** Sous ce seuil, aucun total n'est affiché. */
export const SEUIL_TOTAL_PARTIEL = 0.5
/** Au-dessus, le total sert de base a une comparaison au budget. */
export const SEUIL_TOTAL_FIABLE = 0.9

export type NiveauTotal = 'aucun' | 'partiel' | 'complet'

/**
 * Le minimum pour chiffrer une ligne. Volontairement structurel : la liste
 * calculée (`Article`) comme la liste persistée (`ArticleListe`) s'y conforment,
 * sans que le budget dépende de l'une ou de l'autre.
 */
export interface ArticleChiffrable {
  nom: string
  quantites: Quantite[]
}

export interface Couverture {
  /** Articles dont on connaît le prix. */
  connus: number
  total: number
  /** Entre 0 et 1. */
  part: number
  niveau: NiveauTotal
}

/** Dernier relevé connu pour un libellé d'article. */
export function dernierPrix(nom: string, prix: PrixReleve[]): PrixReleve | null {
  const cible = normaliseNom(nom)
  return prix
    .filter((p) => normaliseNom(p.libelle) === cible)
    .reduce<PrixReleve | null>(
      (meilleur, p) => (!meilleur || p.releveLe > meilleur.releveLe ? p : meilleur),
      null,
    )
}

/**
 * Coût d'un article, ramené a la quantité qu'il faut acheter.
 *
 * Un relevé « 5,49 € pour 1 kg » et un besoin de 500 g donnent 2,75 €. Sans
 * quantité au relevé, on ne peut pas mettre a l'échelle : le montant ne vaut
 * alors que pour un article compté a la piece.
 */
export function coutArticle(article: ArticleChiffrable, prix: PrixReleve[]): Sourced<number> {
  const releve = dernierPrix(article.nom, prix)
  if (!releve) return INCONNU

  const besoin = article.quantites[0] as Quantite | undefined
  const provenance = provenanceDe(releve)

  if (releve.quantite !== null && releve.quantite > 0 && releve.unite !== null) {
    if (!besoin || besoin.unite !== releve.unite) return INCONNU
    const centimes = (releve.montantCents * besoin.nombre) / releve.quantite
    return source(Math.round(centimes), provenance)
  }

  // Relevé sans quantité : utilisable seulement pour du compté a l'unité.
  if (besoin && besoin.unite === 'piece') {
    return source(Math.round(releve.montantCents * besoin.nombre), provenance)
  }
  return INCONNU
}

const INCONNU: Sourced<number> = { valeur: null, provenance: { src: 'inconnu' } }

/**
 * Total des articles chiffrables, en centimes.
 * La provenance héritée est celle du relevé **le plus ancien** : c'est lui qui
 * plafonne la confiance qu'on peut accorder au total.
 */
export function coutEstime(articles: ArticleChiffrable[], prix: PrixReleve[]): Sourced<number> {
  let somme = 0
  let plusAncien: PrixReleve | null = null

  for (const article of articles) {
    const cout = coutArticle(article, prix)
    if (cout.valeur === null) continue
    somme += cout.valeur
    const releve = dernierPrix(article.nom, prix)
    if (releve && (!plusAncien || releve.releveLe < plusAncien.releveLe)) plusAncien = releve
  }

  if (!plusAncien) return INCONNU
  return source(somme, provenanceDe(plusAncien))
}

export function couverture(articles: ArticleChiffrable[], prix: PrixReleve[]): Couverture {
  const connus = articles.filter((a) => coutArticle(a, prix).valeur !== null).length
  const total = articles.length
  const part = total === 0 ? 0 : connus / total
  return {
    connus,
    total,
    part,
    niveau:
      part < SEUIL_TOTAL_PARTIEL ? 'aucun' : part < SEUIL_TOTAL_FIABLE ? 'partiel' : 'complet',
  }
}

export interface OptionMenu {
  slug: string
  titre: string
  portions: number
  /** Coût de la recette, en centimes, ou `null` s'il n'est pas connu. */
  coutCents: number | null
  /** Protéines totales rendues par la recette, en grammes. */
  proteinesG: number | null
  /** Minutes de travail actif. */
  minutesActives: number
}

export interface Selection {
  retenues: OptionMenu[]
  coutCents: number
  portions: number
  /** Ce qui empêche d'aller plus loin, quand l'objectif n'est pas atteint. */
  manque: string | null
}

/**
 * Compose un menu qui tient dans le budget.
 *
 * Glouton par **protéines par euro** décroissantes : a budget contraint, c'est
 * le critere qui répond a la fois a « maxi protéines » et a « budget serré ».
 *
 * Refuse de répondre en dessous de {@link SEUIL_TOTAL_FIABLE} de couverture :
 * un menu « a 40 € » composé sur des prix devinés serait exactement le mensonge
 * que ce projet refuse.
 */
export function choisitSousBudget(
  options: OptionMenu[],
  budgetCents: number,
  portionsVoulues: number,
  minutesMaxParRecette?: number,
): Selection {
  const chiffrables = options.filter(
    (o) =>
      o.coutCents !== null &&
      o.proteinesG !== null &&
      (minutesMaxParRecette === undefined || o.minutesActives <= minutesMaxParRecette),
  )

  if (options.length === 0 || chiffrables.length / options.length < SEUIL_TOTAL_FIABLE) {
    return {
      retenues: [],
      coutCents: 0,
      portions: 0,
      manque:
        'trop peu de prix relevés pour composer un menu sous budget — photographie un ticket',
    }
  }

  const classees = [...chiffrables].sort(
    (a, b) => b.proteinesG! / b.coutCents! - a.proteinesG! / a.coutCents!,
  )

  const retenues: OptionMenu[] = []
  let coutCents = 0
  let portions = 0

  for (const option of classees) {
    if (portions >= portionsVoulues) break
    if (coutCents + option.coutCents! > budgetCents) continue
    retenues.push(option)
    coutCents += option.coutCents!
    portions += option.portions
  }

  return {
    retenues,
    coutCents,
    portions,
    manque:
      portions >= portionsVoulues
        ? null
        : `${portionsVoulues - portions} portion(s) manquante(s) : le budget ne suit pas`,
  }
}

function provenanceDe(p: PrixReleve) {
  return p.provenance === 'open-prices'
    ? ({ src: 'open-prices', magasinOsmId: p.magasinOsmId ?? 0, date: p.releveLe } as const)
    : p.provenance === 'ticket'
      ? ({ src: 'ticket', ticketId: p.ticketId ?? '', date: p.releveLe } as const)
      : ({ src: 'saisie', date: p.releveLe, lieu: p.magasinNom ?? 'inconnu' } as const)
}
