/**
 * OpenStreetMap via l'API Overpass — les commerces réellement présents
 * autour d'un point donné.
 *
 * Plutôt qu'une liste d'adresses saisie a la main (qui vieillit mal et que
 * personne ne corrige), on interroge la carte. OSM porte en plus les
 * étiquettes qui comptent ici : `diet:halal`, `organic`, `opening_hours`.
 *
 * L'identifiant renvoyé (`osmId`) est celui qu'Open Prices utilise pour
 * rattacher un prix a un magasin : c'est la charnière entre les deux sources.
 *
 * Données sous licence ODbL.
 */

import { recupereJson, type Resultat } from './reseau'

const SERVEURS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
]

export type CategorieCommerce =
  | 'supermarche'
  | 'primeur'
  | 'boucherie'
  | 'poissonnerie'
  | 'marche'
  | 'epicerie'
  | 'autre'

export interface Commerce {
  osmType: 'node' | 'way' | 'relation'
  osmId: number
  nom: string
  categorie: CategorieCommerce
  /** `yes` ou `only` sur l'étiquette `diet:halal`. */
  halal: boolean
  bio: boolean
  horaires: string | null
  adresse: string | null
  lat: number
  lon: number
  /** Distance à vol d'oiseau depuis le point de départ, en mètres. */
  distanceM: number
}

interface ElementOsm {
  type: 'node' | 'way' | 'relation'
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  tags?: Record<string, string>
}

const TYPES_RECHERCHES =
  '^(supermarket|greengrocer|butcher|seafood|convenience|deli|health_food|farm|frozen_food)$'

export function requeteCommerces(lat: number, lon: number, rayonM: number): string {
  return `[out:json][timeout:25];
(
  nwr["shop"~"${TYPES_RECHERCHES}"](around:${rayonM},${lat},${lon});
  nwr["amenity"="marketplace"](around:${rayonM},${lat},${lon});
);
out center tags;`
}

export async function chercheCommerces(
  lat: number,
  lon: number,
  rayonM = 1200,
): Promise<Resultat<Commerce[]>> {
  const corps = new URLSearchParams({ data: requeteCommerces(lat, lon, rayonM) })
  let dernièreErreur: Resultat<Commerce[]> | null = null

  for (const serveur of SERVEURS) {
    const res = await recupereJson<{ elements: ElementOsm[] }>(serveur, {
      method: 'POST',
      body: corps,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      delaiMs: 25_000,
    })
    if (res.ok) {
      const commerces = res.donnees.elements
        .map((e) => versCommerce(e, lat, lon))
        .filter((c): c is Commerce => c !== null)
        .sort((a, b) => a.distanceM - b.distanceM)
      return { ok: true, donnees: commerces }
    }
    dernièreErreur = res
    if (res.horsLigne) break
  }
  return dernièreErreur ?? { ok: false, erreur: 'aucun serveur Overpass joignable', horsLigne: false }
}

function versCommerce(e: ElementOsm, lat0: number, lon0: number): Commerce | null {
  const position = e.center ?? (e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon } : null)
  if (!position) return null
  const tags = e.tags ?? {}
  const nom = tags.name ?? tags.operator ?? null
  if (!nom) return null

  return {
    osmType: e.type,
    osmId: e.id,
    nom,
    categorie: categorise(tags),
    halal: tags['diet:halal'] === 'yes' || tags['diet:halal'] === 'only',
    bio: tags.organic === 'yes' || tags.organic === 'only',
    horaires: tags.opening_hours ?? null,
    adresse: adresseDe(tags),
    lat: position.lat,
    lon: position.lon,
    distanceM: Math.round(distanceM(lat0, lon0, position.lat, position.lon)),
  }
}

function categorise(tags: Record<string, string>): CategorieCommerce {
  if (tags.amenity === 'marketplace') return 'marche'
  switch (tags.shop) {
    case 'supermarket':
    case 'frozen_food':
      return 'supermarche'
    case 'greengrocer':
    case 'farm':
      return 'primeur'
    case 'butcher':
      return 'boucherie'
    case 'seafood':
      return 'poissonnerie'
    case 'convenience':
    case 'deli':
    case 'health_food':
      return 'epicerie'
    default:
      return 'autre'
  }
}

function adresseDe(tags: Record<string, string>): string | null {
  const numero = tags['addr:housenumber']
  const rue = tags['addr:street']
  if (!rue) return null
  return numero ? `${numero} ${rue}` : rue
}

/** Formule de haversine, rayon terrestre moyen. */
export function distanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLon = (lon2 - lon1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** Géocodage de l'adresse du domicile, une fois, puis mis en cache. */
export async function geocode(adresse: string): Promise<Resultat<{ lat: number; lon: number }>> {
  const params = new URLSearchParams({ q: adresse, format: 'json', limit: '1' })
  const res = await recupereJson<{ lat: string; lon: string }[]>(
    `https://nominatim.openstreetmap.org/search?${params}`,
  )
  if (!res.ok) return res
  const premier = res.donnees[0]
  if (!premier) return { ok: false, erreur: 'adresse introuvable', horsLigne: false }
  return { ok: true, donnees: { lat: Number(premier.lat), lon: Number(premier.lon) } }
}
