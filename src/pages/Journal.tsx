/**
 * Journal des erreurs, et état de la synchronisation.
 *
 * Sur téléphone il n'y a pas de console : sans cette page, une panne survenue
 * en magasin ne laisse aucune trace. Les erreurs restent dans l'appareil,
 * aucun service tiers n'est appelé.
 */

import { useCallback, useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Carte, Page } from '../components/Page'
import { estConfigure, envoieLienMagique, sessionCourante } from '../lib/supabase'
import { journal, videJournal, type EntreeJournal } from '../lib/stockageLocal'

export default function Journal() {
  const [entrees, setEntrees] = useState<EntreeJournal[]>([])
  const [email, setEmail] = useState('')
  const [connecte, setConnecte] = useState(false)
  const [retour, setRetour] = useState<string | null>(null)

  const recharge = useCallback(async () => setEntrees(await journal()), [])

  useEffect(() => {
    void recharge()
    void sessionCourante().then((s) => setConnecte(Boolean(s)))
  }, [recharge])

  return (
    <Page titre="Journal" sousTitre="Erreurs locales et synchronisation">
      <Carte className="mb-4">
        <h2 className="text-sm font-medium">Synchronisation</h2>
        {!estConfigure() ? (
          <p className="mt-2 text-sm text-texte-doux">
            Supabase n’est pas configuré : tout reste dans ce téléphone. Renseigne
            <code className="mx-1 text-xs">VITE_SUPABASE_URL</code> et
            <code className="mx-1 text-xs">VITE_SUPABASE_ANON_KEY</code> pour retrouver tes
            données sur un autre appareil.
          </p>
        ) : connecte ? (
          <p className="mt-2 text-sm text-accent">Connecté — les données se répliquent.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-texte-doux">
              Une seule connexion par appareil, par lien envoyé sur ta boîte mail.
            </p>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ton adresse e-mail"
              className="mt-2 w-full rounded-lg border border-bord bg-fond px-3 py-3 text-base outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={async () => {
                const res = await envoieLienMagique(email)
                setRetour(res.ok ? 'Lien envoyé, regarde ta boîte mail.' : (res.erreur ?? 'échec'))
              }}
              disabled={!email.includes('@')}
              className="mt-3 w-full rounded-lg bg-accent px-4 py-3 font-medium text-fond disabled:opacity-40"
            >
              Recevoir le lien
            </button>
            {retour && <p className="mt-2 text-sm text-texte-doux">{retour}</p>}
          </>
        )}
      </Carte>

      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-xs font-medium uppercase tracking-wide text-texte-faible">
          {entrees.length} erreur{entrees.length > 1 ? 's' : ''} consignée
          {entrees.length > 1 ? 's' : ''}
        </h2>
        {entrees.length > 0 && (
          <button
            type="button"
            onClick={async () => {
              await videJournal()
              await recharge()
            }}
            className="flex items-center gap-1 text-xs text-texte-faible"
          >
            <Trash2 size={13} aria-hidden /> Vider
          </button>
        )}
      </div>

      {entrees.length === 0 ? (
        <Carte className="text-center text-sm text-texte-doux">Aucune erreur enregistrée.</Carte>
      ) : (
        <ul className="space-y-2">
          {entrees.map((e) => (
            <li key={e.id}>
              <Carte>
                <p className="text-sm">{e.message}</p>
                <p className="mt-1 text-xs text-texte-faible">
                  {new Date(e.date).toLocaleString('fr-FR')}
                </p>
                {e.detail && (
                  <pre className="mt-2 overflow-x-auto rounded bg-fond p-2 text-[0.7rem] text-texte-faible">
                    {e.detail}
                  </pre>
                )}
              </Carte>
            </li>
          ))}
        </ul>
      )}
    </Page>
  )
}
