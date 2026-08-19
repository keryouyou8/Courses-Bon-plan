/**
 * La liste de courses, préparée à l'avance et cochable en une touche.
 *
 * Le geste de référence est celui de Bring! : une cible pleine largeur, un
 * appui, l'article part dans « déja pris ». Pas de menu, pas de confirmation,
 * pas de sous-écran — en magasin on a une main libre et trois secondes.
 */

import { useEffect, useMemo, useState } from 'react'
import { RotateCcw, Undo2 } from 'lucide-react'
import { Avertissement, Carte, LienJournal, Page } from '../components/Page'
import { Chiffre, enEuros } from '../components/Chiffre'
import { useSemaine } from '../etat/SemaineContexte'
import { source, type Sourced } from '../lib/provenance'
import {
  basculeArticle,
  tousLesPrix,
  type ArticleListe,
  type PrixReleve,
} from '../lib/stockageLocal'

const LIBELLES_COMMERCE: Record<string, string> = {
  primeur: 'Primeur ou marché',
  boucherie: 'Boucherie',
  poissonnerie: 'Poissonnerie',
  supermarche: 'Supermarché',
  autre: 'Divers',
}

export default function Courses() {
  const { liste, articles, rafraichitListe, majArticle, pret, semaine } = useSemaine()
  const [prix, setPrix] = useState<PrixReleve[]>([])
  const [dernierCoche, setDernierCoche] = useState<ArticleListe | null>(null)

  useEffect(() => {
    void tousLesPrix().then(setPrix)
  }, [])

  // La liste se prépare toute seule dès que le menu de la semaine change.
  useEffect(() => {
    if (!pret) return
    const memesArticles =
      liste.length === articles.length && articles.every((a) => liste.some((l) => l.id === a.id))
    if (!memesArticles) void rafraichitListe()
  }, [pret, liste, articles, rafraichitListe])

  const aPrendre = liste.filter((a) => !a.coche)
  const pris = liste.filter((a) => a.coche)
  const total = useMemo(() => totalConnu(pris, prix), [pris, prix])
  const sansPrix = pris.filter((a) => !dernierPrixDe(a.nom, prix)).length

  async function coche(article: ArticleListe, valeur: boolean) {
    const maj = await basculeArticle(article.id, valeur)
    if (!maj) return
    majArticle(maj)
    setDernierCoche(valeur ? maj : null)
    navigator.vibrate?.(valeur ? 12 : [8, 40, 8])
  }

  return (
    <Page
      titre="Courses"
      sousTitre={`Semaine du ${formateDate(semaine)} · ${aPrendre.length} article${aPrendre.length > 1 ? 's' : ''} à prendre`}
      action={<LienJournal />}
    >
      <Carte className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-texte-faible">Dans le caddie</p>
          <Chiffre valeur={total} formate={enEuros} taille="grande" invite="aucun prix relevé" />
        </div>
        <button
          type="button"
          onClick={() => void rafraichitListe()}
          className="flex items-center gap-1.5 rounded-full border border-bord px-3 py-2 text-xs text-texte-doux"
        >
          <RotateCcw size={14} aria-hidden /> Régénérer
        </button>
      </Carte>

      {sansPrix > 0 && (
        <div className="mb-4">
          <Avertissement>
            {sansPrix} article{sansPrix > 1 ? 's' : ''} du caddie n’{sansPrix > 1 ? 'ont' : 'a'} pas
            de prix relevé : le total ci-dessus est partiel, pas estimé.
          </Avertissement>
        </div>
      )}

      {dernierCoche && (
        <button
          type="button"
          onClick={() => void coche(dernierCoche, false)}
          className="mb-4 flex w-full items-center justify-center gap-2 rounded-[--radius-carte] border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent"
        >
          <Undo2 size={16} aria-hidden /> Annuler « {dernierCoche.nom} »
        </button>
      )}

      {Object.entries(groupe(aPrendre)).map(([commerce, items]) => (
        <section key={commerce} className="mb-5">
          <h2 className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-texte-faible">
            {LIBELLES_COMMERCE[commerce] ?? commerce} · {items.length}
          </h2>
          <ul className="overflow-hidden rounded-[--radius-carte] border border-bord">
            {items.map((article) => (
              <li key={article.id} className="border-b border-bord last:border-b-0">
                <button
                  type="button"
                  onClick={() => void coche(article, true)}
                  className="flex cible-tactile w-full items-center justify-between gap-3 bg-fond-carte px-4 text-left active:bg-fond-carte-haut"
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{article.nom}</span>
                    <span className="text-xs text-texte-faible">{article.rayon}</span>
                  </span>
                  <span className="shrink-0 text-sm text-texte-doux tabular-nums">
                    {article.quantiteTexte}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {aPrendre.length === 0 && liste.length > 0 && (
        <Carte className="mb-5 text-center text-sm text-texte-doux">
          Tout est dans le caddie.
        </Carte>
      )}

      {pris.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-texte-faible">
            Déjà pris · {pris.length}
          </h2>
          <ul className="overflow-hidden rounded-[--radius-carte] border border-bord/60">
            {pris.map((article) => (
              <li key={article.id} className="border-b border-bord/60 last:border-b-0">
                <button
                  type="button"
                  onClick={() => void coche(article, false)}
                  className="flex cible-tactile w-full items-center justify-between gap-3 bg-fond-carte/50 px-4 text-left"
                >
                  <span className="text-texte-faible line-through">{article.nom}</span>
                  <PrixArticle nom={article.nom} prix={prix} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  )
}

function PrixArticle({ nom, prix }: { nom: string; prix: PrixReleve[] }) {
  const releve = dernierPrixDe(nom, prix)
  if (!releve) return <span className="text-xs text-texte-faible italic">prix à relever</span>
  return (
    <Chiffre
      valeur={source(releve.montantCents / 100, provenanceDe(releve))}
      formate={enEuros}
      masqueSource
    />
  )
}

function dernierPrixDe(nom: string, prix: PrixReleve[]): PrixReleve | null {
  const candidats = prix
    .filter((p) => p.libelle.toLowerCase() === nom.toLowerCase())
    .sort((a, b) => b.releveLe.localeCompare(a.releveLe))
  return candidats[0] ?? null
}

function totalConnu(articles: ArticleListe[], prix: PrixReleve[]): Sourced<number> {
  const releves = articles
    .map((a) => dernierPrixDe(a.nom, prix))
    .filter((p): p is PrixReleve => p !== null)
  if (releves.length === 0) return { valeur: null, provenance: { src: 'inconnu' } }
  const somme = releves.reduce((s, p) => s + p.montantCents, 0) / 100
  // Le total hérite du relevé le plus ancien : c'est lui qui limite la confiance.
  const plusAncien = releves.reduce((v, p) => (p.releveLe < v.releveLe ? p : v))
  return source(somme, provenanceDe(plusAncien))
}

function provenanceDe(p: PrixReleve) {
  return p.provenance === 'open-prices'
    ? ({ src: 'open-prices', magasinOsmId: p.magasinOsmId ?? 0, date: p.releveLe } as const)
    : p.provenance === 'ticket'
      ? ({ src: 'ticket', ticketId: p.ticketId ?? '', date: p.releveLe } as const)
      : ({ src: 'saisie', date: p.releveLe, lieu: p.magasinNom ?? 'inconnu' } as const)
}

function groupe(articles: ArticleListe[]): Record<string, ArticleListe[]> {
  const groupes: Record<string, ArticleListe[]> = {}
  for (const a of articles) (groupes[a.commerce] ??= []).push(a)
  return groupes
}

function formateDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
}
