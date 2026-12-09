import { DEFAULT_BACKEND_URL } from '@/core/config/backend'
import type { TranscriptionResult } from '@/core/domain/transcript'
import type {
  TranscriptionGateway,
  TranscriptionSessionInput,
} from '@/core/ports/transcription-gateway'

interface BackendSegment {
  index: number
  startMs: number
  endMs: number
  text: string
}

interface BackendResponse {
  text?: unknown
  language?: unknown
  segments?: unknown
}

function isBackendSegment(value: unknown): value is BackendSegment {
  if (typeof value !== 'object' || value === null) return false
  const segment = value as Partial<BackendSegment>
  return (
    typeof segment.index === 'number' &&
    typeof segment.startMs === 'number' &&
    typeof segment.endMs === 'number' &&
    typeof segment.text === 'string'
  )
}

export class BackendTranscriptionGateway implements TranscriptionGateway {
  constructor(private readonly baseUrl: string = DEFAULT_BACKEND_URL) {}

  async transcribe(
    audio: Blob,
    session: TranscriptionSessionInput
  ): Promise<TranscriptionResult> {
    const url = new URL('/api/transcribe', this.baseUrl)
    url.searchParams.set('sessionId', session.sessionId)
    url.searchParams.set('title', session.title)
    url.searchParams.set('sourceUrl', session.sourceUrl)
    if (session.startedAt !== null) {
      url.searchParams.set('startedAt', String(session.startedAt))
    }
    if (session.endedAt !== null) {
      url.searchParams.set('endedAt', String(session.endedAt))
    }
    if (session.language) {
      url.searchParams.set('language', session.language)
    }

    let response: Response
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': audio.type || 'audio/webm',
        },
        body: audio,
        signal: AbortSignal.timeout(300_000),
      })
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError')
      throw new Error(
        timedOut
          ? 'Le backend n’a pas répondu à temps. Réessayez.'
          : 'Backend injoignable. Lancez « npm run dev » dans backend/.'
      )
    }

    if (!response.ok) {
      let message = `Transcription impossible (HTTP ${response.status}).`
      try {
        const body = (await response.json()) as { error?: unknown }
        if (typeof body.error === 'string') {
          message = body.error
        }
      } catch {
        message = `Transcription impossible (HTTP ${response.status}).`
      }
      throw new Error(message)
    }

    let payload: BackendResponse
    try {
      payload = (await response.json()) as BackendResponse
    } catch {
      throw new Error('Réponse du backend illisible.')
    }

    if (typeof payload.text !== 'string' || !Array.isArray(payload.segments)) {
      throw new Error('Réponse du backend invalide.')
    }

    const segments = payload.segments
      .filter(isBackendSegment)
      .map((segment, index) => ({
        index,
        startMs: segment.startMs,
        endMs: segment.endMs,
        text: segment.text,
      }))

    if (segments.length === 0) {
      throw new Error('Le backend n’a renvoyé aucun segment.')
    }

    return {
      text: payload.text,
      language: typeof payload.language === 'string' ? payload.language : '',
      segments,
    }
  }
}

export const backendTranscriptionGateway = new BackendTranscriptionGateway()
