import { test } from '@japa/runner'

/** Code HTTP d'une requête (évite d'accéder à un membre d'une expression await). */
async function statutDe(requete: PromiseLike<{ status(): number }>): Promise<number> {
  const reponse = await requete
  return reponse.status()
}

test.group('Routes diverses', () => {
  test('GET / répond hello world', async ({ client, assert }) => {
    const response = await client.get('/')
    response.assertStatus(200)
    assert.equal(response.body().hello, 'world')
  })

  test('GET /debug/last-refresh retourne globalLastRefresh', async ({ client }) => {
    const response = await client.get('/debug/last-refresh')
    response.assertStatus(200)
    response.assertBodyContains({ globalLastRefresh: response.body().globalLastRefresh })
  })

  test('GET /progress/sync retourne un objet de progression valide', async ({ client, assert }) => {
    const response = await client.get('/progress/sync')
    response.assertStatus(200)
    const body = response.body()
    assert.isNumber(body.serverTime)
    assert.isNumber(body.startTime)
    assert.isNumber(body.totalTime)
    assert.isNumber(body.elapsed)
    assert.isNumber(body.progress)
    assert.isAtLeast(body.progress, 0)
    assert.isAtMost(body.progress, 100)
  })

  test('la route OAuth temporaire n’existe plus', async ({ client, assert }) => {
    assert.equal(
      await statutDe(client.get('/oauth2callback').qs({ code: '<script>alert(1)</script>' })),
      404
    )
  })
})

test.group('Cycle de progression (/progress/sync)', (group) => {
  const dateNowOrigine = Date.now
  group.each.teardown(() => {
    Date.now = dateNowOrigine
  })

  test('le cycle dure 5 minutes et la progression suit le temps écoulé', async ({
    client,
    assert,
  }) => {
    const reponse = await client.get('/progress/sync')
    const body = reponse.body()
    assert.equal(body.totalTime, 5 * 60 * 1000)
    assert.equal(body.elapsed, body.serverTime - body.startTime)
    assert.approximately(body.progress, (body.elapsed / body.totalTime) * 100, 0.01)
  })

  test('deux appels rapprochés partagent le même début de cycle', async ({ client, assert }) => {
    const reponseA = await client.get('/progress/sync')
    const a = reponseA.body()
    const reponseB = await client.get('/progress/sync')
    const b = reponseB.body()
    assert.equal(a.startTime, b.startTime)
    assert.isAtLeast(b.elapsed, a.elapsed)
  })

  test('à la fin du cycle, un nouveau commence en gardant le rythme', async ({
    client,
    assert,
  }) => {
    const reponseAvant = await client.get('/progress/sync')
    const avant = reponseAvant.body()
    const cycle = avant.totalTime
    Date.now = () => avant.startTime + cycle + 10_000 // 10 s après la fin du cycle
    const reponseApres = await client.get('/progress/sync')
    const apres = reponseApres.body()

    assert.equal(apres.startTime, avant.startTime + cycle) // pas de dérive : aligné sur le cycle précédent
    assert.equal(apres.elapsed, 10_000)
    assert.approximately(apres.progress, (10_000 / cycle) * 100, 0.01)
  })

  test('après plusieurs cycles manqués, le début reste aligné sur la durée du cycle', async ({
    client,
    assert,
  }) => {
    const reponseAvant = await client.get('/progress/sync')
    const avant = reponseAvant.body()
    const cycle = avant.totalTime
    Date.now = () => avant.startTime + 3 * cycle + 42_000
    const reponseApres = await client.get('/progress/sync')
    const apres = reponseApres.body()

    assert.equal(apres.startTime, avant.startTime + 3 * cycle)
    assert.equal(apres.elapsed, 42_000)
  })

  test('CORS : seule une origine de la liste blanche reçoit des en-têtes, jamais « * »', async ({
    client,
    assert,
  }) => {
    const etrangere = await client.get('/progress/sync').header('Origin', 'https://exemple.com')
    etrangere.assertStatus(200)
    assert.isUndefined(etrangere.header('access-control-allow-origin'))

    const dev = await client.get('/progress/sync').header('Origin', 'http://localhost:5173')
    dev.assertHeader('access-control-allow-origin', 'http://localhost:5173')
    assert.isUndefined(dev.header('access-control-allow-credentials'))
  })
})

test.group('Debug : dernier rafraîchissement', () => {
  test('/debug/last-refresh donne une date ISO valide, sans CORS ouvert', async ({
    client,
    assert,
  }) => {
    const response = await client.get('/debug/last-refresh')
    response.assertStatus(200)
    assert.isUndefined(response.header('access-control-allow-origin'))
    const { globalLastRefresh } = response.body()
    assert.isFalse(Number.isNaN(Date.parse(globalLastRefresh)))
    assert.equal(new Date(globalLastRefresh).toISOString(), globalLastRefresh)
  })

  test('GET /progress/sync répond 500 avec les en-têtes CORS si le calcul échoue', async ({
    client,
    assert,
  }) => {
    const maintenant = Date.now
    // n'échoue que lorsqu'il est appelé depuis la route elle-même, pas depuis le serveur HTTP
    Date.now = () => {
      if (new Error().stack?.includes('start/routes')) throw new Error('horloge indisponible')
      return maintenant()
    }
    try {
      const response = await client.get('/progress/sync')
      response.assertStatus(500)
      assert.deepEqual(response.body(), { error: 'Internal server error' })
      assert.equal(response.header('access-control-allow-origin'), '*')
    } finally {
      Date.now = maintenant
    }
  })
})
