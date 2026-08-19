/**
 * Edge Function : une URL de fiche produit en entrée, un code-barres en sortie.
 *
 * Pourquoi côté serveur ? Un navigateur ne peut pas lire la page d'un site
 * marchand : la politique d'origine croisée l'en empêche. Cette fonction fait
 * la requête a sa place, cherche l'EAN dans le balisage, et ne renvoie que ce
 * code. Elle ne stocke rien et ne relaie pas le contenu de la page.
 *
 * Déploiement : supabase functions deploy extraire-ean
 */

const ENTETES_CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const TAILLE_MAX = 2_000_000

Deno.serve(async (requete: Request) => {
  if (requete.method === 'OPTIONS') return new Response('ok', { headers: ENTETES_CORS })

  try {
    const { url } = (await requete.json()) as { url?: string }
    if (!url) return json({ erreur: 'url manquante' }, 400)

    const cible = new URL(url)
    if (cible.protocol !== 'https:' && cible.protocol !== 'http:') {
      return json({ erreur: 'protocole non supporté' }, 400)
    }

    // Certains sites mettent l'EAN dans l'adresse : on regarde avant de télécharger.
    const depuisUrl = chercheEan(cible.pathname + cible.search)
    if (depuisUrl) return json({ ean: depuisUrl, origine: 'url' })

    const reponse = await fetch(cible, {
      headers: { 'User-Agent': 'CoursesBonPlan/0.1 (+https://github.com/keryouyou8/Courses-Bon-plan)' },
      redirect: 'follow',
    })
    if (!reponse.ok) return json({ erreur: `la page a répondu ${reponse.status}` }, 502)

    const html = (await reponse.text()).slice(0, TAILLE_MAX)
    const ean = chercheDansJsonLd(html) ?? chercheDansMeta(html) ?? chercheEtiquetteEan(html)
    if (!ean) return json({ erreur: 'aucun code-barres trouvé sur cette page' }, 404)

    return json({ ean, origine: 'page' })
  } catch (cause) {
    return json({ erreur: cause instanceof Error ? cause.message : 'erreur inconnue' }, 500)
  }
})

function json(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { ...ENTETES_CORS, 'Content-Type': 'application/json' },
  })
}

/** Un EAN valide fait 8, 12, 13 ou 14 chiffres et satisfait sa clé de contrôle. */
function chercheEan(texte: string): string | null {
  for (const trouve of texte.matchAll(/\b(\d{8}|\d{12,14})\b/g)) {
    if (cleValide(trouve[1])) return trouve[1]
  }
  return null
}

function chercheDansJsonLd(html: string): string | null {
  for (const bloc of html.matchAll(
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    const cle = bloc[1].match(/"gtin(?:8|12|13|14)?"\s*:\s*"?(\d{8,14})"?/i)
    if (cle && cleValide(cle[1])) return cle[1]
  }
  return null
}

function chercheDansMeta(html: string): string | null {
  const meta = html.match(
    /<meta[^>]+(?:property|name)=["'][^"']*(?:gtin|ean|barcode)[^"']*["'][^>]+content=["'](\d{8,14})["']/i,
  )
  return meta && cleValide(meta[1]) ? meta[1] : null
}

function chercheEtiquetteEan(html: string): string | null {
  const pres = html.match(/(?:EAN|GTIN|code[- ]barres?)[^0-9]{0,40}(\d{8}|\d{12,14})/i)
  return pres && cleValide(pres[1]) ? pres[1] : null
}

/** Clé de contrôle EAN/GTIN : somme pondérée 3/1 depuis la droite. */
export function cleValide(code: string): boolean {
  if (!/^\d+$/.test(code)) return false
  if (![8, 12, 13, 14].includes(code.length)) return false
  const chiffres = [...code].map(Number)
  const cle = chiffres.pop()!
  let somme = 0
  for (let i = chiffres.length - 1, poids = 3; i >= 0; i--, poids = poids === 3 ? 1 : 3) {
    somme += chiffres[i] * poids
  }
  return (10 - (somme % 10)) % 10 === cle
}
