import { DEFAULT_BACKEND_URL } from '@/core/config/backend'
import type { BilingualTranscript } from '@/core/domain/transcript'
import type { TranslationGateway } from '@/core/ports/translation-gateway'

interface ErrorBody {
  error?: unknown
}

export class BackendTranslationGateway implements TranslationGateway {
  constructor(private readonly baseUrl: string = DEFAULT_BACKEND_URL) {}

  async translate(
    sessionId: string,
    targetLanguage: string
  ): Promise<BilingualTranscript> {
    let response: Response
    try {
      response = await fetch(`${this.baseUrl}/api/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, targetLanguage }),
      })
    } catch {
      throw new Error(
        'Backend local injoignable. Démarrez-le puis réessayez la traduction.'
      )
    }

    if (!response.ok) {
      let message = ''
      try {
        const body = (await response.json()) as ErrorBody
        if (typeof body.error === 'string') {
          message = body.error
        }
      } catch {
        message = ''
      }
      throw new Error(message || `Traduction impossible (HTTP ${response.status}).`)
    }

    return (await response.json()) as BilingualTranscript
  }
}

export const backendTranslationGateway = new BackendTranslationGateway()
