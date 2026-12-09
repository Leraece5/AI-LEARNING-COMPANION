export interface TranscriptSegment {
  index: number
  startMs: number
  endMs: number
  text: string
}

export interface TranscriptionResult {
  text: string
  language: string
  segments: TranscriptSegment[]
}

export interface BilingualSegment {
  index: number
  startMs: number
  endMs: number
  original: string
  translation: string | null
}

export interface BilingualTranscript {
  sessionId: string
  title: string
  sourceUrl: string
  createdAt: number
  originalLanguage: string
  targetLanguage: string
  segments: BilingualSegment[]
}
