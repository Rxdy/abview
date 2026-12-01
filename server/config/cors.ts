import { defineConfig } from '@adonisjs/cors'

/**
 * Le kiosque et l'éditeur parlent au serveur par la même adresse (nginx relaie) : aucune origine étrangère n'a besoin de CORS.
 * Les origines autorisées se règlent par CORS_ORIGINS (liste séparée par des virgules) ; hors production, le serveur de développement
 * de Vite est accepté.
 *
 * https://docs.adonisjs.com/guides/security/cors
 */
const origines = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

if (process.env.NODE_ENV !== 'production') {
  origines.push(
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173'
  )
}

const corsConfig = defineConfig({
  enabled: true,
  // Une origine absente de la liste ne reçoit aucun en-tête CORS : le navigateur refuse la réponse
  origin: (origine: string) => origines.includes(origine),
  methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'],
  headers: ['Content-Type', 'Authorization'],
  exposeHeaders: [],
  // Le jeton voyage dans l'en-tête Authorization, jamais dans un cookie : pas besoin d'identifiants
  credentials: false,
  maxAge: 90,
})

export default corsConfig
