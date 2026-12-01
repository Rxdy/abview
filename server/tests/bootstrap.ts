import { assert } from '@japa/assert'
import { apiClient } from '@japa/api-client'
import app from '@adonisjs/core/services/app'
import type { Config } from '@japa/runner/types'
import { pluginAdonisJS } from '@japa/plugin-adonisjs'
import testUtils from '@adonisjs/core/services/test_utils'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * This file is imported by the "bin/test.ts" entrypoint file
 */

/**
 * Configure Japa plugins in the plugins array.
 * Learn more - https://japa.dev/docs/runner-config#plugins-optional
 */
export const plugins: Config['plugins'] = [assert(), apiClient(), pluginAdonisJS(app)]

/**
 * Configure lifecycle function to run before and after all the
 * tests.
 *
 * The setup functions are executed before all the tests
 * The teardown functions are executed after all the tests
 */
// Les archives du récap (statistiques, événements de l'année) vont dans un dossier temporaire : les tests n'écrivent jamais dans le dépôt.
// Défini à l'import, avant le démarrage de l'application (le noyau lance déjà un service de statistiques).
const dossierRecapTemporaire = fs.mkdtempSync(path.join(os.tmpdir(), 'abview-recap-tests-'))
process.env.RECAP_DIR = dossierRecapTemporaire

export const runnerHooks: Required<Pick<Config, 'setup' | 'teardown'>> = {
  setup: [],
  teardown: [
    () => {
      delete process.env.RECAP_DIR
      fs.rmSync(dossierRecapTemporaire, { recursive: true, force: true })
    },
  ],
}

/**
 * Configure suites by tapping into the test suite instance.
 * Learn more - https://japa.dev/docs/test-suites#lifecycle-hooks
 */
export const configureSuite: Config['configureSuite'] = (suite) => {
  if (['browser', 'functional', 'e2e'].includes(suite.name)) {
    return suite.setup(() => testUtils.httpServer().start())
  }
}
