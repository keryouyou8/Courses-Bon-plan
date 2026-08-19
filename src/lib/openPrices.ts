/**
 * Open Prices — les prix relevés par la communauté Open Food Facts,
 * chacun adossé à une photo d'étiquette ou de ticket.
 *
 * Ce qui rend cette source utilisable ici : un prix y est rattaché a un
 * magasin par son **identifiant OpenStreetMap**. C'est exactement ce que
 * renvoie Overpass. Les deux sources se recoupent donc sans scraping,
 * sans clé d'API et sans compte, ce qui permet de répondre a « combien ça
 * coûte, dans les magasins autour de chez moi ».
 *
 * Filtres confirmés dans le code source du projet (open_prices/api/prices/filters.py).
 * Données sous licence ODbL.
 */

import { source, type Sourced } from './provenance'
import { recupereJson, type Resultat } from './reseau'

const BASE = 'https://prices.openfoodfacts.org/api/v1'

export interface Prix {
  ean: string | null
  nomProduit: string | null
  categorieTag: string | null
  /** Montant relevé, dans la devise indiquée. */
  montant: Sourced<number>
  devise: string
  enPromotion: boolean
  magasinOsmId: number | null
  magasinNom: string | null
  magasinVille: string | null
  date: string
}

interface PrixApi {
  product_code?: string | null
  product_name?: string | null
  category_tag?: string | null
  price?: number | string
  currency?: string
  price_is_discounted?: boolean
  location_osm_id?: number | null
  location?: { osm_name?: string | null; osm_address_city?: string | null } | null
  date?: string
  proof?: { file_path?: string | null } | null
}

interface PageApi<T> {
  items?: T[]
  results?: T[]
  total?: number
}

export interface FiltresPrix {
  /** Code-barres exact. */
  ean?: string
  /** Identifiant OSM du magasin, tel que renvoyé par Overpass. */
  magasinOsmId?: number
  /** Catégorie Open Food Facts, par exemple `en:chicken-legs`. */
  categorieTag?: string
  /** Ne remonter que les relevés postérieurs à cette date (AAAA-MM-JJ). */
  depuis?: string
  taille?: number
}

export async function cherchePrix(filtres: FiltresPrix): Promise<Resultat<Prix[]>> {
  const params = new URLSearchParams({
    order_by: '-date',
    size: String(filtres.taille ?? 25),
  })
  if (filtres.ean) params.set('product_code', filtres.ean)
  if (filtres.magasinOsmId !== undefined) {
    params.set('location_osm_id', String(filtres.magasinOsmId))
  }
  if (filtres.categorieTag) params.set('category_tag', filtres.categorieTag)
  if (filtres.depuis) params.set('date__gte', filtres.depuis)

  const res = await recupereJson<PageApi<PrixApi>>(`${BASE}/prices?${params}`)
  if (!res.ok) return res
  const lignes = res.donnees.items ?? res.donnees.results ?? []
  return { ok: true, donnees: lignes.map(versPrix).filter((p): p is Prix => p !== null) }
}

function versPrix(p: PrixApi): Prix | null {
  const montant = typeof p.price === 'string' ? Number.parseFloat(p.price) : p.price
  if (montant === undefined || !Number.isFinite(montant)) return null
  const date = p.date ?? ''
  const magasinOsmId = p.location_osm_id ?? null

  return {
    ean: p.product_code ?? null,
    nomProduit: p.product_name ?? null,
    categorieTag: p.category_tag ?? null,
    montant: source(montant, {
      src: 'open-prices',
      magasinOsmId: magasinOsmId ?? 0,
      date,
      preuveUrl: p.proof?.file_path ?? undefined,
    }),
    devise: p.currency ?? 'EUR',
    enPromotion: p.price_is_discounted === true,
    magasinOsmId,
    magasinNom: p.location?.osm_name ?? null,
    magasinVille: p.location?.osm_address_city ?? null,
    date,
  }
}

/** Le relevé le plus récent parmi ceux fournis. */
export function plusRecent(prix: Prix[]): Prix | null {
  return prix.reduce<Prix | null>((meilleur, p) => {
    if (!p.date) return meilleur
    return !meilleur || p.date > meilleur.date ? p : meilleur
  }, null)
}
