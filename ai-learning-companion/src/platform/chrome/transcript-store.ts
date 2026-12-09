import type { BilingualTranscript } from '@/core/domain/transcript'
import type { TranscriptStore } from '@/core/ports/transcript-store'
import { openDatabase, TRANSCRIPTS_STORE } from '@/lib/segment-store'

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export class ChromeTranscriptStore implements TranscriptStore {
  async getBySession(
    sessionId: string
  ): Promise<BilingualTranscript | null> {
    const db = await openDatabase()
    const transaction = db.transaction(TRANSCRIPTS_STORE, 'readonly')
    const stored = await requestToPromise(
      transaction.objectStore(TRANSCRIPTS_STORE).get(sessionId) as IDBRequest<
        BilingualTranscript | undefined
      >
    )
    return stored ?? null
  }

  async getLatest(): Promise<BilingualTranscript | null> {
    const db = await openDatabase()
    const transaction = db.transaction(TRANSCRIPTS_STORE, 'readonly')
    const index = transaction
      .objectStore(TRANSCRIPTS_STORE)
      .index('byCreatedAt')
    const cursor = await requestToPromise(index.openCursor(null, 'prev'))
    return cursor ? (cursor.value as BilingualTranscript) : null
  }

  async save(transcript: BilingualTranscript): Promise<void> {
    const db = await openDatabase()
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(TRANSCRIPTS_STORE, 'readwrite')
      transaction.objectStore(TRANSCRIPTS_STORE).put(transcript)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error)
      transaction.onabort = () => reject(transaction.error)
    })
  }
}

export const chromeTranscriptStore = new ChromeTranscriptStore()
