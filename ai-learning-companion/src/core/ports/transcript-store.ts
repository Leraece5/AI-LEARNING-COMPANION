import type { BilingualTranscript } from '@/core/domain/transcript'

export interface TranscriptStore {
  getBySession(sessionId: string): Promise<BilingualTranscript | null>
  getLatest(): Promise<BilingualTranscript | null>
  save(transcript: BilingualTranscript): Promise<void>
}
