/**
 * Le classement qui décide des courses : combien coûtent 100 g de protéines.
 *
 * « Budget serré » et « protéiné » ne se tranchent pas au prix du paquet ni au
 * prix du kilo, mais au prix de ce qu'on cherche réellement. Un filet de poulet
 * a 11 €/kg et des lentilles à 2 €/kg ne se comparent qu'une fois ramenés a la
 * meme unité utile.
 *
 * Un kilo de produit contient `protéines pour 100 g × 10` grammes de protéines,
 * donc :
 *
 *     € / 100 g de protéines = prix au kilo × 10 / protéines pour 100 g
 *
 * Exemple : des lentilles à 2 €/kg dosant 9 g/100 g reviennent a 2,22 € les
 * 100 g de protéines ; du poulet à 10 €/kg dosant 25 g/100 g, à 4,00 €.
 *
 * Aucun candidat n'entre dans le classement sans un prix **relevé** et une
 * teneur en protéines **sourcée**. Ceux à qui il manque une des deux valeurs
 * sont listés a part, comme travail restant — pas comblés par une estimation.
 */

import {
  estRenseigne,
  estPerime,
  type Provenance,
  type Sourced,
  source,
} from './provenance'

export interface Candidat {
  cle: string
  libelle: string
  /** Prix ramené au kilo (ou au litre), tel que relevé. */
  prixParKg: Sourced<number>
  /** Grammes de protéines pour 100 g de produit. */
  proteines100g: Sourced<number>
  magasin: string | null
}

export interface LigneClassement extends Candidat {
  /** Le résultat du calcul, avec la provenance du prix : c'est elle qui vieillit. */
  euroPar100gProteine: Sourced<number>
  perime: boolean
}

export interface Classement {
  lignes: LigneClassement[]
  /** Candidats inexploitables, avec ce qui leur manque. */
  incomplets: { candidat: Candidat; manque: string }[]
}

export function classeParProteine(candidats: Candidat[], maintenant = new Date()): Classement {
  const lignes: LigneClassement[] = []
  const incomplets: { candidat: Candidat; manque: string }[] = []

  for (const c of candidats) {
    const manque = ceQuiManque(c)
    if (manque) {
      incomplets.push({ candidat: c, manque })
      continue
    }
    const prix = c.prixParKg.valeur as number
    const prot = c.proteines100g.valeur as number
    lignes.push({
      ...c,
      euroPar100gProteine: source(arrondi((prix * 10) / prot, 2), c.prixParKg.provenance),
      perime: estPerime(c.prixParKg.provenance, maintenant),
    })
  }

  lignes.sort(
    (a, b) => (a.euroPar100gProteine.valeur ?? 0) - (b.euroPar100gProteine.valeur ?? 0),
  )
  return { lignes, incomplets }
}

function ceQuiManque(c: Candidat): string | null {
  const sansPrix = !estRenseigne(c.prixParKg)
  const sansProt = !estRenseigne(c.proteines100g) || (c.proteines100g.valeur ?? 0) <= 0
  if (sansPrix && sansProt) return 'ni prix relevé ni teneur en protéines'
  if (sansPrix) return 'aucun prix relevé'
  if (sansProt) return 'teneur en protéines inconnue'
  return null
}

/** Construit un candidat à partir d'un prix au kilo et d'une fiche nutritionnelle. */
export function candidat(
  cle: string,
  libelle: string,
  prixParKg: number | null,
  provenancePrix: Provenance,
  proteines100g: number | null,
  provenanceProteines: Provenance,
  magasin: string | null = null,
): Candidat {
  return {
    cle,
    libelle,
    magasin,
    prixParKg: prixParKg === null ? { valeur: null, provenance: { src: 'inconnu' } } : source(prixParKg, provenancePrix),
    proteines100g:
      proteines100g === null
        ? { valeur: null, provenance: { src: 'inconnu' } }
        : source(proteines100g, provenanceProteines),
  }
}

function arrondi(n: number, decimales: number): number {
  const f = 10 ** decimales
  return Math.round(n * f) / f
}
