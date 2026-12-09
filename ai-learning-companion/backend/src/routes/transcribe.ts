import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { config, maxAudioBytes } from '../config.js'
import {
  GroqRequestError,
  MissingGroqKeyError,
  transcribeWithGroq,
} from '../groq.js'
import { saveTranscript } from '../repository.js'

export const transcribeRouter = Router()

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function optionalNumber(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

transcribeRouter.post('/', async (request, response) => {
  const audio = request.body
  if (!Buffer.isBuffer(audio) || audio.length === 0) {
    response.status(400).json({ error: 'Corps audio manquant.' })
    return
  }

  if (audio.length > maxAudioBytes) {
    response.status(413).json({
      error: `Audio trop volumineux (${Math.round(
        audio.length / 1024 / 1024
      )} Mo, max ${config.maxAudioMb} Mo).`,
    })
    return
  }

  const sessionId = optionalString(request.query.sessionId) ?? randomUUID()
  const title = optionalString(request.query.title) ?? 'Formation'
  const sourceUrl = optionalString(request.query.sourceUrl) ?? ''
  const startedAt = optionalNumber(request.query.startedAt)
  const endedAt = optionalNumber(request.query.endedAt)
  const targetLanguage =
    optionalString(request.query.targetLanguage) ?? 'Français'
  const language = optionalString(request.query.language)

  const rawContentType = request.headers['content-type'] ?? 'audio/webm'
  const mimeType = rawContentType.split(';')[0].trim() || 'audio/webm'

  try {
    const result = await transcribeWithGroq(audio, mimeType, language)
    const createdAt = Date.now()

    saveTranscript({
      sessionId,
      title,
      sourceUrl,
      startedAt,
      endedAt,
      originalLanguage: result.language || 'Inconnue',
      targetLanguage,
      createdAt,
      provider: 'groq',
      model: config.groqWhisperModel,
      text: result.text,
      segments: result.segments,
    })

    response.json({
      sessionId,
      text: result.text,
      language: result.language,
      segments: result.segments,
    })
  } catch (error) {
    if (error instanceof MissingGroqKeyError) {
      response.status(503).json({ error: error.message })
      return
    }
    if (error instanceof GroqRequestError) {
      response.status(error.status).json({ error: error.message })
      return
    }
    console.error('[transcribe] erreur inattendue :', error)
    response.status(500).json({ error: 'Transcription impossible.' })
  }
})
