import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ORDRE_RAYONS, construitListe, estViandeAControler, parCommerce, parRayon, quantitesDe } from './courses'
import { litRecette } from './recettes'

function charge(slug: string) {
  return litRecette(slug, readFileSync(`recipes/${slug}.cook`, 'utf8'))
}

describe('construitListe', () => {
  it('range chaque ingrédient dans son rayon', () => {
    const articles = construitListe([{ recette: charge('poulet-roti-paprika-citron') }])
    const parNom = new Map(articles.map((a) => [a.nom, a]))
    expect(parNom.get('cuisses de poulet')?.rayon.toLowerCase()).toBe('boucherie')
    expect(parNom.get('citron')?.rayon.toLowerCase()).toBe('fruits et légumes')
    expect(parNom.get('paprika fumé')?.rayon.toLowerCase()).toBe('épices et condiments')
  })

  it('additionne un ingrédient réclamé par plusieurs recettes', () => {
    const seule = construitListe([{ recette: charge('poulet-roti-paprika-citron') }])
    const deux = construitListe([
      { recette: charge('poulet-roti-paprika-citron') },
      { recette: charge('sardines-poelees-ail') },
    ])
    const citronSeul = seule.find((a) => a.nom === 'citron')!
    const citronDeux = deux.find((a) => a.nom === 'citron')!
    expect(citronDeux.quantites[0].nombre).toBeGreaterThan(citronSeul.quantites[0].nombre)
    expect(citronDeux.recettes).toHaveLength(2)
  })

  it('met de côté ce qui sort du robinet', () => {
    const articles = construitListe([{ recette: charge('riz-complet-batch') }])
    expect(articles.some((a) => a.nom === 'eau')).toBe(false)
    expect(articles.some((a) => a.nom === 'riz complet')).toBe(true)
  })

  it('suit le changement de portions', () => {
    const base = construitListe([{ recette: charge('riz-complet-batch') }])
    const double = construitListe([{ recette: charge('riz-complet-batch'), portions: 12 }])
    const riz = (l: typeof base) => l.find((a) => a.nom === 'riz complet')!.quantites[0].nombre
    expect(riz(double)).toBeCloseTo(riz(base) * 2, 5)
  })

  it('regroupe par commerce pour ne faire qu’un passage par magasin', () => {
    const articles = construitListe([
      { recette: charge('poulet-roti-paprika-citron') },
      { recette: charge('sardines-poelees-ail') },
    ])
    const groupes = parCommerce(articles)
    expect([...groupes.keys()]).toEqual(
      expect.arrayContaining(['boucherie', 'poissonnerie', 'primeur']),
    )
  })

  it('ne laisse pas le même aliment apparaître au singulier et au pluriel', () => {
    // « œuf » et « œufs » dans deux recettes donneraient deux lignes de courses
    // pour la même boîte. Les recettes doivent utiliser l’alias Cooklang
    // (« @œufs|œuf{1} ») pour n’avoir qu’un seul nom canonique.
    const tous = construitListe(
      readdirSync('recipes')
        .filter((f) => f.endsWith('.cook'))
        .map((f) => ({ recette: charge(f.replace(/\.cook$/, '')) })),
    )
    const noms = tous.map((a) => a.nom.toLowerCase())
    for (const nom of noms) {
      expect(noms.includes(`${nom}s`), `« ${nom} » et « ${nom}s » sont deux articles`).toBe(false)
    }
  })

  it('garde côte à côte des unités qu’on ne peut pas additionner', () => {
    const quantites = quantitesDe({
      name: 'citron',
      quantityParts: [
        { value: { type: 'fixed', value: { type: 'decimal', value: 2 } }, scalable: true },
        { value: { type: 'fixed', value: { type: 'decimal', value: 100 } }, unit: 'ml', scalable: true },
      ],
    })
    expect(quantites).toHaveLength(2)
    expect(quantites.map((q) => q.unite).sort()).toEqual(['ml', 'piece'])
  })
})

describe('parRayon — le mode « un seul magasin »', () => {
  const semaine = () =>
    construitListe(
      readdirSync('recipes')
        .filter((f) => f.endsWith('.cook'))
        .map((f) => ({ recette: charge(f.replace(/\.cook$/, '')) })),
    )

  it('rend les rayons dans l’ordre de traversée du magasin', () => {
    const rayons = [...parRayon(semaine()).keys()].map((r) => r.toLowerCase())
    const attendus = ORDRE_RAYONS.filter((r) => rayons.includes(r))
    expect(rayons.slice(0, attendus.length)).toEqual(attendus)
  })

  it('commence par le frais et finit par le sec', () => {
    const rayons = [...parRayon(semaine()).keys()].map((r) => r.toLowerCase())
    expect(rayons.indexOf('fruits et légumes')).toBeLessThan(rayons.indexOf('épicerie sèche'))
  })

  it('ne perd aucun article, même d’un rayon non listé', () => {
    const articles = semaine()
    const regroupes = [...parRayon(articles).values()].flat()
    expect(regroupes).toHaveLength(articles.length)
  })

  it('n’invente pas de rayon vide', () => {
    for (const items of parRayon(semaine()).values()) {
      expect(items.length).toBeGreaterThan(0)
    }
  })
})

describe('contrôle halal sur l’article', () => {
  it('marque la viande fraîche, et elle seule', () => {
    const articles = construitListe([
      { recette: charge('poulet-roti-paprika-citron') },
      { recette: charge('riz-complet-batch') },
    ])
    const marques = articles.filter((a) => a.controleHalal).map((a) => a.nom)
    expect(marques).toEqual(['cuisses de poulet'])
  })

  it('reconnaît les viandes quel que soit le libellé', () => {
    expect(estViandeAControler('cuisses de poulet')).toBe(true)
    expect(estViandeAControler('bœuf haché 5%')).toBe(true)
    expect(estViandeAControler('escalope de dinde')).toBe(true)
  })

  it('ne marque ni le poisson ni les œufs, qui ne posent pas la question', () => {
    expect(estViandeAControler('sardines vidées')).toBe(false)
    expect(estViandeAControler('œufs')).toBe(false)
    expect(estViandeAControler('lentilles corail')).toBe(false)
  })
})
