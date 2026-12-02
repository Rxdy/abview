import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import CompteAReboursModule from '../CompteAReboursModule.vue'

describe('CompteAReboursModule', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 2, 12, 0))
  })
  afterEach(() => vi.useRealTimers())

  it('affiche les jours restants et le titre', () => {
    const w = mount(CompteAReboursModule, { props: { variante: 'petit', titre: 'Vacances de Noël', date: '2026-12-25' } })
    expect(w.text()).toContain('Vacances de Noël')
    expect(w.find('.rebours-nombre').text()).toBe('23')
    expect(w.find('.rebours-unite').text()).toBe('jours')
    expect(w.find('.rebours-date').exists()).toBe(false)
  })
  it('écrit « jour » au singulier', () => {
    const w = mount(CompteAReboursModule, { props: { date: '2026-12-03' } })
    expect(w.find('.rebours-unite').text()).toBe('jour')
    expect(w.find('.rebours-titre').exists()).toBe(false)
  })
  it('montre la date en clair dans la taille moyenne', () => {
    const w = mount(CompteAReboursModule, { props: { variante: 'moyen', date: '2026-12-25' } })
    expect(w.find('.rebours-date').text()).toBe('25 décembre 2026')
  })
  it('dit « C’est aujourd’hui ! » le jour même, « Terminé » ensuite', () => {
    expect(mount(CompteAReboursModule, { props: { date: '2026-12-02' } }).text()).toContain('C\'est aujourd\'hui !')
    expect(mount(CompteAReboursModule, { props: { date: '2026-12-01' } }).text()).toContain('Terminé')
  })
  it('demande une date tant qu’elle n’est pas réglée', () => {
    const w = mount(CompteAReboursModule, { props: { variante: 'moyen' } })
    expect(w.text()).toContain('Choisissez une date')
    expect(w.find('.rebours-date').exists()).toBe(false)
  })
  it('se met à jour seul après minuit', async () => {
    const w = mount(CompteAReboursModule, { props: { date: '2026-12-03' } })
    expect(w.find('.rebours-nombre').text()).toBe('1')
    await vi.advanceTimersByTimeAsync(12 * 3600 * 1000 + 2000)
    expect(w.text()).toContain('C\'est aujourd\'hui !')
    await vi.advanceTimersByTimeAsync(24 * 3600 * 1000) // le minuteur continue les jours suivants
    expect(w.text()).toContain('Terminé')
    w.unmount()
  })
})
