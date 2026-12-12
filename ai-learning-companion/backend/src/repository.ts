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

export interface SaveTranscriptSegmentInput {
  sessionId: string
  title: string
  sourceUrl: string
  startedAt: number | null
  endedAt: number | null
  index: number
  startMs: number
  endMs: number
  text: string
  language: string
  targetLanguage: string
  createdAt: number
  provider: string
  model: string
}

export interface StoredTranscriptSegment {
  index: number
  startMs: number
  endMs: number
  text: string
  translation: string | null
  language: string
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

export function saveTranscriptSegment(
  input: SaveTranscriptSegmentInput
): void {
  db.exec('BEGIN')
  try {
    db.prepare(
      `INSERT INTO sessions (
         id, title, source_url, started_at, ended_at, status, segment_count, created_at
       )
       VALUES (?, ?, ?, ?, ?, 'stopped', 0, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         source_url = excluded.source_url,
         started_at = COALESCE(excluded.started_at, sessions.started_at),
         ended_at = COALESCE(excluded.ended_at, sessions.ended_at),
         status = excluded.status`
    ).run(
      input.sessionId,
      input.title,
      input.sourceUrl,
      input.startedAt,
      input.endedAt,
      input.createdAt
    )

    const language = input.language || 'Inconnue'
    db.prepare(
      `INSERT INTO transcripts (
         session_id, title, source_url, original_language, target_language,
         created_at, provider, model, text
       )
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, '')
       ON CONFLICT(session_id) DO UPDATE SET
         title = excluded.title,
         source_url = excluded.source_url,
         original_language = CASE
           WHEN excluded.original_language = '' THEN transcripts.original_language
           ELSE excluded.original_language
         END,
         target_language = excluded.target_language,
         provider = excluded.provider,
         model = excluded.model`
    ).run(
      input.sessionId,
      input.title,
      input.sourceUrl,
      language,
      input.targetLanguage,
      input.createdAt,
      input.provider,
      input.model
    )

    const update = db
      .prepare(
        `UPDATE transcript_segments
         SET start_ms = ?, end_ms = ?, original = ?
         WHERE session_id = ? AND idx = ?`
      )
      .run(
        input.startMs,
        input.endMs,
        input.text,
        input.sessionId,
        input.index
      )

    if (update.changes === 0) {
      db.prepare(
        `INSERT INTO transcript_segments (
           session_id, idx, start_ms, end_ms, original, translation
         )
         VALUES (?, ?, ?, ?, ?, NULL)`
      ).run(
        input.sessionId,
        input.index,
        input.startMs,
        input.endMs,
        input.text
      )
    }

    const rows = db
      .prepare(
        `SELECT original
         FROM transcript_segments
         WHERE session_id = ?
         ORDER BY start_ms, idx`
      )
      .all(input.sessionId) as unknown as { original: string }[]
    const text = rows
      .map(row => row.original.trim())
      .filter(Boolean)
      .join(' ')

    db.prepare(
      `UPDATE transcripts SET text = ? WHERE session_id = ?`
    ).run(text, input.sessionId)
    db.prepare(
      `UPDATE sessions
       SET segment_count = (
         SELECT COUNT(*) FROM transcript_segments WHERE session_id = ?
       )
       WHERE id = ?`
    ).run(input.sessionId, input.sessionId)

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function getTranscriptSegment(
  sessionId: string,
  index: number
): StoredTranscriptSegment | null {
  const row = db
    .prepare(
      `SELECT ts.idx, ts.start_ms, ts.end_ms, ts.original, ts.translation,
              t.original_language
       FROM transcript_segments ts
       JOIN transcripts t ON t.session_id = ts.session_id
       WHERE ts.session_id = ? AND ts.idx = ?`
    )
    .get(sessionId, index) as
    | (SegmentRow & { original_language: string })
    | undefined

  if (!row) return null

  return {
    index: row.idx,
    startMs: row.start_ms,
    endMs: row.end_ms,
    text: row.original,
    translation: row.translation ?? null,
    language: row.original_language,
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
