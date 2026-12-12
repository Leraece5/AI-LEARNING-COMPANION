import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const tempDir = mkdtempSync(join(tmpdir(), 'alc-segment-test-'))
process.env.DATABASE_PATH = join(tempDir, 'app.db')

const repository = await import('../src/repository.js')
const database = await import('../src/db.js')

test.after(() => {
  database.db.close()
  rmSync(tempDir, { recursive: true, force: true })
})

const base = {
  sessionId: 'session-segment',
  title: 'Formation',
  sourceUrl: 'https://example.com/course',
  startedAt: 1_000,
  endedAt: 2_000,
  targetLanguage: 'Français',
  provider: 'groq',
  model: 'whisper-large-v3-turbo',
  createdAt: 3_000,
}

test('enregistre un segment de façon idempotente et reconstruit le texte', async () => {
  repository.saveTranscriptSegment({
    ...base,
    index: 0,
    startMs: 0,
    endMs: 15_000,
    text: 'premier texte',
    language: 'english',
  })
  repository.saveTranscriptSegment({
    ...base,
    index: 1,
    startMs: 16_000,
    endMs: 31_000,
    text: 'deuxième texte',
    language: 'english',
  })
  repository.saveTranscriptSegment({
    ...base,
    index: 0,
    startMs: 0,
    endMs: 15_000,
    text: 'premier texte corrigé',
    language: 'english',
  })

  const transcript = repository.getTranscript('session-segment')
  assert.ok(transcript)
  assert.equal(transcript.segments.length, 2)
  assert.deepEqual(
    transcript.segments.map(segment => ({
      index: segment.index,
      startMs: segment.startMs,
      endMs: segment.endMs,
      original: segment.original,
    })),
    [
      {
        index: 0,
        startMs: 0,
        endMs: 15_000,
        original: 'premier texte corrigé',
      },
      {
        index: 1,
        startMs: 16_000,
        endMs: 31_000,
        original: 'deuxième texte',
      },
    ]
  )
  assert.equal(
    transcript.segments.map(segment => segment.original).join(' '),
    'premier texte corrigé deuxième texte'
  )

  const stored = repository.getTranscriptSegment('session-segment', 1)
  assert.ok(stored)
  assert.equal(stored.text, 'deuxième texte')
})
