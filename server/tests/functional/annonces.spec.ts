import { test } from '@japa/runner'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import AnnoncesService, { ATTENTE_MAX, TEXTE_MAX, nettoyerTexte } from '#services/annonces'

const PRODUCTEUR = { Authorization: 'Bearer jeton-producteur' }
const LECTEUR = { Authorization: 'Bearer jeton-admin' }

// La file vit dans un fichier du volume des données : chaque test a le sien.
test.group('Annonces vocales', (group) => {
  const origine = {
    admin: process.env.ABVIEW_ADMIN_TOKEN,
    annonces: process.env.ABVIEW_ANNONCES_TOKEN,
    donnees: process.env.DONNEES_DIR,
  }
  let dossier: string

  const restaurer = (nom: string, valeur: string | undefined) => {
    if (valeur === undefined) delete process.env[nom]
    else process.env[nom] = valeur
  }

  group.each.setup(() => {
    dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-annonces-'))
    process.env.DONNEES_DIR = dossier
    process.env.ABVIEW_ADMIN_TOKEN = 'jeton-admin'
    process.env.ABVIEW_ANNONCES_TOKEN = 'jeton-producteur'
    return async () => {
      fs.rmSync(dossier, { recursive: true, force: true })
      restaurer('ABVIEW_ADMIN_TOKEN', origine.admin)
      restaurer('ABVIEW_ANNONCES_TOKEN', origine.annonces)
      restaurer('DONNEES_DIR', origine.donnees)
    }
  })

  const verifier = async (reponse: Promise<any>, statut: number) => {
    const r = await reponse
    r.assertStatus(statut)
    return r
  }

  const deposer = async (client: any, corps: object) =>
    client.post('/annonces').headers(PRODUCTEUR).json(corps)

  test('dépose une annonce puis le lecteur la relève', async ({ client, assert }) => {
    const r = await deposer(client, { texte: '  Le dîner est prêt  ' })
    r.assertStatus(201)
    const annonce = r.body()
    assert.equal(annonce.texte, 'Le dîner est prêt')
    assert.equal(annonce.priorite, 'normale')
    assert.isNull(annonce.lueLe)
    assert.isAbove(Date.parse(annonce.expireLe), Date.now() + 590_000)

    const lu = await client.get('/annonces').headers(LECTEUR)
    lu.assertStatus(200)
    assert.deepEqual(lu.body().annonces, [annonce])
  })

  test('sans annonce, la liste est vide', async ({ client, assert }) => {
    const r = await client.get('/annonces').headers(LECTEUR)
    r.assertStatus(200)
    assert.deepEqual(r.body(), { annonces: [] })
  })

  test('le jeton du producteur ne sert qu’à déposer, celui du lecteur ne sert pas à déposer', async ({
    client,
  }) => {
    await verifier(client.get('/annonces').headers(PRODUCTEUR), 401)
    await verifier(client.post('/annonces/x/lue').headers(PRODUCTEUR), 401)
    await verifier(client.post('/annonces').headers(LECTEUR).json({ texte: 'a' }), 401)
  })

  test('refuse sans jeton ou avec un mauvais jeton, et ne dépose rien', async ({
    client,
    assert,
  }) => {
    await verifier(client.post('/annonces').json({ texte: 'a' }), 401)
    await verifier(
      client.post('/annonces').headers({ Authorization: 'Bearer faux' }).json({ texte: 'a' }),
      401
    )
    await verifier(client.get('/annonces'), 401)
    const lu = await client.get('/annonces').headers(LECTEUR)
    assert.deepEqual(lu.body().annonces, [])
  })

  test('sans jeton réglé sur le serveur, c’est coupé (503)', async ({ client }) => {
    delete process.env.ABVIEW_ANNONCES_TOKEN
    await verifier(deposer(client, { texte: 'a' }), 503)
    delete process.env.ABVIEW_ADMIN_TOKEN
    await verifier(client.get('/annonces').headers(LECTEUR), 503)
  })

  test('valide le texte : absent, vide, trop long, ou pas du texte (400)', async ({
    client,
    assert,
  }) => {
    for (const texte of [
      undefined,
      '',
      '   ',
      '\n\t',
      42,
      null,
      ['a'],
      'x'.repeat(TEXTE_MAX + 1),
    ]) {
      await verifier(deposer(client, { texte }), 400)
    }
    await verifier(deposer(client, {}), 400)
    await verifier(deposer(client, { texte: 'x'.repeat(TEXTE_MAX) }), 201)
    // la longueur compte les caractères, pas les unités UTF-16 : 300 émojis passent
    await verifier(deposer(client, { texte: '😀'.repeat(TEXTE_MAX) }), 201)
    await verifier(deposer(client, { texte: '😀'.repeat(TEXTE_MAX + 1) }), 400)
    const lu = await client.get('/annonces').headers(LECTEUR)
    assert.lengthOf(lu.body().annonces, 2)
  })

  test('les retours à la ligne et tabulations deviennent des espaces, les autres caractères de contrôle disparaissent', ({
    assert,
  }) => {
    assert.equal(nettoyerTexte('Bonjour\nà\ttous\r\n!'), 'Bonjour à tous !')
    assert.equal(nettoyerTexte('a\u0000b\u0007c'), 'abc')
    assert.equal(nettoyerTexte('  a   b  '), 'a b')
  })

  test('refuse une priorité inconnue et une durée hors limites (400)', async ({ client }) => {
    for (const priorite of ['urgente', 1, null]) {
      await verifier(deposer(client, { texte: 'a', priorite }), 400)
    }
    for (const valideSecondes of [5, 86_401, 90.5, '90', null]) {
      await verifier(deposer(client, { texte: 'a', valideSecondes }), 400)
    }
    await verifier(deposer(client, { texte: 'a', priorite: 'haute', valideSecondes: 10 }), 201)
  })

  test('la haute priorité passe devant, puis les plus anciennes', async ({ assert }) => {
    const service = new AnnoncesService()
    const t0 = Date.parse('2026-12-09T10:00:00Z')
    service.ajouter({ texte: 'première' }, t0)
    service.ajouter({ texte: 'urgente', priorite: 'haute' }, t0 + 1000)
    service.ajouter({ texte: 'seconde' }, t0 + 2000)
    assert.deepEqual(
      service.enAttente(t0 + 3000).map((a) => a.texte),
      ['urgente', 'première', 'seconde']
    )
  })

  test('une annonce périmée n’est plus relevée, même après un redémarrage', async ({ assert }) => {
    const service = new AnnoncesService()
    const t0 = Date.parse('2026-12-09T10:00:00Z')
    const { annonce } = service.ajouter({ texte: 'vite', valideSecondes: 60 }, t0)
    assert.lengthOf(new AnnoncesService().enAttente(t0 + 59_000), 1)
    assert.lengthOf(new AnnoncesService().enAttente(Date.parse(annonce.expireLe)), 0)
  })

  test('marquer lue retire de la file, et rejouer « lue » reste valable même après d’autres écritures', async ({
    client,
    assert,
  }) => {
    const depotA = await deposer(client, { texte: 'A' })
    const depotB = await deposer(client, { texte: 'B' })
    const a = depotA.body()
    const b = depotB.body()

    const premiere = await client.post(`/annonces/${a.id}/lue`).headers(LECTEUR)
    premiere.assertStatus(200)
    assert.isNotNull(premiere.body().lueLe)

    // d'autres écritures entre-temps (lue de B, nouveau dépôt) ne doivent pas faire disparaître A
    await verifier(client.post(`/annonces/${b.id}/lue`).headers(LECTEUR), 200)
    await verifier(deposer(client, { texte: 'C' }), 201)

    const rejouee = await client.post(`/annonces/${a.id}/lue`).headers(LECTEUR)
    rejouee.assertStatus(200)
    assert.equal(rejouee.body().lueLe, premiere.body().lueLe)

    const lu = await client.get('/annonces').headers(LECTEUR)
    assert.deepEqual(
      lu.body().annonces.map((x: any) => x.texte),
      ['C']
    )
  })

  test('« lue » sur une annonce inconnue ou périmée donne 404', async ({ client, assert }) => {
    await verifier(client.post('/annonces/inconnue/lue').headers(LECTEUR), 404)
    const service = new AnnoncesService()
    const { annonce } = service.ajouter({ texte: 'a', valideSecondes: 10 }, Date.now() - 60_000)
    assert.isNull(service.marquerLue(annonce.id))
  })

  test('une même clé renvoyée par l’émetteur ne crée pas de doublon', async ({
    client,
    assert,
  }) => {
    const premiere = await deposer(client, { texte: 'Rappel', cle: 'evt-42' })
    premiere.assertStatus(201)
    const seconde = await deposer(client, { texte: 'Rappel', cle: 'evt-42' })
    seconde.assertStatus(200)
    assert.equal(seconde.body().id, premiere.body().id)
    // un doublon ne rend jamais le texte déjà déposé
    assert.notProperty(seconde.body(), 'texte')
    const espion = await deposer(client, { texte: 'autre texte', cle: 'evt-42' })
    assert.notProperty(espion.body(), 'texte')
    const lu = await client.get('/annonces').headers(LECTEUR)
    assert.lengthOf(lu.body().annonces, 1)
    // Adonis lit une chaîne vide comme « pas de clé » : le dépôt passe, sans dédoublonnage
    await verifier(deposer(client, { texte: 'a', cle: '' }), 201)
    await verifier(deposer(client, { texte: 'a', cle: 42 }), 400)
    await verifier(deposer(client, { texte: 'a', cle: 'x'.repeat(101) }), 400)
  })

  test('un texte invisible (espace de largeur nulle…) est refusé comme un texte vide', async ({
    client,
  }) => {
    for (const texte of ['\u200b', '\u200e\u2060', ' \u200b ']) {
      await verifier(deposer(client, { texte }), 400)
    }
  })

  test('au plafond de la file, les annonces lues sans clé partent avant celles qui ont une clé', ({
    assert,
  }) => {
    const service = new AnnoncesService()
    const t0 = Date.parse('2026-12-09T10:00:00Z')
    const avecCle = service.ajouter(
      { texte: 'gardée', cle: 'k1', valideSecondes: 86_400 },
      t0
    ).annonce
    service.marquerLue(avecCle.id, t0 + 1)
    // 199 annonces lues sans clé, puis de nouveaux dépôts qui forcent le plafond
    for (let i = 0; i < 199; i++) {
      const { annonce } = service.ajouter({ texte: `n°${i}`, valideSecondes: 86_400 }, t0 + 10 + i)
      service.marquerLue(annonce.id, t0 + 10 + i)
    }
    service.ajouter({ texte: 'une de plus' }, t0 + 1000)
    service.ajouter({ texte: 'et encore' }, t0 + 1001)
    // l'annonce lue avec clé est toujours là : « lue » rejouable, et la clé dédoublonne encore
    assert.isNotNull(service.marquerLue(avecCle.id, t0 + 2000))
    const doublon = service.ajouter({ texte: 'gardée', cle: 'k1' }, t0 + 2000)
    assert.isFalse(doublon.creee)
  })

  test('trop d’annonces en attente : refus 429 plutôt que de noyer le haut-parleur', async ({
    client,
    assert,
  }) => {
    const service = new AnnoncesService()
    for (let i = 0; i < ATTENTE_MAX; i++) service.ajouter({ texte: `n°${i}` })
    await verifier(deposer(client, { texte: 'de trop' }), 429)
    // une annonce lue libère une place
    const [premiere] = service.enAttente()
    service.marquerLue(premiere.id)
    await verifier(deposer(client, { texte: 'ça passe' }), 201)
    assert.lengthOf(service.enAttente(), ATTENTE_MAX)
  })

  test('la file survit au redémarrage du serveur', async ({ client, assert }) => {
    const depot = await deposer(client, { texte: 'Je reste' })
    const { id } = depot.body()
    assert.isTrue(fs.existsSync(path.join(dossier, 'annonces.json')))
    assert.deepEqual(
      new AnnoncesService().enAttente().map((a) => a.id),
      [id]
    )
  })

  test('un fichier illisible ou mal formé donne une file vide, et le dépôt suivant repart proprement', async ({
    client,
    assert,
  }) => {
    for (const contenu of ['{pas du json', '{"a":1}', '[1,"x",{"id":3}]']) {
      fs.writeFileSync(path.join(dossier, 'annonces.json'), contenu)
      assert.lengthOf(new AnnoncesService().enAttente(), 0)
    }
    await verifier(deposer(client, { texte: 'ok' }), 201)
    assert.lengthOf(new AnnoncesService().enAttente(), 1)
  })
})
