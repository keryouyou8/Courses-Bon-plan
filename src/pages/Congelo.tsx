/**
 * Ce qui reste à manger.
 *
 * Une session de batch cooking ne sert à rien si on oublie ce qu'elle a
 * produit. Chaque portion consommée se décompte en un appui.
 */

import { useCallback, useEffect, useState } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { Carte, Page } from '../components/Page'
import { useSemaine } from '../etat/SemaineContexte'
import {
  enregistrePortion,
  stock,
  supprimePortion,
  type PortionStock,
} from '../lib/stockageLocal'

export default function Congelo() {
  const { recettes, retenues } = useSemaine()
  const [portions, setPortions] = useState<PortionStock[]>([])

  const recharge = useCallback(async () => setPortions(await stock()), [])
  useEffect(() => void recharge(), [recharge])

  async function ajuste(portion: PortionStock, delta: number) {
    const suivant = Math.max(0, portion.portions + delta)
    navigator.vibrate?.(10)
    if (suivant === 0) {
      await supprimePortion(portion.id)
    } else {
      await enregistrePortion({ ...portion, portions: suivant, synchronise: false })
    }
    await recharge()
  }

  async function remplitDepuisSession() {
    const aujourdhui = new Date().toISOString().slice(0, 10)
    for (const recette of recettes.filter((r) => retenues.includes(r.slug))) {
      await enregistrePortion({
        id: `${recette.slug}-${aujourdhui}`,
        recetteSlug: recette.slug,
        titre: recette.titre,
        portions: recette.portions,
        cuisineLe: aujourdhui,
        aConsommerAvant: null,
        congele: /^(oui|o)/i.test(recette.extras.congelation ?? ''),
        synchronise: false,
      })
    }
    await recharge()
  }

  const total = portions.reduce((s, p) => s + p.portions, 0)

  return (
    <Page titre="Congélo" sousTitre={`${total} portion${total > 1 ? 's' : ''} en réserve`}>
      <button
        type="button"
        onClick={() => void remplitDepuisSession()}
        className="mb-4 w-full rounded-[--radius-carte] border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent"
      >
        J’ai cuisiné la session — remplir le stock
      </button>

      {portions.length === 0 && (
        <Carte className="text-center text-sm text-texte-doux">
          Rien en réserve. Après la session, remplis le stock ci-dessus.
        </Carte>
      )}

      <ul className="space-y-2">
        {portions.map((portion) => (
          <li key={portion.id}>
            <Carte className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{portion.titre}</p>
                <p className="text-xs text-texte-faible">
                  cuisiné le {formate(portion.cuisineLe)}
                  {portion.congele && ' · congelé'}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <BoutonRond
                  onClick={() => void ajuste(portion, -1)}
                  label={`Retirer une portion de ${portion.titre}`}
                >
                  {portion.portions === 1 ? <Trash2 size={16} /> : <Minus size={18} />}
                </BoutonRond>
                <span className="w-8 text-center text-lg font-semibold tabular-nums">
                  {portion.portions}
                </span>
                <BoutonRond
                  onClick={() => void ajuste(portion, 1)}
                  label={`Ajouter une portion de ${portion.titre}`}
                >
                  <Plus size={18} />
                </BoutonRond>
              </div>
            </Carte>
          </li>
        ))}
      </ul>
    </Page>
  )
}

function BoutonRond({
  onClick,
  label,
  children,
}: {
  onClick: () => void
  label: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex size-11 items-center justify-center rounded-full border border-bord text-texte-doux active:bg-fond-carte-haut"
    >
      {children}
    </button>
  )
}

function formate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
}
