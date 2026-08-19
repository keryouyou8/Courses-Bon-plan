/**
 * Appels réseau vers les API ouvertes.
 *
 * Regle du projet : un appel qui échoue renvoie une erreur explicite. Jamais
 * une valeur de repli plausible — c'est exactement comme ça qu'un chiffre faux
 * finit par passer pour un vrai.
 */

export type Resultat<T> =
  | { ok: true; donnees: T }
  | { ok: false; erreur: string; horsLigne: boolean }

export const DELAI_MAX_MS = 12_000

export async function recupereJson<T>(
  url: string,
  options: RequestInit & { delaiMs?: number } = {},
): Promise<Resultat<T>> {
  const { delaiMs = DELAI_MAX_MS, ...init } = options
  const abandon = new AbortController()
  const minuteur = setTimeout(() => abandon.abort(), delaiMs)
  try {
    const reponse = await fetch(url, { ...init, signal: abandon.signal })
    if (!reponse.ok) {
      return { ok: false, erreur: `${reponse.status} ${reponse.statusText}`, horsLigne: false }
    }
    return { ok: true, donnees: (await reponse.json()) as T }
  } catch (cause) {
    const horsLigne = typeof navigator !== 'undefined' && navigator.onLine === false
    const erreur =
      cause instanceof DOMException && cause.name === 'AbortError'
        ? `pas de réponse en ${Math.round(delaiMs / 1000)} s`
        : cause instanceof Error
          ? cause.message
          : 'erreur inconnue'
    return { ok: false, erreur, horsLigne }
  } finally {
    clearTimeout(minuteur)
  }
}
