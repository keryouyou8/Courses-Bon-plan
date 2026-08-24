/**
 * Saisonnalité des fruits et légumes.
 *
 * Un plat rôti au panais fin août, c'est un légume d'hiver payé cher et fade.
 * La recette `legumes-rotis-saison.cook` porte déja la note « adapter aux
 * légumes du moment » : ce module la rend exécutable.
 *
 * Les substituts ne sont pas listés a la main mais **déduits** : deux aliments
 * qui partagent un rôle culinaire s'échangent, a condition d'être de saison. Il
 * n'y a donc qu'une donnée a tenir a jour au lieu de deux.
 *
 * Les mois sont transcrits et non téléchargés : chaque entrée porte
 * `verifie: false`, comme la table de protéines.
 */

import table from '../../data/saisonnalite.json'
import { normaliseNom } from './texte'

export interface AlimentSaison {
  cle: string
  libelle: string
  role: string
  /** Mois de saison (1 = janvier). Vide = disponible toute l'année. */
  mois: number[]
  verifie: boolean
}

const PAR_CLE = new Map<string, AlimentSaison>(
  (table.aliments as AlimentSaison[]).map((a) => [normaliseNom(a.cle), a]),
)

export const AVERTISSEMENT_SAISON = table._methode

export function alimentConnu(nom: string): AlimentSaison | null {
  return PAR_CLE.get(normaliseNom(nom)) ?? null
}

/**
 * `true` si l'aliment est de saison, et aussi quand on ne sait pas : on ne
 * signale que ce dont on est sûr. Une alerte qui se déclenche a tort finit
 * ignorée, et emporte les vraies avec elle.
 */
export function estDeSaison(nom: string, date = new Date()): boolean {
  const aliment = alimentConnu(nom)
  if (!aliment || aliment.mois.length === 0) return true
  return aliment.mois.includes(date.getMonth() + 1)
}

/** Aliments de même rôle culinaire et de saison ce mois-ci, hors l'aliment lui-même. */
export function substitutsDeSaison(nom: string, date = new Date()): AlimentSaison[] {
  const aliment = alimentConnu(nom)
  if (!aliment) return []
  const mois = date.getMonth() + 1
  return (table.aliments as AlimentSaison[])
    .filter(
      (a) =>
        a.role === aliment.role &&
        a.cle !== aliment.cle &&
        a.mois.length > 0 &&
        a.mois.includes(mois),
    )
    .sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr'))
}

/** Mois de retour en saison, pour dire quand reprendre l'aliment. */
export function prochainMoisDeSaison(nom: string, date = new Date()): number | null {
  const aliment = alimentConnu(nom)
  if (!aliment || aliment.mois.length === 0) return null
  const mois = date.getMonth() + 1
  for (let decalage = 1; decalage <= 12; decalage++) {
    const candidat = ((mois - 1 + decalage) % 12) + 1
    if (aliment.mois.includes(candidat)) return candidat
  }
  return null
}

export const NOMS_MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]
