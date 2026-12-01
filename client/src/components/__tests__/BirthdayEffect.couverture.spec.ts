import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import BirthdayEffect from '../BirthdayEffect.vue'

describe('BirthdayEffect (cas limites)', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })
  afterEach(() => {
    ;(window as any).stopBirthdayEffect?.()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const annoncer = (detail: unknown) => document.dispatchEvent(new CustomEvent('birthday-detected', { detail }))

  it('un nom vide devant la date (« |2026-12-01 ») retombe sur « Quelqu’un »', () => {
    mount(BirthdayEffect)
    ;(window as any).showBirthdayEffect('|2026-12-01')
    expect((window as any).currentBirthdayPerson).toBe('Quelqu’un'.replace('’', "'"))
  })

  it('l’événement du calendrier sans mode test lance l’effet normal', () => {
    mount(BirthdayEffect)
    annoncer({ person: 'Léa' })
    expect((window as any).currentBirthdayPerson).toBe('Léa')
  })

  it('l’événement en mode test garde sa personne et s’arrête de lui-même', () => {
    mount(BirthdayEffect)
    annoncer({ person: 'Test Person', testMode: true })
    expect((window as any).currentBirthdayPerson).toBe('Test Person')
    vi.advanceTimersByTime(60_000)
    expect((window as any).currentBirthdayPerson).toBe('')
  })

  it('un événement sans personne est ignoré', () => {
    mount(BirthdayEffect)
    annoncer({})
    annoncer(null)
    expect((window as any).currentBirthdayPerson).toBe('')
  })
})
