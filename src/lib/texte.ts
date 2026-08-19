/**
 * Normalisation des noms d'aliments, pour les rapprocher d'une source a l'autre.
 *
 * « Bœuf haché 5% » dans une recette, « boeuf hache 5% » dans une table, « BŒUF
 * HACHE » sur un ticket : c'est le même produit. Les accents se retirent par
 * décomposition Unicode, mais pas les ligatures — d'ou leur traitement explicite.
 */

const LIGATURES: Record<string, string> = { 'œ': 'oe', 'æ': 'ae', 'ß': 'ss' }

export function normaliseNom(nom: string): string {
  return nom
    .trim()
    .toLowerCase()
    .replace(/[œæß]/g, (c) => LIGATURES[c] ?? c)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
}
