import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { config, maxAudioBytes } from './config.js'
import { db, DB_PATH } from './db.js'
import { providersRouter } from './routes/providers.js'
import { transcribeRouter } from './routes/transcribe.js'
import { translateRouter } from './routes/translate.js'
import { transcriptsRouter } from './routes/transcripts.js'

const app = express()

app.use(cors())

app.get('/api/health', (_request, response) => {
  try {
    db.prepare('SELECT 1').get()
    response.json({ ok: true, database: 'ok' })
  } catch (error) {
    console.error('[health] base indisponible :', error)
    response.status(500).json({ ok: false, database: 'error' })
  }
})

app.use('/api/providers/status', providersRouter)
app.use('/api/transcripts', transcriptsRouter)
app.use(
  '/api/transcribe',
  express.raw({
    type: ['audio/*', 'application/octet-stream'],
    limit: maxAudioBytes,
  }),
  transcribeRouter
)

app.use(express.json({ limit: '1mb' }))
app.use('/api/translate', translateRouter)

app.use((_request, response) => {
  response.status(404).json({ error: 'Route inconnue.' })
})

const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next
) => {
  const details = error as { status?: unknown; message?: unknown }
  const status =
    typeof details.status === 'number' ? details.status : 500
  const message =
    status === 413
      ? `Audio trop volumineux (max ${config.maxAudioMb} Mo).`
      : error instanceof Error
        ? error.message
        : 'Erreur interne.'

  if (status >= 500) {
    console.error('[backend] erreur :', error)
  }

  response.status(status).json({ error: message })
}

app.use(errorHandler)

const server = app.listen(config.port, config.host, () => {
  console.log(
    `[backend] http://${config.host}:${config.port} — SQLite: ${DB_PATH}`
  )
  console.log(
    `[backend] GROQ_API_KEY : ${config.groqApiKey ? 'configurée' : 'manquante'}`
  )
})

function shutdown(signal: string): void {
  console.log(`[backend] arrêt (${signal})`)
  server.close(() => {
    db.close()
    process.exit(0)
  })
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))
