import { describe, expect, it } from 'vitest'
import { analyseTicket } from './ocrTicket'

const TICKET = `
LIDL PARIS CHAMPIONNET
193 BIS RUE CHAMPIONNET

CUISSES DE POULET          5,49
LENTILLES CORAIL 1KG       2,19
2 x OEUFS PLEIN AIR X12    3,98
CITRONS FILET              1,89
SOUS-TOTAL                13,55
TOTAL                     13,55 €
CARTE BANCAIRE            13,55
TVA 5,5%                   0,71
MERCI DE VOTRE VISITE
`

describe('analyseTicket', () => {
  it('reconnaît l’enseigne', () => {
    expect(analyseTicket(TICKET).magasin?.toLowerCase()).toContain('lidl')
  })

  it('extrait les articles et leurs montants en centimes', () => {
    const { lignes } = analyseTicket(TICKET)
    expect(lignes.map((l) => l.montantCents)).toEqual([549, 219, 398, 189])
    expect(lignes[0].libelle.toLowerCase()).toContain('poulet')
  })

  it('retire la quantité collée devant le libellé', () => {
    const { lignes } = analyseTicket(TICKET)
    expect(lignes[2].libelle.toLowerCase()).toMatch(/^oeufs/)
  })

  it('sépare le total des articles', () => {
    const ticket = analyseTicket(TICKET)
    expect(ticket.total).toBe(13.55)
    expect(ticket.lignes.some((l) => /total|carte|tva/i.test(l.libelle))).toBe(false)
  })

  it('ignore une ligne sans montant lisible', () => {
    expect(analyseTicket('PAIN COMPLET\nRIEN ICI').lignes).toHaveLength(0)
  })

  it('accepte le point comme séparateur décimal', () => {
    expect(analyseTicket('RIZ COMPLET 1KG   3.20').lignes[0].montantCents).toBe(320)
  })
})
