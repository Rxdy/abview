import QRCode from 'qrcode'

/** Longueur maximale du texte à encoder : au-delà, le code aurait trop de points pour se lire à distance. */
export const LONGUEUR_QR_MAX = 300

/**
 * Les points du QR code (vrai = point sombre), niveau de correction M. Rend null si le texte est vide, trop long
 * ou impossible à encoder : le module affiche alors une consigne au lieu d'un code illisible.
 */
export function matriceQr(texte: string | undefined): boolean[][] | null {
  const t = (texte ?? '').trim()
  if (!t || t.length > LONGUEUR_QR_MAX) return null
  try {
    const { size, data } = QRCode.create(t, { errorCorrectionLevel: 'M' }).modules
    return Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => Boolean(data[y * size + x])))
  } catch {
    return null
  }
}

/** Tracé SVG unique de tous les points sombres (un carré 1×1 par point), pour un `viewBox` de la taille de la matrice. */
export function traceQr(matrice: boolean[][]): string {
  return matrice.flatMap((ligne, y) => ligne.flatMap((sombre, x) => (sombre ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
}
