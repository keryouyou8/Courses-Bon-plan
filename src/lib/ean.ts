/**
 * Codes-barres EAN / GTIN.
 *
 * La clé de contrôle évite de partir en requête sur un nombre qui n'est pas un
 * code-barres — un numéro de lot, un prix, un identifiant interne lu par erreur
 * dans une page ou sur une étiquette.
 *
 * Le même contrôle existe dans `supabase/functions/extraire-ean` : cette
 * fonction tourne sous Deno et ne partage pas ce module.
 */

export const LONGUEURS_VALIDES = [8, 12, 13, 14]

/** Clé de contrôle GTIN : somme pondérée 3/1 en partant de la droite. */
export function cleValide(code: string): boolean {
  if (!/^\d+$/.test(code)) return false
  if (!LONGUEURS_VALIDES.includes(code.length)) return false
  const chiffres = [...code].map(Number)
  const cle = chiffres.pop()!
  let somme = 0
  for (let i = chiffres.length - 1, poids = 3; i >= 0; i--, poids = poids === 3 ? 1 : 3) {
    somme += chiffres[i] * poids
  }
  return (10 - (somme % 10)) % 10 === cle
}

/** Extrait un code-barres plausible d'une saisie libre (collage, texte partagé). */
export function extraitEan(saisie: string): string | null {
  const candidats = saisie.match(/\d{8,14}/g) ?? []
  for (const c of candidats) {
    if (cleValide(c)) return c
  }
  return null
}

/** Première URL trouvée dans un texte partagé depuis un autre site. */
export function extraitUrl(saisie: string): string | null {
  const trouve = saisie.match(/https?:\/\/\S+/i)
  return trouve ? trouve[0] : null
}
