/**
 * Bons plans : quand acheter, où acheter, et quoi acheter en priorité.
 *
 * Trois questions distinctes, trois onglets. Le classement protéine/€ est le
 * cœur : c'est lui qui répond à « protéiné et pas cher » sans se payer de mots.
 */

import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { Clock, MapPin, RefreshCw, ScanBarcode, Trophy, WifiOff } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Avertissement, Carte, Page } from '../components/Page'

// MapLibre pèse lourd : il n'arrive qu'une fois des commerces trouvés.
const CarteCommerces = lazy(() => import('../components/CarteCommerces'))
import { Chiffre, enEuros } from '../components/Chiffre'
import { fenetres, type Fenetre } from '../lib/fenetresAchat'
import { AVERTISSEMENT_CIQUAL, proteinesDe } from '../lib/nutritionLocale'
import { chercheCommerces, geocode, type Commerce } from '../lib/overpass'
import { classeParProteine, type Candidat } from '../lib/proteineParEuro'
import { source } from '../lib/provenance'
import {
  definitReglage,
  journalise,
  reglage,
  tousLesPrix,
  type PrixReleve,
} from '../lib/stockageLocal'

const ADRESSE = '35 rue Championnet, 75018 Paris, France'
const CLE_POSITION = 'position-domicile'

type Onglet = 'fenetres' | 'commerces' | 'proteines'

export default function BonsPlans() {
  const [onglet, setOnglet] = useState<Onglet>('fenetres')

  return (
    <Page
      titre="Bons plans"
      sousTitre="Autour du 35 rue Championnet"
      action={
        <Link
          to="/partage"
          className="flex items-center gap-1.5 rounded-full border border-bord px-3 py-2 text-xs text-texte-doux"
        >
          <ScanBarcode size={14} aria-hidden /> Ajouter
        </Link>
      }
    >
      <div className="mb-4 flex gap-1 rounded-full border border-bord p-1 text-sm">
        <Bouton actif={onglet === 'fenetres'} onClick={() => setOnglet('fenetres')}>
          Quand
        </Bouton>
        <Bouton actif={onglet === 'commerces'} onClick={() => setOnglet('commerces')}>
          Où
        </Bouton>
        <Bouton actif={onglet === 'proteines'} onClick={() => setOnglet('proteines')}>
          Protéine/€
        </Bouton>
      </div>

      {onglet === 'fenetres' && <Fenetres />}
      {onglet === 'commerces' && <Commerces />}
      {onglet === 'proteines' && <Proteines />}
    </Page>
  )
}

function Bouton({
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
      className={`flex-1 rounded-full px-3 py-2 ${actif ? 'bg-accent text-fond font-medium' : 'text-texte-doux'}`}
    >
      {children}
    </button>
  )
}

function Fenetres() {
  const [maintenant, setMaintenant] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setMaintenant(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])

  const liste = useMemo(() => fenetres(maintenant), [maintenant])

  return (
    <div className="space-y-2">
      {liste.map((f) => (
        <CarteFenetre key={f.commerce.id} fenetre={f} />
      ))}
      <p className="px-1 pt-2 text-xs text-texte-faible">
        Horaires relevés dans des sources publiques, jamais confirmés sur place. Vérifie-les une
        fois : ils sont marqués « à confirmer » tant que tu ne l’as pas fait.
      </p>
    </div>
  )
}

const COULEURS: Record<Fenetre['statut'], string> = {
  'fin-de-marche': 'border-accent bg-accent/10 text-accent',
  ouvert: 'border-bord bg-fond-carte text-texte-doux',
  'ouvre-plus-tard': 'border-bord bg-fond-carte text-texte-faible',
  ferme: 'border-bord/60 bg-fond-carte/50 text-texte-faible',
}

function CarteFenetre({ fenetre }: { fenetre: Fenetre }) {
  const { commerce, statut, minutesRestantes, prochain } = fenetre
  return (
    <article className={`rounded-[--radius-carte] border p-4 ${COULEURS[statut]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium text-texte">{commerce.nom}</h3>
          <p className="mt-0.5 text-xs">{commerce.emplacement}</p>
        </div>
        <span className="shrink-0 text-xs">
          {statut === 'fin-de-marche' && `fin de marché · ${minutesRestantes} min`}
          {statut === 'ouvert' &&
            (minutesRestantes !== null ? `ouvert · ${minutesRestantes} min` : 'ouvert')}
          {statut === 'ouvre-plus-tard' && `ouvre à ${fenetre.creneau?.ouverture}`}
          {statut === 'ferme' && (prochain ? `fermé · ${prochain.jour}` : 'fermé')}
        </span>
      </div>

      {statut === 'fin-de-marche' && (
        <p className="mt-2 flex items-start gap-1.5 text-xs">
          <Clock size={13} className="mt-0.5 shrink-0" aria-hidden />
          C’est maintenant que les étals bradent pour ne pas remballer.
        </p>
      )}

      <p className="mt-2 text-xs text-texte-faible">{commerce.atouts.join(' · ')}</p>
      {commerce.note && <p className="mt-1 text-xs text-texte-faible">{commerce.note}</p>}
    </article>
  )
}

function Commerces() {
  const [position, setPosition] = useState<{ lat: number; lon: number } | null>(null)
  const [commerces, setCommerces] = useState<Commerce[] | null>(null)
  const [erreur, setErreur] = useState<{ message: string; horsLigne: boolean } | null>(null)
  const [charge, setCharge] = useState(false)

  const cherche = useCallback(async () => {
    setCharge(true)
    setErreur(null)
    try {
      let position = await reglage<{ lat: number; lon: number }>(CLE_POSITION)
      if (!position) {
        const geo = await geocode(ADRESSE)
        if (!geo.ok) {
          setErreur({ message: `adresse non résolue (${geo.erreur})`, horsLigne: geo.horsLigne })
          return
        }
        position = geo.donnees
        await definitReglage(CLE_POSITION, position)
      }
      setPosition(position)
      const res = await chercheCommerces(position.lat, position.lon, 1200)
      if (!res.ok) {
        setErreur({ message: res.erreur, horsLigne: res.horsLigne })
        await journalise('Overpass injoignable', res.erreur)
        return
      }
      setCommerces(res.donnees)
    } finally {
      setCharge(false)
    }
  }, [])

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={() => void cherche()}
        disabled={charge}
        className="flex w-full items-center justify-center gap-2 rounded-[--radius-carte] border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-accent disabled:opacity-50"
      >
        <RefreshCw size={16} className={charge ? 'animate-spin' : ''} aria-hidden />
        {charge ? 'Interrogation d’OpenStreetMap…' : 'Chercher les commerces autour de chez moi'}
      </button>

      {erreur && (
        <Avertissement>
          <span className="flex items-start gap-2">
            {erreur.horsLigne && <WifiOff size={14} className="mt-0.5 shrink-0" aria-hidden />}
            <span>
              {erreur.horsLigne
                ? 'Pas de réseau : la carte des commerces n’a pas pu être mise à jour.'
                : `OpenStreetMap n’a pas répondu : ${erreur.message}.`}{' '}
              Rien n’est affiché à la place — mieux vaut pas de liste qu’une fausse.
            </span>
          </span>
        </Avertissement>
      )}

      {position && commerces && commerces.length > 0 && (
        <Suspense
          fallback={
            <div className="h-72 animate-pulse rounded-[--radius-carte] border border-bord bg-fond-carte" />
          }
        >
          <CarteCommerces centre={position} commerces={commerces} />
        </Suspense>
      )}

      {commerces?.length === 0 && (
        <Carte className="text-sm text-texte-doux">
          OpenStreetMap ne connaît aucun commerce alimentaire dans ce rayon.
        </Carte>
      )}

      {commerces?.map((c) => (
        <Carte key={`${c.osmType}${c.osmId}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="font-medium">{c.nom}</h3>
              <p className="mt-0.5 text-xs text-texte-faible">
                {c.categorie}
                {c.adresse && ` · ${c.adresse}`}
              </p>
            </div>
            <span className="shrink-0 text-xs text-texte-doux tabular-nums">
              {c.distanceM < 1000 ? `${c.distanceM} m` : `${(c.distanceM / 1000).toFixed(1)} km`}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5 text-[0.7rem]">
            {c.halal && (
              <span className="rounded-full bg-accent/15 px-2 py-0.5 text-accent">halal (OSM)</span>
            )}
            {c.bio && <span className="rounded-full bg-info/15 px-2 py-0.5 text-info">bio</span>}
            {c.horaires && (
              <span className="rounded-full bg-fond-carte-haut px-2 py-0.5 text-texte-faible">
                {c.horaires}
              </span>
            )}
          </div>
        </Carte>
      ))}

      {commerces === null && !erreur && (
        <p className="px-1 text-xs text-texte-faible">
          <MapPin size={12} className="mr-1 inline" aria-hidden />
          Les commerces viennent d’OpenStreetMap, en direct. L’étiquette « halal » est celle que
          les contributeurs ont posée sur la boutique : à confirmer sur place.
        </p>
      )}
    </div>
  )
}

function Proteines() {
  const [prix, setPrix] = useState<PrixReleve[]>([])
  useEffect(() => {
    void tousLesPrix().then(setPrix)
  }, [])

  const classement = useMemo(() => classeParProteine(candidatsDepuisPrix(prix)), [prix])

  return (
    <div className="space-y-3">
      <Carte>
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Trophy size={16} className="text-accent" aria-hidden /> Ce que coûtent 100 g de protéines
        </h2>
        <p className="mt-1 text-xs text-texte-doux">
          Calculé sur les prix que tu as réellement relevés. Tant que tu n’en as saisi aucun, ce
          classement est vide : il ne se remplit pas d’estimations.
        </p>
      </Carte>

      {classement.lignes.length === 0 && classement.incomplets.length === 0 && (
        <Carte className="text-center text-sm text-texte-doux">
          Aucun prix relevé pour l’instant. Scanne un produit ou photographie un ticket depuis
          l’onglet « Ajouter ».
        </Carte>
      )}

      {classement.lignes.length > 0 && (
        <ol className="overflow-hidden rounded-[--radius-carte] border border-bord">
          {classement.lignes.map((ligne, i) => (
            <li
              key={ligne.cle}
              className="flex items-center gap-3 border-b border-bord bg-fond-carte px-4 py-3 last:border-b-0"
            >
              <span className="w-5 shrink-0 text-sm text-texte-faible tabular-nums">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{ligne.libelle}</span>
                {ligne.magasin && (
                  <span className="block text-xs text-texte-faible">{ligne.magasin}</span>
                )}
              </span>
              <span className="shrink-0 text-right">
                <Chiffre valeur={ligne.euroPar100gProteine} formate={enEuros} />
              </span>
            </li>
          ))}
        </ol>
      )}

      {classement.incomplets.length > 0 && (
        <Carte>
          <h3 className="text-sm font-medium">Pas encore classables</h3>
          <ul className="mt-2 space-y-1 text-xs text-texte-doux">
            {classement.incomplets.map(({ candidat, manque }) => (
              <li key={candidat.cle}>
                <span className="text-texte">{candidat.libelle}</span> — {manque}
              </li>
            ))}
          </ul>
        </Carte>
      )}

      <p className="px-1 text-xs text-texte-faible">{AVERTISSEMENT_CIQUAL}</p>
    </div>
  )
}

/** Croise les prix relevés avec la teneur en protéines connue de l'aliment. */
function candidatsDepuisPrix(prix: PrixReleve[]): Candidat[] {
  const parLibelle = new Map<string, PrixReleve>()
  for (const p of prix) {
    const existant = parLibelle.get(p.libelle)
    if (!existant || p.releveLe > existant.releveLe) parLibelle.set(p.libelle, p)
  }

  return [...parLibelle.values()].map((p) => {
    const prixParKg = prixAuKilo(p)
    return {
      cle: p.libelle,
      libelle: p.libelle,
      magasin: p.magasinNom,
      prixParKg:
        prixParKg === null
          ? { valeur: null, provenance: { src: 'inconnu' as const } }
          : source(prixParKg, provenanceDe(p)),
      proteines100g: proteinesDe(p.libelle),
    }
  })
}

/** Ramène le montant relevé à un prix au kilo, quand la quantité le permet. */
function prixAuKilo(p: PrixReleve): number | null {
  if (p.quantite === null || p.quantite <= 0) return null
  if (p.unite === 'g') return (p.montantCents / 100) * (1000 / p.quantite)
  if (p.unite === 'ml') return (p.montantCents / 100) * (1000 / p.quantite)
  return null
}

function provenanceDe(p: PrixReleve) {
  return p.provenance === 'open-prices'
    ? ({ src: 'open-prices', magasinOsmId: p.magasinOsmId ?? 0, date: p.releveLe } as const)
    : p.provenance === 'ticket'
      ? ({ src: 'ticket', ticketId: p.ticketId ?? '', date: p.releveLe } as const)
      : ({ src: 'saisie', date: p.releveLe, lieu: p.magasinNom ?? 'inconnu' } as const)
}
