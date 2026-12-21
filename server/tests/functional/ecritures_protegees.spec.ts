import { test } from '@japa/runner'
import router from '@adonisjs/core/services/router'

// R-06 / R-08 (docs/risques.md) : aucune route d'écriture ne répond sans jeton valide. On parcourt TOUTES les routes enregistrées
// qui ne sont pas des lectures : une route ajoutée plus tard sans contrôle de jeton fait échouer ce test, sans qu'il soit à modifier.

const LECTURES = new Set(['GET', 'HEAD'])
// Lectures qui exigent le jeton d'administration (les autres lectures sont libres : choix assumé, R-06)
const LECTURES_PROTEGEES = ['/annonces', '/logs', '/logs/api', '/logs-files']
const JETON = 'jeton-admin-de-test'
const JETON_ANNONCES = 'jeton-annonces-de-test'

function routesDEcriture() {
  const liste: { methode: string; chemin: string }[] = []
  for (const routes of Object.values(router.toJSON())) {
    for (const route of routes) {
      for (const methode of route.methods) {
        if (LECTURES.has(methode)) continue
        liste.push({ methode, chemin: route.pattern.replace(/:[A-Za-z_]+\??/g, '1') })
      }
    }
  }
  return liste
}

test.group('Écritures : aucune route sans jeton', (group) => {
  const origine = {
    admin: process.env.ABVIEW_ADMIN_TOKEN,
    annonces: process.env.ABVIEW_ANNONCES_TOKEN,
  }
  group.each.teardown(() => {
    for (const [nom, valeur] of [
      ['ABVIEW_ADMIN_TOKEN', origine.admin],
      ['ABVIEW_ANNONCES_TOKEN', origine.annonces],
    ] as const) {
      if (valeur === undefined) delete process.env[nom]
      else process.env[nom] = valeur
    }
  })

  test("le parcours trouve bien les routes d'écriture connues", ({ assert }) => {
    const attendues = ['PUT /veille', 'POST /annonces', 'POST /logs', 'PUT /configuration/active']
    const trouvees = routesDEcriture().map((r) => `${r.methode} ${r.chemin}`)
    for (const route of attendues) assert.include(trouvees, route)
  })

  test("sans jeton : 401 sur chaque route d'écriture (jetons réglés)", async ({
    client,
    assert,
  }) => {
    process.env.ABVIEW_ADMIN_TOKEN = JETON
    process.env.ABVIEW_ANNONCES_TOKEN = JETON_ANNONCES
    for (const { methode, chemin } of routesDEcriture()) {
      const r = await client.request(chemin, methode as 'POST')
      assert.equal(r.status(), 401, `${methode} ${chemin} répond ${r.status()} sans jeton`)
    }
  })

  test('mauvais jeton, jeton trop court ou trop long : 401', async ({ client, assert }) => {
    process.env.ABVIEW_ADMIN_TOKEN = JETON
    process.env.ABVIEW_ANNONCES_TOKEN = JETON_ANNONCES
    for (const mauvais of [
      'Bearer autre-jeton',
      `Bearer ${JETON.slice(0, -1)}`,
      `Bearer ${JETON}x`,
      'Bearer ',
      JETON,
    ]) {
      for (const { methode, chemin } of routesDEcriture()) {
        const r = await client.request(chemin, methode as 'POST').header('Authorization', mauvais)
        assert.equal(
          r.status(),
          401,
          `${methode} ${chemin} avec « ${mauvais} » répond ${r.status()}`
        )
      }
    }
  })

  test('jeton des annonces : refusé partout sauf sur le dépôt', async ({ client, assert }) => {
    process.env.ABVIEW_ADMIN_TOKEN = JETON
    process.env.ABVIEW_ANNONCES_TOKEN = JETON_ANNONCES
    for (const { methode, chemin } of routesDEcriture()) {
      if (methode === 'POST' && chemin === '/annonces') continue
      const r = await client
        .request(chemin, methode as 'POST')
        .header('Authorization', `Bearer ${JETON_ANNONCES}`)
      assert.equal(r.status(), 401, `${methode} ${chemin} accepte le jeton des annonces`)
    }
  })

  test('lectures protégées : le jeton des annonces ne les ouvre pas', async ({
    client,
    assert,
  }) => {
    process.env.ABVIEW_ADMIN_TOKEN = JETON
    process.env.ABVIEW_ANNONCES_TOKEN = JETON_ANNONCES
    for (const chemin of LECTURES_PROTEGEES) {
      const sans = await client.get(chemin)
      assert.equal(sans.status(), 401, `GET ${chemin} répond ${sans.status()} sans jeton`)
      const annonces = await client.get(chemin).header('Authorization', `Bearer ${JETON_ANNONCES}`)
      assert.equal(annonces.status(), 401, `GET ${chemin} accepte le jeton des annonces`)
    }
  })

  test("jetons non réglés : l'écriture est coupée (503), jamais ouverte", async ({
    client,
    assert,
  }) => {
    delete process.env.ABVIEW_ADMIN_TOKEN
    delete process.env.ABVIEW_ANNONCES_TOKEN
    for (const { methode, chemin } of routesDEcriture()) {
      const r = await client.request(chemin, methode as 'POST')
      assert.equal(r.status(), 503, `${methode} ${chemin} répond ${r.status()} sans jeton réglé`)
    }
  })
})
