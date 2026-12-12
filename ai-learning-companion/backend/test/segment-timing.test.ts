import test from 'node:test'
import assert from 'node:assert/strict'
import { globalizeSegmentTiming } from '../src/segment-timing.js'

test('décale les timings Groq avec le début du segment audio', () => {
  assert.deepEqual(
    globalizeSegmentTiming(
      { startMs: 10_000, durationMs: 15_000 },
      [
        { startMs: 1_000, endMs: 4_000 },
        { startMs: 5_000, endMs: 9_500 },
      ]
    ),
    { startMs: 11_000, endMs: 19_500 }
  )
})

test('utilise la durée du segment quand Groq ne renvoie aucun timing', () => {
  assert.deepEqual(
    globalizeSegmentTiming({ startMs: 30_000, durationMs: 15_000 }, []),
    { startMs: 30_000, endMs: 45_000 }
  )
})

test('garantit une fin postérieure au début', () => {
  assert.deepEqual(
    globalizeSegmentTiming(
      { startMs: 5_000, durationMs: 15_000 },
      [{ startMs: 9_000, endMs: 9_000 }]
    ),
    { startMs: 14_000, endMs: 14_001 }
  )
})
