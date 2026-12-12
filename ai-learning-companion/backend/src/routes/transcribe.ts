import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { config, maxAudioBytes } from '../config.js'
import {
  GroqRequestError,
  MissingGroqKeyError,
  transcribeWithGroq,
} from '../groq.js'
import {
  getTranscriptSegment,
  saveTranscript,
  saveTranscriptSegment,
} from '../repository.js'
import { globalizeSegmentTiming } from '../segment-timing.js'

export const transcribeRouter = Router()

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

function optionalNumber(value: unknown): number | null {
  if (typeof value !== 'string' || !value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

transcribeRouter.post('/segment', async (request, response) => {
  const audio = request.body
  if (!Buffer.isBuffer(audio) || audio.length === 0) {
    response.status(400).json({ error: 'Corps audio manquant.' })
    return
  }

  if (audio.length > maxAudioBytes) {
    response.status(413).json({
      error: `Segment audio trop volumineux (${Math.round(
        audio.length / 1024 / 1024
      )} Mo, max ${config.maxAudioMb} Mo).`,
    })
    return
  }

  const sessionId = optionalString(request.query.sessionId)
  const index = optionalNumber(request.query.index)
  const startMs = optionalNumber(request.query.startMs)
  if (!sessionId) {
    response.status(400).json({ error: 'sessionId manquant.' })
    return
  }
  if (index === null || !Number.isInteger(index) || index < 0) {
    response.status(400).json({ error: 'index de segment invalide.' })
    return
  }
  if (startMs === null || startMs < 0) {
    response.status(400).json({ error: 'startMs invalide.' })
    return
  }

  const title = optionalString(request.query.title) ?? 'Formation'
  const sourceUrl = optionalString(request.query.sourceUrl) ?? ''
  const startedAt = optionalNumber(request.query.startedAt)
  const endedAt = optionalNumber(request.query.endedAt)
  const targetLanguage =
    optionalString(request.query.targetLanguage) ?? 'Français'
  const language = optionalString(request.query.language)
  const durationMs = optionalNumber(request.query.durationMs) ?? 0

  const existing = getTranscriptSegment(sessionId, index)
  if (existing && existing.text.trim()) {
    response.json({
      sessionId,
      index: existing.index,
      startMs: existing.startMs,
      endMs: existing.endMs,
      text: existing.text,
      language: existing.language,
    })
    return
  }

  const rawContentType = request.headers['content-type'] ?? 'audio/webm'
  const mimeType = rawContentType.split(';')[0].trim() || 'audio/webm'

  try {
    const result = await transcribeWithGroq(audio, mimeType, language)
    const timing = globalizeSegmentTiming(
      { startMs, durationMs },
      result.segments.map(segment => ({
        startMs: segment.startMs,
        endMs: segment.endMs,
      }))
    )
    const text = result.text.trim()
    if (!text) {
      response.status(502).json({ error: 'Groq n’a renvoyé aucun texte.' })
      return
    }

    saveTranscriptSegment({
      sessionId,
      title,
      sourceUrl,
      startedAt,
      endedAt,
      index,
      startMs: timing.startMs,
      endMs: timing.endMs,
      text,
      language: result.language || 'Inconnue',
      targetLanguage,
      createdAt: Date.now(),
      provider: 'groq',
      model: config.groqWhisperModel,
    })

    response.json({
      sessionId,
      index,
      startMs: timing.startMs,
      endMs: timing.endMs,
      text,
      language: result.language,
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
    console.error('[transcribe/segment] erreur inattendue :', error)
    response.status(500).json({ error: 'Transcription du segment impossible.' })
  }
})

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
