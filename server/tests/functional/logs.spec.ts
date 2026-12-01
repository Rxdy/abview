import { test } from '@japa/runner'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

test.group('Routes /logs', (group) => {
  let tmpDir: string
  let originalCwd: string

  group.each.setup(() => {
    originalCwd = process.cwd()
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-logs-'))
    process.chdir(tmpDir)
    return () => {
      process.chdir(originalCwd)
      fs.rmSync(tmpDir, { recursive: true, force: true })
    }
  })

  test('GET /logs retourne [] si le dossier logs n’existe pas', async ({ client }) => {
    const response = await client.get('/logs')
    response.assertStatus(200)
    response.assertBody({ logs: [] })
  })

  test('POST /logs crée un log puis GET /logs le retourne', async ({ client, assert }) => {
    const entry = {
      timestamp: new Date().toISOString(),
      category: 'api',
      message: 'Test log entry',
    }

    const createResponse = await client.post('/logs').json(entry)
    createResponse.assertStatus(201)

    const listResponse = await client.get('/logs')
    listResponse.assertStatus(200)
    const body = listResponse.body()
    assert.equal(body.count, 1)
    assert.equal(body.logs[0].message, 'Test log entry')
  })

  test('POST /logs rejette une entrée invalide', async ({ client }) => {
    const response = await client.post('/logs').json({ message: 'sans timestamp ni category' })
    response.assertStatus(400)
  })

  test('GET /logs/:category filtre par catégorie', async ({ client, assert }) => {
    await client
      .post('/logs')
      .json({ timestamp: new Date().toISOString(), category: 'api', message: 'A' })
    await client
      .post('/logs')
      .json({ timestamp: new Date().toISOString(), category: 'theme', message: 'B' })

    const response = await client.get('/logs/theme')
    response.assertStatus(200)
    const body = response.body()
    assert.equal(body.count, 1)
    assert.equal(body.logs[0].message, 'B')
  })

  test('GET /logs filtre par ancienneté (hours)', async ({ client, assert }) => {
    const oldTimestamp = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString()
    await client.post('/logs').json({ timestamp: oldTimestamp, category: 'api', message: 'Old' })

    const response = await client.get('/logs').qs({ hours: 24 })
    response.assertStatus(200)
    assert.equal(response.body().count, 0)
  })

  test('GET /logs-files retourne [] si le dossier logs n’existe pas', async ({ client }) => {
    const response = await client.get('/logs-files')
    response.assertStatus(200)
    response.assertBody({ files: [] })
  })

  test('GET /logs-files liste les fichiers créés', async ({ client, assert }) => {
    await client
      .post('/logs')
      .json({ timestamp: new Date().toISOString(), category: 'api', message: 'A' })

    const response = await client.get('/logs-files')
    response.assertStatus(200)
    assert.equal(response.body().count, 1)
  })

  test('GET /logs ignore les lignes malformées et les fichiers illisibles', async ({
    client,
    assert,
  }) => {
    const logDir = path.join(tmpDir, 'logs')
    fs.mkdirSync(logDir)
    const aujourdhui = new Date().toISOString().split('T')[0]
    const valide = JSON.stringify({
      timestamp: new Date().toISOString(),
      category: 'api',
      message: 'ok',
    })
    fs.writeFileSync(path.join(logDir, `api_${aujourdhui}.log`), `pas du json\n\n${valide}\n`)
    // Un dossier qui se fait passer pour un fichier de log : la lecture échoue, la réponse reste valide
    fs.mkdirSync(path.join(logDir, 'casse_2026-01-01.log'))

    const tous = await client.get('/logs')
    tous.assertStatus(200)
    assert.equal(tous.body().count, 1)

    fs.rmSync(path.join(logDir, `api_${aujourdhui}.log`))
    fs.mkdirSync(path.join(logDir, `theme_${aujourdhui}.log`))
    const categorie = await client.get('/logs/theme')
    categorie.assertStatus(200)
    assert.equal(categorie.body().count, 0)
  })

  test('GET /logs-files ignore un fichier devenu inaccessible', async ({ client, assert }) => {
    const logDir = path.join(tmpDir, 'logs')
    fs.mkdirSync(logDir)
    fs.writeFileSync(path.join(logDir, 'api_2026-01-01.log'), '{}\n')
    fs.symlinkSync('/inexistant', path.join(logDir, 'lien-casse.log'))

    const response = await client.get('/logs-files')
    response.assertStatus(200)
    assert.equal(response.body().count, 1)
  })

  test('POST /logs ne garde que les 7 journaux les plus récents d’une catégorie', async ({
    client,
    assert,
  }) => {
    const logDir = path.join(tmpDir, 'logs')
    fs.mkdirSync(logDir)
    for (let jour = 1; jour <= 9; jour++) {
      fs.writeFileSync(path.join(logDir, `api_2020-01-0${jour}.log`), '{}\n')
    }
    fs.writeFileSync(path.join(logDir, 'theme_2020-01-01.log'), '{}\n')
    // Un journal qui ne peut pas être supprimé (c'est un dossier) ne fait pas échouer la requête
    fs.mkdirSync(path.join(logDir, 'api_2019-01-01.log'))

    const response = await client.post('/logs').json({
      timestamp: new Date().toISOString(),
      category: 'api',
      message: 'nouveau',
    })
    response.assertStatus(201)

    const restants = fs.readdirSync(logDir).filter((f) => f.startsWith('api_'))
    assert.equal(restants.length, 8) // 7 gardés + le dossier non supprimable
    assert.isFalse(fs.existsSync(path.join(logDir, 'api_2020-01-01.log')))
    assert.isTrue(fs.existsSync(path.join(logDir, 'theme_2020-01-01.log')))
  })
})
