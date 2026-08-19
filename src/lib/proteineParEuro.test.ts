import { describe, expect, it } from 'vitest'
import { classeParProteine, type Candidat } from './proteineParEuro'
import { source, type Provenance } from './provenance'

const TICKET: Provenance = { src: 'ticket', ticketId: 't1', date: '2026-08-10' }
const OFF: Provenance = { src: 'off', ean: '000', recupere: '2026-08-10' }
const VIEUX: Provenance = { src: 'saisie', date: '2025-01-01', lieu: 'Lidl' }

function c(cle: string, prixKg: number | null, prot: number | null, prov = TICKET): Candidat {
  return {
    cle,
    libelle: cle,
    magasin: null,
    prixParKg: prixKg === null ? { valeur: null, provenance: { src: 'inconnu' } } : source(prixKg, prov),
    proteines100g: prot === null ? { valeur: null, provenance: { src: 'inconnu' } } : source(prot, OFF),
  }
}

describe('classeParProteine', () => {
  it('classe du moins cher au plus cher par 100 g de protéines', () => {
    // 2 €/kg pour 9 g/100 g -> 2,22 € ; 10 €/kg pour 25 g/100 g -> 4 €
    const { lignes } = classeParProteine([c('poulet', 10, 25), c('lentilles', 2, 9)])
    expect(lignes.map((l) => l.cle)).toEqual(['lentilles', 'poulet'])
    expect(lignes[0].euroPar100gProteine.valeur).toBeCloseTo(2.22, 2)
    expect(lignes[1].euroPar100gProteine.valeur).toBeCloseTo(4, 2)
  })

  it('hérite de la provenance du prix, car c’est elle qui vieillit', () => {
    const { lignes } = classeParProteine([c('oeufs', 4, 13)])
    expect(lignes[0].euroPar100gProteine.provenance).toEqual(TICKET)
  })

  it('écarte sans inventer ce qui n’a pas de prix relevé', () => {
    const { lignes, incomplets } = classeParProteine([c('thon', null, 26)])
    expect(lignes).toHaveLength(0)
    expect(incomplets[0].manque).toBe('aucun prix relevé')
  })

  it('écarte ce dont la teneur en protéines est inconnue ou nulle', () => {
    const { incomplets } = classeParProteine([c('huile', 3, 0), c('mystere', 3, null)])
    expect(incomplets).toHaveLength(2)
    expect(incomplets.every((i) => i.manque.includes('protéines'))).toBe(true)
  })

  it('signale un relevé trop ancien plutôt que de le taire', () => {
    const { lignes } = classeParProteine([c('riz', 3, 7, VIEUX)], new Date('2026-08-19'))
    expect(lignes[0].perime).toBe(true)
  })
})
