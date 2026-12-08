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
