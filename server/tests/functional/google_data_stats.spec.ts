import { test } from '@japa/runner'

/** Code HTTP d'une requête (évite d'accéder à un membre d'une expression await). */
async function statutDe(requete: PromiseLike<{ status(): number }>): Promise<number> {
  const reponse = await requete
  return reponse.status()
}

const AUTH = { Authorization: 'Bearer secret-de-test' }

test.group('Routes /stats', (group) => {
  group.each.setup(() => {
    const jetonOrigine = process.env.ABVIEW_ADMIN_TOKEN
    process.env.ABVIEW_ADMIN_TOKEN = 'secret-de-test'
    return () => {
      if (jetonOrigine === undefined) delete process.env.ABVIEW_ADMIN_TOKEN
      else process.env.ABVIEW_ADMIN_TOKEN = jetonOrigine
    }
  })

  test('les statistiques et événements de l’année passée exigent le jeton', async ({
    client,
    assert,
  }) => {
    assert.equal(await statutDe(client.get('/stats/past-year')), 401)
    assert.equal(await statutDe(client.get('/stats/weather/past-year')), 401)
    assert.equal(await statutDe(client.get('/calendar/past-year')), 401)
  })

  test('GET /stats/past-year retourne un objet stats', async ({ client, assert }) => {
    const response = await client.get('/stats/past-year').headers(AUTH)

    response.assertStatus(200)
    const body = response.body()
    // Sans archive de l'année passée : stats vaut null (jamais l'année en cours présentée comme passée)
    assert.property(body, 'stats')
    if (body.stats !== null) assert.isNumber(body.stats.year)
  })

  test('GET /stats/weather/past-year retourne un objet stats météo', async ({ client, assert }) => {
    const response = await client.get('/stats/weather/past-year').headers(AUTH)

    response.assertStatus(200)
    const body = response.body()
    assert.property(body, 'stats')
    if (body.stats !== null) assert.isNumber(body.stats.year)
  })
})
