import { Suspense, lazy } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import {
  BookOpen,
  ChefHat,
  MapPin,
  ShoppingBasket,
  Snowflake,
} from 'lucide-react'
import { FournisseurSemaine } from './etat/SemaineContexte'
import Courses from './pages/Courses'

// Courses est l'écran d'entrée : il reste dans le bundle initial. Le reste se
// charge à l'ouverture de l'onglet — le scanner et l'OCR pèsent lourd et ne
// servent qu'occasionnellement.
const Session = lazy(() => import('./pages/Session'))
const BonsPlans = lazy(() => import('./pages/BonsPlans'))
const Recettes = lazy(() => import('./pages/Recettes'))
const Congelo = lazy(() => import('./pages/Congelo'))
const Partage = lazy(() => import('./pages/Partage'))
const Journal = lazy(() => import('./pages/Journal'))

const ONGLETS = [
  { vers: '/', libelle: 'Courses', Icone: ShoppingBasket },
  { vers: '/session', libelle: 'Session', Icone: ChefHat },
  { vers: '/bons-plans', libelle: 'Bons plans', Icone: MapPin },
  { vers: '/recettes', libelle: 'Recettes', Icone: BookOpen },
  { vers: '/congelo', libelle: 'Congélo', Icone: Snowflake },
]

export default function App() {
  return (
    <FournisseurSemaine>
      <div className="min-h-dvh pb-24">
        <Suspense fallback={<p className="p-6 text-sm text-texte-faible">Chargement…</p>}>
          <Routes>
            <Route path="/" element={<Courses />} />
            <Route path="/session" element={<Session />} />
            <Route path="/bons-plans" element={<BonsPlans />} />
            <Route path="/recettes" element={<Recettes />} />
            <Route path="/congelo" element={<Congelo />} />
            <Route path="/partage" element={<Partage />} />
            <Route path="/journal" element={<Journal />} />
          </Routes>
        </Suspense>
      </div>
      <BarreOnglets />
    </FournisseurSemaine>
  )
}

function BarreOnglets() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-bord bg-fond-carte/95 backdrop-blur zone-sure-bas">
      <ul className="mx-auto flex max-w-lg">
        {ONGLETS.map(({ vers, libelle, Icone }) => (
          <li key={vers} className="flex-1">
            <NavLink
              to={vers}
              end={vers === '/'}
              className={({ isActive }) =>
                `flex cible-tactile flex-col items-center justify-center gap-1 text-[0.7rem] ${
                  isActive ? 'text-accent' : 'text-texte-faible'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icone size={22} strokeWidth={isActive ? 2.4 : 1.8} aria-hidden />
                  <span>{libelle}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
