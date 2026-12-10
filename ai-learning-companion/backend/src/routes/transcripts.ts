import { Router } from 'express'
import { deleteTranscript, getTranscript } from '../repository.js'

export const transcriptsRouter = Router()

transcriptsRouter.get('/:sessionId', (request, response) => {
  const transcript = getTranscript(request.params.sessionId)
  if (!transcript) {
    response.status(404).json({ error: 'Transcription inconnue.' })
    return
  }
  response.json(transcript)
})

transcriptsRouter.delete('/:sessionId', (request, response) => {
  const transcript = getTranscript(request.params.sessionId)
  if (!transcript) {
    response.status(404).json({ error: 'Transcription inconnue.' })
    return
  }
  deleteTranscript(request.params.sessionId)
  response.json({ deleted: true })
})
