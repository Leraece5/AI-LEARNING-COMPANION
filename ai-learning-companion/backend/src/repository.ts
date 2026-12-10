import { db } from './db.js'
import type {
  BilingualSegment,
  BilingualTranscript,
  TranscriptSegment,
} from './types.js'

export interface SaveTranscriptInput {
  sessionId: string
  title: string
  sourceUrl: string
  startedAt: number | null
  endedAt: number | null
  originalLanguage: string
  targetLanguage: string
  createdAt: number
  provider: string
  model: string
  text: string
  segments: TranscriptSegment[]
}

export function saveTranscript(input: SaveTranscriptInput): void {
  db.exec('BEGIN')
  try {
    db.prepare(
      `INSERT INTO sessions (
         id, title, source_url, started_at, ended_at, status, segment_count, created_at
       )
       VALUES (?, ?, ?, ?, ?, 'stopped', ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         source_url = excluded.source_url,
         started_at = COALESCE(excluded.started_at, sessions.started_at),
         ended_at = COALESCE(excluded.ended_at, sessions.ended_at),
         status = excluded.status,
         segment_count = excluded.segment_count`
    ).run(
      input.sessionId,
      input.title,
      input.sourceUrl,
      input.startedAt,
      input.endedAt,
      input.segments.length,
      input.createdAt
    )

    db.prepare(
      `INSERT INTO transcripts (
         session_id, title, source_url, original_language, target_language,
         created_at, provider, model, text
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         title = excluded.title,
         source_url = excluded.source_url,
         original_language = excluded.original_language,
         target_language = excluded.target_language,
         created_at = excluded.created_at,
         provider = excluded.provider,
         model = excluded.model,
         text = excluded.text`
    ).run(
      input.sessionId,
      input.title,
      input.sourceUrl,
      input.originalLanguage,
      input.targetLanguage,
      input.createdAt,
      input.provider,
      input.model,
      input.text
    )

    db.prepare('DELETE FROM transcript_segments WHERE session_id = ?').run(
      input.sessionId
    )

    const insertSegment = db.prepare(
      `INSERT INTO transcript_segments (
         session_id, idx, start_ms, end_ms, original, translation
       )
       VALUES (?, ?, ?, ?, ?, NULL)`
    )
    for (const segment of input.segments) {
      insertSegment.run(
        input.sessionId,
        segment.index,
        segment.startMs,
        segment.endMs,
        segment.text
      )
    }

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

interface TranscriptRow {
  session_id: string
  title: string
  source_url: string
  original_language: string
  target_language: string
  created_at: number
}

interface SegmentRow {
  idx: number
  start_ms: number
  end_ms: number
  original: string
  translation: string | null
}

export interface SegmentTranslation {
  index: number
  translation: string
}

export function saveTranslations(
  sessionId: string,
  targetLanguage: string,
  translations: SegmentTranslation[]
): void {
  db.exec('BEGIN')
  try {
    const updateSegment = db.prepare(
      `UPDATE transcript_segments
       SET translation = ?
       WHERE session_id = ? AND idx = ?`
    )
    for (const segment of translations) {
      updateSegment.run(segment.translation, sessionId, segment.index)
    }

    db.prepare(
      `UPDATE transcripts
       SET target_language = ?
       WHERE session_id = ?`
    ).run(targetLanguage, sessionId)

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function deleteTranscript(sessionId: string): void {
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM transcript_segments WHERE session_id = ?').run(
      sessionId
    )
    db.prepare('DELETE FROM transcripts WHERE session_id = ?').run(sessionId)
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function getTranscript(sessionId: string): BilingualTranscript | null {
  const row = db
    .prepare(
      `SELECT session_id, title, source_url, original_language,
              target_language, created_at
       FROM transcripts
       WHERE session_id = ?`
    )
    .get(sessionId) as TranscriptRow | undefined

  if (!row) return null

  const segmentRows = db
    .prepare(
      `SELECT idx, start_ms, end_ms, original, translation
       FROM transcript_segments
       WHERE session_id = ?
       ORDER BY idx`
    )
    .all(sessionId) as unknown as SegmentRow[]

  const segments: BilingualSegment[] = segmentRows.map(segment => ({
    index: segment.idx,
    startMs: segment.start_ms,
    endMs: segment.end_ms,
    original: segment.original,
    translation: segment.translation ?? null,
  }))

  return {
    sessionId: row.session_id,
    title: row.title,
    sourceUrl: row.source_url,
    createdAt: row.created_at,
    originalLanguage: row.original_language,
    targetLanguage: row.target_language,
    segments,
  }
}
