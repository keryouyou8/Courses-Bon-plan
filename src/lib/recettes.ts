/**
 * Chargement des recettes Cooklang et traduction en tâches ordonnançables.
 *
 * Les recettes vivent en texte brut dans `recipes/*.cook`, versionnées avec le
 * reste du code : elles se lisent sans l'app, se corrigent dans n'importe quel
 * éditeur, et ne dépendent d'aucune base de données.
 *
 * Conventions de ce projet, par-dessus la spec Cooklang :
 *  - `#four{180}` : le four, avec sa température en degrés ;
 *  - `~four{40%min}`, `~repos{10%min}` : minuteur **nommé** = étape passive,
 *    l'équipement travaille mais les mains sont libres ;
 *  - `~{6%min}` : minuteur anonyme = étape active, les mains sont prises.
 */

import { Recipe } from '@tmlmt/cooklang-parser'
import type { Cookware, FixedValue, Item, Range, Step } from '@tmlmt/cooklang-parser'
import type { Ressource, Tache } from './ordonnanceur'
import { valeurNumerique } from './quantites'
import { normaliseNom } from './texte'

/**
 * Durée retenue pour une étape sans minuteur. C'est une hypothèse de modèle,
 * pas une mesure : l'interface la signale comme telle.
 */
export const DUREE_ETAPE_PAR_DEFAUT_MIN = 2

/** Minuteurs nommés qui décrivent une attente et non un geste. */
const MINUTEURS_PASSIFS = new Set([
  'four',
  'cuisson',
  'mijotage',
  'mijote',
  'repos',
  'marinade',
  'refroidissement',
  'trempage',
  'levee',
  'pousse',
  'egouttage',
  'frigo',
])

const MOTS_FEU = /po[eê]le|casserole|sauteuse|marmite|faitout|cocotte|wok|autocuiseur/i
const MOTS_FOUR = /four/i

export interface Recette {
  /** Identifiant stable, dérivé du nom de fichier. */
  slug: string
  titre: string
  portions: number
  tags: string[]
  /** Clés de frontmatter hors spec Cooklang, relues à la main. */
  extras: Record<string, string>
  recipe: Recipe
}

/** Toutes les recettes du dossier `recipes/`, chargées au build. */
export function chargeRecettes(): Recette[] {
  const fichiers = import.meta.glob('/recipes/*.cook', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>

  return Object.entries(fichiers)
    .map(([chemin, contenu]) => litRecette(slugDepuisChemin(chemin), contenu))
    .sort((a, b) => a.titre.localeCompare(b.titre, 'fr'))
}

export function slugDepuisChemin(chemin: string): string {
  return chemin.split('/').pop()!.replace(/\.cook$/, '')
}

export function litRecette(slug: string, contenu: string): Recette {
  const recipe = new Recipe(contenu)
  const extras = litFrontmatterEtendu(contenu)
  return {
    slug,
    titre: recipe.metadata.title ?? slug,
    portions: recipe.servings ?? 1,
    tags: recipe.metadata.tags ?? [],
    extras,
    recipe,
  }
}

/**
 * Le parser Cooklang ne conserve que les clés qu'il connaît. Les nôtres
 * (`conservation`, `congelation`, `source`…) sont relues ici, sur un
 * sous-ensemble volontairement simple de YAML : `clé: valeur`.
 */
export function litFrontmatterEtendu(contenu: string): Record<string, string> {
  const m = contenu.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!m) return {}
  const extras: Record<string, string> = {}
  for (const ligne of m[1].split(/\r?\n/)) {
    const paire = ligne.match(/^([A-Za-zÀ-ÿ0-9_.\- ]+)\s*:\s*(.*)$/)
    if (!paire) continue
    const cle = paire[1].trim().toLowerCase()
    const valeur = paire[2].trim().replace(/^["']|["']$/g, '')
    if (valeur) extras[cle] = valeur
  }
  return extras
}

/** Traduit une recette en tâches, dans l'ordre de ses étapes. */
export function tachesDe(recette: Recette): Tache[] {
  const taches: Tache[] = []
  let ordre = 0
  for (const section of recette.recipe.sections) {
    for (const bloc of section.content) {
      if (bloc.type !== 'step') continue
      taches.push(tacheDepuisEtape(recette, bloc, ordre))
      ordre++
    }
  }
  return taches
}

function tacheDepuisEtape(recette: Recette, etape: Step, ordre: number): Tache {
  const minuteurs = etape.items
    .filter((i): i is Extract<Item, { type: 'timer' }> => i.type === 'timer')
    .map((i) => recette.recipe.timers[i.index])
    .filter(Boolean)

  // On garde l'item a cote de l'ustensile : `#four{200}` peut apparaitre dans
  // plusieurs etapes, et c'est la temperature de *cette* occurrence qui compte,
  // pas la somme que Cooklang cumule dans `quantity`.
  const ustensiles = etape.items
    .filter((i): i is Extract<Item, { type: 'cookware' }> => i.type === 'cookware')
    .map((i) => ({ item: i, ustensile: recette.recipe.cookware[i.index] }))
    .filter((u) => u.ustensile !== undefined)

  const dureeMin = minuteurs.length
    ? minuteurs.reduce((s, t) => s + enMinutes(t.duration, t.unit), 0)
    : DUREE_ETAPE_PAR_DEFAUT_MIN

  // Passive seulement si tous les minuteurs décrivent une attente : une étape
  // qui mélange un geste et une cuisson mobilise quand même les mains.
  const passive =
    minuteurs.length > 0 &&
    minuteurs.every((t) => t.name !== undefined && MINUTEURS_PASSIFS.has(normaliseNom(t.name)))

  const four = ustensiles.find((u) => MOTS_FOUR.test(u.ustensile.name))
  const feu = ustensiles.find((u) => MOTS_FEU.test(u.ustensile.name))
  const ressource: Ressource = four ? 'four' : feu ? 'feu' : 'aucune'

  return {
    id: `${recette.slug}#${ordre}`,
    recette: recette.slug,
    titreRecette: recette.titre,
    ordre,
    libelle: texteEtape(recette, etape),
    dureeMin: Math.max(1, Math.round(dureeMin)),
    passive,
    ressource,
    portionsRecette: recette.portions,
    temperature: four ? temperatureDe(four.item, four.ustensile) : null,
  }
}

/** Température de l'occurrence courante du four, et non le cumul des occurrences. */
function temperatureDe(
  item: Extract<Item, { type: 'cookware' }>,
  ustensile: Cookware,
): number | null {
  const part =
    item.quantityPartIndex !== undefined
      ? ustensile.quantityParts?.[item.quantityPartIndex]
      : undefined
  return valeurNumerique(part ?? ustensile.quantity)
}

export function enMinutes(duree: FixedValue | Range, unite: string): number {
  const n = valeurNumerique(duree) ?? 0
  const u = normaliseNom(unite)
  if (/^(h|heure|heures|hr|hrs)$/.test(u)) return n * 60
  if (/^(s|sec|secs|seconde|secondes)$/.test(u)) return n / 60
  return n
}

/** Reconstitue le texte lisible d'une étape, minuteurs et ustensiles compris. */
export function texteEtape(recette: Recette, etape: Step): string {
  return etape.items
    .map((item) => {
      switch (item.type) {
        case 'text':
          return item.value
        case 'ingredient':
          // `displayName` porte l'alias : « l'@œufs|œuf{1} » s'agrege sous
          // « œufs » mais se lit « œuf » dans l'étape.
          return item.displayName || (recette.recipe.ingredients[item.index]?.name ?? '')
        case 'cookware':
          return recette.recipe.cookware[item.index]?.name ?? ''
        case 'timer': {
          const t = recette.recipe.timers[item.index]
          if (!t) return ''
          const n = valeurNumerique(t.duration)
          return n === null ? '' : `${n} ${t.unit}`
        }
      }
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
}

