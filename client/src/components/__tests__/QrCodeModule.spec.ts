import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import QrCodeModule from '../QrCodeModule.vue'

describe('QrCodeModule', () => {
  it('dessine le code du texte réglé', () => {
    const w = mount(QrCodeModule, { props: { variante: 'moyen', texte: 'https://exemple.fr' } })
    expect(w.find('svg').exists()).toBe(true)
    expect(w.find('path.qr-points').attributes('d')).toContain('M0 0h1v1h-1z')
    expect(w.find('svg').attributes('aria-label')).toContain('https://exemple.fr')
    expect(w.find('rect.qr-fond').exists()).toBe(true)
  })
  it('garde une marge de 4 points autour du code', () => {
    const w = mount(QrCodeModule, { props: { texte: 'a' } })
    const [x, y, l, h] = w.find('svg').attributes('viewBox')!.split(' ').map(Number)
    expect([x, y]).toEqual([-4, -4])
    expect(l).toBe(h)
  })
  it('donne une consigne quand le texte est vide', () => {
    const w = mount(QrCodeModule, { props: {} })
    expect(w.find('svg').exists()).toBe(false)
    expect(w.text()).toContain('choisissez le texte')
  })
})
