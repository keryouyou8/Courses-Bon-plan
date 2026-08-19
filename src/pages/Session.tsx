/**
 * La session de batch cooking, minutée.
 *
 * Ce n'est pas une liste de recettes mais un ordonnancement : les cuissons
 * tournent en parallele, les gestes se glissent dans les fenêtres passives.
 * L'écran affiche le temps de présence réel et, quand ça déborde, ce qui a été
 * retiré et pourquoi.
 */

import { useState } from 'react'
import { AlertTriangle, Check, Flame, Hand, Timer } from 'lucide-react'
import { Avertissement, Carte, Page } from '../components/Page'
import { useSemaine } from '../etat/SemaineContexte'
import type { TachePlanifiee } from '../lib/ordonnanceur'

export default function Session() {
  const { planning, materiel, retenues } = useSemaine()
  const [faites, setFaites] = useState<Set<string>>(new Set())

  function bascule(id: string) {
    setFaites((actuelles) => {
      const suivantes = new Set(actuelles)
      if (suivantes.has(id)) suivantes.delete(id)
      else suivantes.add(id)
      navigator.vibrate?.(10)
      return suivantes
    })
  }

  const repos = planning.dureeTotaleMin - planning.tempsActifMin

  return (
    <Page
      titre="Session"
      sousTitre={`${retenues.length} recettes · ${planning.taches.length} étapes`}
    >
      <Carte className="mb-4">
        <div className="grid grid-cols-3 gap-3 text-center">
          <Mesure libelle="Présence" valeur={`${planning.dureeTotaleMin} min`} />
          <Mesure libelle="Mains occupées" valeur={`${planning.tempsActifMin} min`} />
          <Mesure libelle="Temps mort" valeur={`${repos} min`} />
        </div>
        {repos === 0 && planning.taches.length > 0 && (
          <p className="mt-3 text-xs text-texte-doux">
            Aucun temps mort : chaque geste tombe pendant une cuisson. C’est efficace, mais
            enchaîné — prévois de quoi boire.
          </p>
        )}
      </Carte>

      {materiel.aConfirmer && (
        <div className="mb-4">
          <Avertissement>
            Planning calculé pour {materiel.fourNiveaux} niveau
            {materiel.fourNiveaux > 1 ? 'x' : ''} de four et {materiel.feux} feux — valeurs par
            défaut, à confirmer avec ta cuisine réelle (<code>data/materiel.json</code>).
          </Avertissement>
        </div>
      )}

      {planning.ecartees.length > 0 && (
        <Carte className="mb-4 border-attention/40">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-medium text-attention">
            <AlertTriangle size={16} aria-hidden /> Retiré du planning
          </h2>
          <ul className="space-y-1.5 text-sm text-texte-doux">
            {planning.ecartees.map((e) => (
              <li key={e.recette}>
                <span className="text-texte">{e.titreRecette}</span> — {e.raison}
              </li>
            ))}
          </ul>
        </Carte>
      )}

      <ol className="space-y-2">
        {planning.taches.map((tache) => (
          <li key={tache.id}>
            <Etape tache={tache} faite={faites.has(tache.id)} onBascule={() => bascule(tache.id)} />
          </li>
        ))}
      </ol>

      {planning.taches.length === 0 && (
        <Carte className="text-center text-sm text-texte-doux">
          Aucune recette retenue. Choisis-en dans l’onglet Recettes.
        </Carte>
      )}
    </Page>
  )
}

function Mesure({ libelle, valeur }: { libelle: string; valeur: string }) {
  return (
    <div>
      <p className="text-[0.7rem] uppercase tracking-wide text-texte-faible">{libelle}</p>
      <p className="mt-0.5 text-lg font-semibold tabular-nums">{valeur}</p>
    </div>
  )
}

function Etape({
  tache,
  faite,
  onBascule,
}: {
  tache: TachePlanifiee
  faite: boolean
  onBascule: () => void
}) {
  const Icone = tache.passive ? Timer : Hand
  return (
    <button
      type="button"
      onClick={onBascule}
      className={`flex w-full items-start gap-3 rounded-[--radius-carte] border px-3 py-3 text-left ${
        faite
          ? 'border-bord/50 bg-fond-carte/40 opacity-60'
          : tache.passive
            ? 'border-info/30 bg-info/5'
            : 'border-bord bg-fond-carte'
      }`}
    >
      <span className="w-14 shrink-0 pt-0.5 text-xs tabular-nums text-texte-faible">
        {hhmm(tache.debutMin)}
        <br />
        <span className="text-[0.65rem]">{tache.dureeMin} min</span>
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[0.7rem] uppercase tracking-wide text-texte-faible">
          <Icone size={12} aria-hidden />
          {tache.passive ? 'mains libres' : 'à faire'}
          {tache.ressource === 'four' && (
            <span className="text-attention">
              · four {tache.temperature !== null ? `${tache.temperature} °C` : ''}
            </span>
          )}
          {tache.ressource === 'feu' && (
            <span className="inline-flex items-center gap-0.5 text-attention">
              <Flame size={11} aria-hidden /> feu
            </span>
          )}
        </span>
        <span className={`mt-1 block text-sm ${faite ? 'line-through' : ''}`}>{tache.libelle}</span>
        <span className="mt-1 block text-xs text-texte-faible">{tache.titreRecette}</span>
      </span>

      <span
        className={`mt-1 flex size-6 shrink-0 items-center justify-center rounded-full border ${
          faite ? 'border-accent bg-accent text-fond' : 'border-bord'
        }`}
        aria-hidden
      >
        {faite && <Check size={14} strokeWidth={3} />}
      </span>
    </button>
  )
}

function hhmm(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
