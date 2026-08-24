/**
 * La liste de courses : préparée à l'avance, cochable en une touche.
 *
 * Le geste de référence est celui de Bring! : une cible pleine largeur, un
 * appui, l'article part dans « déjà pris ». Pas de menu, pas de confirmation,
 * pas de sous-écran — en magasin on a une main libre et trois secondes.
 *
 * Deux modes de parcours, parce que les deux existent dans la vraie vie :
 * la **tournée** (primeur, boucherie, supermarché) quand on cherche le meilleur
 * de chaque, et **un seul magasin** quand on veut que ce soit fait. Le second
 * range la liste dans l'ordre où l'on traverse les rayons.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Leaf, RotateCcw, Store, Undo2 } from 'lucide-react'
import { Avertissement, Carte, LienJournal, Page } from '../components/Page'
import { Chiffre, enEuros } from '../components/Chiffre'
import { useSemaine } from '../etat/SemaineContexte'
import { coutEstime, couverture } from '../lib/budget'
import {
  NOMS_MOIS,
  estDeSaison,
  prochainMoisDeSaison,
  substitutsDeSaison,
} from '../lib/saisonnalite'
import { ORDRE_RAYONS } from '../lib/courses'
import {
  REGLAGES,
  annuleSubstitution,
  basculeArticle,
  definitReglage,
  reglage,
  substitueArticle,
  tousLesPrix,
  type ArticleListe,
  type PrixReleve,
} from '../lib/stockageLocal'

type Mode = 'tournee' | 'magasin-unique'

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
  const [mode, setMode] = useState<Mode>('tournee')
  const [magasin, setMagasin] = useState('')
  const [dernierCoche, setDernierCoche] = useState<ArticleListe | null>(null)

  useEffect(() => {
    void tousLesPrix().then(setPrix)
    void reglage<Mode>(REGLAGES.modeCourses).then((m) => m && setMode(m))
    void reglage<string>(REGLAGES.magasinCourant).then((m) => m && setMagasin(m))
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

  const total = useMemo(() => coutEstime(pris, prix), [pris, prix])
  const couvertureListe = useMemo(() => couverture(liste, prix), [liste, prix])

  const changeMode = useCallback((suivant: Mode) => {
    setMode(suivant)
    void definitReglage(REGLAGES.modeCourses, suivant)
  }, [])

  async function coche(article: ArticleListe, valeur: boolean) {
    const maj = await basculeArticle(article.id, valeur)
    if (!maj) return
    majArticle(maj)
    setDernierCoche(valeur ? maj : null)
    navigator.vibrate?.(valeur ? 12 : [8, 40, 8])
  }

  async function remplace(article: ArticleListe, nouveauNom: string) {
    const maj = await substitueArticle(article.id, nouveauNom)
    if (maj) majArticle(maj)
    navigator.vibrate?.(12)
  }

  async function revient(article: ArticleListe) {
    const maj = await annuleSubstitution(article.id)
    if (maj) majArticle(maj)
  }

  const groupes = grouper(aPrendre, mode)
  const viandeAControler = aPrendre.filter((a) => a.controleHalal)
  const magasinHalal = /halal|boucherie/i.test(magasin)

  return (
    <Page
      titre="Courses"
      sousTitre={`Semaine du ${formateDate(semaine)} · ${aPrendre.length} article${aPrendre.length > 1 ? 's' : ''} à prendre`}
      action={<LienJournal />}
    >
      <div className="mb-3 flex gap-1 rounded-full border border-bord p-1 text-sm">
        <BoutonMode actif={mode === 'tournee'} onClick={() => changeMode('tournee')}>
          Tournée
        </BoutonMode>
        <BoutonMode
          actif={mode === 'magasin-unique'}
          onClick={() => changeMode('magasin-unique')}
        >
          Un seul magasin
        </BoutonMode>
      </div>

      {mode === 'magasin-unique' && (
        <label className="mb-3 flex items-center gap-2 rounded-[--radius-carte] border border-bord bg-fond-carte px-3">
          <Store size={16} className="shrink-0 text-texte-faible" aria-hidden />
          <input
            value={magasin}
            onChange={(e) => {
              setMagasin(e.target.value)
              void definitReglage(REGLAGES.magasinCourant, e.target.value)
            }}
            placeholder="Quel magasin ? (Super U, Lidl…)"
            className="w-full bg-transparent py-3 text-base outline-none placeholder:text-texte-faible"
          />
        </label>
      )}

      <Carte className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wide text-texte-faible">Dans le caddie</p>
          {couvertureListe.niveau === 'aucun' ? (
            <p className="mt-1 text-sm text-texte-doux">
              Pas encore de total : {couvertureListe.connus} article
              {couvertureListe.connus > 1 ? 's' : ''} sur {couvertureListe.total} ont un prix
              relevé.
            </p>
          ) : (
            <Chiffre valeur={total} formate={enCentimes} taille="grande" invite="rien de coché" />
          )}
        </div>
        <button
          type="button"
          onClick={() => void rafraichitListe()}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-bord px-3 py-2 text-xs text-texte-doux"
        >
          <RotateCcw size={14} aria-hidden /> Régénérer
        </button>
      </Carte>

      {couvertureListe.niveau === 'aucun' && couvertureListe.total > 0 && (
        <div className="mb-4">
          <Avertissement>
            Photographie ton ticket en sortant de caisse : à partir du deuxième passage, le total
            devient exact. Aucun montant n’est estimé d’ici là.
          </Avertissement>
        </div>
      )}

      {couvertureListe.niveau === 'partiel' && (
        <div className="mb-4">
          <Avertissement>
            Total partiel : {couvertureListe.total - couvertureListe.connus} article
            {couvertureListe.total - couvertureListe.connus > 1 ? 's' : ''} sans prix relevé.
          </Avertissement>
        </div>
      )}

      {mode === 'magasin-unique' && viandeAControler.length > 0 && !magasinHalal && (
        <div className="mb-4 rounded-[--radius-carte] border border-alerte/40 bg-alerte/10 px-3 py-3 text-sm text-alerte">
          <p className="flex items-start gap-2 font-medium">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
            {viandeAControler.map((a) => a.nom).join(', ')} : pas halal en supermarché généraliste
          </p>
          <p className="mt-1.5 text-alerte/90">
            Cherche le rayon dédié{magasin && ` du ${magasin}`}, sinon prends le reste ici et passe
            par une boucherie.
          </p>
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

      {[...groupes.entries()].map(([groupe, items]) => (
        <section key={groupe} className="mb-5">
          <h2 className="mb-2 px-1 text-xs font-medium uppercase tracking-wide text-texte-faible">
            {mode === 'tournee' ? (LIBELLES_COMMERCE[groupe] ?? groupe) : groupe} · {items.length}
          </h2>
          <ul className="overflow-hidden rounded-[--radius-carte] border border-bord">
            {items.map((article) => (
              <li key={article.id} className="border-b border-bord last:border-b-0">
                <LigneArticle
                  article={article}
                  mode={mode}
                  magasinHalal={magasinHalal}
                  onCoche={() => void coche(article, true)}
                  onRemplace={(nom) => void remplace(article, nom)}
                  onRevient={() => void revient(article)}
                />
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
                  <span className="shrink-0 text-sm text-texte-faible tabular-nums">
                    {article.quantiteTexte}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Page>
  )
}

function LigneArticle({
  article,
  mode,
  magasinHalal,
  onCoche,
  onRemplace,
  onRevient,
}: {
  article: ArticleListe
  mode: Mode
  magasinHalal: boolean
  onCoche: () => void
  onRemplace: (nom: string) => void
  onRevient: () => void
}) {
  const horsSaison = !estDeSaison(article.nom)
  const substituts = horsSaison ? substitutsDeSaison(article.nom).slice(0, 3) : []
  const retour = horsSaison ? prochainMoisDeSaison(article.nom) : null
  const alerteHalal = mode === 'magasin-unique' && article.controleHalal && !magasinHalal

  return (
    <>
      <button
        type="button"
        onClick={onCoche}
        className="flex cible-tactile w-full items-center justify-between gap-3 bg-fond-carte px-4 text-left active:bg-fond-carte-haut"
      >
        <span className="flex min-w-0 flex-col">
          <span className="flex items-center gap-1.5 font-medium">
            {article.nom}
            {alerteHalal && (
              <AlertTriangle size={13} className="shrink-0 text-alerte" aria-label="à vérifier" />
            )}
          </span>
          {/* Le rayon est déjà en titre de section quand on est dans un seul
              magasin : le répéter sous chaque ligne n'ajoute rien. */}
          {(article.remplaceA || mode === 'tournee') && (
            <span className="text-xs text-texte-faible">
              {article.remplaceA ? `remplace ${article.remplaceA}` : article.rayon}
            </span>
          )}
        </span>
        <span className="shrink-0 text-sm text-texte-doux tabular-nums">
          {article.quantiteTexte}
        </span>
      </button>

      {horsSaison && substituts.length > 0 && (
        <div className="border-t border-bord/50 bg-attention/5 px-4 py-2.5">
          <p className="flex items-start gap-1.5 text-xs text-attention">
            <Leaf size={12} className="mt-0.5 shrink-0" aria-hidden />
            Hors saison{retour ? ` — de retour en ${NOMS_MOIS[retour - 1]}` : ''}. À la place :
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {substituts.map((s) => (
              <button
                key={s.cle}
                type="button"
                onClick={() => onRemplace(s.cle)}
                className="rounded-full border border-attention/40 px-3 py-1.5 text-xs text-attention"
              >
                {s.libelle}
              </button>
            ))}
          </div>
        </div>
      )}

      {article.remplaceA && (
        <div className="border-t border-bord/50 px-4 py-2">
          <button
            type="button"
            onClick={onRevient}
            className="text-xs text-texte-faible underline underline-offset-2"
          >
            Revenir à {article.remplaceA}
          </button>
        </div>
      )}
    </>
  )
}

function BoutonMode({
  actif,
  onClick,
  children,
}: {
  actif: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex-1 rounded-full px-3 py-2 ${actif ? 'bg-accent font-medium text-fond' : 'text-texte-doux'}`}
    >
      {children}
    </button>
  )
}

/** Regroupe par commerce (tournée) ou par rayon, dans l'ordre du magasin. */
function grouper(articles: ArticleListe[], mode: Mode): Map<string, ArticleListe[]> {
  const groupes = new Map<string, ArticleListe[]>()

  if (mode === 'magasin-unique') {
    for (const rayon of ORDRE_RAYONS) {
      const dedans = articles.filter((a) => a.rayon.toLowerCase() === rayon)
      if (dedans.length > 0) groupes.set(majuscule(rayon), dedans)
    }
    for (const article of articles) {
      if (ORDRE_RAYONS.includes(article.rayon.toLowerCase())) continue
      const liste = groupes.get(article.rayon) ?? []
      liste.push(article)
      groupes.set(article.rayon, liste)
    }
    return groupes
  }

  for (const article of articles) {
    const liste = groupes.get(article.commerce) ?? []
    liste.push(article)
    groupes.set(article.commerce, liste)
  }
  return groupes
}

const enCentimes = (v: number) => enEuros(v / 100)

function majuscule(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1)
}

function formateDate(iso: string): string {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
}
