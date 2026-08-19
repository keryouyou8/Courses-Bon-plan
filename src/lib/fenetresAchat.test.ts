import { describe, expect, it } from 'vitest'
import { commercesLocaux, fenetreDe, fenetres } from './fenetresAchat'

const ordener = () => commercesLocaux().find((c) => c.id === 'marche-ordener')!
const lidl = () => commercesLocaux().find((c) => c.id === 'lidl-championnet')!
const poteau = () => commercesLocaux().find((c) => c.id === 'rue-du-poteau')!

// Le mercredi 19 août 2026 ; le marché Ordener tient 7 h – 13 h 30.
const mercredi = (h: number, m = 0) => new Date(2026, 7, 19, h, m)

describe('fenetreDe', () => {
  it('reconnaît un marché ouvert', () => {
    const f = fenetreDe(ordener(), mercredi(9))
    expect(f.statut).toBe('ouvert')
    expect(f.minutesRestantes).toBe(270)
  })

  it('signale la fin de marché, quand les étals bradent', () => {
    expect(fenetreDe(ordener(), mercredi(13, 10)).statut).toBe('fin-de-marche')
  })

  it('distingue « pas encore ouvert » de « fermé »', () => {
    expect(fenetreDe(ordener(), mercredi(6)).statut).toBe('ouvre-plus-tard')
    expect(fenetreDe(ordener(), mercredi(15)).statut).toBe('ferme')
  })

  it('donne le prochain jour quand c’est fermé', () => {
    // Jeudi : le prochain marché Ordener est le samedi.
    const f = fenetreDe(ordener(), new Date(2026, 7, 20, 10))
    expect(f.statut).toBe('ferme')
    expect(f.prochain?.jour).toBe('samedi')
  })

  it('sait que Lidl ferme le dimanche', () => {
    const f = fenetreDe(lidl(), new Date(2026, 7, 23, 11))
    expect(f.statut).toBe('ferme')
    expect(f.prochain?.jour).toBe('lundi')
  })

  it('ne prétend pas connaître les horaires d’une rue commerçante', () => {
    const f = fenetreDe(poteau(), mercredi(10))
    expect(f.creneau).toBeNull()
    expect(f.minutesRestantes).toBeNull()
  })
})

describe('fenetres', () => {
  it('remonte la fin de marché en tête de liste', () => {
    expect(fenetres(mercredi(13, 10))[0].commerce.id).toBe('marche-ordener')
  })

  it('n’affirme rien qui ne soit sourcé', () => {
    for (const c of commercesLocaux()) {
      expect(c.sources.length, c.nom).toBeGreaterThan(0)
      expect(c.verifie, `${c.nom} ne doit pas être marqué vérifié tant qu’il ne l’a pas été`).toBe(false)
    }
  })
})
