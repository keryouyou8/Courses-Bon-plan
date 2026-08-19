/**
 * Quand acheter, et pas seulement quoi.
 *
 * Un marché n'est pas un magasin : il a deux ou trois jours par semaine, et sa
 * dernière demi-heure est la moins chere de la semaine, quand les étals bradent
 * pour ne pas remballer. C'est une information de calendrier, pas de catalogue,
 * et aucune app de courses générique ne la porte.
 */

import donnees from '../../data/commerces-seed.json'

export interface Creneau {
  jour: string
  ouverture: string
  fermeture: string
}

export interface CommerceLocal {
  id: string
  nom: string
  type: string
  emplacement: string
  jours: Creneau[]
  finDeMarche?: { minutesAvantFermeture: number }
  atouts: string[]
  note?: string
  verifie: boolean
  sources: string[]
}

export type Statut = 'ouvert' | 'fin-de-marche' | 'ouvre-plus-tard' | 'ferme'

export interface Fenetre {
  commerce: CommerceLocal
  statut: Statut
  creneau: Creneau | null
  /** Minutes restantes avant fermeture, quand c'est ouvert. */
  minutesRestantes: number | null
  /** Prochain jour d'ouverture, quand c'est fermé. */
  prochain: Creneau | null
}

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

export function commercesLocaux(): CommerceLocal[] {
  return donnees.commerces as CommerceLocal[]
}

export function fenetres(maintenant = new Date()): Fenetre[] {
  return commercesLocaux()
    .map((commerce) => fenetreDe(commerce, maintenant))
    .sort((a, b) => rang(a.statut) - rang(b.statut) || a.commerce.nom.localeCompare(b.commerce.nom))
}

export function fenetreDe(commerce: CommerceLocal, maintenant: Date): Fenetre {
  if (commerce.jours.length === 0) {
    // Une rue commerçante n'a pas d'horaire unique : ses commerces ont chacun le leur.
    return { commerce, statut: 'ouvert', creneau: null, minutesRestantes: null, prochain: null }
  }

  const jourActuel = JOURS[maintenant.getDay()]
  const minutesActuelles = maintenant.getHours() * 60 + maintenant.getMinutes()
  const aujourdhui = commerce.jours.find((c) => c.jour === jourActuel)

  if (aujourdhui) {
    const ouverture = enMinutes(aujourdhui.ouverture)
    const fermeture = enMinutes(aujourdhui.fermeture)
    if (minutesActuelles < ouverture) {
      return {
        commerce,
        statut: 'ouvre-plus-tard',
        creneau: aujourdhui,
        minutesRestantes: null,
        prochain: aujourdhui,
      }
    }
    if (minutesActuelles < fermeture) {
      const restantes = fermeture - minutesActuelles
      const seuil = commerce.finDeMarche?.minutesAvantFermeture ?? 0
      return {
        commerce,
        statut: seuil > 0 && restantes <= seuil ? 'fin-de-marche' : 'ouvert',
        creneau: aujourdhui,
        minutesRestantes: restantes,
        prochain: null,
      }
    }
  }

  return {
    commerce,
    statut: 'ferme',
    creneau: aujourdhui ?? null,
    minutesRestantes: null,
    prochain: prochainCreneau(commerce, maintenant),
  }
}

function prochainCreneau(commerce: CommerceLocal, maintenant: Date): Creneau | null {
  for (let decalage = 1; decalage <= 7; decalage++) {
    const jour = JOURS[(maintenant.getDay() + decalage) % 7]
    const creneau = commerce.jours.find((c) => c.jour === jour)
    if (creneau) return creneau
  }
  return null
}

function enMinutes(heure: string): number {
  const [h, m] = heure.split(':').map(Number)
  return h * 60 + (m || 0)
}

function rang(statut: Statut): number {
  return { 'fin-de-marche': 0, ouvert: 1, 'ouvre-plus-tard': 2, ferme: 3 }[statut]
}
