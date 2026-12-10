import { Router } from 'express'
import { GroqRequestError, MissingGroqKeyError } from '../groq.js'
import { translateWithGroq } from '../groq-translation.js'
import { getTranscript, saveTranslations } from '../repository.js'

export const translateRouter = Router()

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined
}

translateRouter.post('/', async (request, response) => {
  const sessionId = optionalString(request.body?.sessionId)
  if (!sessionId) {
    response.status(400).json({ error: 'Session manquante.' })
    return
  }

  const transcript = getTranscript(sessionId)
  if (!transcript) {
    response.status(404).json({ error: 'Transcription inconnue.' })
    return
  }

  const targetLanguage =
    optionalString(request.body?.targetLanguage) ?? transcript.targetLanguage

  try {
    const translations = await translateWithGroq(
      transcript.segments.map(segment => segment.original),
      targetLanguage
    )

    saveTranslations(
      sessionId,
      targetLanguage,
      transcript.segments.map((segment, index) => ({
        index: segment.index,
        translation: translations[index] ?? '',
      }))
    )

    const updated = getTranscript(sessionId)
    if (!updated) {
      response.status(500).json({ error: 'Traduction non enregistrée.' })
      return
    }

    response.json(updated)
  } catch (error) {
    if (error instanceof MissingGroqKeyError) {
      response.status(503).json({ error: error.message })
      return
    }
    if (error instanceof GroqRequestError) {
      response.status(error.status).json({ error: error.message })
      return
    }
    console.error('[translate] erreur inattendue :', error)
    response.status(500).json({ error: 'Traduction impossible.' })
  }
})
