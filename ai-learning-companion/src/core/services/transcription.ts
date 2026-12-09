import { toLanguageLabel } from '@/core/domain/language'
import type { BilingualTranscript } from '@/core/domain/transcript'
import type { TranscriptStore } from '@/core/ports/transcript-store'
import type {
  TranscriptionGateway,
  TranscriptionSessionInput,
} from '@/core/ports/transcription-gateway'

export interface TranscriptionDependencies {
  gateway: TranscriptionGateway
  store: TranscriptStore
}

export interface TranscribeSessionInput {
  session: TranscriptionSessionInput
  audio: Blob
  targetLanguage?: string
}

export type TranscriptionOutcome =
  | { status: 'transcribed'; transcript: BilingualTranscript }
  | { status: 'error'; message: string }

export async function transcribeSession(
  input: TranscribeSessionInput,
  dependencies: TranscriptionDependencies
): Promise<TranscriptionOutcome> {
  try {
    const result = await dependencies.gateway.transcribe(
      input.audio,
      input.session
    )

    const transcript: BilingualTranscript = {
      sessionId: input.session.sessionId,
      title: input.session.title || 'Formation',
      sourceUrl: input.session.sourceUrl,
      createdAt: Date.now(),
      originalLanguage: toLanguageLabel(result.language),
      targetLanguage: input.targetLanguage ?? 'Français',
      segments: result.segments.map(segment => ({
        index: segment.index,
        startMs: segment.startMs,
        endMs: segment.endMs,
        original: segment.text,
        translation: null,
      })),
    }

    await dependencies.store.save(transcript)

    return { status: 'transcribed', transcript }
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Transcription impossible. Réessayez.',
    }
  }
}
