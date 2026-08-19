import { describe, expect, it } from 'vitest'
import {
  ordonnance,
  planifieSession,
  type Materiel,
  type Tache,
} from './ordonnanceur'

const CUISINE: Materiel = { fourNiveaux: 2, feux: 3, cuisiniers: 1, aConfirmer: false }

function tache(p: Partial<Tache> & Pick<Tache, 'id' | 'recette' | 'ordre' | 'dureeMin'>): Tache {
  return {
    titreRecette: p.recette,
    libelle: p.id,
    passive: false,
    ressource: 'aucune',
    portionsRecette: 1,
    temperature: null,
    ...p,
  }
}

describe('ordonnance', () => {
  it("respecte l'ordre des étapes d'une même recette", () => {
    const taches = [
      tache({ id: 'a1', recette: 'a', ordre: 0, dureeMin: 5 }),
      tache({ id: 'a2', recette: 'a', ordre: 1, dureeMin: 5 }),
      tache({ id: 'a3', recette: 'a', ordre: 2, dureeMin: 5 }),
    ]
    const { taches: plan } = ordonnance(taches, CUISINE)
    const par = new Map(plan.map((t) => [t.id, t]))
    expect(par.get('a2')!.debutMin).toBeGreaterThanOrEqual(par.get('a1')!.finMin)
    expect(par.get('a3')!.debutMin).toBeGreaterThanOrEqual(par.get('a2')!.finMin)
  })

  it("n'occupe jamais les deux mains à la fois sur des étapes actives", () => {
    const taches = [
      tache({ id: 'a1', recette: 'a', ordre: 0, dureeMin: 10 }),
      tache({ id: 'b1', recette: 'b', ordre: 0, dureeMin: 10 }),
      tache({ id: 'c1', recette: 'c', ordre: 0, dureeMin: 10 }),
    ]
    const { taches: plan, makespan } = ordonnance(taches, CUISINE)
    expect(chevauchements(plan.filter((t) => !t.passive))).toBe(0)
    expect(makespan).toBe(30)
  })

  it('glisse une étape active pendant une cuisson passive', () => {
    const taches = [
      tache({ id: 'four', recette: 'a', ordre: 0, dureeMin: 40, passive: true, ressource: 'four' }),
      tache({ id: 'decoupe', recette: 'b', ordre: 0, dureeMin: 15 }),
    ]
    const { makespan } = ordonnance(taches, CUISINE)
    // Sans parallélisme ce serait 55 min : le passif doit absorber le découpage.
    expect(makespan).toBe(40)
  })

  it('ne dépasse pas le nombre de niveaux du four', () => {
    const taches = [0, 1, 2, 3].map((i) =>
      tache({
        id: `f${i}`,
        recette: `r${i}`,
        ordre: 0,
        dureeMin: 20,
        passive: true,
        ressource: 'four',
        temperature: 180,
      }),
    )
    const { taches: plan } = ordonnance(taches, CUISINE)
    expect(maxSimultane(plan.filter((t) => t.ressource === 'four'))).toBeLessThanOrEqual(
      CUISINE.fourNiveaux,
    )
  })

  it('interdit deux températures de four en même temps', () => {
    const taches = [
      tache({ id: 'chaud', recette: 'a', ordre: 0, dureeMin: 20, passive: true, ressource: 'four', temperature: 220 }),
      tache({ id: 'doux', recette: 'b', ordre: 0, dureeMin: 20, passive: true, ressource: 'four', temperature: 150 }),
    ]
    const { taches: plan } = ordonnance(taches, CUISINE)
    const [a, b] = plan
    expect(a.finMin <= b.debutMin || b.finMin <= a.debutMin).toBe(true)
  })

  it('mutualise le four quand la température est la même', () => {
    const taches = [
      tache({ id: 'p1', recette: 'a', ordre: 0, dureeMin: 30, passive: true, ressource: 'four', temperature: 200 }),
      tache({ id: 'p2', recette: 'b', ordre: 0, dureeMin: 30, passive: true, ressource: 'four', temperature: 200 }),
    ]
    const { makespan } = ordonnance(taches, CUISINE)
    expect(makespan).toBe(30)
  })
})

describe('planifieSession', () => {
  it('retire une recette et le dit plutôt que de dépasser le budget', () => {
    const taches = ['a', 'b', 'c'].flatMap((r) => [
      tache({ id: `${r}1`, recette: r, titreRecette: `Recette ${r}`, ordre: 0, dureeMin: 50 }),
    ])
    const plan = planifieSession(taches, CUISINE, 120)
    expect(plan.dureeTotaleMin).toBeLessThanOrEqual(120)
    expect(plan.ecartees).toHaveLength(1)
    expect(plan.ecartees[0].raison).toContain('120 min')
  })

  it('écarte une recette impossible sans four, en donnant la raison', () => {
    const sansFour: Materiel = { ...CUISINE, fourNiveaux: 0 }
    const taches = [
      tache({ id: 'r1', recette: 'roti', titreRecette: 'Rôti', ordre: 0, dureeMin: 40, passive: true, ressource: 'four' }),
      tache({ id: 's1', recette: 'soupe', titreRecette: 'Soupe', ordre: 0, dureeMin: 20, ressource: 'feu' }),
    ]
    const plan = planifieSession(taches, sansFour, 120)
    expect(plan.ecartees.map((e) => e.recette)).toEqual(['roti'])
    expect(plan.ecartees[0].raison).toContain('four')
    expect(plan.taches.map((t) => t.recette)).toEqual(['soupe'])
  })

  it('sacrifie la recette la plus coûteuse par portion, pas la plus longue', () => {
    // Le rôti mobilise 30 min pour 8 portions (3,75 min/portion) ; la garniture
    // 20 min pour 2 portions (10 min/portion). C'est la garniture qui saute,
    // même si elle est la plus courte des deux.
    const taches = [
      tache({ id: 'roti', recette: 'roti', titreRecette: 'Rôti', ordre: 0, dureeMin: 30, portionsRecette: 8 }),
      tache({ id: 'garniture', recette: 'garniture', titreRecette: 'Garniture', ordre: 0, dureeMin: 20, portionsRecette: 2 }),
      tache({ id: 'soupe', recette: 'soupe', titreRecette: 'Soupe', ordre: 0, dureeMin: 25, portionsRecette: 6 }),
    ]
    const plan = planifieSession(taches, CUISINE, 60)
    expect(plan.ecartees.map((e) => e.recette)).toEqual(['garniture'])
    expect(plan.taches.map((t) => t.recette).sort()).toEqual(['roti', 'soupe'])
  })

  it('compte le temps actif séparément du temps de présence', () => {
    const taches = [
      tache({ id: 'a1', recette: 'a', titreRecette: 'A', ordre: 0, dureeMin: 10 }),
      tache({ id: 'a2', recette: 'a', titreRecette: 'A', ordre: 1, dureeMin: 45, passive: true, ressource: 'four', temperature: 180 }),
    ]
    const plan = planifieSession(taches, CUISINE, 120)
    expect(plan.dureeTotaleMin).toBe(55)
    expect(plan.tempsActifMin).toBe(10)
  })
})

function chevauchements(taches: { debutMin: number; finMin: number }[]): number {
  let n = 0
  for (let i = 0; i < taches.length; i++) {
    for (let j = i + 1; j < taches.length; j++) {
      if (taches[i].debutMin < taches[j].finMin && taches[j].debutMin < taches[i].finMin) n++
    }
  }
  return n
}

function maxSimultane(taches: { debutMin: number; finMin: number }[]): number {
  const bornes = [...new Set(taches.map((t) => t.debutMin))]
  return Math.max(
    0,
    ...bornes.map((t) => taches.filter((x) => x.debutMin <= t && t < x.finMin).length),
  )
}
