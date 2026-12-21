import { test } from '@japa/runner'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import AnnoncesService, { ErreurAnnonce } from '#services/annonces'
import RappelsAgenda, { direHeure, rappelsDus } from '#services/rappels_agenda'
import type { Event } from '#services/calendar'

const evenement = (surcharge: Partial<Event>): Event => ({
  id: 'e1',
  summary: 'Rendez vous PAP',
  start: '2026-12-17T18:00:00+01:00',
  end: '2026-12-17T19:00:00+01:00',
  description: '',
  location: '',
  categorie: null,
  couleur: null,
  ...surcharge,
})
// Paris = UTC+1 en décembre
const a = (heureParis: string) =>
  new Date(`2026-12-17T${heureParis}${heureParis.length === 5 ? ':00' : ''}+01:00`)

test.group('Rappels d’agenda (annonces vocales)', () => {
  test('dit l’heure comme Piper la prononce', ({ assert }) => {
    assert.equal(direHeure(a('10:30')), '10 heures 30')
    assert.equal(direHeure(a('18:00')), '18 heures')
  })

  test('rappel « 1 h » entre une heure et 30 minutes avant, « 30 min » ensuite, rien avant', ({
    assert,
  }) => {
    const e = [evenement({})]
    assert.lengthOf(rappelsDus(e, a('16:30')), 0) // 1 h 30 avant
    const une = rappelsDus(e, a('17:10'))
    assert.lengthOf(une, 1)
    assert.match(une[0].cle, /:1h$/)
    assert.equal(une[0].texte, 'Rappel : Rendez vous PAP, à 18 heures, dans 50 minutes.')
    const demi = rappelsDus(e, a('17:40'))
    assert.match(demi[0].cle, /:30min$/)
    assert.include(demi[0].texte, 'dans 20 minutes')
    assert.lengthOf(rappelsDus(e, a('18:05')), 0) // déjà commencé
  })

  test('le rappel « 30 min » dit le délai réel quand il reste moins de 30 minutes', ({
    assert,
  }) => {
    const e = [evenement({})] // 18 h
    assert.include(rappelsDus(e, a('17:40'))[0].texte, 'dans 20 minutes')
    assert.include(rappelsDus(e, a('17:53'))[0].texte, 'dans 7 minutes')
    assert.include(rappelsDus(e, a('17:59'))[0].texte, 'dans 1 minute.')
  })

  test('précis : « dans 60 minutes » quand la voix tombera à 60 minutes pile, « dans 30 minutes » à 30 pile', ({
    assert,
  }) => {
    const e = [evenement({})] // 18 h ; la voix suit le dépôt de 8 s
    assert.lengthOf(rappelsDus(e, a('16:59:51')), 0)
    const soixante = rappelsDus(e, a('16:59:52'))
    assert.match(soixante[0].cle, /:1h$/)
    assert.include(soixante[0].texte, 'dans 60 minutes')
    assert.lengthOf(rappelsDus(e, a('17:29:51')), 0)
    const trente = rappelsDus(e, a('17:29:52'))
    assert.match(trente[0].cle, /:30min$/)
    assert.include(trente[0].texte, 'dans 30 minutes')
  })

  test('ni poste de travail, ni périscolaire, ni journée entière', ({ assert }) => {
    const maintenant = a('17:40')
    assert.lengthOf(rappelsDus([evenement({ categorie: 'travail' })], maintenant), 0)
    assert.lengthOf(rappelsDus([evenement({ categorie: 'periscolaire' })], maintenant), 0)
    assert.lengthOf(
      rappelsDus([evenement({ start: '2026-12-17', end: '2026-12-18' })], maintenant),
      0
    )
  })

  test('silence de 22 h à 8 h', ({ assert }) => {
    const tot = evenement({ start: '2026-12-17T08:30:00+01:00' })
    assert.lengthOf(rappelsDus([tot], a('07:45')), 0)
    assert.lengthOf(rappelsDus([tot], a('08:05')), 1)
    const tard = evenement({ start: '2026-12-17T22:20:00+01:00' })
    assert.lengthOf(rappelsDus([tard], a('21:50')), 1)
    assert.lengthOf(rappelsDus([tard], a('22:05')), 0)
  })

  test('la poubelle suit la règle commune : 1 h puis 30 min avant (événement à 20 h)', ({
    assert,
  }) => {
    const p = evenement({
      summary: 'Poubelle — Jaune',
      categorie: 'poubelle',
      start: '2026-12-17T20:00:00+01:00',
    })
    assert.lengthOf(rappelsDus([p], a('18:30')), 0)
    const une = rappelsDus([p], a('19:05'))
    assert.equal(une[0].texte, 'Rappel : Poubelle, Jaune, à 20 heures, dans 55 minutes.')
    assert.include(rappelsDus([p], a('19:35'))[0].texte, 'dans 25 minutes')
  })

  test('un événement déplacé est rappelé à sa nouvelle heure (nouvelle clé)', ({ assert }) => {
    const avant = rappelsDus([evenement({})], a('17:10'))[0].cle
    const apres = rappelsDus([evenement({ start: '2026-12-17T18:15:00+01:00' })], a('17:20'))[0].cle
    assert.notEqual(avant, apres)
  })

  test('vérifier dépose une seule fois par rappel', async ({ assert }) => {
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-rappels-'))
    const ancien = process.env.DONNEES_DIR
    process.env.DONNEES_DIR = dossier
    try {
      const annonces = new AnnoncesService()
      const rappels = new RappelsAgenda({ listEvents: async () => [evenement({})] }, annonces)
      assert.equal(await rappels.verifier(a('17:10')), 1)
      assert.equal(await rappels.verifier(a('17:11')), 0)
      assert.lengthOf(annonces.enAttente(a('17:11').getTime()), 1)
      assert.equal(await rappels.verifier(a('17:40')), 1) // rappel « 30 min » distinct
    } finally {
      if (ancien === undefined) delete process.env.DONNEES_DIR
      else process.env.DONNEES_DIR = ancien
      fs.rmSync(dossier, { recursive: true, force: true })
    }
  })

  test('« dans une heure » seulement avec de la marge avant le « 30 min »', ({ assert }) => {
    assert.lengthOf(rappelsDus([evenement({})], a('17:27')), 0) // 33 min avant : trop près du rappel 30 min
    assert.lengthOf(rappelsDus([evenement({})], a('17:20')), 1)
  })

  test('le rappel « 1 h » expire au seuil « 30 min », et aucun ne dépasse 22 h', ({ assert }) => {
    const une = rappelsDus([evenement({})], a('17:10'))[0]
    assert.isAtMost(une.valideSecondes, 20 * 60) // 17:10 -> 17:30
    const tard = evenement({ start: '2026-12-17T22:20:00+01:00' })
    const demi = rappelsDus([tard], a('21:50'))[0]
    assert.isAtMost(demi.valideSecondes, 10 * 60) // jamais après 22 h
  })

  test("un rappel pas encore dit est retiré si l'événement est déplacé, supprimé, ou si la nuit tombe", async ({
    assert,
  }) => {
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-rappels-'))
    const ancien = process.env.DONNEES_DIR
    process.env.DONNEES_DIR = dossier
    try {
      const annonces = new AnnoncesService()
      let evenements = [evenement({})]
      const rappels = new RappelsAgenda({ listEvents: async () => evenements }, annonces)
      await rappels.verifier(a('17:35'))
      assert.lengthOf(annonces.enAttente(a('17:35').getTime()), 1)
      evenements = [evenement({ start: '2026-12-17T17:50:00+01:00' })] // avancé
      await rappels.verifier(a('17:36'))
      const attente = annonces.enAttente(a('17:36').getTime())
      assert.lengthOf(attente, 1)
      assert.include(attente[0].texte, '17 heures 50')
      evenements = [] // supprimé
      await rappels.verifier(a('17:37'))
      assert.lengthOf(annonces.enAttente(a('17:37').getTime()), 0)
    } finally {
      if (ancien === undefined) delete process.env.DONNEES_DIR
      else process.env.DONNEES_DIR = ancien
      fs.rmSync(dossier, { recursive: true, force: true })
    }
  })

  test('une file pleine ne bloque pas : le rappel est réessayé au tour suivant', async ({
    assert,
  }) => {
    const avertissements: string[] = []
    const avertir = console.warn
    console.warn = (...args: unknown[]) => void avertissements.push(args.join(' '))
    try {
      const plein = {
        ajouter: () => {
          throw new ErreurAnnonce(429, 'File pleine')
        },
        retirerEnAttente: () => 0,
      } as unknown as AnnoncesService
      const rappels = new RappelsAgenda({ listEvents: async () => [evenement({})] }, plein)
      assert.equal(await rappels.verifier(a('17:10')), 0)
      assert.lengthOf(avertissements, 1)
      assert.notInclude(avertissements[0], 'PAP') // jamais le texte de l'annonce
    } finally {
      console.warn = avertir
    }
  })

  test('le serveur agit seul : relecture espacée, évaluation rapprochée, arrêt propre', async ({
    assert,
  }) => {
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-rappels-'))
    const ancien = process.env.DONNEES_DIR
    process.env.DONNEES_DIR = dossier
    let lectures = 0
    const agenda = {
      listEvents: async () => {
        lectures++
        if (lectures === 2) throw new Error('agenda indisponible')
        return [evenement({})] // 18 h
      },
    }
    const erreurs: unknown[][] = []
    const journal = console.error
    console.error = (...args: unknown[]) => void erreurs.push(args)
    try {
      const annonces = new AnnoncesService()
      const arreter = RappelsAgenda.demarrer({
        agenda,
        annonces,
        relectureMs: 15,
        evaluationMs: 5,
        horloge: () => a('17:35'),
      })
      await new Promise((r) => setTimeout(r, 120))
      arreter()
      const lecturesALArret = lectures
      assert.isAtLeast(lecturesALArret, 3)
      assert.isAtLeast(erreurs.length, 1) // la panne d'agenda est journalisée sans casser la suite
      assert.lengthOf(annonces.enAttente(a('17:35').getTime()), 1) // un seul rappel malgré les nombreuses évaluations
      await new Promise((r) => setTimeout(r, 60))
      assert.equal(lectures, lecturesALArret) // plus rien après l'arrêt
    } finally {
      console.error = journal
      if (ancien === undefined) delete process.env.DONNEES_DIR
      else process.env.DONNEES_DIR = ancien
      fs.rmSync(dossier, { recursive: true, force: true })
    }
  })
})
