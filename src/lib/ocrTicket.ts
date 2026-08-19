/**
 * Lecture d'un ticket de caisse.
 *
 * C'est ce qui rend le classement protéine/€ vrai : les prix ne viennent plus
 * d'une estimation mais de ce qui a réellement été payé, à la date où ça a été
 * payé, dans le magasin où ça a été payé.
 *
 * La reconnaissance tourne entièrement dans le téléphone (tesseract.js) : la
 * photo du ticket ne part nulle part tant que l'utilisateur ne la range pas
 * lui-même dans son espace Supabase.
 */

export interface LigneTicket {
  libelle: string
  montantCents: number
}

export interface Ticket {
  lignes: LigneTicket[]
  total: number | null
  magasin: string | null
}

/** Lignes de pied de ticket : ce ne sont pas des articles. */
const MOTS_PIED =
  /\b(total|sous[- ]total|montant|esp[eè]ces|carte bancaire|cb\b|rendu|monnaie|tva|remise|nombre d.articles|articles?\s*:|ticket|merci|a bient[oô]t)\b/i

const ENSEIGNES = [
  'lidl', 'aldi', 'carrefour', 'leclerc', 'intermarché', 'intermarche', 'auchan',
  'monoprix', 'franprix', 'casino', 'super u', 'grand frais', 'picard', 'naturalia', 'biocoop',
]

/**
 * Analyse le texte brut renvoyé par l'OCR.
 *
 * Séparée de la reconnaissance elle-même pour être testable sans caméra ni
 * modele : c'est ici que se jouent les erreurs, pas dans l'appel a tesseract.
 */
export function analyseTicket(texte: string): Ticket {
  const lignes: LigneTicket[] = []
  let total: number | null = null
  let magasin: string | null = null

  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.trim()
    if (!ligne) continue

    if (!magasin) {
      const trouve = ENSEIGNES.find((e) => ligne.toLowerCase().includes(e))
      if (trouve) magasin = ligne.slice(0, 40)
    }

    const montant = montantEnFin(ligne)
    if (montant === null) continue

    if (MOTS_PIED.test(ligne)) {
      if (/total/i.test(ligne) && !/sous/i.test(ligne)) total = montant
      continue
    }

    const libelle = ligne
      .slice(0, ligne.length - String(montant).length)
      .replace(/[\d.,€\s]+$/, '')
      .replace(/^\d+\s*[xX]\s*/, '')
      .trim()

    // Un libellé trop court est presque toujours une erreur de reconnaissance.
    if (libelle.length < 3) continue
    lignes.push({ libelle: nettoie(libelle), montantCents: Math.round(montant * 100) })
  }

  return { lignes, total, magasin }
}

/** Montant en fin de ligne : « 4,89 », « 4.89 », « 4,89 € », éventuellement suivi d'un code TVA. */
function montantEnFin(ligne: string): number | null {
  const trouve = ligne.match(/(\d{1,4})[.,](\d{2})\s*(?:€|EUR)?\s*[A-Z]?$/)
  if (!trouve) return null
  const valeur = Number.parseFloat(`${trouve[1]}.${trouve[2]}`)
  return Number.isFinite(valeur) ? valeur : null
}

function nettoie(libelle: string): string {
  return libelle
    .replace(/\s{2,}/g, ' ')
    .replace(/^[^A-Za-zÀ-ÿ]+/, '')
    .toLowerCase()
    .replace(/^./, (c) => c.toUpperCase())
}

/** Reconnaissance optique de la photo, puis analyse. Chargée à la demande. */
export async function litTicket(
  image: Blob,
  surProgression?: (part: number) => void,
): Promise<Ticket> {
  const { createWorker } = await import('tesseract.js')
  const ouvrier = await createWorker('fra', undefined, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') surProgression?.(m.progress)
    },
  })
  try {
    const { data } = await ouvrier.recognize(image)
    return analyseTicket(data.text)
  } finally {
    await ouvrier.terminate()
  }
}
