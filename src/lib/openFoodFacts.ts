/**
 * Open Food Facts — la fiche produit derriere un code-barres.
 *
 * Deux informations decident ici :
 *  - `nova_group` : la classification NOVA (INSERM / Universite de Sao Paulo).
 *    Le groupe 4 designe les aliments ultra-transformes. C'est une regle
 *    binaire issue d'une classification publiee, pas un curseur « healthy ».
 *  - `ingredients_analysis_tags` + la liste d'ingredients, croisees avec la
 *    liste noire du projet pour signaler ce qui n'est pas halal.
 *
 * Donnees sous licence ODbL. Aucune cle d'API n'est requise en lecture.
 */

import listeNoire from '../../data/liste-noire-halal.json'
import { source, type Sourced } from './provenance'
import { recupereJson, type Resultat } from './reseau'

const BASE = 'https://world.openfoodfacts.org/api/v2'

const CHAMPS = [
  'code',
  'product_name',
  'product_name_fr',
  'brands',
  'quantity',
  'nova_group',
  'nutriscore_grade',
  'nutriments',
  'ingredients_text_fr',
  'ingredients_text',
  'ingredients_analysis_tags',
  'additives_tags',
  'categories_tags',
  'image_front_small_url',
].join(',')

export type VerdictHalal = 'probable' | 'a-verifier' | 'exclu'

export interface Produit {
  ean: string
  nom: string
  marque: string | null
  quantiteTexte: string | null
  imageUrl: string | null
  /** 1 a 4. 4 = ultra-transforme. */
  nova: Sourced<number>
  nutriscore: Sourced<string>
  proteines100g: Sourced<number>
  halal: VerdictHalal
  motifsHalal: string[]
  ultraTransforme: boolean
}

interface ReponseOff {
  status: number
  product?: {
    code?: string
    product_name?: string
    product_name_fr?: string
    brands?: string
    quantity?: string
    nova_group?: number
    nutriscore_grade?: string
    nutriments?: Record<string, number | string>
    ingredients_text?: string
    ingredients_text_fr?: string
    ingredients_analysis_tags?: string[]
    additives_tags?: string[]
    image_front_small_url?: string
  }
}

export async function chercheProduit(ean: string): Promise<Resultat<Produit>> {
  const code = normaliseEan(ean)
  if (!code) return { ok: false, erreur: 'code-barres invalide', horsLigne: false }

  const res = await recupereJson<ReponseOff>(`${BASE}/product/${code}.json?fields=${CHAMPS}`)
  if (!res.ok) return res
  if (res.donnees.status !== 1 || !res.donnees.product) {
    return { ok: false, erreur: 'produit absent d’Open Food Facts', horsLigne: false }
  }
  return { ok: true, donnees: versProduit(code, res.donnees.product) }
}

function versProduit(ean: string, p: NonNullable<ReponseOff['product']>): Produit {
  const recupere = new Date().toISOString().slice(0, 10)
  const prov = { src: 'off', ean, recupere } as const

  const proteines = nombreOuNull(p.nutriments?.proteins_100g)
  const { verdict, motifs } = evalueHalal(p)

  return {
    ean,
    nom: p.product_name_fr || p.product_name || 'Produit sans nom',
    marque: p.brands?.split(',')[0]?.trim() || null,
    quantiteTexte: p.quantity ?? null,
    imageUrl: p.image_front_small_url ?? null,
    nova: p.nova_group ? source(p.nova_group, prov) : INCONNU_NOMBRE,
    nutriscore: p.nutriscore_grade ? source(p.nutriscore_grade.toUpperCase(), prov) : INCONNU_TEXTE,
    proteines100g: proteines !== null ? source(proteines, prov) : INCONNU_NOMBRE,
    halal: verdict,
    motifsHalal: motifs,
    ultraTransforme: p.nova_group === 4,
  }
}

const INCONNU_NOMBRE: Sourced<number> = { valeur: null, provenance: { src: 'inconnu' } }
const INCONNU_TEXTE: Sourced<string> = { valeur: null, provenance: { src: 'inconnu' } }

/**
 * Verdict halal. On ne certifie rien : on exclut ce qui contient un terme
 * disqualifiant, on signale ce qui contient un additif d'origine animale
 * possible, et on reste prudent quand la fiche est incomplete.
 */
export function evalueHalal(p: {
  ingredients_text?: string
  ingredients_text_fr?: string
  ingredients_analysis_tags?: string[]
  additives_tags?: string[]
}): { verdict: VerdictHalal; motifs: string[] } {
  const texte = `${p.ingredients_text_fr ?? ''} ${p.ingredients_text ?? ''}`.toLowerCase()
  const motifs: string[] = []

  for (const terme of listeNoire.termes) {
    if (texte.includes(terme.toLowerCase())) motifs.push(`contient « ${terme} »`)
  }
  if (motifs.length > 0) return { verdict: 'exclu', motifs }

  const additifs = (p.additives_tags ?? []).map((t) => t.replace(/^en:/, '').toLowerCase())
  for (const code of listeNoire.additifsDouteux.codes) {
    if (additifs.includes(code)) motifs.push(`additif ${code.toUpperCase()} : origine animale possible`)
  }

  const tags = p.ingredients_analysis_tags ?? []
  if (tags.includes('en:vegan') || tags.includes('en:vegetarian')) {
    return motifs.length > 0
      ? { verdict: 'a-verifier', motifs }
      : { verdict: 'probable', motifs: ['aucun ingrédient d’origine animale problématique'] }
  }

  if (!texte.trim()) {
    return { verdict: 'a-verifier', motifs: ['liste d’ingrédients absente de la fiche'] }
  }
  return motifs.length > 0
    ? { verdict: 'a-verifier', motifs }
    : { verdict: 'a-verifier', motifs: ['origine de la viande non précisée par la fiche'] }
}

export function normaliseEan(saisie: string): string | null {
  const chiffres = saisie.replace(/\D/g, '')
  if (chiffres.length < 8 || chiffres.length > 14) return null
  return chiffres
}

function nombreOuNull(v: unknown): number | null {
  const n = typeof v === 'string' ? Number.parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : null
}
