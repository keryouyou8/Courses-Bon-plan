/**
 * Recoupe la table de protéines avec Open Food Facts.
 *
 * Les valeurs de `data/proteines-ciqual.json` ont été transcrites, pas
 * téléchargées. Ce script les compare à la médiane des fiches Open Food Facts
 * correspondantes et signale les écarts, pour transformer une transcription en
 * valeur vérifiée.
 *
 *   npx vite-node scripts/verifie-proteines.ts
 *
 * Demande un accès réseau a world.openfoodfacts.org. Il ne modifie aucun
 * fichier : il dit quoi corriger, la correction reste une décision humaine.
 */

import table from '../data/proteines-ciqual.json'

const ECART_TOLERE = 2 // grammes pour 100 g

interface Recherche {
  products?: { nutriments?: { proteins_100g?: number } }[]
}

const ecarts: string[] = []

for (const aliment of table.aliments) {
  const params = new URLSearchParams({
    search_terms: aliment.libelle,
    fields: 'nutriments',
    page_size: '20',
    json: '1',
  })
  const reponse = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, {
    headers: { 'User-Agent': 'CoursesBonPlan/0.1 (vérification table protéines)' },
  })
  if (!reponse.ok) {
    process.stdout.write(`⚠ ${aliment.cle} : Open Food Facts a répondu ${reponse.status}\n`)
    continue
  }

  const donnees = (await reponse.json()) as Recherche
  const valeurs = (donnees.products ?? [])
    .map((p) => p.nutriments?.proteins_100g)
    .filter((v): v is number => typeof v === 'number' && v >= 0 && v < 100)
    .sort((a, b) => a - b)

  if (valeurs.length < 3) {
    process.stdout.write(`? ${aliment.cle} : trop peu de fiches pour conclure\n`)
    continue
  }

  const mediane = valeurs[Math.floor(valeurs.length / 2)]
  const ecart = Math.abs(mediane - aliment.proteines100g)
  const verdict = ecart <= ECART_TOLERE ? '✓' : '✗'
  if (ecart > ECART_TOLERE) {
    ecarts.push(`${aliment.cle} : table ${aliment.proteines100g} g, médiane OFF ${mediane} g`)
  }
  process.stdout.write(
    `${verdict} ${aliment.cle.padEnd(24)} table ${String(aliment.proteines100g).padStart(5)} g` +
      `  médiane OFF ${String(mediane).padStart(5)} g  (${valeurs.length} fiches)\n`,
  )

  // La politique d'usage d'Open Food Facts demande de ne pas marteler l'API.
  await new Promise((r) => setTimeout(r, 1200))
}

process.stdout.write(
  ecarts.length === 0
    ? '\nAucun écart au-dela de la tolérance. Les valeurs peuvent passer a verifie:true.\n'
    : `\n${ecarts.length} écart(s) à examiner :\n${ecarts.map((e) => `  - ${e}`).join('\n')}\n`,
)
