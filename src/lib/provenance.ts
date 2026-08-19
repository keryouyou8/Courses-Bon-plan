/**
 * La regle qui structure tout le projet : aucun chiffre affiche sans sa source.
 *
 * Un prix inventé serait faux à Paris 18e, et fausserait le classement
 * protéine/€, donc la liste de courses, donc le budget. Plutot que de deviner,
 * l'app affiche « à renseigner » et laisse la valeur vide jusqu'a ce qu'une
 * source reelle la remplisse.
 */

export type Provenance =
  /** Prix relevé par la communauté Open Prices, avec photo de l'étiquette. */
  | { src: 'open-prices'; magasinOsmId: number; date: string; preuveUrl?: string }
  /** Fiche produit Open Food Facts (NOVA, Nutri-Score, macros). */
  | { src: 'off'; ean: string; recupere: string }
  /**
   * Table de composition CIQUAL (ANSES), pour les aliments bruts.
   * `verifie` reste faux tant que la valeur n'a pas été recoupée avec la source
   * officielle : l'interface le dit alors explicitement.
   */
  | { src: 'ciqual'; aliment: string; verifie: boolean }
  /** Extrait par OCR d'un de ses propres tickets de caisse. */
  | { src: 'ticket'; ticketId: string; date: string }
  /** Relevé à la main en rayon. */
  | { src: 'saisie'; date: string; lieu: string }
  /** Rien de fiable : on ne devine pas, on affiche le vide. */
  | { src: 'inconnu' }

/** Une valeur numérique ne circule jamais nue : elle voyage avec sa source. */
export interface Sourced<T> {
  readonly valeur: T | null
  readonly provenance: Provenance
}

export const INCONNU: Sourced<never> = Object.freeze({
  valeur: null,
  provenance: { src: 'inconnu' } as const,
})

export function source<T>(valeur: T, provenance: Provenance): Sourced<T> {
  return { valeur, provenance }
}

/** `true` si la valeur peut servir à un calcul ou a une decision. */
export function estRenseigne<T>(s: Sourced<T>): s is Sourced<T> & { valeur: T } {
  return s.valeur !== null && s.provenance.src !== 'inconnu'
}

const LIBELLES: Record<Provenance['src'], string> = {
  'open-prices': 'Open Prices',
  off: 'Open Food Facts',
  ciqual: 'CIQUAL (ANSES)',
  ticket: 'ton ticket',
  saisie: 'relevé en rayon',
  inconnu: 'à renseigner',
}

export function libelleSource(p: Provenance): string {
  if (p.src === 'ciqual' && !p.verifie) return 'CIQUAL · à vérifier'
  return LIBELLES[p.src]
}

/** La date que porte la source, quand elle en a une. */
export function dateSource(p: Provenance): string | null {
  switch (p.src) {
    case 'open-prices':
    case 'ticket':
    case 'saisie':
      return p.date
    case 'off':
      return p.recupere
    default:
      return null
  }
}

/**
 * Age de la valeur en jours. Un prix de l'an dernier n'est pas un prix :
 * l'interface le grise au-dela de {@link JOURS_AVANT_PERIME}.
 */
export function ageEnJours(p: Provenance, maintenant = new Date()): number | null {
  const d = dateSource(p)
  if (!d) return null
  const t = Date.parse(d)
  if (Number.isNaN(t)) return null
  return Math.floor((maintenant.getTime() - t) / 86_400_000)
}

export const JOURS_AVANT_PERIME = 90

export function estPerime(p: Provenance, maintenant = new Date()): boolean {
  const age = ageEnJours(p, maintenant)
  return age !== null && age > JOURS_AVANT_PERIME
}
