import fs from 'node:fs'
import path from 'node:path'
import type { ListStats, TaskStats, UserTaskStats, YearStats } from '#services/stats/types'

/**
 * Statistiques annuelles des tâches : enregistrement au fil de l'eau, lecture de l'année passée, archivage de fin d'année.
 * Les données vivent dans `yearly-stats.json` (année en cours) et `yearly-stats-AAAA.json` (années archivées).
 */
export default class TaskStatsStore {
  private statsFile: string

  constructor(private statsDir: string) {
    fs.mkdirSync(statsDir, { recursive: true })
    this.statsFile = path.join(statsDir, 'yearly-stats.json')
    if (!fs.existsSync(this.statsFile)) {
      this.saveStats({ year: new Date().getFullYear(), tasks: [], userStats: [], listStats: [] })
    }
  }

  public loadStats(): YearStats {
    try {
      const data = fs.readFileSync(this.statsFile, 'utf8')
      const parsed = JSON.parse(data)

      // Convert arrays back to Sets
      parsed.tasks = parsed.tasks.map((task: any) => ({
        ...task,
        createdIds: new Set(task.createdIds || []),
        completedIds: new Set(task.completedIds || []),
      }))

      return parsed
    } catch (error) {
      console.error('Error loading stats:', error)
      return { year: new Date().getFullYear(), tasks: [], userStats: [], listStats: [] }
    }
  }

  private saveStats(stats: YearStats): void {
    try {
      // Convert Sets to arrays for JSON serialization
      const serializableStats = {
        ...stats,
        tasks: stats.tasks.map((task) => ({
          ...task,
          createdIds: Array.from(task.createdIds),
          completedIds: Array.from(task.completedIds),
        })),
      }

      fs.writeFileSync(this.statsFile, JSON.stringify(serializableStats, null, 2))
    } catch (error) {
      console.error('Error saving stats:', error)
    }
  }

  public getCurrentYearStats(): YearStats {
    const currentYear = new Date().getFullYear()
    const stats = this.loadStats()

    // If it's a new year, archive old data before resetting
    if (stats.year !== currentYear) {
      const oldYear = stats.year
      const archiveFile = path.join(this.statsDir, `yearly-stats-${oldYear}.json`)

      // Archive if not already archived
      if (!fs.existsSync(archiveFile)) {
        const serializableStats = {
          ...stats,
          tasks: stats.tasks.map((task) => ({
            ...task,
            createdIds: Array.from(task.createdIds),
            completedIds: Array.from(task.completedIds),
          })),
        }
        fs.writeFileSync(archiveFile, JSON.stringify(serializableStats, null, 2))
        console.log(`📦 Données de l'année ${oldYear} archivées automatiquement au démarrage`)
      }

      const newStats = {
        year: currentYear,
        tasks: [],
        userStats: [],
        listStats: [],
      }
      this.saveStats(newStats)
      return newStats
    }

    return stats
  }

  public recordTaskCreated(listId: string, listTitle: string, taskId?: string): void {
    const stats = this.getCurrentYearStats()
    let taskStat = stats.tasks.find((t) => t.listId === listId)

    if (!taskStat) {
      taskStat = {
        listId,
        listTitle,
        createdIds: new Set<string>(),
        completedIds: new Set<string>(),
        created: 0,
        completed: 0,
      }
      stats.tasks.push(taskStat)
    }

    // Only increment if this task hasn't been recorded yet
    if (taskId && !taskStat.createdIds.has(taskId)) {
      taskStat.createdIds.add(taskId)
      taskStat.created = taskStat.createdIds.size
      this.saveStats(stats)
    }
  }

  public recordTaskCompleted(listId: string, listTitle: string, taskId?: string): void {
    const stats = this.getCurrentYearStats()
    let taskStat = stats.tasks.find((t) => t.listId === listId)

    if (!taskStat) {
      taskStat = {
        listId,
        listTitle,
        createdIds: new Set<string>(),
        completedIds: new Set<string>(),
        created: 0,
        completed: 0,
      }
      stats.tasks.push(taskStat)
    }

    // Only increment if this task hasn't been recorded yet
    if (taskId && !taskStat.completedIds.has(taskId)) {
      taskStat.completedIds.add(taskId)
      taskStat.completed = taskStat.completedIds.size
      this.saveStats(stats)
    } else if (!taskId) {
      // Fallback for backward compatibility
      taskStat.completed += 1
      this.saveStats(stats)
    }
  }

  public updateTaskStatsFromCurrentState(taskLists: any[]): void {
    console.log('🔄 Updating task stats from current state, received lists:', taskLists.length)
    const stats = this.getCurrentYearStats()

    // Reset all counters
    stats.tasks.forEach((taskStat) => {
      taskStat.createdIds.clear()
      taskStat.completedIds.clear()
      taskStat.created = 0
      taskStat.completed = 0
    })

    // Count current state from all task lists
    taskLists.forEach((list) => {
      console.log(`📋 Processing list: ${list.title} (${list.id}) with ${list.tasks.length} tasks`)
      let taskStat = stats.tasks.find((t) => t.listId === list.id)

      if (!taskStat) {
        taskStat = {
          listId: list.id,
          listTitle: list.title,
          createdIds: new Set<string>(),
          completedIds: new Set<string>(),
          created: 0,
          completed: 0,
        }
        stats.tasks.push(taskStat)
        console.log(`➕ Created new stat entry for list: ${list.title}`)
      }

      // Count all tasks in this list
      let createdCount = 0
      let completedCount = 0

      list.tasks.forEach((task: any) => {
        // Every task is "created"
        if (!taskStat.createdIds.has(task.id)) {
          taskStat.createdIds.add(task.id)
          createdCount++
        }

        // Count completed tasks
        if (task.status === 'completed' && !taskStat.completedIds.has(task.id)) {
          taskStat.completedIds.add(task.id)
          completedCount++
          console.log(`✅ Found completed task: ${task.title} in list ${list.title}`)
        }
      })

      // Update counters
      taskStat.created = taskStat.createdIds.size
      taskStat.completed = taskStat.completedIds.size

      console.log(
        `📊 List ${list.title}: ${createdCount} created, ${completedCount} completed (total: ${taskStat.created}/${taskStat.completed})`
      )
    })

    this.saveStats(stats)
    console.log(
      '💾 Stats saved:',
      stats.tasks.map((t) => ({
        list: t.listTitle,
        created: t.created,
        completed: t.completed,
        createdIdsSize: t.createdIds.size,
        completedIdsSize: t.completedIds.size,
      }))
    )
  }

  public getPastYearStats(): YearStats | null {
    const currentYear = new Date().getFullYear()
    const pastYear = currentYear - 1
    const statsFile = path.join(this.statsDir, `yearly-stats-${pastYear}.json`)

    console.log(`📊 Looking for stats file: ${statsFile}`)
    console.log(`📅 Current year: ${currentYear}, Past year: ${pastYear}`)
    console.log(`📄 File exists: ${fs.existsSync(statsFile)}`)

    if (fs.existsSync(statsFile)) {
      try {
        const data = fs.readFileSync(statsFile, 'utf8')
        const stats = JSON.parse(data)

        // Convert arrays back to Sets if needed
        if (stats.tasks && Array.isArray(stats.tasks)) {
          stats.tasks = stats.tasks.map((task: any) => ({
            ...task,
            createdIds: new Set(task.createdIds || []),
            completedIds: new Set(task.completedIds || []),
          }))
        }

        // Generate user and list stats from task data
        stats.userStats = this.generateUserStats(stats.tasks)
        stats.listStats = this.generateListStats(stats.tasks)

        console.log(`✅ Loaded archived stats for ${pastYear}:`, {
          tasks: stats.tasks?.length || 0,
          totalCreated: stats.tasks?.reduce((sum: number, t: any) => sum + t.created, 0) || 0,
          totalCompleted: stats.tasks?.reduce((sum: number, t: any) => sum + t.completed, 0) || 0,
        })

        return stats
      } catch (error) {
        console.error('❌ Error loading past year stats:', error)
        return null
      }
    }

    // Pas d'archive : aucune donnée à présenter (surtout pas celles de l'année en cours présentées comme passées)
    return null
  }

  /** Archive les statistiques de tâches de leur propre année (le 31 décembre, ou en rattrapage) puis repart de zéro. */
  public archiveTaskStats(): void {
    const currentYear = new Date().getFullYear()
    const stats = this.loadStats()

    // On archive l'année des statistiques elles-mêmes : le 31 décembre, ou en rattrapage si le serveur n'a pas tourné ce jour-là
    if (stats.year <= currentYear) {
      const archiveFile = path.join(this.statsDir, `yearly-stats-${stats.year}.json`)

      // Convert Sets to arrays for JSON serialization
      const serializableStats = {
        ...stats,
        tasks: stats.tasks.map((task) => ({
          ...task,
          createdIds: Array.from(task.createdIds),
          completedIds: Array.from(task.completedIds),
        })),
      }

      fs.writeFileSync(archiveFile, JSON.stringify(serializableStats, null, 2))

      // Reset for new year
      this.saveStats({
        year: Math.max(stats.year + 1, currentYear),
        tasks: [],
        userStats: [],
        listStats: [],
      })
    }
  }

  private generateUserStats(tasks: TaskStats[]): UserTaskStats[] {
    const users = ['Rudy', 'Caroline', 'Julie', 'Luis', 'Courses']
    const userStats: UserTaskStats[] = []

    for (const user of users) {
      const userTasks = tasks.filter((task) => task.listTitle.toLowerCase() === user.toLowerCase())

      const totalCreated = userTasks.reduce((sum, task) => sum + task.created, 0)
      const totalCompleted = userTasks.reduce((sum, task) => sum + task.completed, 0)
      const completionRate = totalCreated > 0 ? (totalCompleted / totalCreated) * 100 : 0

      userStats.push({
        user,
        totalCreated,
        totalCompleted,
        completionRate: Math.round(completionRate * 100) / 100, // Round to 2 decimal places
        lists: userTasks.map((task) => ({
          listId: task.listId,
          listTitle: task.listTitle,
          created: task.created,
          completed: task.completed,
        })),
      })
    }

    return userStats
  }

  private generateListStats(tasks: TaskStats[]): ListStats[] {
    const listMap = new Map<string, TaskStats[]>()

    // Group tasks by list title
    tasks.forEach((task) => {
      const listTitle = task.listTitle
      if (!listMap.has(listTitle)) {
        listMap.set(listTitle, [])
      }
      listMap.get(listTitle)!.push(task)
    })

    const listStats: ListStats[] = []

    for (const [listTitle, listTasks] of listMap) {
      const totalCreated = listTasks.reduce((sum, task) => sum + task.created, 0)
      const totalCompleted = listTasks.reduce((sum, task) => sum + task.completed, 0)
      const totalTasks = totalCreated + totalCompleted // Assuming completed tasks were also created
      const completionRate = totalCreated > 0 ? (totalCompleted / totalCreated) * 100 : 0

      // Count unique users (though each list should belong to one user)
      const userCount = 1 // Since each list belongs to one user

      listStats.push({
        listTitle,
        totalTasks,
        totalCreated,
        totalCompleted,
        completionRate: Math.round(completionRate * 100) / 100,
        userCount,
      })
    }

    // Sort by total tasks descending
    return listStats.sort((a, b) => b.totalTasks - a.totalTasks)
  }
}
