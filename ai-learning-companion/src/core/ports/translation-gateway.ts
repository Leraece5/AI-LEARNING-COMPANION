import type { BilingualTranscript } from '@/core/domain/transcript'

export interface TranslationGateway {
  translate(
    sessionId: string,
    targetLanguage: string
  ): Promise<BilingualTranscript>
}
