import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import table from '../../data/proteines-ciqual.json'
import { proteinesDe } from './nutritionLocale'
import { litRecette } from './recettes'

describe('table CIQUAL', () => {
  it('nomme l’aliment exactement et reste dans des bornes plausibles', () => {
    for (const aliment of table.aliments) {
      expect(aliment.libelle.length, aliment.cle).toBeGreaterThan(2)
      expect(aliment.proteines100g).toBeGreaterThanOrEqual(0)
      expect(aliment.proteines100g).toBeLessThan(100)
    }
  })

  it('n’affirme aucune valeur comme vérifiée tant qu’elle ne l’a pas été', () => {
    // Ces valeurs sont transcrites, pas téléchargées. Les marquer vérifiées
    // sans les avoir recoupées serait précisément le mensonge qu’on évite.
    expect(table.aliments.every((a) => a.verifie === false)).toBe(true)
    expect(table._methode).toMatch(/transcrites, pas téléchargées/i)
  })

  it('propage l’incertitude jusqu’à la provenance affichée', () => {
    const p = proteinesDe('œufs').provenance
    expect(p.src).toBe('ciqual')
    expect(p).toMatchObject({ verifie: false })
  })

  it('retrouve un aliment malgré les accents', () => {
    expect(proteinesDe('Menthe fraîche').valeur).toBe(proteinesDe('menthe fraiche').valeur)
  })

  it('renvoie inconnu plutôt qu’une estimation pour un aliment absent', () => {
    const inconnu = proteinesDe('poudre de perlimpinpin')
    expect(inconnu.valeur).toBeNull()
    expect(inconnu.provenance.src).toBe('inconnu')
  })

  it('couvre les sources de protéines des recettes du dépôt', () => {
    const proteines = [
      'cuisses de poulet', 'bœuf haché 5%', 'sardines vidées', 'lentilles corail',
      'pois chiches cuits', 'œufs', 'skyr nature', 'fromage blanc',
      "flocons d'avoine", 'beurre de cacahuète',
    ]
    const ingredients = new Set(
      readdirSync('recipes')
        .filter((f) => f.endsWith('.cook'))
        .flatMap((f) =>
          litRecette(f, readFileSync(`recipes/${f}`, 'utf8')).recipe.ingredients.map((i) => i.name),
        ),
    )
    for (const nom of proteines) {
      expect(ingredients.has(nom), `${nom} absent des recettes`).toBe(true)
      expect(proteinesDe(nom).valeur, `${nom} absent de CIQUAL`).not.toBeNull()
    }
  })
})
