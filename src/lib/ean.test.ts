import { describe, expect, it } from 'vitest'
import { cleValide, extraitEan, extraitUrl } from './ean'

describe('cleValide', () => {
  it('accepte des codes-barres réels', () => {
    // Nutella 400 g et Coca-Cola 1,5 L, deux EAN-13 publiés par Open Food Facts.
    expect(cleValide('3017620422003')).toBe(true)
    expect(cleValide('5449000000996')).toBe(true)
  })

  it('rejette une clé de contrôle fausse', () => {
    expect(cleValide('3017620422004')).toBe(false)
  })

  it('rejette ce qui n’a pas une longueur de code-barres', () => {
    expect(cleValide('123')).toBe(false)
    expect(cleValide('12345678901234567')).toBe(false)
    expect(cleValide('30176204220a3')).toBe(false)
  })
})

describe('extraitEan', () => {
  it('trouve le code dans un texte collé', () => {
    expect(extraitEan('Réf. produit 3017620422003 — 4,89 €')).toBe('3017620422003')
  })

  it('ignore les nombres qui ne sont pas des codes-barres', () => {
    expect(extraitEan('commande 20260819 lot 11112222')).toBeNull()
  })
})

describe('extraitUrl', () => {
  it('récupère le lien d’un partage', () => {
    expect(extraitUrl('Regarde ça https://exemple.fr/produit/42 super')).toBe(
      'https://exemple.fr/produit/42',
    )
  })
})
