<template>
  <div class="slide tasks-slide">
    <h3>📊 Productivité de l'année</h3>

    <!-- Section principale : Statistiques globales -->
    <div class="tasks-main-section">
      <div class="global-stats-card">
        <div class="stats-header">
          <div class="stat-icon">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="currentColor">
              <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z"/>
            </svg>
          </div>
          <div class="stats-data">
            <div class="success-rate">{{ globalSuccessRate }}%</div>
            <div class="success-label">Taux de réussite global</div>
            <div class="success-description">{{ totalTasksCompleted }}/{{ totalTasksCreated }} tâches terminées</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Layout en colonnes pour toute la page -->
    <div class="tasks-columns">
      <!-- Colonne 1: Statistiques principales -->
      <div class="tasks-column">
        <div class="tasks-section">
          <h4>🎯 Vue d'ensemble</h4>
          <div class="main-stats-grid">
            <div class="stat-card primary">
              <div class="stat-icon created">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                </svg>
              </div>
              <div class="stat-data">
                <div class="stat-value">{{ totalTasksCreated }}</div>
                <div class="stat-label">Tâches créées</div>
                <div class="stat-source">{{ totalTasksCreated > 0 ? 'Données réelles' : 'Données de test' }}</div>
              </div>
            </div>

            <div class="stat-card primary">
              <div class="stat-icon completed">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>
                </svg>
              </div>
              <div class="stat-data">
                <div class="stat-value">{{ totalTasksCompleted }}</div>
                <div class="stat-label">Tâches terminées</div>
                <div class="stat-source">{{ totalTasksCompleted > 0 ? 'Données réelles' : 'Données de test' }}</div>
              </div>
            </div>

            <div class="stat-card primary">
              <div class="stat-icon pending">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.94-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
                </svg>
              </div>
              <div class="stat-data">
                <div class="stat-value">{{ totalTasksCreated - totalTasksCompleted }}</div>
                <div class="stat-label">Tâches en attente</div>
                <div class="stat-source">À compléter</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Colonne 2: Statistiques par liste -->
      <div class="tasks-column">
        <div class="tasks-section">
          <h4>📋 Par liste</h4>
          <div class="lists-stats-grid">
            <div v-for="list in tasksByList" :key="list.listId" class="list-stat-card">
              <div class="list-header">
                <div class="list-name" :style="{ color: getListColor(list.listTitle) }">
                  {{ list.listTitle }}
                </div>
                <div class="list-success-rate">{{ Math.round((list.completed / list.created) * 100) }}%</div>
              </div>
              <div class="list-details">
                <div class="detail-item">
                  <span class="detail-value">{{ list.created }}</span>
                  <span class="detail-label">créées</span>
                </div>
                <div class="detail-item">
                  <span class="detail-value">{{ list.completed }}</span>
                  <span class="detail-label">terminées</span>
                </div>
                <div class="detail-item">
                  <span class="detail-value">{{ list.created - list.completed }}</span>
                  <span class="detail-label">en attente</span>
                </div>
              </div>
              <div class="progress-bar">
                <div class="progress-fill" :style="{ width: `${(list.completed / list.created) * 100}%`, backgroundColor: getListColor(list.listTitle) }"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Colonne 3: Statistiques simples -->
      <div class="tasks-column">
        <div class="tasks-section">
          <h4>📊 Résumé</h4>
          <div class="summary-grid">
            <div class="summary-card">
              <div class="summary-icon">🎯</div>
              <div class="summary-content">
                <div class="summary-value">{{ averageTasksPerDay }}/jour</div>
                <div class="summary-label">Tâches créées</div>
              </div>
            </div>

            <div class="summary-card">
              <div class="summary-icon">✅</div>
              <div class="summary-content">
                <div class="summary-value">{{ averageCompletedPerDay }}/jour</div>
                <div class="summary-label">Tâches terminées</div>
              </div>
            </div>

            <div class="summary-card">
              <div class="summary-icon">📈</div>
              <div class="summary-content">
                <div class="summary-value">{{ activeListsCount }}</div>
                <div class="summary-label">Listes actives</div>
              </div>
            </div>

            <div class="summary-card">
              <div class="summary-icon">🏆</div>
              <div class="summary-content">
                <div class="summary-value">{{ bestList?.listTitle || 'Aucune' }}</div>
                <div class="summary-label">Meilleure liste</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Props {
  totalTasksCreated: number
  totalTasksCompleted: number
  tasksByList: any[]
}

const props = defineProps<Props>()

// Taux de réussite global
const globalSuccessRate = computed(() => {
  if (props.totalTasksCreated === 0) return 0
  return Math.round((props.totalTasksCompleted / props.totalTasksCreated) * 100)
})

// Moyennes par jour (approximation basée sur 365 jours)
const averageTasksPerDay = computed(() => {
  return Math.round(props.totalTasksCreated / 365 * 10) / 10
})

const averageCompletedPerDay = computed(() => {
  return Math.round(props.totalTasksCompleted / 365 * 10) / 10
})

// Meilleure liste (plus haut taux de réussite)
const bestList = computed(() => {
  if (!props.tasksByList.length) return null
  return props.tasksByList.reduce((best, current) => {
    const bestRate = best.completed / best.created
    const currentRate = current.completed / current.created
    return currentRate > bestRate ? current : best
  })
})

// Liste la plus productive (plus de tâches terminées)
const mostProductiveList = computed(() => {
  if (!props.tasksByList.length) return null
  return props.tasksByList.reduce((most, current) => {
    return current.completed > most.completed ? current : most
  })
})

// Nombre de listes actives (avec au moins une tâche)
const activeListsCount = computed(() => {
  return props.tasksByList.filter(list => list.created > 0).length
})

function getListColor(listTitle: string): string {
  const colorMap: { [key: string]: string } = {
    'Rudy': '#9b59b6',
    'Julie': '#3498db',
    'Luis': '#e74c3c',
    'Courses': '#27ae60',
    'Général': '#f39c12',
    'Travail': '#e74c3c',
    'Perso': '#27ae60',
    'Idées': '#f39c12',
    'Projets': '#9b59b6',
    'Santé': '#e91e63',
    'Finance': '#607d8b',
    'Loisirs': '#ff9800',
    'Famille': '#4caf50',
    'Voyages': '#00bcd4',
    'Études': '#673ab7'
  }
  return colorMap[listTitle] || '#666'
}
</script>

<style scoped src="./TasksSlide.css"></style>