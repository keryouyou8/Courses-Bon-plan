import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

interface Props {
  titre: string
  sousTitre?: ReactNode
  action?: ReactNode
  children: ReactNode
}

export function Page({ titre, sousTitre, action, children }: Props) {
  return (
    <div className="mx-auto max-w-lg px-4 zone-sure-haut">
      <header className="flex items-start justify-between gap-3 pt-3 pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">{titre}</h1>
          {sousTitre && <p className="mt-0.5 text-sm text-texte-doux">{sousTitre}</p>}
        </div>
        {action}
      </header>
      {children}
    </div>
  )
}

export function Carte({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`rounded-[--radius-carte] border border-bord bg-fond-carte p-4 ${className}`}
    >
      {children}
    </section>
  )
}

export function Avertissement({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-[--radius-carte] border border-attention/40 bg-attention/10 px-3 py-2 text-sm text-attention">
      {children}
    </p>
  )
}

export function LienJournal() {
  return (
    <Link to="/journal" className="text-xs text-texte-faible underline underline-offset-2">
      Journal
    </Link>
  )
}
