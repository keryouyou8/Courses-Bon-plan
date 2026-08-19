import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles/index.css'
import { journalise } from './lib/stockageLocal'

// Sur téléphone il n'y a pas de console : sans ce filet, une erreur en magasin
// ne laisse aucune trace. La page « Journal » relit ce qui est consigné ici.
window.addEventListener('error', (e) => void journalise(e.message, e.error?.stack))
window.addEventListener('unhandledrejection', (e) => void journalise('Promesse rejetée', e.reason))

createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
