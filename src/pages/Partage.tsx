/**
 * Ajouter un produit — quatre entrées, une seule fiche en sortie.
 *
 *  1. le scan en rayon, quand on a le produit en main ;
 *  2. le code-barres tapé ou collé ;
 *  3. une URL de fiche produit partagée depuis un site marchand, pour les
 *     courses en ligne — c'est la PWA qui apparaît dans le menu « Partager » ;
 *  4. la photo d'un ticket de caisse, qui alimente l'historique de prix.
 *
 * La fiche affiche ensuite le seul verdict qui compte en rayon : ultra-transformé
 * ou non, halal ou à vérifier.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Camera, Link2, Receipt, X } from 'lucide-react'
import { Avertissement, Carte, Page } from '../components/Page'
import { extraitEan, extraitUrl } from '../lib/ean'
import { chercheProduit, type Produit } from '../lib/openFoodFacts'
import { litTicket, type Ticket } from '../lib/ocrTicket'
import { demarreScan, type Scan } from '../lib/scanEan'
import { proteinesDe } from '../lib/nutritionLocale'
import { eanDepuisUrl, estConfigure } from '../lib/supabase'
import { enregistrePrix, enregistreProduit, journalise } from '../lib/stockageLocal'

export default function Partage() {
  const [params] = useSearchParams()
  const [saisie, setSaisie] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [produit, setProduit] = useState<Produit | null>(null)
  const [ticket, setTicket] = useState<Ticket | null>(null)
  const [occupe, setOccupe] = useState(false)
  const [scanne, setScanne] = useState(false)

  const traite = useCallback(async (texte: string) => {
    setOccupe(true)
    setMessage(null)
    try {
      const ean = extraitEan(texte)
      if (ean) return void (await chargeFiche(ean))

      const url = extraitUrl(texte)
      if (!url) {
        setMessage('Ni code-barres ni lien reconnu dans ce texte.')
        return
      }
      if (!estConfigure()) {
        setMessage(
          'Lire un code-barres depuis un site demande la fonction serveur Supabase, pas encore configurée. Saisis le code-barres à la main en attendant.',
        )
        return
      }
      const res = await eanDepuisUrl(url)
      if (!res.ok) {
        setMessage(res.erreur)
        await journalise('Extraction EAN échouée', res.erreur)
        return
      }
      await chargeFiche(res.ean)
    } finally {
      setOccupe(false)
    }

    async function chargeFiche(ean: string) {
      const res = await chercheProduit(ean)
      if (!res.ok) {
        setMessage(`${ean} : ${res.erreur}`)
        return
      }
      setProduit(res.donnees)
      await enregistreProduit({
        ean: res.donnees.ean,
        nom: res.donnees.nom,
        marque: res.donnees.marque,
        nova: res.donnees.nova.valeur,
        nutriscore: res.donnees.nutriscore.valeur,
        proteines100g: res.donnees.proteines100g.valeur,
        halal: res.donnees.halal,
        recupereLe: new Date().toISOString().slice(0, 10),
      })
    }
  }, [])

  // Entrée par le menu « Partager » du téléphone : ?url=… ou ?text=…
  useEffect(() => {
    const partage = params.get('url') ?? params.get('text') ?? params.get('title')
    if (partage) {
      setSaisie(partage)
      void traite(partage)
    }
  }, [params, traite])

  return (
    <Page titre="Ajouter un produit" sousTitre="Scan, code-barres, lien ou ticket de caisse">
      <Carte className="mb-3">
        <label htmlFor="saisie" className="text-xs uppercase tracking-wide text-texte-faible">
          Code-barres ou lien produit
        </label>
        <input
          id="saisie"
          value={saisie}
          onChange={(e) => setSaisie(e.target.value)}
          inputMode="text"
          placeholder="3017620422003 ou https://…"
          className="mt-2 w-full rounded-lg border border-bord bg-fond px-3 py-3 text-base outline-none focus:border-accent"
        />
        <button
          type="button"
          onClick={() => void traite(saisie)}
          disabled={occupe || saisie.trim().length === 0}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-3 font-medium text-fond disabled:opacity-40"
        >
          <Link2 size={16} aria-hidden /> {occupe ? 'Recherche…' : 'Chercher la fiche'}
        </button>
      </Carte>

      <div className="mb-3 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setScanne(true)}
          className="flex cible-tactile items-center justify-center gap-2 rounded-[--radius-carte] border border-bord text-sm text-texte-doux"
        >
          <Camera size={16} aria-hidden /> Scanner
        </button>
        <PhotoTicket onTicket={setTicket} onErreur={setMessage} />
      </div>

      {scanne && (
        <Scanner
          onCode={(ean) => {
            setScanne(false)
            setSaisie(ean)
            void traite(ean)
          }}
          onFerme={() => setScanne(false)}
        />
      )}

      {message && (
        <div className="mb-3">
          <Avertissement>{message}</Avertissement>
        </div>
      )}

      {produit && <FicheProduit produit={produit} />}
      {ticket && <ResultatTicket ticket={ticket} />}
    </Page>
  )
}

function Scanner({ onCode, onFerme }: { onCode: (ean: string) => void; onFerme: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [erreur, setErreur] = useState<string | null>(null)

  useEffect(() => {
    let scan: Scan | null = null
    let annule = false
    void (async () => {
      try {
        if (!video.current) return
        scan = await demarreScan(video.current, (ean) => !annule && onCode(ean))
      } catch (cause) {
        setErreur(cause instanceof Error ? cause.message : 'caméra indisponible')
        await journalise('Scan impossible', cause)
      }
    })()
    return () => {
      annule = true
      scan?.arrete()
    }
  }, [onCode])

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-fond">
      <div className="flex items-center justify-between px-4 py-3">
        <span className="text-sm text-texte-doux">Vise le code-barres</span>
        <button type="button" onClick={onFerme} aria-label="Fermer le scanner" className="p-2">
          <X size={22} />
        </button>
      </div>
      <video ref={video} playsInline muted className="min-h-0 flex-1 object-cover" />
      {erreur && (
        <p className="px-4 py-3 text-sm text-alerte">
          {erreur}. Saisis le code-barres à la main.
        </p>
      )}
    </div>
  )
}

function PhotoTicket({
  onTicket,
  onErreur,
}: {
  onTicket: (t: Ticket) => void
  onErreur: (m: string) => void
}) {
  const [progression, setProgression] = useState<number | null>(null)

  return (
    <label className="flex cible-tactile cursor-pointer items-center justify-center gap-2 rounded-[--radius-carte] border border-bord text-sm text-texte-doux">
      <Receipt size={16} aria-hidden />
      {progression === null ? 'Ticket' : `${Math.round(progression * 100)} %`}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={async (e) => {
          const fichier = e.target.files?.[0]
          if (!fichier) return
          setProgression(0)
          try {
            onTicket(await litTicket(fichier, setProgression))
          } catch (cause) {
            onErreur('La lecture du ticket a échoué.')
            await journalise('OCR ticket échoué', cause)
          } finally {
            setProgression(null)
          }
        }}
      />
    </label>
  )
}

function FicheProduit({ produit }: { produit: Produit }) {
  const verdict = produit.ultraTransforme
    ? { texte: 'Ultra-transformé — repose-le', classe: 'border-alerte/50 bg-alerte/10 text-alerte' }
    : produit.nova.valeur === null
      ? { texte: 'Classification NOVA absente de la fiche', classe: 'border-bord text-texte-doux' }
      : { texte: `Transformation NOVA ${produit.nova.valeur} — ça passe`, classe: 'border-accent/50 bg-accent/10 text-accent' }

  return (
    <Carte className="mb-3">
      <h2 className="font-medium">{produit.nom}</h2>
      {produit.marque && <p className="text-xs text-texte-faible">{produit.marque}</p>}

      <p className={`mt-3 rounded-lg border px-3 py-2 text-sm ${verdict.classe}`}>{verdict.texte}</p>

      <dl className="mt-3 space-y-1 text-sm">
        <Ligne cle="Protéines / 100 g" valeur={produit.proteines100g.valeur !== null ? `${produit.proteines100g.valeur} g` : null} />
        <Ligne cle="Nutri-Score" valeur={produit.nutriscore.valeur} />
        <Ligne cle="Halal" valeur={LIBELLES_HALAL[produit.halal]} />
      </dl>

      {produit.motifsHalal.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-texte-faible">
          {produit.motifsHalal.map((m) => (
            <li key={m}>· {m}</li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-texte-faible">Source : Open Food Facts, licence ODbL.</p>
    </Carte>
  )
}

const LIBELLES_HALAL: Record<Produit['halal'], string> = {
  probable: 'probablement compatible',
  'a-verifier': 'à vérifier',
  exclu: 'exclu',
}

function ResultatTicket({ ticket }: { ticket: Ticket }) {
  // Un montant sans quantité ne se ramène pas au kilo, donc n'entre pas dans le
  // classement protéine/€. On ne demande la quantité que pour les lignes qui y
  // servent vraiment : trois ou quatre par ticket, pas trente.
  const [quantites, setQuantites] = useState<Record<number, string>>({})
  const [unites, setUnites] = useState<Record<number, 'g' | 'ml' | 'piece'>>({})
  const [enregistres, setEnregistres] = useState(false)

  const utiles = ticket.lignes
    .map((ligne, index) => ({ ligne, index }))
    .filter(({ ligne }) => proteinesDe(ligne.libelle).valeur !== null)

  async function enregistre() {
    const aujourdhui = new Date().toISOString().slice(0, 10)
    const ticketId = crypto.randomUUID()
    for (const [index, ligne] of ticket.lignes.entries()) {
      const saisie = Number.parseFloat((quantites[index] ?? '').replace(',', '.'))
      const quantite = Number.isFinite(saisie) && saisie > 0 ? saisie : null
      await enregistrePrix({
        id: crypto.randomUUID(),
        ean: null,
        libelle: ligne.libelle,
        magasinOsmId: null,
        magasinNom: ticket.magasin,
        montantCents: ligne.montantCents,
        quantite,
        unite: quantite === null ? null : (unites[index] ?? 'g'),
        enPromotion: false,
        provenance: 'ticket',
        ticketId,
        releveLe: aujourdhui,
        synchronise: false,
      })
    }
    setEnregistres(true)
  }

  return (
    <Carte className="mb-3">
      <h2 className="font-medium">Ticket lu</h2>
      <p className="text-xs text-texte-faible">
        {ticket.magasin ?? 'enseigne non reconnue'} · {ticket.lignes.length} lignes
      </p>

      <ul className="mt-3 space-y-1 text-sm">
        {ticket.lignes.map((l, i) => (
          <li key={`${l.libelle}-${i}`} className="flex justify-between gap-3">
            <span className="min-w-0 truncate">{l.libelle}</span>
            <span className="shrink-0 tabular-nums text-texte-doux">
              {(l.montantCents / 100).toFixed(2)} €
            </span>
          </li>
        ))}
      </ul>

      {utiles.length > 0 && (
        <div className="mt-4 border-t border-bord pt-3">
          <p className="text-xs text-texte-doux">
            Renseigne la quantité de ces {utiles.length} ligne{utiles.length > 1 ? 's' : ''} : c’est
            ce qui les fait entrer dans le classement protéine/€.
          </p>
          <ul className="mt-2 space-y-2">
            {utiles.map(({ ligne, index }) => (
              <li key={index} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-sm">{ligne.libelle}</span>
                <input
                  value={quantites[index] ?? ''}
                  onChange={(e) =>
                    setQuantites((q) => ({ ...q, [index]: e.target.value }))
                  }
                  inputMode="decimal"
                  placeholder="0"
                  aria-label={`Quantité pour ${ligne.libelle}`}
                  className="w-20 rounded-lg border border-bord bg-fond px-2 py-2 text-right text-base outline-none focus:border-accent"
                />
                <select
                  value={unites[index] ?? 'g'}
                  onChange={(e) =>
                    setUnites((u) => ({
                      ...u,
                      [index]: e.target.value as 'g' | 'ml' | 'piece',
                    }))
                  }
                  aria-label={`Unité pour ${ligne.libelle}`}
                  className="rounded-lg border border-bord bg-fond px-2 py-2 text-sm outline-none"
                >
                  <option value="g">g</option>
                  <option value="ml">ml</option>
                  <option value="piece">pièce</option>
                </select>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        onClick={() => void enregistre()}
        disabled={enregistres || ticket.lignes.length === 0}
        className="mt-3 w-full rounded-lg bg-accent px-4 py-3 font-medium text-fond disabled:opacity-40"
      >
        {enregistres ? 'Enregistré' : 'Enregistrer ces prix'}
      </button>
    </Carte>
  )
}

function Ligne({ cle, valeur }: { cle: string; valeur: string | null }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-texte-faible">{cle}</dt>
      <dd className={valeur ? '' : 'text-texte-faible italic'}>{valeur ?? 'absent de la fiche'}</dd>
    </div>
  )
}
