import { describe, expect, it } from 'vitest'
import {
  choisitSousBudget,
  coutArticle,
  coutEstime,
  couverture,
  type OptionMenu,
} from './budget'
import type { Article } from './courses'
import type { PrixReleve } from './stockageLocal'

function article(nom: string, nombre: number, unite: 'g' | 'ml' | 'piece'): Article {
  return {
    id: nom,
    nom,
    quantiteTexte: `${nombre} ${unite}`,
    quantites: [{ nombre, unite }],
    rayon: 'Épicerie sèche',
    categorieCommerce: 'supermarche',
    controleHalal: false,
    recettes: [],
  }
}

function releve(
  libelle: string,
  montantCents: number,
  quantite: number | null,
  unite: 'g' | 'ml' | 'piece' | null,
  releveLe = '2026-08-20',
): PrixReleve {
  return {
    id: libelle + releveLe,
    ean: null,
    libelle,
    magasinOsmId: null,
    magasinNom: 'Super U',
    montantCents,
    quantite,
    unite,
    enPromotion: false,
    provenance: 'ticket',
    ticketId: 't1',
    releveLe,
    synchronise: false,
  }
}

describe('coutArticle', () => {
  it('met le relevé à l’échelle du besoin', () => {
    // 2,50 € le kilo, il en faut 500 g -> 1,25 €
    const cout = coutArticle(article('riz complet', 500, 'g'), [
      releve('riz complet', 250, 1000, 'g'),
    ])
    expect(cout.valeur).toBe(125)
  })

  it('retient le relevé le plus récent', () => {
    const cout = coutArticle(article('riz complet', 1000, 'g'), [
      releve('riz complet', 250, 1000, 'g', '2026-01-01'),
      releve('riz complet', 310, 1000, 'g', '2026-08-01'),
    ])
    expect(cout.valeur).toBe(310)
  })

  it('compte à l’unité un relevé sans quantité', () => {
    expect(coutArticle(article('citron', 3, 'piece'), [releve('citron', 50, null, null)]).valeur).toBe(150)
  })

  it('refuse de convertir un relevé sans quantité vers du poids', () => {
    // 4,20 € sans savoir combien ça pesait : impossible d'en tirer 500 g.
    expect(coutArticle(article('poulet', 500, 'g'), [releve('poulet', 420, null, null)]).valeur).toBeNull()
  })

  it('refuse de mélanger les unités', () => {
    expect(coutArticle(article('lait', 500, 'ml'), [releve('lait', 100, 1000, 'g')]).valeur).toBeNull()
  })

  it('ne devine rien sans relevé', () => {
    const cout = coutArticle(article('safran', 1, 'g'), [])
    expect(cout.valeur).toBeNull()
    expect(cout.provenance.src).toBe('inconnu')
  })
})

describe('coutEstime', () => {
  const articles = [article('riz complet', 500, 'g'), article('lentilles corail', 300, 'g')]

  it('additionne ce qui est chiffrable', () => {
    const total = coutEstime(articles, [
      releve('riz complet', 250, 1000, 'g'),
      releve('lentilles corail', 250, 500, 'g'),
    ])
    expect(total.valeur).toBe(125 + 150)
  })

  it('hérite du relevé le plus ancien, qui plafonne la confiance', () => {
    const total = coutEstime(articles, [
      releve('riz complet', 250, 1000, 'g', '2026-08-20'),
      releve('lentilles corail', 250, 500, 'g', '2025-02-02'),
    ])
    expect(total.provenance).toMatchObject({ date: '2025-02-02' })
  })

  it('ne renvoie aucun total quand rien n’est relevé', () => {
    expect(coutEstime(articles, []).valeur).toBeNull()
  })
})

describe('couverture', () => {
  const articles = [
    article('riz complet', 500, 'g'),
    article('lentilles corail', 300, 'g'),
    article('safran', 1, 'g'),
    article('curcuma', 5, 'g'),
  ]

  it('ne montre aucun total sous la moitié des articles chiffrés', () => {
    expect(couverture(articles, [releve('riz complet', 250, 1000, 'g')]).niveau).toBe('aucun')
  })

  it('montre un total partiel entre la moitié et 90 %', () => {
    const c = couverture(articles, [
      releve('riz complet', 250, 1000, 'g'),
      releve('lentilles corail', 250, 500, 'g'),
      releve('safran', 400, 1, 'g'),
    ])
    expect(c.part).toBeCloseTo(0.75)
    expect(c.niveau).toBe('partiel')
  })

  it('passe en complet une fois tout chiffré', () => {
    const c = couverture(
      articles,
      articles.map((a) => releve(a.nom, 100, a.quantites[0].nombre, a.quantites[0].unite)),
    )
    expect(c.niveau).toBe('complet')
    expect(c.connus).toBe(4)
  })
})

describe('choisitSousBudget', () => {
  const options: OptionMenu[] = [
    { slug: 'dal', titre: 'Dal', portions: 4, coutCents: 300, proteinesG: 72, minutesActives: 15 },
    { slug: 'poulet', titre: 'Poulet', portions: 4, coutCents: 800, proteinesG: 112, minutesActives: 16 },
    { slug: 'oeufs', titre: 'Œufs durs', portions: 6, coutCents: 200, proteinesG: 45, minutesActives: 5 },
    { slug: 'sardines', titre: 'Sardines', portions: 2, coutCents: 600, proteinesG: 40, minutesActives: 60 },
  ]

  it('compose un menu sous le budget', () => {
    const s = choisitSousBudget(options, 1500, 10)
    expect(s.coutCents).toBeLessThanOrEqual(1500)
    expect(s.portions).toBeGreaterThanOrEqual(10)
    expect(s.manque).toBeNull()
  })

  it('privilégie les protéines par euro', () => {
    // Œufs 22,5 g/€ et dal 24 g/€ passent avant le poulet à 14 g/€.
    const s = choisitSousBudget(options, 600, 10)
    expect(s.retenues.map((o) => o.slug)).toEqual(['dal', 'oeufs'])
  })

  it('écarte ce qui dépasse le temps de préparation accepté', () => {
    const s = choisitSousBudget(options, 5000, 16, 20)
    expect(s.retenues.map((o) => o.slug)).not.toContain('sardines')
  })

  it('dit ce qui manque plutôt que de dépasser le budget', () => {
    const s = choisitSousBudget(options, 250, 12)
    expect(s.coutCents).toBeLessThanOrEqual(250)
    expect(s.manque).toMatch(/portion/)
  })

  it('refuse de composer quand les prix sont trop peu connus', () => {
    const aveugle = options.map((o) => ({ ...o, coutCents: null }))
    const s = choisitSousBudget(aveugle, 4000, 10)
    expect(s.retenues).toEqual([])
    expect(s.manque).toMatch(/trop peu de prix relevés/)
  })
})
