/**
 * Liste de courses : agrégation des recettes retenues, regroupement par rayon,
 * puis affectation a un type de commerce.
 *
 * L'agrégation elle-meme vient de Cooklang (`ShoppingList` + `CategoryConfig`),
 * qui sait déja additionner un ingrédient présent dans plusieurs recettes et le
 * ranger dans son rayon. On ne réécrit que ce qu'il ne fait pas : additionner
 * proprement des unités différentes, et décider dans quel commerce acheter quoi.
 */

import { ShoppingList } from '@tmlmt/cooklang-parser'
import type { Ingredient } from '@tmlmt/cooklang-parser'
import configRayons from '../../data/rayons.conf?raw'
import type { CategorieCommerce } from './overpass'
import type { Recette } from './recettes'
import { formateQuantite, versBase, type Quantite } from './quantites'
import { normaliseNom } from './texte'

export interface Article {
  id: string
  nom: string
  /** Quantité lisible, unités mêlées comprises (« 500 g + 2 »). */
  quantiteTexte: string
  quantites: Quantite[]
  rayon: string
  categorieCommerce: CategorieCommerce
  /** Recettes qui réclament cet article, pour savoir ce qu'on sacrifie en le retirant. */
  recettes: string[]
}

export interface ChoixRecette {
  recette: Recette
  /** Nombre de portions souhaitées, sinon le rendement d'origine. */
  portions?: number
}

/** Quel type de commerce sert quel rayon. */
const RAYON_VERS_COMMERCE: Record<string, CategorieCommerce> = {
  'fruits et légumes': 'primeur',
  boucherie: 'boucherie',
  poissonnerie: 'poissonnerie',
  crèmerie: 'supermarche',
  'épicerie sèche': 'supermarche',
  'épices et condiments': 'supermarche',
  'eau du robinet': 'autre',
}

/** Rayons dont on ne fait pas la liste : ils sortent du robinet ou du placard. */
const RAYONS_IGNORES = new Set(['eau du robinet'])

export function construitListe(choix: ChoixRecette[]): Article[] {
  const liste = new ShoppingList(configRayons)
  const recettesParIngredient = new Map<string, Set<string>>()

  for (const { recette, portions } of choix) {
    liste.add_recipe(recette.recipe, portions ? { servings: portions } : undefined)
    for (const ing of recette.recipe.ingredients) {
      const cle = normaliseNom(ing.name)
      const vues = recettesParIngredient.get(cle) ?? new Set<string>()
      vues.add(recette.titre)
      recettesParIngredient.set(cle, vues)
    }
  }

  liste.categorize()
  const articles: Article[] = []

  for (const [rayon, ingredients] of Object.entries(liste.categories ?? {})) {
    const rayonNormalise = rayon.toLowerCase()
    if (RAYONS_IGNORES.has(rayonNormalise)) continue

    for (const ing of ingredients) {
      const quantites = quantitesDe(ing)
      articles.push({
        id: `${rayonNormalise}:${normaliseNom(ing.name)}`,
        nom: ing.name,
        quantites,
        quantiteTexte: quantites.length
          ? quantites.map(formateQuantite).join(' + ')
          : 'quantité libre',
        rayon,
        categorieCommerce: RAYON_VERS_COMMERCE[rayonNormalise] ?? 'autre',
        recettes: [...(recettesParIngredient.get(normaliseNom(ing.name)) ?? [])].sort(),
      })
    }
  }

  return articles.sort(
    (a, b) => a.rayon.localeCompare(b.rayon, 'fr') || a.nom.localeCompare(b.nom, 'fr'),
  )
}

/**
 * Additionne les contributions d'un ingrédient en regroupant par unité de base.
 * « 2 citrons » et « 100 ml de jus de citron » ne s'additionnent pas : on les
 * garde côte a côte plutôt que d'inventer une conversion.
 */
export function quantitesDe(ing: Ingredient): Quantite[] {
  const parts = ing.quantityParts?.length
    ? ing.quantityParts.map((p) => versBase(p.value, p.unit))
    : [versBase(ing.quantity, ing.unit)]

  const cumul = new Map<Quantite['unite'], number>()
  for (const q of parts) {
    if (!q) continue
    cumul.set(q.unite, (cumul.get(q.unite) ?? 0) + q.nombre)
  }
  return [...cumul.entries()]
    .map(([unite, nombre]) => ({ unite, nombre }))
    .sort((a, b) => a.unite.localeCompare(b.unite))
}

/** Regroupe les articles par commerce, pour ne faire qu'un passage par magasin. */
export function parCommerce(articles: Article[]): Map<CategorieCommerce, Article[]> {
  const groupes = new Map<CategorieCommerce, Article[]>()
  for (const a of articles) {
    const liste = groupes.get(a.categorieCommerce) ?? []
    liste.push(a)
    groupes.set(a.categorieCommerce, liste)
  }
  return groupes
}

