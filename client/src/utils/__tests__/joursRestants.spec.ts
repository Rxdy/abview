import { describe, it, expect } from 'vitest'
import { dateEnClair, joursRestants, msAvantMinuit } from '../joursRestants'

const le = (a: number, m: number, j: number, h = 10) => new Date(a, m - 1, j, h, 30)

describe('joursRestants', () => {
  it('compte les jours civils, quelle que soit l’heure', () => {
    expect(joursRestants('2026-12-25', le(2026, 12, 2, 0))).toBe(23)
    expect(joursRestants('2026-12-25', le(2026, 12, 2, 23))).toBe(23)
  })
  it('vaut 0 le jour même, négatif une fois passé', () => {
    expect(joursRestants('2026-12-02', le(2026, 12, 2))).toBe(0)
    expect(joursRestants('2026-12-01', le(2026, 12, 2))).toBe(-1)
  })
  it('ne se trompe pas au changement d’heure', () => {
    expect(joursRestants('2027-03-29', le(2027, 3, 27))).toBe(2)
    expect(joursRestants('2026-10-26', le(2026, 10, 24))).toBe(2)
  })
  it('rend null pour une date absente ou invalide', () => {
    expect(joursRestants(undefined, new Date())).toBeNull()
    expect(joursRestants('', new Date())).toBeNull()
    expect(joursRestants('demain', new Date())).toBeNull()
    expect(joursRestants('2026-02-30', new Date())).toBeNull()
  })
})

describe('msAvantMinuit', () => {
  it('rend la durée jusqu’au prochain minuit local', () => {
    expect(msAvantMinuit(new Date(2026, 11, 2, 23, 0, 0))).toBe(3_600_000)
    expect(msAvantMinuit(new Date(2026, 11, 2, 0, 0, 0))).toBe(86_400_000)
  })
})

describe('dateEnClair', () => {
  it('écrit la date en français', () => {
    expect(dateEnClair('2026-12-25')).toBe('25 décembre 2026')
  })
  it('garde le texte tel quel si la date est invalide, et rend vide si absent', () => {
    expect(dateEnClair('bientôt')).toBe('bientôt')
    expect(dateEnClair(undefined)).toBe('')
  })
})
