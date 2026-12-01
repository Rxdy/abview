import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DashboardView from '../DashboardView.vue'
import { useDashboardStore } from '../../stores/dashboardStore'

const montee = (placements: any[]) => {
  useDashboardStore().configuration = { nom: 'Essai', placements }
  return mount(DashboardView, {
    global: { stubs: { CalendarModule: true, WeatherModule: true, TasksModule: true, PhotosModule: true, NotificationModal: true } },
  })
}

describe('DashboardView : placements particuliers', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('un module inconnu de la configuration est ignoré, les autres s’affichent', () => {
    const w = montee([
      { id: 'x', module: 'disparu', x: 1, y: 1 },
      { id: 'meteo', module: 'meteo', x: 1, y: 6 },
    ])
    expect(w.findAll('[data-module]').map((e) => e.attributes('data-module'))).toEqual(['meteo'])
  })

  it('un module à plusieurs tailles reçoit la variante choisie', () => {
    const w = montee([{ id: 'taches', module: 'taches', x: 1, y: 1, variante: 'moyen' }])
    expect(w.find('[data-module=taches] tasks-module-stub').attributes('variante')).toBe('moyen')
  })

  it('sans variante choisie, il reçoit la première (la plus grande)', () => {
    const w = montee([{ id: 'taches', module: 'taches', x: 1, y: 1 }])
    expect(w.find('[data-module=taches] tasks-module-stub').attributes('variante')).toBe('large')
  })

  it('un réglage du module est transmis tel quel', () => {
    const w = montee([{ id: 'taches', module: 'taches', x: 1, y: 1, reglages: { listes: ['Rudy'] } }])
    expect(w.find('[data-module=taches] tasks-module-stub').attributes('listes')).toBe('Rudy')
  })

  it('la météo est toujours affichée (un seul créneau de rotation)', () => {
    const w = montee([{ id: 'meteo', module: 'meteo', x: 1, y: 6 }])
    expect(w.find('[data-module=meteo] weather-module-stub').exists()).toBe(true)
  })

  it('arrête le suivi de la configuration au démontage', () => {
    const arreter = vi.fn()
    const store = useDashboardStore()
    vi.spyOn(store, 'suivreConfiguration').mockReturnValue(arreter)
    const w = montee([{ id: 'meteo', module: 'meteo', x: 1, y: 6 }])
    w.unmount()
    expect(arreter).toHaveBeenCalledOnce()
  })
})
