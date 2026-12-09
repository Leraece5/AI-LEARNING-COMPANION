import type { TranscriptionResult } from '@/core/domain/transcript'

export interface TranscriptionSessionInput {
  sessionId: string
  title: string
  sourceUrl: string
  startedAt: number | null
  endedAt: number | null
  language?: string
}

export interface TranscriptionGateway {
  transcribe(
    audio: Blob,
    session: TranscriptionSessionInput
  ): Promise<TranscriptionResult>
}
