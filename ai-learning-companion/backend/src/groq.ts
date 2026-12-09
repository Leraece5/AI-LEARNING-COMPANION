import { config } from './config.js'
import type { TranscriptSegment } from './types.js'

interface GroqSegment {
  start: number
  end: number
  text: string
}

interface GroqVerboseJson {
  text?: unknown
  language?: unknown
  segments?: unknown
}

export interface GroqTranscription {
  text: string
  language: string
  segments: TranscriptSegment[]
}

export class MissingGroqKeyError extends Error {
  constructor() {
    super(
      'Clé GROQ_API_KEY absente côté backend. Renseignez le fichier backend/.env.'
    )
    this.name = 'MissingGroqKeyError'
  }
}

export class GroqRequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'GroqRequestError'
    this.status = status
  }
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes('wav')) return 'wav'
  if (mimeType.includes('ogg')) return 'ogg'
  if (mimeType.includes('m4a') || mimeType.includes('mp4')) return 'm4a'
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3'
  if (mimeType.includes('flac')) return 'flac'
  return 'webm'
}

function normalizeSegments(value: unknown, text: string): TranscriptSegment[] {
  if (!Array.isArray(value) || value.length === 0) {
    return [{ index: 0, startMs: 0, endMs: 0, text }]
  }

  return value.map((raw, index) => {
    const segment = raw as Partial<GroqSegment>
    return {
      index,
      startMs: Math.max(0, Math.round(Number(segment.start ?? 0) * 1000)),
      endMs: Math.max(0, Math.round(Number(segment.end ?? 0) * 1000)),
      text: String(segment.text ?? '').trim(),
    }
  })
}

export async function transcribeWithGroq(
  audio: Buffer,
  mimeType: string,
  language?: string
): Promise<GroqTranscription> {
  if (!config.groqApiKey) {
    throw new MissingGroqKeyError()
  }

  const audioBytes = new Uint8Array(audio.length)
  audioBytes.set(audio)

  const form = new FormData()
  form.append(
    'file',
    new Blob([audioBytes.buffer], { type: mimeType }),
    `audio.${extensionForMime(mimeType)}`
  )
  form.append('model', config.groqWhisperModel)
  form.append('response_format', 'verbose_json')
  if (language && language !== 'auto') {
    form.append('language', language)
  }

  let response: Response
  try {
    response = await fetch(`${config.groqBaseUrl}/audio/transcriptions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.groqApiKey}`,
      },
      body: form,
      signal: AbortSignal.timeout(config.groqTimeoutMs),
    })
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === 'TimeoutError' || error.name === 'AbortError')
    throw new GroqRequestError(
      timedOut ? 504 : 502,
      timedOut
        ? 'Groq n’a pas répondu à temps. Réessayez.'
        : 'Groq injoignable. Vérifiez la connexion réseau.'
    )
  }

  if (!response.ok) {
    let detail = ''
    try {
      const body = (await response.json()) as {
        error?: { message?: unknown }
      }
      if (typeof body.error?.message === 'string') {
        detail = body.error.message
      }
    } catch {
      detail = ''
    }

    if (response.status === 401 || response.status === 403) {
      throw new GroqRequestError(502, 'Clé Groq invalide ou refusée par Groq.')
    }
    if (response.status === 429) {
      throw new GroqRequestError(
        429,
        'Quota Groq atteint. Attendez un peu puis réessayez.'
      )
    }
    if (response.status === 413) {
      throw new GroqRequestError(
        413,
        'Audio trop volumineux pour Groq. Réduisez la durée.'
      )
    }

    throw new GroqRequestError(
      502,
      detail
        ? `Transcription Groq impossible : ${detail}`
        : `Transcription Groq impossible (HTTP ${response.status}).`
    )
  }

  let payload: GroqVerboseJson
  try {
    payload = (await response.json()) as GroqVerboseJson
  } catch {
    throw new GroqRequestError(502, 'Réponse Groq illisible.')
  }

  const text = typeof payload.text === 'string' ? payload.text.trim() : ''
  if (!text) {
    throw new GroqRequestError(502, 'Groq n’a renvoyé aucun texte.')
  }

  return {
    text,
    language: typeof payload.language === 'string' ? payload.language : '',
    segments: normalizeSegments(payload.segments, text),
  }
}
