import { describe, it, expect, vi } from 'vitest'
import QRCode from 'qrcode'
import { LONGUEUR_QR_MAX, matriceQr, traceQr } from '../matriceQr'

describe('matriceQr', () => {
  it('rend une matrice carrée de points pour un texte', () => {
    const m = matriceQr('https://exemple.fr')!
    expect(m.length).toBeGreaterThanOrEqual(21)
    expect(m.every((l) => l.length === m.length)).toBe(true)
    expect(m[0]![0]).toBe(true) // coin du motif de repérage
  })
  it('rend null pour un texte vide, absent ou trop long', () => {
    expect(matriceQr(undefined)).toBeNull()
    expect(matriceQr('   ')).toBeNull()
    expect(matriceQr('a'.repeat(LONGUEUR_QR_MAX + 1))).toBeNull()
  })
  it('rend null si le texte ne peut pas être encodé', () => {
    expect(matriceQr('a'.repeat(LONGUEUR_QR_MAX))).not.toBeNull()
    vi.spyOn(QRCode, 'create').mockImplementationOnce(() => {
      throw new Error('trop de données')
    })
    expect(matriceQr('texte')).toBeNull()
  })
})

describe('traceQr', () => {
  it('dessine un carré par point sombre', () => {
    expect(traceQr([[true, false], [false, true]])).toBe('M0 0h1v1h-1zM1 1h1v1h-1z')
  })
})
