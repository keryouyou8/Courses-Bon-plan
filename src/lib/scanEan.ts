/**
 * Lecture d'un code-barres par la caméra.
 *
 * On privilégie `BarcodeDetector`, présent nativement sur Chrome Android :
 * c'est le décodeur du système, rapide et sans téléchargement. ZXing ne sert
 * que de repli pour les navigateurs qui ne l'exposent pas encore, notamment
 * Safari iOS.
 */

import { cleValide } from './ean'

type Detecteur = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type FabriqueDetecteur = new (options: { formats: string[] }) => Detecteur

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128']

export function scanNatifDisponible(): boolean {
  return 'BarcodeDetector' in globalThis
}

export interface Scan {
  arrete: () => void
}

/**
 * Démarre la caméra et appelle `surCode` au premier code-barres valide.
 * Renvoie de quoi tout arrêter — à appeler au démontage du composant, sinon
 * la caméra reste àllumée.
 */
export async function demarreScan(
  video: HTMLVideoElement,
  surCode: (ean: string) => void,
): Promise<Scan> {
  const flux = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment' },
  })
  video.srcObject = flux
  await video.play()

  const arreteFlux = () => {
    for (const piste of flux.getTracks()) piste.stop()
    video.srcObject = null
  }

  if (scanNatifDisponible()) {
    const Fabrique = (globalThis as unknown as { BarcodeDetector: FabriqueDetecteur })
      .BarcodeDetector
    const detecteur = new Fabrique({ formats: FORMATS })
    let actif = true

    const boucle = async () => {
      if (!actif) return
      try {
        for (const code of await detecteur.detect(video)) {
          const valeur = code.rawValue.replace(/\D/g, '')
          if (cleValide(valeur)) {
            actif = false
            arreteFlux()
            surCode(valeur)
            return
          }
        }
      } catch {
        // Une image illisible n'est pas une erreur : on retente a la suivante.
      }
      requestAnimationFrame(() => void boucle())
    }
    void boucle()

    return {
      arrete: () => {
        actif = false
        arreteFlux()
      },
    }
  }

  // Repli ZXing, chargé seulement s'il sert : c'est le plus gros morceau du bundle.
  const { BrowserMultiFormatReader } = await import('@zxing/browser')
  const lecteur = new BrowserMultiFormatReader()
  const controles = await lecteur.decodeFromVideoElement(video, (resultat) => {
    if (!resultat) return
    const valeur = resultat.getText().replace(/\D/g, '')
    if (cleValide(valeur)) {
      controles.stop()
      arreteFlux()
      surCode(valeur)
    }
  })

  return {
    arrete: () => {
      controles.stop()
      arreteFlux()
    },
  }
}
