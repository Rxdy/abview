import { describe, it, expect, beforeEach, vi } from 'vitest'
import { configurationsService, messageErreur } from '../configurationsService'
import { apiService } from '../apiService'

vi.mock('../apiService', () => ({
  apiService: { get: vi.fn(), put: vi.fn(), delete: vi.fn() },
}))

const api = vi.mocked(apiService)
const config = { nom: 'Semaine', placements: [{ id: 'meteo', module: 'meteo', x: 1, y: 1 }] }

describe('configurationsService', () => {
  beforeEach(() => vi.resetAllMocks())

  describe('lecture', () => {
    it('liste : demande /configurations et rend la liste et l’active telles que le serveur les donne', async () => {
      const reponse = { actif: 'semaine', configurations: [{ id: 'semaine', nom: 'Semaine' }] }
      api.get.mockResolvedValue(reponse)

      expect(await configurationsService.liste()).toEqual(reponse)
      expect(api.get).toHaveBeenCalledWith('/configurations')
    })

    it('obtenir : demande /configurations/<id> et rend la configuration sans l’enveloppe du serveur', async () => {
      api.get.mockResolvedValue({ configuration: config })

      expect(await configurationsService.obtenir('semaine')).toEqual(config)
      expect(api.get).toHaveBeenCalledWith('/configurations/semaine')
    })

    it('serveur injoignable : l’erreur remonte (l’éditeur la traduit)', async () => {
      api.get.mockRejectedValue(new TypeError('Failed to fetch'))

      await expect(configurationsService.liste()).rejects.toThrow('Failed to fetch')
      await expect(configurationsService.obtenir('x')).rejects.toThrow('Failed to fetch')
    })
  })

  describe('écriture (jeton d’administration)', () => {
    it('enregistrer : PUT de la configuration avec le jeton en Bearer', async () => {
      api.put.mockResolvedValue({ id: 'semaine' })

      await configurationsService.enregistrer('semaine', config, 'secret')

      expect(api.put).toHaveBeenCalledWith('/configurations/semaine', config, { Authorization: 'Bearer secret' })
    })

    it('supprimer : DELETE avec le jeton', async () => {
      api.delete.mockResolvedValue({ id: 'vacances' })

      await configurationsService.supprimer('vacances', 'secret')

      expect(api.delete).toHaveBeenCalledWith('/configurations/vacances', { Authorization: 'Bearer secret' })
    })

    it('activer : PUT de l’identifiant sur /configuration/active', async () => {
      api.put.mockResolvedValue({ id: 'semaine' })

      await configurationsService.activer('semaine', 'secret')

      expect(api.put).toHaveBeenCalledWith('/configuration/active', { id: 'semaine' }, { Authorization: 'Bearer secret' })
    })

    it('activer avec null : retour à la disposition standard', async () => {
      api.put.mockResolvedValue({ id: null })

      await configurationsService.activer(null, 'secret')

      expect(api.put).toHaveBeenCalledWith('/configuration/active', { id: null }, { Authorization: 'Bearer secret' })
    })

    it('un refus du serveur remonte à l’appelant, sans être avalé', async () => {
      api.put.mockRejectedValue(new Error('HTTP error! status: 401'))
      api.delete.mockRejectedValue(new Error('HTTP error! status: 409'))

      await expect(configurationsService.enregistrer('x', config, 'mauvais')).rejects.toThrow('401')
      await expect(configurationsService.activer('x', 'mauvais')).rejects.toThrow('401')
      await expect(configurationsService.supprimer('x', 'secret')).rejects.toThrow('409')
    })
  })

  describe('messageErreur', () => {
    it.each([
      ['HTTP error! status: 401', /Jeton refusé/],
      ['HTTP error! status: 503', /Écriture désactivée/],
      ['HTTP error! status: 409', /Configuration active/],
      ['HTTP error! status: 422', /refuse cette configuration/],
      ['HTTP error! status: 500', /Serveur injoignable/],
      ['Failed to fetch', /Serveur injoignable/],
    ])('« %s » est dit simplement', (texte, attendu) => {
      expect(messageErreur(new Error(texte))).toMatch(attendu)
    })

    it('une erreur qui n’en est pas une (texte brut) est traitée de même', () => {
      expect(messageErreur('HTTP error! status: 401')).toMatch(/Jeton refusé/)
      expect(messageErreur(undefined)).toMatch(/Serveur injoignable/)
    })
  })
})
