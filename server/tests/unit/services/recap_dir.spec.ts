import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from '@japa/runner'
import { dossierRecap } from '#services/recap_dir'
import StatsService from '#services/stats'
import GoogleCalendarService from '#services/calendar'

test.group('Dossier du récap annuel', (group) => {
  let ancien: string | undefined
  group.each.setup(() => {
    ancien = process.env.RECAP_DIR
    return () => {
      if (ancien === undefined) delete process.env.RECAP_DIR
      else process.env.RECAP_DIR = ancien
    }
  })

  test('par défaut : app/database/recap dans le dossier courant', ({ assert }) => {
    delete process.env.RECAP_DIR
    assert.equal(dossierRecap(), path.join(process.cwd(), 'app', 'database', 'recap'))
  })

  test("sans RECAP_DIR (vide ou absent), le volume monté n'est pas utilisé", ({ assert }) => {
    const volume = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-volume-'))
    for (const valeur of ['', undefined]) {
      if (valeur === undefined) delete process.env.RECAP_DIR
      else process.env.RECAP_DIR = valeur
      assert.notEqual(dossierRecap(), path.join(volume, 'recap'))
      assert.equal(dossierRecap(), path.join(process.cwd(), 'app', 'database', 'recap'))
    }
  })

  test('RECAP_DIR place les archives dans un volume conservé entre deux mises à jour', ({
    assert,
  }) => {
    const volume = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-volume-'))
    process.env.RECAP_DIR = path.join(volume, 'recap')

    // Les statistiques de tâches s'écrivent dans le volume...
    const stats = new StatsService()
    stats.recordTaskCreated('liste', 'Courses', 'tache-1')
    assert.isTrue(fs.existsSync(path.join(volume, 'recap', 'yearly-stats.json')))

    // ... et les archives d'événements aussi
    assert.equal(new GoogleCalendarService().dossierArchives, path.join(volume, 'recap'))
  })
})
