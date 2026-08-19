/**
 * Affiche le planning de la session tel que l'ordonnanceur le calcule.
 * Outil de mise au point : `npx vite-node scripts/apercu-session.ts`
 */
import { readFileSync, readdirSync } from 'node:fs'
import { litRecette, tachesDe } from '../src/lib/recettes'
import { planifieSession, type Materiel } from '../src/lib/ordonnanceur'

const CUISINE: Materiel = { fourNiveaux: 2, feux: 3, cuisiniers: 1, aConfirmer: true }

const recettes = readdirSync('recipes')
  .filter((f) => f.endsWith('.cook'))
  .map((f) => litRecette(f.replace(/\.cook$/, ''), readFileSync(`recipes/${f}`, 'utf8')))

const plan = planifieSession(recettes.flatMap(tachesDe), CUISINE, 120)
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

for (const t of plan.taches) {
  process.stdout.write(
    `${hhmm(t.debutMin)}→${hhmm(t.finMin)}  ${(t.passive ? 'passif' : 'ACTIF ').padEnd(6)} ` +
      `${t.ressource.padEnd(6)} ${t.titreRecette.slice(0, 26).padEnd(26)} ${t.libelle.slice(0, 60)}\n`,
  )
}
process.stdout.write(
  `\nPrésence en cuisine : ${plan.dureeTotaleMin} min | mains occupées : ${plan.tempsActifMin} min\n`,
)
for (const e of plan.ecartees) {
  process.stdout.write(`ÉCARTÉE — ${e.titreRecette} : ${e.raison}\n`)
}
