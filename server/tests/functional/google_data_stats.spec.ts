import { test } from '@japa/runner'

test.group('Routes /stats', () => {
  test('GET /stats/past-year retourne un objet stats', async ({ client, assert }) => {
    const response = await client.get('/stats/past-year')

    response.assertStatus(200)
    const body = response.body()
    // Sans archive de l'année passée : stats vaut null (jamais l'année en cours présentée comme passée)
    assert.property(body, 'stats')
    if (body.stats !== null) assert.isNumber(body.stats.year)
  })

  test('GET /stats/weather/past-year retourne un objet stats météo', async ({ client, assert }) => {
    const response = await client.get('/stats/weather/past-year')

    response.assertStatus(200)
    const body = response.body()
    assert.property(body, 'stats')
    if (body.stats !== null) assert.isNumber(body.stats.year)
  })
})
