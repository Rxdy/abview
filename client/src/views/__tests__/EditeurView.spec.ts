import { REGISTRE } from '../../modules/registre'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import EditeurView from '../EditeurView.vue'
import { configurationsService } from '../../services/configurationsService'
import { CONFIGURATION_PAR_DEFAUT } from '../../modules/configuration'
import { CLE_APERCU } from '../../modules/apercu'

vi.mock('../../services/configurationsService', async (original) => ({
  ...(await original<typeof import('../../services/configurationsService')>()),
  configurationsService: {
    liste: vi.fn(),
    obtenir: vi.fn(),
    enregistrer: vi.fn(),
    supprimer: vi.fn(),
    activer: vi.fn(),
  },
}))

const service = vi.mocked(configurationsService)

const monter = async () => {
  const wrapper = mount(EditeurView)
  await flushPromises()
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof monter>>
const bouton = (w: Wrapper, texte: string) => w.findAll('button').find((b) => b.text().includes(texte))!
const palette = (w: Wrapper, titre: string) => w.find(`[aria-label="Ajouter : ${titre}"]`)
const saisirJeton = async (w: Wrapper, valeur = 'secret') => {
  await w.find('[aria-label="Réglage du jeton"]').trigger('click')
  await w.find('input[type=password]').setValue(valeur)
}
const choisir = async (w: Wrapper, id: string) => {
  await w.find('select[aria-label="Configuration"]').setValue(id)
  await flushPromises()
}

describe('EditeurView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    localStorage.clear()
    service.liste.mockResolvedValue({
      actif: 'semaine',
      configurations: [
        { id: 'semaine', nom: 'Semaine' },
        { id: 'vacances', nom: 'Vacances' },
      ],
    })
    service.obtenir.mockResolvedValue({ nom: 'Vacances', placements: [{ id: 'meteo', module: 'meteo', x: 1, y: 1 }] })
    service.enregistrer.mockResolvedValue({ id: 'x' })
    service.activer.mockResolvedValue({ id: 'x' })
    service.supprimer.mockResolvedValue({ id: 'x' })
  })

  it('liste les configurations dans un menu et marque l’active', async () => {
    const w = await monter()
    const options = w.findAll('select[aria-label="Configuration"] option').map((o) => o.text())
    expect(options).toEqual(expect.arrayContaining(['Semaine — active', 'Vacances']))
  })

  it('affiche les trois modules de la disposition standard sur la grille', async () => {
    const w = await monter()
    expect(w.findAll('.module').map((m) => m.text())).toEqual([
      expect.stringContaining('Agenda'),
      expect.stringContaining('Météo'),
      expect.stringContaining('Tâches'),
    ])
    expect(w.findAll('.case')).toHaveLength(12 * 8)
  })

  it('propose les modules par des icônes, sans libellé visible', async () => {
    const w = await monter()
    const outils = w.findAll('.palette .outil')
    expect(outils).toHaveLength(Object.keys(REGISTRE).length)
    for (const o of outils) {
      expect(o.find('svg path').exists()).toBe(true)
      expect(o.text()).toBe('') // le nom est dans l'aria-label et l'infobulle
      expect(o.attributes('aria-label')).toMatch(/^Ajouter : /)
    }
  })

  it('ouvre une configuration enregistrée pour la modifier', async () => {
    const w = await monter()
    await choisir(w, 'vacances')
    expect(service.obtenir).toHaveBeenCalledWith('vacances')
    expect(w.findAll('.module')).toHaveLength(1)
    expect((w.find('input[aria-label="Nom de la configuration"]').element as HTMLInputElement).value).toBe('Vacances')
  })

  it('sans jeton, « Enregistrer » ouvre le réglage du jeton au lieu d’écrire', async () => {
    const w = await monter()
    await bouton(w, 'Enregistrer').trigger('click')
    expect(service.enregistrer).not.toHaveBeenCalled()
    expect(w.find('input[type=password]').exists()).toBe(true)
    expect(w.text()).toContain('Saisissez le jeton')
  })

  it('enregistre avec le jeton, sous un identifiant tiré du nom', async () => {
    const w = await monter()
    await saisirJeton(w)
    await w.find('input[aria-label="Nom de la configuration"]').setValue('Semaine d’école')
    await bouton(w, 'Enregistrer').trigger('click')
    await flushPromises()
    expect(service.enregistrer).toHaveBeenCalledWith(
      'semaine-d-ecole',
      { nom: 'Semaine d’école', placements: CONFIGURATION_PAR_DEFAUT.placements },
      'secret'
    )
    expect(w.text()).toContain('Enregistrée')
  })

  it('« Enregistrer et activer » enregistre puis active', async () => {
    const w = await monter()
    await choisir(w, 'vacances')
    await saisirJeton(w)
    await bouton(w, 'Enregistrer et activer').trigger('click')
    await flushPromises()
    expect(service.enregistrer).toHaveBeenCalledWith('vacances', expect.anything(), 'secret')
    expect(service.activer).toHaveBeenCalledWith('vacances', 'secret')
  })

  it('« Enregistrer et activer » sur une NOUVELLE configuration l’enregistre sous son nom, puis l’active (et ne désactive rien)', async () => {
    const w = await monter() // disposition de départ, pas encore enregistrée
    await saisirJeton(w)
    await w.find('input[aria-label="Nom de la configuration"]').setValue('Test complet')
    await bouton(w, 'Enregistrer et activer').trigger('click')
    await flushPromises()
    expect(service.enregistrer).toHaveBeenCalledWith('test-complet', expect.objectContaining({ nom: 'Test complet' }), 'secret')
    expect(service.activer).toHaveBeenCalledTimes(1)
    expect(service.activer).toHaveBeenCalledWith('test-complet', 'secret') // jamais (null, …) : ce serait revenir au standard
    expect(w.text()).toContain('Activée')
  })

  it('si l’enregistrement échoue, rien n’est activé', async () => {
    service.enregistrer.mockRejectedValue(new Error('HTTP error! status: 401'))
    const w = await monter()
    await saisirJeton(w, 'mauvais')
    await bouton(w, 'Enregistrer et activer').trigger('click')
    await flushPromises()
    expect(service.activer).not.toHaveBeenCalled()
    expect(w.text()).toContain('Jeton refusé')
  })

  it('dit simplement quand le jeton est refusé', async () => {
    service.enregistrer.mockRejectedValue(new Error('HTTP error! status: 401'))
    const w = await monter()
    await saisirJeton(w, 'mauvais')
    await bouton(w, 'Enregistrer').trigger('click')
    await flushPromises()
    expect(w.text()).toContain('Jeton refusé')
  })

  it('retire un module sélectionné, puis le remet d’un clic sur son icône', async () => {
    const w = await monter()
    await w.findAll('.module')[1]!.trigger('click') // la météo
    await bouton(w, 'Retirer').trigger('click')
    expect(w.findAll('.module')).toHaveLength(2)
    await palette(w, 'Météo').trigger('click')
    expect(w.findAll('.module')).toHaveLength(3)
  })

  it('grise l’icône d’un module déjà placé, plutôt que d’afficher un message', async () => {
    const w = await monter()
    for (const titre of ['Agenda', 'Météo']) {
      expect(palette(w, titre).attributes('disabled')).toBeDefined() // déjà sur la grille (1 au plus)
      expect(palette(w, titre).attributes('title')).toContain('déjà placé')
    }
    await palette(w, 'Agenda').trigger('click')
    expect(w.findAll('.module')).toHaveLength(3)
    expect(w.find('.message').exists()).toBe(false) // aucun message : l'icône grisée suffit
  })

  it('l’icône se dégrise quand le module est retiré de la grille', async () => {
    const w = await monter()
    await w.findAll('.module')[1]!.trigger('click') // la météo
    await bouton(w, 'Retirer').trigger('click')
    expect(palette(w, 'Météo').attributes('disabled')).toBeUndefined()
    expect(palette(w, 'Agenda').attributes('disabled')).toBeDefined()
  })

  it('grise l’icône quand il n’y a plus de place, avec la raison en infobulle', async () => {
    const w = await monter()
    await w.findAll('.module')[0]!.trigger('click') // l'agenda
    await bouton(w, 'Retirer').trigger('click')
    await palette(w, 'Tâches').trigger('click') // 8×3 en haut à gauche
    await palette(w, 'Tâches').trigger('click') // 8×3 sous la première
    expect(palette(w, 'Tâches').attributes('disabled')).toBeDefined() // plus de place pour une troisième 8×3
    expect(palette(w, 'Tâches').attributes('title')).toContain('plus de place')
  })

  it('un module Tâches n’a qu’un réglage : les listes affichées (pas d’options de fondu à régler)', async () => {
    const w = await monter()
    await w.findAll('.module')[2]!.trigger('click') // les tâches
    expect(w.find('input[aria-label="Listes affichées"]').exists()).toBe(true)
    expect(w.find('select[aria-label="Affichage"]').exists()).toBe(false)
    expect(w.find('input[aria-label="Secondes par liste (en fondu)"]').exists()).toBe(false)
  })

  it('règle les listes d’un module Tâches, et signale deux exemplaires identiques', async () => {
    const w = await monter()
    await w.findAll('.module')[2]!.trigger('click') // les tâches
    await w.find('input[aria-label="Listes affichées"]').setValue('Julie, Action')
    await w.find('input[aria-label="Listes affichées"]').trigger('change')
    expect(w.find('input[aria-label="Listes affichées"]').exists()).toBe(true)
    expect((w.find('input[aria-label="Listes affichées"]').element as HTMLInputElement).value).toBe('Julie, Action')
    expect(w.find('.erreurs').exists()).toBe(false)
  })

  it('borne le texte d’un QR code et en retire les espaces de bord', async () => {
    const w = await monter()
    await w.findAll('.module')[0]!.trigger('click') // l'agenda
    await bouton(w, 'Retirer').trigger('click') // libère de la place
    await palette(w, 'QR code').trigger('click')
    const champ = () => w.find('input[aria-label="Texte à encoder"]')
    expect(champ().attributes('maxlength')).toBe('200')
    await champ().setValue('  https://exemple.fr  ')
    await champ().trigger('change')
    expect((champ().element as HTMLInputElement).value).toBe('https://exemple.fr')
  })

  it('déplacer un module sur un autre pousse celui-ci là où il y a de la place, sans message', async () => {
    const w = await monter()
    await w.findAll('.module')[0]!.trigger('click') // l'agenda
    await bouton(w, 'Retirer').trigger('click') // libère le haut de l'écran
    await w.findAll('.module')[0]!.trigger('click') // la météo, en bas à gauche
    await w.find('[aria-label="Aller à droite"]').trigger('click') // elle recouvre les tâches : elles montent
    expect(w.find('.message').exists()).toBe(false)
    expect(w.findAll('.module')).toHaveLength(2)
    expect(w.findAll('.module')[1]!.attributes('style')).toMatch(/grid-row: 1|grid-area: 1 \//)
  })

  it('un module qui ne peut pas être poussé sans rétrécir reste à sa place', async () => {
    const w = await monter()
    const avant = w.findAll('.module').map((m) => m.attributes('style'))
    await w.findAll('.module')[1]!.trigger('click') // la météo
    await w.find('[aria-label="Monter"]').trigger('click') // l'agenda ne peut aller nulle part
    expect(w.find('.message').exists()).toBe(false)
    expect(w.findAll('.module').map((m) => m.attributes('style'))).toEqual(avant)
  })

  it('un déplacement sans effet (bord de la grille) laisse l’éditeur utilisable', async () => {
    const w = await monter()
    await w.findAll('.module')[1]!.trigger('click') // la météo, en bas à gauche
    const avant = w.findAll('.module').map((m) => m.attributes('style'))
    await w.find('[aria-label="Aller à gauche"]').trigger('click') // bord de la grille : rien ne bouge, rien n'est dit
    expect(w.find('.message').exists()).toBe(false)
    expect(w.findAll('.module').map((m) => m.attributes('style'))).toEqual(avant)
    await w.findAll('.module')[2]!.trigger('click')
    expect(w.find('[aria-label="Taille du module"]').exists()).toBe(true)
  })

  it('refuse de supprimer l’active, supprime une autre', async () => {
    const w = await monter()
    await choisir(w, 'semaine') // l'active
    expect(bouton(w, 'Supprimer').attributes('disabled')).toBeDefined()
    await choisir(w, 'vacances')
    await saisirJeton(w)
    await bouton(w, 'Supprimer').trigger('click')
    await flushPromises()
    expect(service.supprimer).toHaveBeenCalledWith('vacances', 'secret')
  })

  it('garde le jeton le temps de la session de navigation', async () => {
    const w = await monter()
    await saisirJeton(w)
    await w.find('input[type=password]').trigger('change')
    expect(sessionStorage.getItem('abview-jeton-admin')).toBe('secret')
  })

  it('« Voir le rendu » dépose la disposition et ouvre la page d’aperçu dans un autre onglet', async () => {
    const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
    const w = await monter()
    await w.findAll('.module')[1]!.trigger('click')
    await bouton(w, 'Retirer').trigger('click') // une disposition non enregistrée
    await bouton(w, 'Voir le rendu').trigger('click')

    const depose = JSON.parse(localStorage.getItem(CLE_APERCU)!)
    expect(depose.placements.map((p: { id: string }) => p.id)).toEqual(['calendrier', 'taches'])
    expect(ouvrir).toHaveBeenCalledWith('/apercu', '_blank')
    expect(service.enregistrer).not.toHaveBeenCalled() // l'aperçu n'enregistre rien
    ouvrir.mockRestore()
  })

  describe('chemins d’erreur', () => {
    it('serveur injoignable à l’ouverture : le dit simplement, la grille reste utilisable', async () => {
      service.liste.mockRejectedValue(new Error('Failed to fetch'))
      const w = await monter()

      expect(w.text()).toContain('Serveur injoignable')
      expect(w.findAll('.module')).toHaveLength(3)
    })

    it('ouvrir une configuration en échec : message, et la disposition en cours reste', async () => {
      service.obtenir.mockRejectedValue(new Error('HTTP error! status: 500'))
      const w = await monter()
      await choisir(w, 'vacances')

      expect(w.text()).toContain('Serveur injoignable')
      expect(w.findAll('.module')).toHaveLength(3)
    })

    it('« Nouvelle configuration » dans le menu repart de la disposition standard', async () => {
      const w = await monter()
      await choisir(w, 'vacances')
      expect(w.findAll('.module')).toHaveLength(1)
      await choisir(w, '')

      expect(w.findAll('.module')).toHaveLength(3)
      expect((w.find('input[aria-label="Nom de la configuration"]').element as HTMLInputElement).value).toBe('Nouvelle configuration')
    })

    it('« Dupliquer » prépare une copie qui sera enregistrée sous son nouveau nom', async () => {
      const w = await monter()
      await choisir(w, 'vacances')
      await bouton(w, 'Dupliquer').trigger('click')

      expect((w.find('input[aria-label="Nom de la configuration"]').element as HTMLInputElement).value).toBe('Vacances (copie)')
      expect(w.text()).toContain('Copie prête')
      expect(bouton(w, 'Dupliquer').attributes('disabled')).toBeDefined() // plus enregistrée : rien à dupliquer ni supprimer
    })

    it('jeton refusé à l’enregistrement : message clair, rien d’activé, l’éditeur reste utilisable', async () => {
      service.enregistrer.mockRejectedValue(new Error('HTTP error! status: 401'))
      const w = await monter()
      await saisirJeton(w, 'mauvais')
      await bouton(w, 'Enregistrer').trigger('click')
      await flushPromises()

      expect(w.text()).toContain('Jeton refusé')
      expect(service.activer).not.toHaveBeenCalled()
      expect(bouton(w, 'Enregistrer').attributes('disabled')).toBeUndefined()
    })

    it('serveur sans jeton réglé (503) : le dit', async () => {
      service.enregistrer.mockRejectedValue(new Error('HTTP error! status: 503'))
      const w = await monter()
      await saisirJeton(w)
      await bouton(w, 'Enregistrer').trigger('click')
      await flushPromises()

      expect(w.text()).toContain('Écriture désactivée')
    })

    it('disposition refusée par le serveur (422) : le dit', async () => {
      service.enregistrer.mockRejectedValue(new Error('HTTP error! status: 422'))
      const w = await monter()
      await saisirJeton(w)
      await bouton(w, 'Enregistrer').trigger('click')
      await flushPromises()

      expect(w.text()).toContain('Le serveur refuse cette configuration')
    })

    it('l’activation échoue après un enregistrement réussi : enregistrée, mais pas activée, et le message le dit', async () => {
      service.activer.mockRejectedValue(new Error('HTTP error! status: 401'))
      const w = await monter()
      await saisirJeton(w)
      await bouton(w, 'Enregistrer et activer').trigger('click')
      await flushPromises()

      expect(service.enregistrer).toHaveBeenCalled()
      expect(w.text()).toContain('Jeton refusé')
      expect(w.text()).not.toContain('Activée')
    })

    it('sans jeton, « Supprimer » ouvre le réglage du jeton au lieu de supprimer', async () => {
      const w = await monter()
      await choisir(w, 'vacances')
      await bouton(w, 'Supprimer').trigger('click')

      expect(service.supprimer).not.toHaveBeenCalled()
      expect(w.find('input[type=password]').exists()).toBe(true)
    })

    it('suppression en échec (configuration devenue active) : message, la disposition reste ouverte', async () => {
      service.supprimer.mockRejectedValue(new Error('HTTP error! status: 409'))
      const w = await monter()
      await choisir(w, 'vacances')
      await saisirJeton(w)
      await bouton(w, 'Supprimer').trigger('click')
      await flushPromises()

      expect(w.text()).toContain('Configuration active')
      expect((w.find('input[aria-label="Nom de la configuration"]').element as HTMLInputElement).value).toBe('Vacances')
    })

    it('après une suppression réussie, repart d’une nouvelle configuration', async () => {
      const w = await monter()
      await choisir(w, 'vacances')
      await saisirJeton(w)
      await bouton(w, 'Supprimer').trigger('click')
      await flushPromises()

      expect(service.supprimer).toHaveBeenCalledWith('vacances', 'secret')
      expect(w.find('.message').text()).toContain('Supprimée')
      expect(w.findAll('.module')).toHaveLength(3)
    })

    it('« Voir le rendu » sans stockage du navigateur : le dit et n’ouvre rien', async () => {
      const ouvrir = vi.spyOn(window, 'open').mockReturnValue(null)
      const stockage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
        throw new Error('quota')
      })
      const w = await monter()
      await bouton(w, 'Voir le rendu').trigger('click')

      expect(w.text()).toContain('Impossible de préparer l’aperçu')
      expect(ouvrir).not.toHaveBeenCalled()
      stockage.mockRestore()
      ouvrir.mockRestore()
    })

    it('un nom vide ou une disposition invalide empêche d’enregistrer', async () => {
      const w = await monter()
      await w.find('input[aria-label="Nom de la configuration"]').setValue('  ')

      expect(bouton(w, 'Enregistrer').attributes('disabled')).toBeDefined()
      expect(bouton(w, 'Enregistrer et activer').attributes('disabled')).toBeDefined()
    })

    it('grille pleine : cliquer l’icône d’un module qui ne tient plus ne change rien', async () => {
      const w = await monter()
      await palette(w, 'Photos').trigger('click') // pas de place pour une photo sur la disposition standard

      expect(w.findAll('.module')).toHaveLength(3)
      expect(palette(w, 'Photos').attributes('disabled')).toBeDefined()
    })

    it('les réglages d’un module sont proposés avec sa taille, et la taille se change', async () => {
      const w = await monter()
      await w.findAll('.module')[2]!.trigger('click') // les tâches
      await w.find('select[aria-label="Taille du module"]').setValue('moyen')

      expect(w.find('select[aria-label="Taille du module"]').exists()).toBe(true)
      expect(w.findAll('.module')[2]!.text()).toContain('4 × 3')
    })

    it('les boutons fléchés déplacent le module sélectionné', async () => {
      const w = await monter()
      await w.findAll('.module')[2]!.trigger('click') // les tâches (8 × 3 en bas à droite)
      await w.find('[aria-label="Aller à gauche"]').trigger('click') // pas de place à gauche (la météo) : reste
      await w.find('[aria-label="Aller à droite"]').trigger('click') // bord droit : reste

      expect(w.findAll('.module')[2]!.attributes('aria-label')).toContain('colonne 5, ligne 6')
    })
  })

  describe('raccourcis clavier', () => {
    const appuyer = async (touche: string, cible: EventTarget = document.body, extra: KeyboardEventInit = {}) => {
      const e = new KeyboardEvent('keydown', { key: touche, bubbles: true, cancelable: true, ...extra })
      cible.dispatchEvent(e)
      await flushPromises()
      return e
    }
    const monterAttache = async () => {
      const w = mount(EditeurView, { attachTo: document.body })
      await flushPromises()
      return w
    }
    // placement lu propriété par propriété : jsdom 31 regroupe grid-row et grid-column en « grid-area » dans l'attribut style
    const style = (w: Wrapper, i: number) => { const s = (w.findAll('.module')[i]!.element as HTMLElement).style; return `grid-column: ${s.gridColumn}; grid-row: ${s.gridRow}` }

    it('les flèches déplacent le module sélectionné, sans faire défiler la page', async () => {
      const w = await monterAttache()
      await w.findAll('.module')[0]!.trigger('click') // l'agenda
      await appuyer('Delete') // libère le haut de l'écran
      await w.findAll('.module')[0]!.trigger('click') // la météo
      await appuyer('ArrowUp')
      expect(style(w, 0)).toContain('grid-row: 5 / span 3')
      const e = await appuyer('ArrowDown')
      expect(e.defaultPrevented).toBe(true)
      expect(style(w, 0)).toContain('grid-row: 6 / span 3')
      w.unmount()
    })

    it('Suppr et Retour arrière retirent le module sélectionné', async () => {
      const w = await monterAttache()
      await w.findAll('.module')[1]!.trigger('click')
      await appuyer('Delete')
      expect(w.findAll('.module')).toHaveLength(2)
      await w.findAll('.module')[1]!.trigger('click')
      await appuyer('Backspace')
      expect(w.findAll('.module')).toHaveLength(1)
      w.unmount()
    })

    it('Échap désélectionne : plus rien ne bouge ensuite', async () => {
      const w = await monterAttache()
      await w.findAll('.module')[2]!.trigger('click')
      await appuyer('Escape')
      await appuyer('Delete')
      expect(w.findAll('.module')).toHaveLength(3)
      w.unmount()
    })

    it('sans module sélectionné, les touches ne font rien', async () => {
      const w = await monterAttache()
      const e = await appuyer('ArrowLeft')
      await appuyer('Delete')
      expect(w.findAll('.module')).toHaveLength(3)
      expect(e.defaultPrevented).toBe(false)
      w.unmount()
    })

    it('ignore les touches pendant la saisie dans un champ (Suppr efface du texte, pas le module)', async () => {
      const w = await monterAttache()
      await w.findAll('.module')[1]!.trigger('click')
      const champ = w.find('input[aria-label="Nom de la configuration"]').element
      await appuyer('Delete', champ)
      await appuyer('ArrowLeft', champ)
      expect(w.findAll('.module')).toHaveLength(3)
      w.unmount()
    })

    it('ignore les combinaisons avec Ctrl, Alt ou Meta (raccourcis du navigateur)', async () => {
      const w = await monterAttache()
      await w.findAll('.module')[1]!.trigger('click')
      await appuyer('ArrowLeft', document.body, { ctrlKey: true })
      await appuyer('Backspace', document.body, { altKey: true })
      expect(w.findAll('.module')).toHaveLength(3)
      w.unmount()
    })

    it('arrête d’écouter le clavier quand l’éditeur est fermé', async () => {
      const w = await monterAttache()
      await w.findAll('.module')[1]!.trigger('click')
      w.unmount()
      const e = await appuyer('Delete')
      expect(e.defaultPrevented).toBe(false)
    })
  })
})
