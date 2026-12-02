import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

/** L'adresse de l'API est choisie à l'import du module : chaque cas le recharge avec un environnement donné. */
async function adresse(chemin: string): Promise<string> {
  vi.resetModules()
  const { urlApi } = await import('../apiService')
  return urlApi(chemin)
}

describe('adresse de l’API selon l’environnement', () => {
  beforeEach(() => vi.unstubAllEnvs())
  afterEach(() => vi.unstubAllEnvs())

  it('VITE_API_URL est prioritaire', async () => {
    vi.stubEnv('VITE_API_URL', 'https://api.exemple.fr')
    expect(await adresse('/photos/1.jpg')).toBe('https://api.exemple.fr/photos/1.jpg')
  })

  it('en développement, sans VITE_API_URL : le serveur local sur le port 3333', async () => {
    vi.stubEnv('VITE_API_URL', '')
    vi.stubEnv('DEV', true)
    expect(await adresse('/photos/1.jpg')).toBe('http://localhost:3333/photos/1.jpg')
  })

  it('en production, sans VITE_API_URL : le même hôte (adresse relative)', async () => {
    vi.stubEnv('VITE_API_URL', '')
    vi.stubEnv('DEV', false)
    expect(await adresse('/photos/1.jpg')).toBe('/photos/1.jpg')
  })
})
