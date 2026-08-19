import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Cloudflare Pages sert l'app a la racine du domaine.
const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icone.svg'],
      manifest: {
        name: 'Courses & Bon Plan',
        short_name: 'Bon Plan',
        description:
          'Batch cooking, courses malines et bons plans autour du 18e — hors-ligne, sans compte.',
        lang: 'fr',
        start_url: base,
        scope: base,
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0f1613',
        theme_color: '#0f1613',
        // Permet d'envoyer une fiche produit depuis le navigateur vers l'app
        // (bouton « Partager » d'un site marchand) -> page /partage.
        share_target: {
          action: '/partage',
          method: 'GET',
          params: { title: 'title', text: 'text', url: 'url' },
        },
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        // Ces morceaux ne servent qu'a l'ouverture d'un écran précis (carte,
        // scanner, OCR). Les précharger imposerait plusieurs mégaoctets a
        // l'installation, sur des données mobiles, pour des fonctions qui ne
        // servent pas tous les jours. Ils sont mis en cache au premier usage.
        globIgnores: ['**/maplibre-gl-*.js', '**/esm-*.js', '**/tesseract*'],
        maximumFileSizeToCacheInBytes: 3_000_000,
        // Les API ouvertes sont mises en cache pour rester consultables en magasin,
        // meme sans reseau (sous-sol de supermarche, forfait epuise...).
        runtimeCaching: [
          {
            // Les morceaux exclus du préchargement : gardés des le premier usage.
            urlPattern: ({ sameOrigin, url }: { sameOrigin: boolean; url: URL }) =>
              sameOrigin && url.pathname.startsWith('/assets/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'morceaux-differes',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 90 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Fond de carte OpenStreetMap : consultable hors-ligne une fois vu.
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'tuiles-osm',
              expiration: { maxEntries: 400, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/(overpass-api\.de|overpass\.kumi\.systems)\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'osm-overpass',
              expiration: { maxEntries: 40, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/prices\.openfoodfacts\.org\/.*/i,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'open-prices',
              expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 7 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/(world|fr)\.openfoodfacts\.org\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'open-food-facts',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
