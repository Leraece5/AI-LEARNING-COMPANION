import { Router } from 'express'
import { config } from '../config.js'

export const providersRouter = Router()

providersRouter.get('/', (_request, response) => {
  response.json({
    transcription: {
      provider: 'groq',
      configured: Boolean(config.groqApiKey),
      model: config.groqWhisperModel,
    },
    translation: {
      provider: 'groq',
      configured: false,
      message: 'Traduction réelle non branchée (P0.5b).',
    },
    assistant: {
      provider: 'groq',
      configured: false,
      message: 'Assistant IA non branché (P2).',
    },
  })
})
