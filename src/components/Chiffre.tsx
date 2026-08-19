/**
 * Le seul composant autorisé à afficher une valeur chiffrée.
 *
 * Il rend la valeur **et** sa source. Quand la valeur manque, il affiche
 * « à renseigner » plutôt qu'une estimation : c'est la regle du projet, et
 * un test la fait respecter dans tout `src/`.
 */

import { estPerime, libelleSource, type Sourced } from '../lib/provenance'

interface Props<T> {
  valeur: Sourced<T>
  /** Mise en forme de la valeur quand elle existe. */
  formate: (v: T) => string
  /** Ce qu'on invite à faire quand la valeur manque. */
  invite?: string
  taille?: 'normale' | 'grande'
  masqueSource?: boolean
}

export function Chiffre<T>({
  valeur,
  formate,
  invite = 'à renseigner',
  taille = 'normale',
  masqueSource = false,
}: Props<T>) {
  const perime = estPerime(valeur.provenance)

  if (valeur.valeur === null) {
    return (
      <span className="inline-flex items-center gap-1.5 text-texte-faible italic">
        <span aria-hidden>—</span>
        <span className="text-xs not-italic">{invite}</span>
      </span>
    )
  }

  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
      <span
        className={
          taille === 'grande'
            ? 'text-2xl font-semibold tabular-nums'
            : 'font-medium tabular-nums'
        }
      >
        {formate(valeur.valeur)}
      </span>
      {!masqueSource && (
        <span
          className={`text-[0.7rem] leading-tight ${perime ? 'text-attention' : 'text-texte-faible'}`}
          title={perime ? 'Relevé ancien, a reverifier' : undefined}
        >
          {libelleSource(valeur.provenance)}
          {perime && ' · ancien'}
        </span>
      )}
    </span>
  )
}

export const enEuros = (v: number) =>
  v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

export const enGrammes = (v: number) => `${v.toLocaleString('fr-FR')} g`
