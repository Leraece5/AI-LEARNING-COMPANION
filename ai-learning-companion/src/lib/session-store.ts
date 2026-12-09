import { openDatabase, SESSIONS_STORE } from '@/lib/segment-store'

export type SessionStatus = 'recording' | 'stopped' | 'interrupted'

export interface SessionRecord {
  id: string
  tabId: number | null
  title: string
  url: string
  startedAt: number
  endedAt: number | null
  status: SessionStatus
  segmentCount: number | null
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function createSession(session: SessionRecord): Promise<void> {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(SESSIONS_STORE, 'readwrite')
    transaction.objectStore(SESSIONS_STORE).put(session)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export async function getSession(
  id: string
): Promise<SessionRecord | undefined> {
  const db = await openDatabase()
  const transaction = db.transaction(SESSIONS_STORE, 'readonly')
  return requestToPromise(
    transaction.objectStore(SESSIONS_STORE).get(id) as IDBRequest<
      SessionRecord | undefined
    >
  )
}

export async function getLatestSession(): Promise<SessionRecord | undefined> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SESSIONS_STORE, 'readonly')
    const index = transaction.objectStore(SESSIONS_STORE).index('byStartedAt')
    const request = index.openCursor(null, 'prev')
    request.onsuccess = () =>
      resolve(request.result?.value as SessionRecord | undefined)
    request.onerror = () => reject(request.error)
  })
}

export async function finishSession(
  id: string,
  endedAt: number,
  segmentCount: number | null
): Promise<void> {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(SESSIONS_STORE, 'readwrite')
    const store = transaction.objectStore(SESSIONS_STORE)
    const getRequest = store.get(id) as IDBRequest<
      SessionRecord | undefined
    >
    getRequest.onsuccess = () => {
      const session = getRequest.result
      if (session && session.status === 'recording') {
        session.endedAt = endedAt
        session.segmentCount = segmentCount
        session.status = 'stopped'
        store.put(session)
      }
    }
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

// Au démarrage du service worker : une session encore marquée « recording »
// alors qu'aucune capture n'est active signifie que Chrome (ou l'extension) a
// été fermé brutalement. On la marque « interrupted » pour rester honnête.
export async function markRecordingSessionsInterrupted(): Promise<number> {
  const db = await openDatabase()
  return new Promise<number>((resolve, reject) => {
    const transaction = db.transaction(SESSIONS_STORE, 'readwrite')
    const store = transaction.objectStore(SESSIONS_STORE)
    const index = store.index('byStatus')
    const request = index.openCursor(IDBKeyRange.only('recording'))
    let updated = 0
    request.onsuccess = () => {
      const cursor = request.result
      if (cursor) {
        const session = cursor.value as SessionRecord
        session.status = 'interrupted'
        cursor.update(session)
        updated += 1
        cursor.continue()
      }
    }
    transaction.oncomplete = () => resolve(updated)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}
