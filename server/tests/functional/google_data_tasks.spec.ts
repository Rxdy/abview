import { test } from '@japa/runner'
import { google } from 'googleapis'

// Singleton GoogleTasksService : seul fichier à taper sur /tasks.
test.group('Routes /tasks', (group) => {
  let originalTasks: typeof google.tasks

  group.each.setup(() => {
    originalTasks = google.tasks
    google.tasks = (() => ({
      tasklists: {
        list: async () => ({ data: { items: [{ id: 'list-1', title: 'Rudy' }] } }),
      },
      tasks: {
        list: async () => ({
          data: { items: [{ id: 't1', title: 'Appeler', status: 'needsAction' }] },
        }),
      },
    })) as unknown as typeof google.tasks
    return () => {
      google.tasks = originalTasks
    }
  })

  test('GET /tasks retourne les listes avec leurs tâches', async ({ client, assert }) => {
    const response = await client.get('/tasks')

    response.assertStatus(200)
    const body = response.body()
    assert.lengthOf(body.lists, 1)
    assert.equal(body.lists[0].title, 'Rudy')
    assert.equal(body.lists[0].tasks[0].title, 'Appeler')
    assert.isString(body.lastRefresh)
  })
})
