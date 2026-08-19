/**
 * Conversion des quantités Cooklang vers une unité de base comparable.
 *
 * Cooklang exprime « @riz{200%g} » ou « @œufs{3} » ou encore une fourchette
 * « @oignon{1-2} ». Pour agréger une liste de courses et calculer un coût, il
 * faut tout ramener a trois bases : le gramme, le millilitre, la piece.
 */

import type { FixedValue, Range } from '@tmlmt/cooklang-parser'

export type UniteBase = 'g' | 'ml' | 'piece'

export interface Quantite {
  nombre: number
  unite: UniteBase
}

/** Facteurs vers l'unité de base. Les clés sont normalisées (minuscules, sans accent). */
const FACTEURS: Record<string, { vers: UniteBase; facteur: number }> = {
  g: { vers: 'g', facteur: 1 },
  gr: { vers: 'g', facteur: 1 },
  gramme: { vers: 'g', facteur: 1 },
  grammes: { vers: 'g', facteur: 1 },
  kg: { vers: 'g', facteur: 1000 },
  kilo: { vers: 'g', facteur: 1000 },
  kilos: { vers: 'g', facteur: 1000 },
  mg: { vers: 'g', facteur: 0.001 },
  ml: { vers: 'ml', facteur: 1 },
  cl: { vers: 'ml', facteur: 10 },
  dl: { vers: 'ml', facteur: 100 },
  l: { vers: 'ml', facteur: 1000 },
  litre: { vers: 'ml', facteur: 1000 },
  litres: { vers: 'ml', facteur: 1000 },
  // Mesures de cuisine : approximations usuelles, assumées comme telles.
  cac: { vers: 'ml', facteur: 5 },
  cas: { vers: 'ml', facteur: 15 },
}

export function normaliseUnite(unite: string): string {
  return unite
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\.$/, '')
}

/** Résout une valeur Cooklang en nombre. Une fourchette est ramenée à son maximum
 *  (pour les courses, mieux vaut àcheter le haut de la fourchette). */
export function valeurNumerique(q: FixedValue | Range | undefined): number | null {
  if (!q) return null
  if (q.type === 'range') return depuisScalaire(q.max)
  return depuisScalaire(q.value)
}

type Scalaire =
  | { type: 'decimal'; value: number }
  | { type: 'fraction'; num: number; den: number }
  | { type: 'text'; value: string }

function depuisScalaire(v: Scalaire): number | null {
  switch (v.type) {
    case 'decimal':
      return v.value
    case 'fraction':
      return v.den === 0 ? null : v.num / v.den
    case 'text': {
      // « une pincée », « qs »… : pas un nombre, et on ne le transforme pas en un.
      const n = Number.parseFloat(v.value.replace(',', '.'))
      return Number.isFinite(n) ? n : null
    }
  }
}

/** Convertit une quantité Cooklang (valeur + unité) vers l'unité de base. */
export function versBase(
  q: FixedValue | Range | undefined,
  unite: string | undefined,
): Quantite | null {
  const nombre = valeurNumerique(q)
  if (nombre === null) return null
  if (!unite) return { nombre, unite: 'piece' }
  const conv = FACTEURS[normaliseUnite(unite)]
  if (!conv) return { nombre, unite: 'piece' }
  return { nombre: nombre * conv.facteur, unite: conv.vers }
}

/** Affichage lisible : on remonte en kg / L quand le nombre devient gros. */
export function formateQuantite(q: Quantite): string {
  if (q.unite === 'piece') {
    const n = arrondi(q.nombre, 2)
    return n === 1 ? '1' : String(n)
  }
  if (q.unite === 'g') {
    return q.nombre >= 1000 ? `${arrondi(q.nombre / 1000, 2)} kg` : `${arrondi(q.nombre, 0)} g`
  }
  return q.nombre >= 1000 ? `${arrondi(q.nombre / 1000, 2)} L` : `${arrondi(q.nombre, 0)} ml`
}

function arrondi(n: number, decimales: number): number {
  const f = 10 ** decimales
  return Math.round(n * f) / f
}
