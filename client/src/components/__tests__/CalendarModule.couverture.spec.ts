import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive, nextTick } from 'vue'
import CalendarModule from '../CalendarModule.vue'

const magasin = vi.hoisted(() => ({ store: null as any }))

vi.mock('../../stores/calendarStore', () => ({ useCalendarStore: () => magasin.store }))
vi.mock('../../stores/themeStore', () => ({ useThemeStore: () => ({ isDark: false }) }))

// Aujourd'hui = 10 juin 2026, 10 h : les dates des évènements ci-dessous s'y rapportent.
const AUJOURDHUI = '2026-06-10'

const monter = (evenements: any[]) => {
  magasin.store.allEvents = evenements
  return mount(CalendarModule, { global: { stubs: { BirthdayEffect: true } } })
}

describe('CalendarModule : cas limites des évènements', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 5, 10, 10, 0, 0))
    setActivePinia(createPinia())
    magasin.store = reactive({ loading: false, error: null, allEvents: [] as any[], fetchAll: vi.fn(), startPolling: vi.fn() })
    vi.spyOn(console, 'log').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    delete (window as any).stopBirthdayEffect
    delete (window as any).currentBirthdayPerson
    delete (window as any).currentBirthdayDate
  })

  it('ignore un évènement horodaté dont la date de début est invalide', () => {
    const w = monter([{ id: 'a', title: 'Invalide', start: 'nimporteTquoi' }])
    expect(w.text()).not.toContain('Invalide')
  })

  it('un évènement horodaté sans fin ou à fin invalide dure zéro : il ne couvre que son instant', () => {
    const w = monter([
      { id: 'a', title: 'SansFin', start: `${AUJOURDHUI}T09:00:00`, startTime: '09:00' },
      { id: 'b', title: 'FinInvalide', start: `${AUJOURDHUI}T09:30:00`, end: 'xxTyy', startTime: '09:30' },
    ])
    expect(w.text()).toContain('SansFin')
    expect(w.text()).toContain('FinInvalide')
  })

  it('une date de début sans heure incomplète ou non numérique est ignorée', () => {
    const w = monter([
      { id: 'a', title: 'Annee seule', start: '2026' },
      { id: 'b', title: 'Mois seul', start: '2026-06' },
      { id: 'c', title: 'Non numerique', start: '2026-xx-10' },
    ])
    for (const titre of ['Annee seule', 'Mois seul', 'Non numerique']) expect(w.text()).not.toContain(titre)
  })

  it('une date de début sans année est ignorée', () => {
    const w = monter([{ id: 'a', title: 'Sans annee', start: '-06-10' }])
    expect(w.text()).not.toContain('Sans annee')
  })

  it('affiche la plage de dates d’un évènement, sauf pour un anniversaire', () => {
    const w = monter([
      { id: 'a', title: 'Congrès', date: AUJOURDHUI, dateRange: 'Du 10 au 12 juin' },
      { id: 'b', title: 'Anniversaire de Zoé', date: AUJOURDHUI, dateRange: 'Plage cachée' },
    ])
    expect(w.text()).toContain('Du 10 au 12 juin')
    expect(w.text()).not.toContain('Plage cachée')
  })

  it('accepte un début { dateTime } sans heure dans la chaîne et une fin invalide', () => {
    const w = monter([
      { id: 'a', title: 'Objet', start: { dateTime: `${AUJOURDHUI}T08:00:00` }, end: { dateTime: `${AUJOURDHUI}T09:00:00` } },
      { id: 'b', title: 'FinCassee', start: AUJOURDHUI, end: 'xxTyy' },
    ])
    expect(w.text()).toContain('Objet')
    expect(w.text()).toContain('FinCassee')
  })

  it('un évènement planning dont le début n’a pas d’heure suit sa date', () => {
    const w = monter([
      { id: 'a', title: 'Planning ce jour', date: AUJOURDHUI, start: AUJOURDHUI },
      { id: 'b', title: 'Planning ailleurs', date: '2026-06-30', start: '2026-06-30' },
    ])
    expect(w.text()).toContain('Planning ce jour')
    expect(w.text()).not.toContain('Planning ailleurs')
  })

  it('sans titre ni résumé, la carte s’appelle « Événement » ; le résumé sert de titre', () => {
    const w = monter([
      { date: AUJOURDHUI },
      { id: 'r', summary: 'Résumé seul', date: AUJOURDHUI },
    ])
    expect(w.text()).toContain('Événement')
    expect(w.text()).toContain('Résumé seul')
  })

  it('réduit le titre d’un anniversaire au prénom, selon les trois formulations', () => {
    const w = monter([
      { id: 'a', title: 'Anniversaire de Paul', date: AUJOURDHUI },
      { id: 'b', summary: 'Anniversaire Marie', date: AUJOURDHUI },
      { id: 'c', title: "Julie's birthday", date: AUJOURDHUI },
      { id: 'd', title: 'Birthday of Sam', date: AUJOURDHUI },
      { id: 'e', title: 'Anniversaire', date: AUJOURDHUI },
    ])
    const texte = w.text()
    for (const nom of ['Paul', 'Marie', 'Julie', 'Sam']) expect(texte).toContain(nom)
    expect(texte).toContain('Anniversaire')
    expect(texte).not.toContain('Anniversaire de Paul')
  })

  it('une carte sans identifiant ni horaire s’affiche ; lieu et horaires suivent leur type', () => {
    const w = monter([
      { summary: 'Sans id', date: AUJOURDHUI, start: AUJOURDHUI, startTime: '14:00', endTime: '15:00', location: 'Lyon, France', type: 'sport' },
      { id: 'b', title: 'Fête', date: AUJOURDHUI, startTime: '12:00', location: 'Nantes, France', type: 'birthday' },
    ])
    expect(w.text()).toContain('Sans id')
    expect(w.text()).not.toContain('Lyon')
    expect(w.text()).toContain('Nantes')
    expect(w.text()).not.toContain('12:00')
  })

  it('affiche les heures seulement le premier jour d’un évènement horodaté sur plusieurs jours', () => {
    const w = monter([
      { id: 'a', title: 'Séjour', start: `${AUJOURDHUI}T22:00:00`, end: '2026-06-12T08:00:00', startTime: '22:00', endTime: '08:00' },
    ])
    expect(w.findAll('.event-time')).toHaveLength(1)
  })

  it('l’étiquette n’est pas répétée quand elle est égale au titre', () => {
    const w = monter([{ id: 'a', title: 'Poubelle', date: AUJOURDHUI, type: 'jaune' }])
    expect(w.find('.event-tag').exists() ? w.find('.event-tag').text() : '').not.toBe('Poubelle')
  })

  it('relance l’égalisation et la détection d’anniversaire quand les évènements changent', async () => {
    const w = monter([{ id: 'a', title: 'Premier', date: AUJOURDHUI }])
    await vi.advanceTimersByTimeAsync(1000)
    const arret = vi.fn()
    ;(window as any).stopBirthdayEffect = arret

    magasin.store.allEvents.push({ id: 'b', title: 'Second', date: AUJOURDHUI })
    await nextTick()
    await vi.advanceTimersByTimeAsync(1000)

    expect(w.text()).toContain('Second')
    expect(arret).toHaveBeenCalled()
  })

  it('ne cherche pas d’anniversaire tant que le calendrier se charge', async () => {
    monter([{ id: 'a', title: 'Premier', date: AUJOURDHUI }])
    await vi.advanceTimersByTimeAsync(1000)
    const arret = vi.fn()
    ;(window as any).stopBirthdayEffect = arret

    magasin.store.loading = true
    magasin.store.allEvents.push({ id: 'b', title: 'Second', date: AUJOURDHUI })
    await nextTick()
    await vi.advanceTimersByTimeAsync(1000)

    expect(arret).not.toHaveBeenCalled()
  })

  it('attend la fin du chargement avant de chercher les anniversaires', async () => {
    magasin.store.loading = true
    const w = monter([{ id: 'a', title: 'Anniversaire de Léa', date: AUJOURDHUI }])
    const evenement = vi.fn()
    document.addEventListener('birthday-detected', evenement)
    await vi.advanceTimersByTimeAsync(1200)
    expect(evenement).not.toHaveBeenCalled()

    magasin.store.loading = false
    await vi.advanceTimersByTimeAsync(1000)
    expect(evenement).toHaveBeenCalled()
    document.removeEventListener('birthday-detected', evenement)
    w.unmount()
  })
})
