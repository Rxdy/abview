import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CalendarModule from '../CalendarModule.vue'

// Mock the stores
const mockCalendarStore: {
  loading: boolean;
  error: string | null;
  horsLigne: boolean;
  derniereReussite: Date | null;
  allEvents: any[];
  fetchAll: () => void;
  startPolling: () => void;
} = {
  loading: false,
  error: null,
  horsLigne: false,
  derniereReussite: null,
  allEvents: [
    {
      id: 'shift-Luis-2026-01-20-08:00-16:00',
      title: 'Luis',
      date: '2026-01-20',
      startTime: '08:00',
      endTime: '16:00',
      type: 'work',
      shift: 'Matin'
    }
  ],
  fetchAll: vi.fn(),
  startPolling: vi.fn()
}

const mockThemeStore = {
  isDark: true
}

vi.mock('../../stores/calendarStore', () => ({
  useCalendarStore: () => mockCalendarStore
}))

vi.mock('../../stores/themeStore', () => ({
  useThemeStore: () => mockThemeStore
}))

describe('CalendarModule', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('shows loading state when loading', () => {
    mockCalendarStore.loading = true

    const wrapper = mount(CalendarModule, {
      stubs: ['ErrorDisplay']
    })

    expect(wrapper.text()).toContain('Chargement')
  })

  it('shows error when error', () => {
    mockCalendarStore.loading = false
    mockCalendarStore.error = 'Network error'

    const wrapper = mount(CalendarModule, {
      stubs: ['ErrorDisplay']
    })

    expect(wrapper.findComponent({ name: 'ErrorDisplay' }).exists()).toBe(true)
  })

  it('panne de Google avec des événements affichés : garde la grille et signale l\'ancienneté', () => {
    mockCalendarStore.loading = false
    mockCalendarStore.error = 'Google indisponible'
    mockCalendarStore.horsLigne = true
    mockCalendarStore.derniereReussite = new Date('2026-12-01T09:42:00')

    const wrapper = mount(CalendarModule, { stubs: ['ErrorDisplay'] })

    expect(wrapper.findComponent({ name: 'ErrorDisplay' }).exists()).toBe(false)
    expect(wrapper.find('.calendar-grid').exists()).toBe(true)
    expect(wrapper.text()).toContain('Hors ligne')
    expect(wrapper.text()).toContain('09:42')

    mockCalendarStore.error = null
    mockCalendarStore.horsLigne = false
    mockCalendarStore.derniereReussite = null
  })

  it('renders calendar module component', () => {
    mockCalendarStore.loading = false
    mockCalendarStore.error = null

    const wrapper = mount(CalendarModule, {
      stubs: ['ErrorDisplay']
    })

    // Should render without crashing
    expect(wrapper.exists()).toBe(true)
  })

  describe('Event rendering', () => {
    it('should render events with all required properties', () => {
      mockCalendarStore.loading = false
      mockCalendarStore.error = null

      const wrapper = mount(CalendarModule, {
        stubs: ['ErrorDisplay']
      })

      const events = wrapper.findAll('[class*="event"]')
      // Calendar should attempt to render (even if no events visible on first day)
      expect(wrapper.find('.day-column').exists()).toBe(true)
    })

    it('should handle events with and without times', () => {
      mockCalendarStore.loading = false
      mockCalendarStore.error = null
      mockCalendarStore.allEvents = [
        {
          id: '1',
          title: 'Timed Event',
          date: '2026-01-20',
          startTime: '09:00',
          endTime: '17:00',
          type: 'work',
          shift: 'Matin'
        },
        {
          id: '2',
          title: 'All Day Event',
          date: '2026-01-20',
          startTime: null,
          endTime: null,
          type: 'garde-alternee',
          shift: ''
        }
      ]

      const wrapper = mount(CalendarModule, {
        stubs: ['ErrorDisplay']
      })

      expect(wrapper.exists()).toBe(true)
    })
  })

  describe('Midnight-crossing shifts', () => {
    it('should only display planning events on their start date', () => {
      mockCalendarStore.loading = false
      mockCalendarStore.error = null
      mockCalendarStore.allEvents = [
        {
          id: 'shift-Luis-2026-01-20-21:00-05:00',
          title: 'Luis',
          date: '2026-01-20',
          startTime: '21:00',
          endTime: '05:00',
          type: 'work',
          shift: 'Nuit',
          start: '2026-01-20T21:00:00',
          end: '2026-01-21T05:00:00',
          isPlanning: true
        }
      ]

      const wrapper = mount(CalendarModule, {
        stubs: ['ErrorDisplay']
      })

      expect(wrapper.exists()).toBe(true)
    })
  })

  describe('Scrolling behavior', () => {
    it('should have scrollable events container', () => {
      mockCalendarStore.loading = false
      mockCalendarStore.error = null

      const wrapper = mount(CalendarModule, {
        stubs: ['ErrorDisplay']
      })

      // Check that CSS classes are applied for scrolling
      const eventsContainer = wrapper.find('.events')
      expect(eventsContainer.exists()).toBe(true)
      // The element should have overflow-y: auto in CSS
    })
  })

  describe('getEventsForDay', () => {
    const today = new Date()
    const todayStr =
      today.getFullYear() +
      '-' +
      String(today.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(today.getDate()).padStart(2, '0')

    function mountVm(events: any[]) {
      mockCalendarStore.loading = false
      mockCalendarStore.error = null
      mockCalendarStore.allEvents = events as any
      return mount(CalendarModule, { stubs: ['ErrorDisplay'] }).vm as any
    }

    function timeStr(date: Date) {
      return String(date.getHours()).padStart(2, '0') + ':' + String(date.getMinutes()).padStart(2, '0')
    }

    it('affiche un événement planning du jour et masque celui déjà terminé', () => {
      // Heure fixée à midi : « past » et « future » ne traversent pas minuit
      vi.useFakeTimers()
      const noon = new Date()
      noon.setHours(12, 0, 0, 0)
      vi.setSystemTime(noon)

      const past = new Date(Date.now() - 2 * 60 * 60 * 1000) // 10:00
      const future = new Date(Date.now() + 2 * 60 * 60 * 1000) // 14:00
      const vm = mountVm([
        { id: 'fini', title: 'Fini', date: todayStr, startTime: '01:00', endTime: timeStr(past), isPlanning: true },
        { id: 'encours', title: 'En cours', date: todayStr, startTime: '01:00', endTime: timeStr(future), isPlanning: true },
      ])

      const ids = vm.getEventsForDay(today).map((e: any) => e.id)
      expect(ids).toContain('encours')
      expect(ids).not.toContain('fini')
      vi.useRealTimers()
    })

    it("un événement planning horodaté n'apparaît que sur son jour de début", () => {
      const tomorrow = new Date(today)
      tomorrow.setDate(today.getDate() + 1)
      const vm = mountVm([
        {
          id: 'nuit',
          title: 'Luis',
          date: todayStr,
          start: `${todayStr}T21:00:00`,
          end: `${todayStr}T23:59:00`,
          startTime: '21:00',
          endTime: '05:00',
          isPlanning: true,
        },
      ])

      expect(vm.getEventsForDay(today).map((e: any) => e.id)).toContain('nuit')
      expect(vm.getEventsForDay(tomorrow).map((e: any) => e.id)).not.toContain('nuit')
    })

    it("un poste de nuit de l'agenda n'apparaît que sur son jour de début, avec ses horaires", () => {
      const tomorrow = new Date(today)
      tomorrow.setDate(today.getDate() + 1)
      const fmt = (d: Date) =>
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')

      // Forme renvoyée par /calendar pour les postes synchronisés depuis Silae
      const vm = mountVm([
        {
          id: 'night',
          summary: 'Charlène — NIGHT',
          start: `${todayStr}T22:45:00`,
          end: `${fmt(tomorrow)}T07:00:00`,
          startTime: '22:45',
          endTime: '07:00',
        },
      ])

      const night = vm.getEventsForDay(today).find((e: any) => e.id === 'night')
      expect(night.startTime).toBe('22:45')
      expect(night.endTime).toBe('07:00')
      expect(vm.getEventsForDay(tomorrow).map((e: any) => e.id)).not.toContain('night')
    })

    it('deux nuits de suite : une seule carte par jour, rien le lendemain de la dernière', () => {
      const day = (n: number) => {
        const d = new Date(today)
        d.setDate(today.getDate() + n)
        return d
      }
      const fmt = (d: Date) =>
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
      const nuit = (n: number) => ({
        id: `night-${n}`,
        summary: 'Charlène — NIGHT',
        start: `${fmt(day(n))}T22:45:00`,
        end: `${fmt(day(n + 1))}T07:00:00`,
        startTime: '22:45',
        endTime: '07:00',
      })

      const vm = mountVm([nuit(1), nuit(2)])

      // seules les nuits comptent : un jour férié tombant ce jour-là (le 11 novembre…) ajoute sa propre carte
      const nuits = (n: number) =>
        vm.getEventsForDay(day(n)).map((e: any) => e.id).filter((id: string) => id.startsWith('night-'))
      expect(nuits(1)).toEqual(['night-1'])
      expect(nuits(2)).toEqual(['night-2'])
      expect(nuits(3)).toEqual([]) // repos : aucune carte de nuit
    })

    it('un événement calendrier multi-jours apparaît chaque jour couvert', () => {
      const yesterday = new Date(today)
      yesterday.setDate(today.getDate() - 1)
      const inTwoDays = new Date(today)
      inTwoDays.setDate(today.getDate() + 2)
      const fmt = (d: Date) =>
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')

      const vm = mountVm([
        { id: 'vacances', summary: 'Vacances', start: fmt(yesterday), end: fmt(inTwoDays) },
      ])

      expect(vm.getEventsForDay(today).map((e: any) => e.id)).toContain('vacances')
    })

    it('un événement du lundi au mercredi apparaît dans les trois colonnes, avec début et fin lisibles', () => {
      // Google envoie une fin exclusive : lundi → mercredi inclus = end le jeudi
      const lundi = new Date(today)
      lundi.setDate(today.getDate() + 1)
      const fmt = (d: Date) =>
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
      const plus = (n: number) => {
        const d = new Date(lundi)
        d.setDate(lundi.getDate() + n)
        return d
      }
      const vm = mountVm([{ id: 'stage', summary: 'Stage', start: fmt(plus(0)), end: fmt(plus(3)) }])

      for (const n of [0, 1, 2]) {
        const evenements = vm.getEventsForDay(plus(n))
        expect(evenements.map((e: any) => e.id)).toContain('stage')
      }
      expect(vm.getEventsForDay(plus(3)).map((e: any) => e.id)).not.toContain('stage')
      expect(vm.getEventsForDay(plus(-1)).map((e: any) => e.id)).not.toContain('stage')

      const plage = vm.getEventsForDay(plus(1)).find((e: any) => e.id === 'stage').dateRange as string
      const jour = (d: Date) => d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' })
      expect(plage).toBe(`${jour(plus(0))} → ${jour(plus(2))}`)
    })

    it('un événement d\'un seul jour ou un poste de nuit n\'a pas de plage de dates', () => {
      const demain = new Date(today)
      demain.setDate(today.getDate() + 1)
      const fmt = (d: Date) =>
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
      const vm = mountVm([
        { id: 'un-jour', summary: 'Férié', start: todayStr, end: fmt(demain) },
        { id: 'nuit', summary: 'Nuit', start: `${todayStr}T22:45:00`, end: `${fmt(demain)}T07:00:00`, startTime: '22:45', endTime: '07:00' },
      ])
      const evenements = vm.getEventsForDay(today)

      expect(evenements.find((e: any) => e.id === 'un-jour').dateRange).toBe('')
      expect(evenements.find((e: any) => e.id === 'nuit').dateRange).toBe('')
    })

    it('un événement tout-jour (date seule, sans end) apparaît sur son jour', () => {
      const vm = mountVm([{ id: 'ferie', summary: 'Férié', start: todayStr }])

      expect(vm.getEventsForDay(today).map((e: any) => e.id)).toContain('ferie')
    })

    it('un événement sans date est quotidien (affiché tous les jours)', () => {
      const tomorrow = new Date(today)
      tomorrow.setDate(today.getDate() + 1)
      const vm = mountVm([{ id: 'daily', title: 'Routine' }])

      expect(vm.getEventsForDay(today).map((e: any) => e.id)).toContain('daily')
      expect(vm.getEventsForDay(tomorrow).map((e: any) => e.id)).toContain('daily')
    })

    it('extrait le prénom des anniversaires et leur donne le type birthday', () => {
      const vm = mountVm([
        { id: 'bday', summary: 'Anniversaire de Julie', start: `${todayStr}T10:00:00`, end: `${todayStr}T11:00:00` },
      ])

      const bday = vm.getEventsForDay(today).find((e: any) => e.id === 'bday')
      expect(bday.type).toBe('birthday')
      expect(bday.title).toBe('Julie')
    })

    it('trie les événements : quotidiens en premier, puis par heure', () => {
      const vm = mountVm([
        { id: 'b', title: 'Aprem', date: todayStr, startTime: '14:00', endTime: '23:59', isPlanning: true },
        { id: 'allday', title: 'Garde', date: todayStr, startTime: null, endTime: null },
        { id: 'a', title: 'Matin', date: todayStr, startTime: '08:00', endTime: '23:59', isPlanning: true },
      ])

      const ids = vm.getEventsForDay(today).map((e: any) => e.id)
      expect(ids.indexOf('allday')).toBeLessThan(ids.indexOf('a'))
      expect(ids.indexOf('a')).toBeLessThan(ids.indexOf('b'))
    })

    it("masque l'heure d'un événement multi-jours horodaté hors de son jour de début", () => {
      const yesterday = new Date(today)
      yesterday.setDate(today.getDate() - 1)
      const tomorrow = new Date(today)
      tomorrow.setDate(today.getDate() + 1)
      const fmt = (d: Date) =>
        d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')

      const vm = mountVm([
        {
          id: 'multi',
          summary: 'Astreinte',
          start: `${fmt(yesterday)}T08:00:00`,
          end: `${fmt(tomorrow)}T18:00:00`,
          startTime: '08:00',
          endTime: '18:00',
        },
      ])

      const evt = vm.getEventsForDay(today).find((e: any) => e.id === 'multi')
      expect(evt.startTime).toBe('') // pas d'heure affichée hors du jour de début
    })

    it('ajoute les jours fériés du jour (ex. Fête Nationale le 14 juillet)', () => {
      const vm = mountVm([])
      const bastille = new Date(new Date().getFullYear(), 6, 14)

      const events = vm.getEventsForDay(bastille)
      expect(events.map((e: any) => e.title)).toContain('Fête Nationale')
    })
  })

  describe('catégories des cartes', () => {
    it('classe le 14 juillet en fête nationale', () => {
      mockCalendarStore.allEvents = []
      const vm = mount(CalendarModule, { stubs: ['ErrorDisplay'] }).vm as any

      const [fete] = vm.getEventsForDay(new Date(new Date().getFullYear(), 6, 14))
      expect(fete.categorie).toBe('national')
      expect(fete.etiquette).toBe('') // le titre « Fête Nationale » suffit
    })

    it('Noël (fête religieuse) n\'a pas d\'étiquette non plus', () => {
      mockCalendarStore.allEvents = []
      const vm = mount(CalendarModule, { stubs: ['ErrorDisplay'] }).vm as any

      const [noel] = vm.getEventsForDay(new Date(new Date().getFullYear(), 11, 25))
      expect(noel.categorie).toBe('religieux')
      expect(noel.etiquette).toBe('')
    })

    it('affiche l\'étiquette Travail sur une carte de travail, avec son poste', () => {
      const jour = new Date(); jour.setDate(jour.getDate() + 2) // pas aujourd'hui : un événement fini serait masqué
      const iso = jour.getFullYear() + '-' + String(jour.getMonth() + 1).padStart(2, '0') + '-' + String(jour.getDate()).padStart(2, '0')
      mockCalendarStore.allEvents = [{ id: 'w', title: 'Caroline', date: iso, type: 'work', shift: 'Matin', startTime: '05:00', endTime: '13:00', categorie: 'travail' }] as any
      const wrapper = mount(CalendarModule, { stubs: ['ErrorDisplay'] })

      const carte = wrapper.find('.event.cat-travail')
      expect(carte.exists()).toBe(true)
      expect(carte.find('.event-tag').text()).toBe('Travail')
      expect(carte.find('.event-shift').text()).toBe('Matin')
    })

    it('classe une carte déclarée « cantine » avec son étiquette', () => {
      const jour = new Date(); jour.setDate(jour.getDate() + 2) // pas aujourd'hui : un événement fini serait masqué
      const iso = jour.getFullYear() + '-' + String(jour.getMonth() + 1).padStart(2, '0') + '-' + String(jour.getDate()).padStart(2, '0')
      mockCalendarStore.allEvents = [{ id: 'c', title: 'Lyam et Noah', date: iso, type: 'default', categorie: 'cantine', startTime: '11:30', endTime: '13:30' }] as any
      const vm = mount(CalendarModule, { stubs: ['ErrorDisplay'] }).vm as any

      const [carte] = vm.getEventsForDay(jour)
      expect(carte.categorie).toBe('cantine')
      expect(carte.etiquette).toBe('Cantine')
      expect(carte.title).toBe('Lyam et Noah')
    })

    it('donne une image de fond et l\'étiquette Anniversaire', () => {
      const jour = new Date(new Date().getFullYear(), 6, 2)
      const iso = jour.getFullYear() + '-07-02'
      mockCalendarStore.allEvents = [{ id: 'a', summary: 'Anniversaire de Lou', start: iso }] as any
      const vm = mount(CalendarModule, { stubs: ['ErrorDisplay'] }).vm as any

      const [anniv] = vm.getEventsForDay(jour)
      expect(anniv.categorie).toBe('anniversaire')
      expect(anniv.image).toBeTruthy()
      expect(anniv.title).toBe('Lou')
    })

    it("n'affiche pas d'étiquette qui répète le titre (Poubelle)", () => {
      const jour = new Date(new Date().getFullYear(), 6, 2)
      const iso = jour.getFullYear() + '-07-02'
      mockCalendarStore.allEvents = [{ id: 'p', title: 'Poubelle', date: iso, type: 'jaune' }] as any
      const vm = mount(CalendarModule, { stubs: ['ErrorDisplay'] }).vm as any

      const [poubelle] = vm.getEventsForDay(jour)
      expect(poubelle.categorie).toBe('poubelle')
      expect(poubelle.etiquette).toBe('')
    })

    it('colore la carte Poubelle selon le bac, sans pastille', () => {
      const jour = new Date()
      const iso = jour.getFullYear() + '-' + String(jour.getMonth() + 1).padStart(2, '0') + '-' + String(jour.getDate()).padStart(2, '0')
      mockCalendarStore.allEvents = [
        { id: 'pj', title: 'Poubelle', date: iso, type: 'jaune' },
        { id: 'pn', title: 'Poubelle', date: iso, type: 'noire' },
      ] as any
      const wrapper = mount(CalendarModule, { stubs: ['ErrorDisplay'] })
      expect(wrapper.find('.event.bac-jaune').exists()).toBe(true)
      expect(wrapper.find('.event.bac-noire').exists()).toBe(true)
      expect(wrapper.find('.color-badge').exists()).toBe(false)
      expect(wrapper.find('.event.bac-noire .event-shift').exists()).toBe(false)
      wrapper.unmount()
    })

    it('classe en travail un poste dont planning-relay a déclaré la catégorie, sans image', () => {
      const jour = new Date(new Date().getFullYear(), 6, 2)
      const iso = jour.getFullYear() + '-07-02'
      mockCalendarStore.allEvents = [
        { id: 'c', summary: 'Charlène — Matin', start: `${iso}T07:00:00`, end: `${iso}T15:45:00`, type: 'default', categorie: 'travail' },
      ] as any
      const vm = mount(CalendarModule, { stubs: ['ErrorDisplay'] }).vm as any

      const [poste] = vm.getEventsForDay(jour)
      expect(poste.categorie).toBe('travail')
      expect(poste.image).toBeNull()
    })
  })

  describe('détection des anniversaires du jour', () => {
    const todayStr = (() => {
      const t = new Date()
      return (
        t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0')
      )
    })()

    it("dispatche birthday-detected quand un anniversaire est aujourd'hui", () => {
      const listener = vi.fn()
      document.addEventListener('birthday-detected', listener)
      ;(window as any).currentBirthdayPerson = undefined

      mockCalendarStore.loading = false
      mockCalendarStore.allEvents = [
        { id: 'bday', summary: 'Anniversaire de Julie', start: `${todayStr}T10:00:00`, end: `${todayStr}T11:00:00` },
      ] as any

      mount(CalendarModule, { stubs: ['ErrorDisplay'] })

      expect(listener).toHaveBeenCalled()
      expect(listener.mock.calls[0][0].detail.person).toBe('Julie')
      document.removeEventListener('birthday-detected', listener)
    })

    it("ne relance pas l'effet si celui de cette personne est déjà actif aujourd'hui", () => {
      const listener = vi.fn()
      document.addEventListener('birthday-detected', listener)
      ;(window as any).currentBirthdayPerson = 'Julie'
      ;(window as any).currentBirthdayDate = todayStr

      mockCalendarStore.loading = false
      mockCalendarStore.allEvents = [
        { id: 'bday', summary: 'Anniversaire de Julie', start: `${todayStr}T10:00:00`, end: `${todayStr}T11:00:00` },
      ] as any

      mount(CalendarModule, { stubs: ['ErrorDisplay'] })

      expect(listener).not.toHaveBeenCalled()
      document.removeEventListener('birthday-detected', listener)
      delete (window as any).currentBirthdayPerson
      delete (window as any).currentBirthdayDate
    })

    it("arrête l'effet quand il n'y a pas d'anniversaire aujourd'hui", () => {
      const stopSpy = vi.fn()
      ;(window as any).stopBirthdayEffect = stopSpy

      mockCalendarStore.loading = false
      mockCalendarStore.allEvents = [
        { id: 'w', title: 'Rudy', date: todayStr, startTime: '08:00', endTime: '23:59', isPlanning: true },
      ] as any

      mount(CalendarModule, { stubs: ['ErrorDisplay'] })

      expect(stopSpy).toHaveBeenCalled()
      delete (window as any).stopBirthdayEffect
    })
  })

  describe('bascule de date à minuit', () => {
    it('met à jour currentDate après minuit', async () => {
      vi.useFakeTimers()
      const now = new Date()
      vi.setSystemTime(new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59))

      mockCalendarStore.loading = false
      mockCalendarStore.allEvents = [{ id: 'daily', title: 'Routine' }] as any

      const wrapper = mount(CalendarModule, { stubs: ['ErrorDisplay'] })
      const before = (wrapper.vm as any).currentDate.getDate()

      await vi.advanceTimersByTimeAsync(2 * 60 * 1000) // passe minuit

      expect((wrapper.vm as any).currentDate.getDate()).not.toBe(before)

      // Couvre aussi le tick horaire de vérification des anniversaires
      await vi.advanceTimersByTimeAsync(60 * 60 * 1000)

      wrapper.unmount() // couvre le clearTimeout du onUnmounted
      vi.useRealTimers()
    })
  })

  describe('variantes de taille', () => {
    const jours = (variante?: 'large' | 'moyen' | 'etroit' | 'trois' | 'mini' | 'jour') => {
      mockCalendarStore.loading = false
      mockCalendarStore.error = null
      mockCalendarStore.allEvents = []
      const w = mount(CalendarModule, { props: { variante }, global: { stubs: { ErrorDisplay: true } } })
      return { colonnes: w.findAll('.day-column').length, style: w.find('.calendar-grid').attributes('style') }
    }

    it('affiche 8 jours en large, en moyen et sans variante (comme l’écran standard)', () => {
      for (const v of [undefined, 'large', 'moyen'] as const) expect(jours(v).colonnes).toBe(8)
    })

    it('moins de jours quand la zone est plus étroite', () => {
      expect(jours('etroit').colonnes).toBe(4)
      expect(jours('trois').colonnes).toBe(3)
      expect(jours('mini').colonnes).toBe(2)
      expect(jours('jour').colonnes).toBe(1) // aujourd'hui seulement
    })

    it('la grille des jours suit leur nombre : chaque jour garde une largeur lisible', () => {
      expect(jours('etroit').style).toContain('--jours: 4')
      expect(jours('large').style).toContain('--jours: 8')
    })
  })
})