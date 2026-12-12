export interface SegmentTimingInput {
  startMs: number
  durationMs: number
}

export interface LocalSegmentTiming {
  startMs: number
  endMs: number
}

export interface GlobalSegmentTiming {
  startMs: number
  endMs: number
}

export function globalizeSegmentTiming(
  segment: SegmentTimingInput,
  localSegments: LocalSegmentTiming[]
): GlobalSegmentTiming {
  const first = localSegments[0]
  const last = localSegments[localSegments.length - 1]

  const startMs = segment.startMs + Math.max(0, first?.startMs ?? 0)
  const fallbackEnd = Math.max(0, segment.durationMs)
  const endMs = segment.startMs + Math.max(0, last?.endMs ?? fallbackEnd)

  return {
    startMs,
    endMs: endMs > startMs ? endMs : startMs + 1,
  }
}
