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

  const aujourdhui = () => new Date().toISOString().split('T')[0]
  const ligne = (message: string) =>
    JSON.stringify({ timestamp: new Date().toISOString(), category: 'api', message }) + '\n'

  test('GET /logs ignore les lignes malformées, les lignes vides et les fichiers illisibles', async ({
    client,
    assert,
  }) => {
    fs.mkdirSync(path.join(tmpDir, 'logs', 'illisible.log'), { recursive: true }) // un dossier : sa lecture échoue
    fs.writeFileSync(
      path.join(tmpDir, 'logs', `api_${aujourdhui()}.log`),
      ligne('bonne') + 'pas du json\n\n' + ligne('autre')
    )
    const response = await client.get('/logs')
    response.assertStatus(200)
    assert.equal(response.body().count, 2)
  })

  test('GET /logs/:category ignore aussi les lignes malformées et le fichier illisible', async ({
    client,
    assert,
  }) => {
    fs.mkdirSync(path.join(tmpDir, 'logs'), { recursive: true })
    fs.writeFileSync(
      path.join(tmpDir, 'logs', `api_${aujourdhui()}.log`),
      ligne('bonne') + 'pas du json\n\n'
    )
    fs.mkdirSync(path.join(tmpDir, 'logs', `web_${aujourdhui()}.log`)) // illisible
    const lisible = await client.get('/logs/api')
    assert.equal(lisible.body().count, 1)
    const illisible = await client.get('/logs/web')
    illisible.assertStatus(200)
    assert.equal(illisible.body().count, 0)
  })

  test('GET /logs-files passe les entrées dont l’état ne peut pas être lu', async ({
    client,
    assert,
  }) => {
    fs.mkdirSync(path.join(tmpDir, 'logs'), { recursive: true })
    fs.writeFileSync(path.join(tmpDir, 'logs', 'api_2026-01-01.log'), ligne('x'))
    fs.writeFileSync(path.join(tmpDir, 'logs', 'web_2026-01-02.log'), ligne('y'))
    fs.symlinkSync(path.join(tmpDir, 'nulle-part'), path.join(tmpDir, 'logs', 'cassé.log'))
    const response = await client.get('/logs-files')
    response.assertStatus(200)
    assert.equal(response.body().count, 2)
  })

  test('POST /logs ne garde que les 7 derniers jours d’une catégorie, même si une suppression échoue', async ({
    client,
    assert,
  }) => {
    const dossier = path.join(tmpDir, 'logs')
    fs.mkdirSync(dossier, { recursive: true })
    for (let jour = 1; jour <= 9; jour++) {
      const nom = path.join(dossier, `api_2020-01-0${jour}.log`)
      if (jour <= 2)
        fs.mkdirSync(path.join(nom, 'contenu'), { recursive: true }) // impossible à supprimer comme un fichier
      else fs.writeFileSync(nom, ligne(`jour ${jour}`))
    }
    fs.writeFileSync(path.join(dossier, 'api_sans-date.log'), 'x')
    fs.writeFileSync(path.join(dossier, 'web_2020-01-01.log'), 'x') // une autre catégorie reste intacte

    const response = await client
      .post('/logs')
      .json({ timestamp: new Date().toISOString(), category: 'api', message: 'récent' })
    response.assertStatus(201)

    const restants = fs.readdirSync(dossier)
    assert.notInclude(restants, 'api_2020-01-03.log')
    assert.include(restants, 'api_2020-01-02.log') // la suppression a échoué, sans erreur
    assert.include(restants, 'api_2020-01-09.log')
    assert.include(restants, 'api_sans-date.log')
    assert.include(restants, 'web_2020-01-01.log')
  })
})
