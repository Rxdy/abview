import { describe, it, expect, vi, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import EventsSlide from '../annual-recap/EventsSlide.vue'
import UserStatsSlide from '../annual-recap/UserStatsSlide.vue'
import TasksSlide from '../annual-recap/TasksSlide.vue'
import WeatherSlide from '../annual-recap/WeatherSlide.vue'
import TheWelcome from '../TheWelcome.vue'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('EventsSlide : mois sans évènement', () => {
  it("affiche 0 évènement quand le mois sélectionné n'a aucune entrée", async () => {
    vi.useFakeTimers()
    const wrapper = mount(EventsSlide, { props: { eventsByMonth: {}, totalEvents: 0 } as never })
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.text()).toContain('0 événement')
  })
})

describe('Couleurs de repli des slides', () => {
  it('UserStatsSlide : un utilisateur inconnu reçoit la couleur grise', () => {
    const wrapper = mount(UserStatsSlide, {
      props: { topUsersByTasks: [{ user: 'Inconnu', totalCreated: 1, totalCompleted: 1, completionRate: 100 }] } as never,
    })
    expect(wrapper.find('.user-avatar').attributes('style')).toContain('102, 102, 102')
  })

  it('TasksSlide : une liste inconnue reçoit la couleur grise', () => {
    const wrapper = mount(TasksSlide, {
      props: {
        totalTasksCreated: 1,
        totalTasksCompleted: 1,
        tasksByList: [{ listId: 'x', listTitle: 'Autre', created: 1, completed: 1, completionRate: 100 }],
      } as never,
    })
    expect(wrapper.html()).toContain('102, 102, 102')
  })
})

describe('WeatherSlide : valeurs de repli', () => {
  const base = { pastYear: 2025, averageTemp: 15, sunnyDays: 10, rainyDays: 5, weatherDescription: 'doux', isFullscreen: false }

  it('sans statistiques : records estimés à partir de la moyenne', () => {
    const wrapper = mount(WeatherSlide, { props: { ...base, weatherStats: null } as never })
    const texte = wrapper.text()
    expect(texte).toContain('Été')
    expect(texte).toContain('Automne')
    expect(texte).toContain('Aucune pluie')
    expect(texte).toContain('07:30')
    expect(texte).toContain('18:30')
  })

  it("sans jour de pluie : pas de date ni de description de pluie, et lever/coucher fournis", () => {
    const jour = { date: '2025-03-01', tempMin: 1, tempMax: 10, feelsLike: 8, humidity: 50, windSpeed: 10, windGust: 20, precip: 0, description: 'sec', sunrise: '06:45', sunset: '19:15' }
    const wrapper = mount(WeatherSlide, { props: { ...base, weatherStats: { days: [jour] } } as never })
    const texte = wrapper.text()
    expect(texte).toContain('Aucune pluie')
    expect(texte).toContain('06:45')
    expect(texte).toContain('19:15')
  })

  it('retient les jours extrêmes quel que soit leur ordre dans l’année', () => {
    const jour = (date: string, tempMax: number, precip: number) =>
      ({ date, tempMin: 0, tempMax, feelsLike: tempMax, humidity: 50, windSpeed: 10, windGust: 20, precip, description: 'x', sunrise: '06:00', sunset: '20:00' })
    // chaud, froid, tiède : chaque comparaison tombe tour à tour des deux côtés
    const days = [jour('2025-07-01', 35, 0), jour('2025-01-01', -5, 30), jour('2025-04-01', 12, 10)]
    const wrapper = mount(WeatherSlide, { props: { ...base, weatherStats: { days } } as never })
    const texte = wrapper.text()
    expect(texte).toContain('-5°C')
    expect(texte).toContain('35°C')
    expect(texte).toContain('30mm')
  })

  it("une date vide pour le jour le plus pluvieux retombe sur « Automne »", () => {
    const jour = { date: '', tempMin: 1, tempMax: 10, feelsLike: 8, humidity: 50, windSpeed: 10, windGust: 20, precip: 5, description: 'pluie', sunrise: '06:45', sunset: '19:15' }
    const wrapper = mount(WeatherSlide, { props: { ...base, weatherStats: { days: [jour] } } as never })
    expect(wrapper.text()).toContain('Automne')
  })
})

describe('TheWelcome', () => {
  it("ouvre le README dans l'éditeur au clic", async () => {
    const fetchMock = vi.fn().mockResolvedValue({})
    vi.stubGlobal('fetch', fetchMock)
    const wrapper = mount(TheWelcome)
    await wrapper.find('a[href="javascript:void(0)"]').trigger('click')
    expect(fetchMock).toHaveBeenCalledWith('/__open-in-editor?file=README.md')
  })
})
