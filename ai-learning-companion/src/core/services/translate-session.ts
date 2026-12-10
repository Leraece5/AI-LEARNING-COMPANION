import type { BilingualTranscript } from '@/core/domain/transcript'
import type { TranscriptStore } from '@/core/ports/transcript-store'
import type { TranslationGateway } from '@/core/ports/translation-gateway'

export interface TranslateSessionDependencies {
  gateway: TranslationGateway
  store: TranscriptStore
}

export type TranslateSessionOutcome =
  | { status: 'translated'; transcript: BilingualTranscript }
  | { status: 'error'; message: string }

export async function translateSession(
  sessionId: string,
  targetLanguage: string,
  dependencies: TranslateSessionDependencies
): Promise<TranslateSessionOutcome> {
  try {
    const transcript = await dependencies.gateway.translate(
      sessionId,
      targetLanguage
    )
    await dependencies.store.save(transcript)
    return { status: 'translated', transcript }
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Traduction impossible. Réessayez.',
    }
  }
}
