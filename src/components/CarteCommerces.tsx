/**
 * Carte des commerces, sur fond OpenStreetMap.
 *
 * Chargée à la demande : MapLibre pèse plusieurs centaines de kilo-octets, et
 * la plupart des consultations (liste de courses, planning) n'en ont pas besoin.
 *
 * Les tuiles viennent des serveurs OpenStreetMap. Leur politique d'usage tolere
 * un trafic faible et exige l'attribution, présente en bas de carte. Une fois
 * affichées, elles restent en cache et la carte reste consultable sans réseau.
 */

import { useEffect, useRef } from 'react'
import type { Commerce } from '../lib/overpass'

interface Props {
  centre: { lat: number; lon: number }
  commerces: Commerce[]
}

const COULEURS: Record<string, string> = {
  boucherie: '#f87171',
  poissonnerie: '#60a5fa',
  primeur: '#4ade80',
  marche: '#fbbf24',
  supermarche: '#a78bfa',
  epicerie: '#9db3a7',
  autre: '#6b8578',
}

export default function CarteCommerces({ centre, commerces }: Props) {
  const conteneur = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let carte: { remove: () => void } | null = null
    let annule = false

    void (async () => {
      const maplibre = await import('maplibre-gl')
      await import('maplibre-gl/dist/maplibre-gl.css')
      if (annule || !conteneur.current) return

      const instance = new maplibre.Map({
        container: conteneur.current,
        center: [centre.lon, centre.lat],
        zoom: 14.5,
        attributionControl: { compact: true },
        style: {
          version: 8,
          sources: {
            osm: {
              type: 'raster',
              tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
              tileSize: 256,
              maxzoom: 19,
              attribution: '© contributeurs OpenStreetMap',
            },
          },
          layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
        },
      })
      carte = instance

      // Le domicile, pour se repérer.
      new maplibre.Marker({ color: '#eef4f0' })
        .setLngLat([centre.lon, centre.lat])
        .setPopup(new maplibre.Popup().setText('35 rue Championnet'))
        .addTo(instance)

      for (const c of commerces) {
        new maplibre.Marker({ color: COULEURS[c.categorie] ?? COULEURS.autre })
          .setLngLat([c.lon, c.lat])
          .setPopup(
            new maplibre.Popup().setText(
              `${c.nom} · ${c.categorie}${c.halal ? ' · halal (OSM)' : ''} · ${c.distanceM} m`,
            ),
          )
          .addTo(instance)
      }
    })()

    return () => {
      annule = true
      carte?.remove()
    }
  }, [centre, commerces])

  return (
    <div
      ref={conteneur}
      className="h-72 w-full overflow-hidden rounded-[--radius-carte] border border-bord"
      role="application"
      aria-label="Carte des commerces autour du domicile"
    />
  )
}
