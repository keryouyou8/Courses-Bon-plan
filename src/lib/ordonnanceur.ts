/**
 * Ordonnancement de la session de batch cooking sous contrainte de matériel.
 *
 * Le probleme n'est pas « quelles recettes cuisiner » mais « tiennent-elles
 * dans deux heures avec un seul four, trois feux et une paire de mains ».
 * C'est un ordonnancement a ressources limitées, resolu par une heuristique de
 * liste guidée par le chemin critique.
 *
 * Trois ressources se disputent le temps :
 *  - le cuisinier, capacité 1, mobilisé par les étapes actives uniquement ;
 *  - le four, capacité = nombre de niveaux, avec une contrainte supplémentaire :
 *    deux plats ne cohabitent que s'ils cuisent a la meme température ;
 *  - les feux, capacité = nombre de brûleurs.
 *
 * Une étape passive (cuisson, repos, marinade) occupe son équipement mais rend
 * les mains libres : c'est exactement la ou l'ordonnanceur gagne du temps.
 */

export type Ressource = 'four' | 'feu' | 'aucune'

export interface Materiel {
  /** Nombre de niveaux utilisables dans le four. 0 = pas de four. */
  fourNiveaux: number
  /** Nombre de brûleurs. */
  feux: number
  /** Nombre de paires de mains. */
  cuisiniers: number
  /** `true` tant que l'utilisateur n'a pas confirmé son équipement réel. */
  aConfirmer: boolean
}

export interface Tache {
  id: string
  recette: string
  titreRecette: string
  /** Rang de l'étape dans sa recette : impose l'ordre d'enchaînement. */
  ordre: number
  libelle: string
  dureeMin: number
  /** `true` si l'étape laisse les mains libres (cuisson, repos, marinade). */
  passive: boolean
  ressource: Ressource
  /** Portions que rend la recette : sert a arbitrer ce qu'on sacrifie. */
  portionsRecette: number
  /** Température du four, quand elle est déclarée (`#four{180}`). */
  temperature: number | null
}

export interface TachePlanifiee extends Tache {
  debutMin: number
  finMin: number
}

export interface RecetteEcartee {
  recette: string
  titreRecette: string
  raison: string
}

export interface Planning {
  taches: TachePlanifiee[]
  /** Durée de présence en cuisine, du premier geste au dernier. */
  dureeTotaleMin: number
  /** Temps pendant lequel les mains sont réellement occupées. */
  tempsActifMin: number
  /** Ce que l'ordonnanceur a dû retirer pour tenir dans le budget, et pourquoi. */
  ecartees: RecetteEcartee[]
  budgetMin: number
}

export const BUDGET_SESSION_MIN = 120

/** Ordonne les tâches et, si ça déborde, retire des recettes en le disant. */
export function planifieSession(
  taches: Tache[],
  materiel: Materiel,
  budgetMin: number = BUDGET_SESSION_MIN,
): Planning {
  const ecartees: RecetteEcartee[] = []

  // 1. Écarter d'emblée ce que le matériel rend impossible.
  let retenues = taches
  for (const recette of recettesDe(taches)) {
    const siennes = retenues.filter((t) => t.recette === recette)
    const manque = ressourceManquante(siennes, materiel)
    if (manque) {
      ecartees.push({
        recette,
        titreRecette: siennes[0].titreRecette,
        raison: manque,
      })
      retenues = retenues.filter((t) => t.recette !== recette)
    }
  }

  // 2. Ordonnancer, puis retirer la recette la moins rentable tant que ça déborde.
  let resultat = ordonnance(retenues, materiel)
  while (resultat.makespan > budgetMin && recettesDe(retenues).length > 0) {
    const sacrifiee = laMoinsRentable(retenues)
    const siennes = retenues.filter((t) => t.recette === sacrifiee)
    ecartees.push({
      recette: sacrifiee,
      titreRecette: siennes[0].titreRecette,
      raison:
        `la session dépassait ${budgetMin} min (${resultat.makespan} min avec elle), ` +
        `et c'est elle qui demandait le plus de travail par portion rendue`,
    })
    retenues = retenues.filter((t) => t.recette !== sacrifiee)
    resultat = ordonnance(retenues, materiel)
  }

  return {
    taches: resultat.taches,
    dureeTotaleMin: resultat.makespan,
    tempsActifMin: resultat.taches
      .filter((t) => !t.passive)
      .reduce((s, t) => s + t.dureeMin, 0),
    ecartees,
    budgetMin,
  }
}

function recettesDe(taches: Tache[]): string[] {
  return [...new Set(taches.map((t) => t.recette))]
}

function ressourceManquante(taches: Tache[], materiel: Materiel): string | null {
  if (materiel.fourNiveaux < 1 && taches.some((t) => t.ressource === 'four')) {
    return 'cette recette demande un four'
  }
  if (materiel.feux < 1 && taches.some((t) => t.ressource === 'feu')) {
    return 'cette recette demande un feu'
  }
  return null
}

/**
 * Que sacrifier quand la session déborde.
 *
 * Pas la recette la plus longue — ce serait souvent la piece maîtresse de la
 * semaine. On retire celle qui coûte le plus de **travail par portion rendue** :
 * dix minutes pour douze cookies valent mieux que dix minutes pour deux parts.
 */
function laMoinsRentable(taches: Tache[]): string {
  const travail = new Map<string, number>()
  const portions = new Map<string, number>()
  for (const t of taches) {
    portions.set(t.recette, Math.max(1, t.portionsRecette))
    if (t.passive) continue
    travail.set(t.recette, (travail.get(t.recette) ?? 0) + t.dureeMin)
  }

  let pire = ''
  let pireRatio = -1
  for (const recette of recettesDe(taches)) {
    const ratio = (travail.get(recette) ?? 0) / (portions.get(recette) ?? 1)
    if (ratio > pireRatio) {
      pireRatio = ratio
      pire = recette
    }
  }
  return pire || recettesDe(taches)[0]
}

interface Resultat {
  taches: TachePlanifiee[]
  makespan: number
}

/**
 * Heuristique de liste : a chaque instant, on place la tâche prête dont la
 * chaîne restante est la plus longue (chemin critique), si les ressources
 * qu'elle réclame sont libres.
 */
export function ordonnance(taches: Tache[], materiel: Materiel): Resultat {
  if (taches.length === 0) return { taches: [], makespan: 0 }

  const parId = new Map(taches.map((t) => [t.id, t]))
  const restantes = new Set(taches.map((t) => t.id))
  const terminees = new Set<string>()
  const enCours: TachePlanifiee[] = []
  const planifiees: TachePlanifiee[] = []
  const priorite = chemineRestant(taches)

  let t = 0
  let garde = 0
  const gardeMax = taches.length * 4 + 100

  while (restantes.size > 0 || enCours.length > 0) {
    if (++garde > gardeMax) {
      throw new Error("Ordonnancement bloqué : contraintes de matériel insatisfiables")
    }

    for (let i = enCours.length - 1; i >= 0; i--) {
      if (enCours[i].finMin <= t) {
        terminees.add(enCours[i].id)
        enCours.splice(i, 1)
      }
    }

    let aPlace = true
    while (aPlace) {
      aPlace = false
      const pretes = [...restantes]
        .map((id) => parId.get(id)!)
        .filter((tache) => predecesseurTermine(tache, taches, terminees))
        .sort((a, b) => (priorite.get(b.id) ?? 0) - (priorite.get(a.id) ?? 0))

      for (const tache of pretes) {
        if (!ressourcesDisponibles(tache, enCours, materiel)) continue
        const placee: TachePlanifiee = { ...tache, debutMin: t, finMin: t + tache.dureeMin }
        enCours.push(placee)
        planifiees.push(placee)
        restantes.delete(tache.id)
        aPlace = true
        break
      }
    }

    if (enCours.length === 0) {
      if (restantes.size > 0) {
        throw new Error("Ordonnancement bloqué : contraintes de matériel insatisfiables")
      }
      break
    }

    t = Math.min(...enCours.map((x) => x.finMin))
  }

  const makespan = planifiees.reduce((m, x) => Math.max(m, x.finMin), 0)
  planifiees.sort((a, b) => a.debutMin - b.debutMin || a.recette.localeCompare(b.recette))
  return { taches: planifiees, makespan }
}

function predecesseurTermine(tache: Tache, toutes: Tache[], terminees: Set<string>): boolean {
  const precedente = toutes.find(
    (t) => t.recette === tache.recette && t.ordre === tache.ordre - 1,
  )
  return !precedente || terminees.has(precedente.id)
}

function ressourcesDisponibles(
  tache: Tache,
  enCours: TachePlanifiee[],
  materiel: Materiel,
): boolean {
  if (!tache.passive) {
    const mainsPrises = enCours.filter((x) => !x.passive).length
    if (mainsPrises >= materiel.cuisiniers) return false
  }

  if (tache.ressource === 'four') {
    const auFour = enCours.filter((x) => x.ressource === 'four')
    if (auFour.length >= materiel.fourNiveaux) return false
    // Un four n'a qu'un thermostat : cohabitation seulement a température égale.
    const conflit = auFour.some(
      (x) =>
        x.temperature !== null &&
        tache.temperature !== null &&
        x.temperature !== tache.temperature,
    )
    if (conflit) return false
  }

  if (tache.ressource === 'feu') {
    if (enCours.filter((x) => x.ressource === 'feu').length >= materiel.feux) return false
  }

  return true
}

/** Longueur de la chaîne restante depuis chaque tâche, pour prioriser. */
function chemineRestant(taches: Tache[]): Map<string, number> {
  const parRecette = new Map<string, Tache[]>()
  for (const t of taches) {
    const liste = parRecette.get(t.recette) ?? []
    liste.push(t)
    parRecette.set(t.recette, liste)
  }
  const priorite = new Map<string, number>()
  for (const liste of parRecette.values()) {
    const triees = [...liste].sort((a, b) => a.ordre - b.ordre)
    let cumul = 0
    for (let i = triees.length - 1; i >= 0; i--) {
      cumul += triees[i].dureeMin
      priorite.set(triees[i].id, cumul)
    }
  }
  return priorite
}
