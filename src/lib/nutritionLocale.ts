/**
 * Teneur en protéines des aliments bruts, depuis la table CIQUAL de l'ANSES.
 *
 * Open Food Facts couvre les produits emballés, identifiés par leur
 * code-barres. Une cuisse de poulet à la découpe ou un kilo de carottes du
 * marché n'en ont pas : c'est CIQUAL qui les documente.
 *
 * Ces valeurs ont été transcrites et non téléchargées : chacune porte un
 * drapeau `verifie` a faux, que l'interface affiche sous la forme
 * « CIQUAL · à vérifier ». Mieux vaut un chiffre qui annonce son incertitude
 * qu'un chiffre qui se fait passer pour une mesure.
 */

import table from '../../data/proteines-ciqual.json'
import { source, type Sourced } from './provenance'
import { normaliseNom } from './texte'

export interface AlimentCiqual {
  cle: string
  libelle: string
  proteines100g: number
  /** Faux tant que la valeur n'a pas été recoupée avec la table officielle. */
  verifie: boolean
}

const PAR_CLE = new Map<string, AlimentCiqual>(
  table.aliments.map((a) => [normaliseNom(a.cle), a as AlimentCiqual]),
)

export function proteinesDe(nomIngredient: string): Sourced<number> {
  const aliment = PAR_CLE.get(normaliseNom(nomIngredient))
  if (!aliment) return { valeur: null, provenance: { src: 'inconnu' } }
  return source(aliment.proteines100g, {
    src: 'ciqual',
    aliment: aliment.libelle,
    verifie: aliment.verifie,
  })
}

export function libelleCiqual(nomIngredient: string): string | null {
  return PAR_CLE.get(normaliseNom(nomIngredient))?.libelle ?? null
}

export const AVERTISSEMENT_CIQUAL = table._methode

