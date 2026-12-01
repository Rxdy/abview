import { test } from '@japa/runner'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Code HTTP d'une requête (évite d'accéder à un membre d'une expression await). */
async function statutDe(requete: PromiseLike<{ status(): number }>): Promise<number> {
  const reponse = await requete
  return reponse.status()
}

const AUTH = { Authorization: 'Bearer secret-de-test' }
const log = (extra: Record<string, unknown> = {}) => ({
  timestamp: new Date().toISOString(),
  category: 'api',
  message: 'Test log entry',
  ...extra,
})

test.group('Routes /logs', (group) => {
  let tmpDir: string
  let originalCwd: string

  group.each.setup(() => {
    originalCwd = process.cwd()
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-logs-'))
    process.chdir(tmpDir)
    const jetonOrigine = process.env.ABVIEW_ADMIN_TOKEN
    process.env.ABVIEW_ADMIN_TOKEN = 'secret-de-test'
    return () => {
      if (jetonOrigine === undefined) delete process.env.ABVIEW_ADMIN_TOKEN
      else process.env.ABVIEW_ADMIN_TOKEN = jetonOrigine
      process.chdir(originalCwd)
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  test('GET /logs retourne [] si le dossier logs n’existe pas', async ({ client }) => {
    const response = await client.get('/logs').headers(AUTH)
    response.assertStatus(200)
    response.assertBody({ logs: [] })
  })

  test('POST /logs crée un log puis GET /logs le retourne', async ({ client, assert }) => {
    const createResponse = await client.post('/logs').headers(AUTH).json(log())
    createResponse.assertStatus(201)

    const listResponse = await client.get('/logs').headers(AUTH)
    listResponse.assertStatus(200)
    const body = listResponse.body()
    assert.equal(body.count, 1)
    assert.equal(body.logs[0].message, 'Test log entry')
  })

  test('POST /logs rejette une entrée invalide', async ({ client }) => {
    const response = await client
      .post('/logs')
      .headers(AUTH)
      .json({ message: 'sans timestamp ni category' })
    response.assertStatus(400)
  })

  test('GET /logs/:category filtre par catégorie', async ({ client, assert }) => {
    await client
      .post('/logs')
      .headers(AUTH)
      .json(log({ message: 'A' }))
    await client
      .post('/logs')
      .headers(AUTH)
      .json(log({ category: 'theme', message: 'B' }))

    const response = await client.get('/logs/theme').headers(AUTH)
    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.count, 1)
    assert.equal(body.logs[0].message, 'B')
  })

  test('GET /logs filtre par ancienneté (hours)', async ({ client, assert }) => {
    const oldTimestamp = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
    await client
      .post('/logs')
      .headers(AUTH)
      .json(log({ timestamp: oldTimestamp, message: 'Old' }))

    const response = await client.get('/logs').headers(AUTH).qs({ hours: 24 })
    response.assertStatus(200)
    assert.equal(response.body().count, 0)
  })

  test('GET /logs-files retourne [] si le dossier logs n’existe pas', async ({ client }) => {
    const response = await client.get('/logs-files').headers(AUTH)
    response.assertStatus(200)
    response.assertBody({ files: [] })
  })

  test('GET /logs-files liste les fichiers créés', async ({ client, assert }) => {
    await client
      .post('/logs')
      .headers(AUTH)
      .json(log({ message: 'A' }))

    const response = await client.get('/logs-files').headers(AUTH)
    response.assertStatus(200)
    assert.equal(response.body().count, 1)
  })

  test('toutes les routes de logs exigent le jeton', async ({ client, assert }) => {
    assert.equal(await statutDe(client.get('/logs')), 401)
    assert.equal(await statutDe(client.get('/logs/api')), 401)
    assert.equal(await statutDe(client.get('/logs-files')), 401)
    assert.equal(await statutDe(client.post('/logs').json(log())), 401)
    assert.equal(
      await statutDe(client.post('/logs').headers({ Authorization: 'Bearer faux' }).json(log())),
      401
    )
  })

  test('une catégorie qui sort du dossier des logs est refusée et rien n’est écrit', async ({
    client,
    assert,
  }) => {
    for (const category of ['../../x', '../evil', 'a/b', 'A', '', 'x'.repeat(33), 42, ['a']]) {
      const response = await client.post('/logs').headers(AUTH).json(log({ category }))
      assert.oneOf(response.status(), [400], `catégorie ${JSON.stringify(category)}`)
    }
    assert.isFalse(fs.existsSync(path.join(tmpDir, 'logs')))
    assert.isFalse(fs.existsSync(path.join(os.tmpdir(), 'x_2026.log')))
    assert.equal(await statutDe(client.get('/logs/..%2Fetc').headers(AUTH)), 400)
  })

  test('un message trop long, une entrée trop grosse ou un horodatage invalide sont refusés', async ({
    client,
    assert,
  }) => {
    assert.equal(
      await statutDe(
        client
          .post('/logs')
          .headers(AUTH)
          .json(log({ message: 'x'.repeat(2001) }))
      ),
      400
    )
    assert.equal(
      await statutDe(
        client
          .post('/logs')
          .headers(AUTH)
          .json(log({ extra: 'x'.repeat(9000) }))
      ),
      413
    )
    assert.equal(
      await statutDe(
        client
          .post('/logs')
          .headers(AUTH)
          .json(log({ timestamp: 'pas une date' }))
      ),
      400
    )
  })
})
