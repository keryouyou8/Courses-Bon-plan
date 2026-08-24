/**
 * État de la semaine : les recettes retenues, le planning qui en découle et la
 * liste de courses qui en découle aussi.
 *
 * Tout est dérivé d'une seule décision — « quelles recettes cette semaine » —
 * pour qu'il n'existe jamais deux vérités entre le planning et la liste.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import materiel from '../../data/materiel.json'
import menuParDefaut from '../../data/menu-par-defaut.json'
import { construitListe, type Article } from '../lib/courses'
import { planifieSession, type Materiel, type Planning } from '../lib/ordonnanceur'
import { chargeRecettes, tachesDe, type Recette } from '../lib/recettes'
import {
  REGLAGES,
  definitReglage,
  listeDeLaSemaine,
  reglage,
  remplaceListe,
  semaineDe,
  type ArticleListe,
} from '../lib/stockageLocal'

const MATERIEL: Materiel = {
  fourNiveaux: materiel.fourNiveaux,
  feux: materiel.feux,
  cuisiniers: materiel.cuisiniers,
  aConfirmer: materiel.aConfirmer,
}



interface ValeurContexte {
  recettes: Recette[]
  retenues: string[]
  bascule: (slug: string) => void
  planning: Planning
  materiel: Materiel
  articles: Article[]
  liste: ArticleListe[]
  rafraichitListe: () => Promise<void>
  majArticle: (article: ArticleListe) => void
  semaine: string
  pret: boolean
}

const Contexte = createContext<ValeurContexte | null>(null)

export function FournisseurSemaine({ children }: { children: ReactNode }) {
  const recettes = useMemo(chargeRecettes, [])
  const semaine = useMemo(() => semaineDe(), [])
  const [retenues, setRetenues] = useState<string[]>([])
  const [liste, setListe] = useState<ArticleListe[]>([])
  const [pret, setPret] = useState(false)

  useEffect(() => {
    void (async () => {
      const sauvegardees = await reglage<string[]>(REGLAGES.recettesRetenues)
      // Par défaut, une semaine qui tient réellement dans les deux heures.
      // Tout cocher forcerait l'ordonnanceur a sacrifier des recettes lui-même,
      // et il choisirait mal : il ne sait pas ce qui compte dans une assiette.
      const connues = new Set(recettes.map((r) => r.slug))
      setRetenues(sauvegardees ?? menuParDefaut.recettes.filter((s) => connues.has(s)))
      setListe(await listeDeLaSemaine(semaine))
      setPret(true)
    })()
  }, [recettes, semaine])

  const bascule = useCallback((slug: string) => {
    setRetenues((actuelles) => {
      const suivantes = actuelles.includes(slug)
        ? actuelles.filter((s) => s !== slug)
        : [...actuelles, slug]
      void definitReglage(REGLAGES.recettesRetenues, suivantes)
      return suivantes
    })
  }, [])

  const choisies = useMemo(
    () => recettes.filter((r) => retenues.includes(r.slug)),
    [recettes, retenues],
  )

  const planning = useMemo(
    () => planifieSession(choisies.flatMap(tachesDe), MATERIEL),
    [choisies],
  )

  const articles = useMemo(() => construitListe(choisies.map((recette) => ({ recette }))), [choisies])

  const rafraichitListe = useCallback(async () => {
    // Les articles déja cochés le restent : on ne réinitialise pas un caddie
    // en cours parce que le menu a bougé.
    const existants = new Map((await listeDeLaSemaine(semaine)).map((a) => [a.id, a]))
    const fusionnes: ArticleListe[] = articles.map((a, i) => ({
      id: a.id,
      semaine,
      nom: existants.get(a.id)?.remplaceA ? existants.get(a.id)!.nom : a.nom,
      quantiteTexte: a.quantiteTexte,
      quantites: a.quantites,
      rayon: a.rayon,
      commerce: a.categorieCommerce,
      controleHalal: a.controleHalal,
      // Une substitution de saison décidée en magasin survit à la régénération
      // de la liste : elle vaut pour la semaine, pas pour un affichage.
      remplaceA: existants.get(a.id)?.remplaceA ?? null,
      coche: existants.get(a.id)?.coche ?? false,
      cocheLe: existants.get(a.id)?.cocheLe ?? null,
      ordre: i,
      synchronise: false,
    }))
    await remplaceListe(semaine, fusionnes)
    setListe(fusionnes)
  }, [articles, semaine])

  const majArticle = useCallback((article: ArticleListe) => {
    setListe((actuels) => actuels.map((a) => (a.id === article.id ? article : a)))
  }, [])

  const valeur = useMemo(
    () => ({
      recettes,
      retenues,
      bascule,
      planning,
      materiel: MATERIEL,
      articles,
      liste,
      rafraichitListe,
      majArticle,
      semaine,
      pret,
    }),
    [recettes, retenues, bascule, planning, articles, liste, rafraichitListe, majArticle, semaine, pret],
  )

  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>
}

export function useSemaine(): ValeurContexte {
  const valeur = useContext(Contexte)
  if (!valeur) throw new Error('useSemaine doit être utilisé dans FournisseurSemaine')
  return valeur
}
