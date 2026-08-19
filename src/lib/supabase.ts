/**
 * Client Supabase et authentification.
 *
 * L'auth n'est pas la pour protéger un secret : elle est la parce que le dépôt
 * est public. La clé `anon` est visible dans le bundle, donc sans un
 * utilisateur identifié, les politiques RLS ne peuvent rattacher aucune ligne a
 * personne et la base serait ouverte à tous. D'où un lien magique, une fois par
 * appareil, puis plus jamais.
 *
 * L'app fonctionne sans Supabase configuré : tout reste àlors dans le
 * téléphone, et le bandeau de synchronisation le dit.
 */

import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js'

const URL_PROJET = import.meta.env.VITE_SUPABASE_URL as string | undefined
const CLE_ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

let client: SupabaseClient | null = null

export function estConfigure(): boolean {
  return Boolean(URL_PROJET && CLE_ANON)
}

export function supabase(): SupabaseClient | null {
  if (!estConfigure()) return null
  client ??= createClient(URL_PROJET!, CLE_ANON!, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: 'courses-bon-plan-auth',
    },
  })
  return client
}

export async function sessionCourante(): Promise<Session | null> {
  const sb = supabase()
  if (!sb) return null
  const { data } = await sb.auth.getSession()
  return data.session
}

/** Envoie le lien magique. L'utilisateur clique une fois, sur cet appareil. */
export async function envoieLienMagique(email: string): Promise<{ ok: boolean; erreur?: string }> {
  const sb = supabase()
  if (!sb) return { ok: false, erreur: 'Supabase n’est pas configuré sur cette installation' }
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin },
  })
  return error ? { ok: false, erreur: error.message } : { ok: true }
}

export async function deconnecte(): Promise<void> {
  await supabase()?.auth.signOut()
}

export function surChangementSession(rappel: (session: Session | null) => void): () => void {
  const sb = supabase()
  if (!sb) return () => {}
  const { data } = sb.auth.onAuthStateChange((_evenement, session) => rappel(session))
  return () => data.subscription.unsubscribe()
}

/**
 * Appelle l'Edge Function qui extrait un code-barres d'une fiche produit en
 * ligne. C'est le seul traitement qui exige un serveur : le navigateur ne peut
 * pas lire la page d'un site marchand.
 */
export async function eanDepuisUrl(
  url: string,
): Promise<{ ok: true; ean: string } | { ok: false; erreur: string }> {
  const sb = supabase()
  if (!sb) {
    return { ok: false, erreur: 'Supabase n’est pas configuré : saisis le code-barres a la main' }
  }
  const { data, error } = await sb.functions.invoke<{ ean?: string; erreur?: string }>(
    'extraire-ean',
    { body: { url } },
  )
  if (error) return { ok: false, erreur: error.message }
  if (!data?.ean) return { ok: false, erreur: data?.erreur ?? 'code-barres introuvable' }
  return { ok: true, ean: data.ean }
}
