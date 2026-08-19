import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { litRecette, tachesDe, type Recette } from './recettes'
import { planifieSession, type Materiel } from './ordonnanceur'
import menuParDefaut from '../../data/menu-par-defaut.json'

const CUISINE: Materiel = { fourNiveaux: 2, feux: 3, cuisiniers: 1, aConfirmer: true }

function toutesLesRecettes(): Recette[] {
  return readdirSync('recipes')
    .filter((f) => f.endsWith('.cook'))
    .sort()
    .map((f) => litRecette(f.replace(/\.cook$/, ''), readFileSync(`recipes/${f}`, 'utf8')))
}

describe('recettes du dépôt', () => {
  const recettes = toutesLesRecettes()

  it('en contient au moins huit', () => {
    expect(recettes.length).toBeGreaterThanOrEqual(8)
  })

  it.each(recettes.map((r) => [r.slug, r] as const))(
    '%s : titre, portions et étapes exploitables',
    (_slug, recette) => {
      expect(recette.titre).not.toBe(recette.slug)
      expect(recette.portions).toBeGreaterThan(0)
      const taches = tachesDe(recette)
      expect(taches.length).toBeGreaterThan(0)
      for (const t of taches) {
        expect(t.dureeMin).toBeGreaterThan(0)
        expect(t.libelle.length).toBeGreaterThan(3)
      }
    },
  )

  it.each(recettes.map((r) => [r.slug, r] as const))(
    "%s : n'annonce ni prix ni macros en métadonnées",
    (_slug, recette) => {
      // Ces valeurs se calculent depuis les ingrédients et les prix relevés.
      // Les écrire à la main dans la recette, ce serait les inventer.
      for (const cle of Object.keys(recette.extras)) {
        expect(cle).not.toMatch(/prix|cout|coût|calorie|kcal|proteine|protéine|macro|glucide|lipide/)
      }
    },
  )

  it.each(recettes.map((r) => [r.slug, r] as const))(
    '%s : documente conservation et congélation',
    (_slug, recette) => {
      expect(recette.extras.conservation).toBeTruthy()
      expect(recette.extras.congelation).toBeTruthy()
      expect(recette.extras.pourquoi).toBeTruthy()
    },
  )

  it('déclare une température chaque fois qu’elle utilise le four', () => {
    for (const recette of recettes) {
      for (const t of tachesDe(recette)) {
        if (t.ressource === 'four') {
          expect(t.temperature, `${t.id} sans température`).not.toBeNull()
        }
      }
    }
  })

  it('tient dans les deux heures une fois ordonnancée', () => {
    const taches = recettes.flatMap(tachesDe)
    const plan = planifieSession(taches, CUISINE, 120)
    expect(plan.dureeTotaleMin).toBeLessThanOrEqual(120)
    expect(plan.tempsActifMin).toBeLessThanOrEqual(plan.dureeTotaleMin)
  })
})

describe('semaine par défaut', () => {
  const recettes = toutesLesRecettes()
  const retenues = recettes.filter((r) => menuParDefaut.recettes.includes(r.slug))

  it('ne référence que des recettes existantes', () => {
    expect(retenues).toHaveLength(menuParDefaut.recettes.length)
  })

  it('tient dans les deux heures sans qu’aucune recette soit sacrifiée', () => {
    const plan = planifieSession(retenues.flatMap(tachesDe), CUISINE, 120)
    expect(plan.ecartees).toEqual([])
    expect(plan.dureeTotaleMin).toBeLessThanOrEqual(120)
  })

  it('ne fait pas reposer les protéines sur une seule source', () => {
    const sources = retenues.filter((r) =>
      r.tags.some((t) => t === 'proteine' || t === 'proteine-vegetale'),
    )
    expect(sources.length).toBeGreaterThanOrEqual(3)
  })

  it('comprend au moins une collation plaisir', () => {
    expect(retenues.some((r) => r.tags.includes('collation'))).toBe(true)
  })

  it('produit assez de portions pour une semaine d’une personne', () => {
    const portions = retenues
      .filter((r) => !r.tags.includes('collation'))
      .reduce((s, r) => s + r.portions, 0)
    expect(portions).toBeGreaterThanOrEqual(14)
  })
})
