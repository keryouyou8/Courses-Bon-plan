import { describe, expect, it } from 'vitest'
import table from '../../data/saisonnalite.json'
import {
  estDeSaison,
  prochainMoisDeSaison,
  substitutsDeSaison,
} from './saisonnalite'

const AOUT = new Date(2026, 7, 24)
const JANVIER = new Date(2026, 0, 15)

describe('estDeSaison', () => {
  it('sait que le panais n’est pas de saison fin août', () => {
    expect(estDeSaison('panais', AOUT)).toBe(false)
    expect(estDeSaison('panais', JANVIER)).toBe(true)
  })

  it('sait que la courgette l’est', () => {
    expect(estDeSaison('courgettes', AOUT)).toBe(true)
    expect(estDeSaison('courgettes', JANVIER)).toBe(false)
  })

  it('laisse passer ce qui se garde ou s’importe toute l’année', () => {
    for (const nom of ['carottes', 'oignon', 'ail', 'citron', 'bananes']) {
      expect(estDeSaison(nom, AOUT), nom).toBe(true)
      expect(estDeSaison(nom, JANVIER), nom).toBe(true)
    }
  })

  it('ne signale pas ce qu’il ne connaît pas', () => {
    // Mieux vaut se taire qu’alerter à tort : une alerte qui crie au loup
    // emporte les vraies avec elle.
    expect(estDeSaison('poudre de perlimpinpin', AOUT)).toBe(true)
  })
})

describe('substitutsDeSaison', () => {
  it('propose en août des légumes à rôtir qui sont vraiment de saison', () => {
    const propositions = substitutsDeSaison('panais', AOUT)
    expect(propositions.length).toBeGreaterThan(0)
    expect(propositions.map((p) => p.cle)).toContain('courgettes')
    for (const p of propositions) {
      expect(estDeSaison(p.cle, AOUT), p.cle).toBe(true)
      expect(p.role).toBe('legume-a-rotir')
    }
  })

  it('ne propose jamais l’aliment lui-même', () => {
    expect(substitutsDeSaison('courgettes', AOUT).map((p) => p.cle)).not.toContain('courgettes')
  })

  it('ne mélange pas les rôles culinaires', () => {
    expect(substitutsDeSaison('concombre', AOUT).every((p) => p.role === 'legume-cru')).toBe(true)
  })

  it('ne propose rien pour un aliment inconnu', () => {
    expect(substitutsDeSaison('licorne', AOUT)).toEqual([])
  })
})

describe('prochainMoisDeSaison', () => {
  it('dit quand reprendre le panais', () => {
    expect(prochainMoisDeSaison('panais', AOUT)).toBe(10)
  })

  it('ne dit rien pour un produit disponible toute l’année', () => {
    expect(prochainMoisDeSaison('carottes', AOUT)).toBeNull()
  })
})

describe('table de saisonnalité', () => {
  it('n’affirme aucune entrée comme vérifiée tant qu’elle ne l’a pas été', () => {
    expect(table.aliments.every((a) => a.verifie === false)).toBe(true)
    expect(table._methode).toMatch(/transcrit, pas téléchargé/i)
  })

  it('n’utilise que des mois valides et des rôles déclarés', () => {
    const roles = Object.keys(table._roles)
    for (const a of table.aliments) {
      expect(roles, a.cle).toContain(a.role)
      for (const m of a.mois) expect(m, a.cle).toBeGreaterThanOrEqual(1)
      for (const m of a.mois) expect(m, a.cle).toBeLessThanOrEqual(12)
    }
  })

  it('couvre les légumes des recettes du dépôt', () => {
    const cles = table.aliments.map((a) => a.cle)
    for (const nom of ['carottes', 'panais', 'courgettes', 'tomate', 'concombre']) {
      expect(cles, nom).toContain(nom)
    }
  })
})
