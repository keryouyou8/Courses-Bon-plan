/**
 * Les recettes retenues pour la semaine.
 *
 * Cocher une recette met à jour le planning **et** la liste de courses : il n'y
 * a qu'une décision à prendre, tout le reste en découle.
 */

import { useState } from 'react'
import { Check, ChevronDown, Snowflake } from 'lucide-react'
import { Carte, Page } from '../components/Page'
import { useSemaine } from '../etat/SemaineContexte'
import type { Recette } from '../lib/recettes'

export default function Recettes() {
  const { recettes, retenues, bascule } = useSemaine()

  return (
    <Page
      titre="Recettes"
      sousTitre={`${retenues.length} sur ${recettes.length} retenues cette semaine`}
    >
      <ul className="space-y-2">
        {recettes.map((recette) => (
          <li key={recette.slug}>
            <FicheRecette
              recette={recette}
              retenue={retenues.includes(recette.slug)}
              onBascule={() => bascule(recette.slug)}
            />
          </li>
        ))}
      </ul>
    </Page>
  )
}

function FicheRecette({
  recette,
  retenue,
  onBascule,
}: {
  recette: Recette
  retenue: boolean
  onBascule: () => void
}) {
  const [ouverte, setOuverte] = useState(false)
  const congelable = /^(oui|o)/i.test(recette.extras.congelation ?? '')

  return (
    <Carte className={retenue ? 'border-accent/40' : ''}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={onBascule}
          aria-pressed={retenue}
          className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border ${
            retenue ? 'border-accent bg-accent text-fond' : 'border-bord'
          }`}
        >
          {retenue && <Check size={16} strokeWidth={3} aria-hidden />}
          <span className="sr-only">
            {retenue ? 'Retirer de la semaine' : 'Ajouter à la semaine'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setOuverte((o) => !o)}
          className="min-w-0 flex-1 text-left"
        >
          <span className="flex items-center justify-between gap-2">
            <span className="font-medium">{recette.titre}</span>
            <ChevronDown
              size={16}
              className={`shrink-0 text-texte-faible transition-transform ${ouverte ? 'rotate-180' : ''}`}
              aria-hidden
            />
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-texte-faible">
            <span>{recette.portions} portions</span>
            {congelable && (
              <span className="inline-flex items-center gap-1 text-info">
                <Snowflake size={11} aria-hidden /> congelable
              </span>
            )}
            {recette.tags.slice(0, 2).map((t) => (
              <span key={t} className="rounded-full bg-fond-carte-haut px-2 py-0.5">
                {t}
              </span>
            ))}
          </span>
        </button>
      </div>

      {ouverte && (
        <div className="mt-3 space-y-3 border-t border-bord pt-3 text-sm">
          {recette.extras.pourquoi && (
            <p className="text-texte-doux">
              <span className="text-texte-faible">Pourquoi elle est la — </span>
              {recette.extras.pourquoi}
            </p>
          )}
          <dl className="space-y-1 text-xs">
            <Ligne cle="Conservation" valeur={recette.extras.conservation} />
            <Ligne cle="Congélation" valeur={recette.extras.congelation} />
            <Ligne cle="Où l’acheter" valeur={recette.extras.courses} />
          </dl>
          <div>
            <p className="mb-1 text-xs uppercase tracking-wide text-texte-faible">Ingrédients</p>
            <ul className="flex flex-wrap gap-1.5">
              {recette.recipe.ingredients.map((ing) => (
                <li
                  key={ing.name}
                  className="rounded-full border border-bord px-2 py-0.5 text-xs text-texte-doux"
                >
                  {ing.name}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </Carte>
  )
}

function Ligne({ cle, valeur }: { cle: string; valeur?: string }) {
  if (!valeur) return null
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 text-texte-faible">{cle}</dt>
      <dd className="text-texte-doux">{valeur}</dd>
    </div>
  )
}
