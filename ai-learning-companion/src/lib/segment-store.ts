export interface AudioSegment {
  sessionId: string
  index: number
  capturedAt: number
  durationMs: number
  mimeType: string
  size: number
  blob: Blob
}

export const DB_NAME = 'ai-learning-companion'
export const DB_VERSION = 2
export const SEGMENTS_STORE = 'audio-segments'
export const SESSIONS_STORE = 'sessions'

let dbPromise: Promise<IDBDatabase> | null = null

export function openDatabase(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)

      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(SEGMENTS_STORE)) {
          const store = db.createObjectStore(SEGMENTS_STORE, {
            keyPath: 'id',
            autoIncrement: true,
          })
          store.createIndex('bySession', 'sessionId', { unique: false })
          store.createIndex('bySessionIndex', ['sessionId', 'index'], {
            unique: true,
          })
        }

        // P0.4 — métadonnées de session. Store ajouté sans toucher aux segments.
        if (!db.objectStoreNames.contains(SESSIONS_STORE)) {
          const sessions = db.createObjectStore(SESSIONS_STORE, {
            keyPath: 'id',
          })
          sessions.createIndex('byStatus', 'status', { unique: false })
          sessions.createIndex('byStartedAt', 'startedAt', { unique: false })
        }
      }

      request.onsuccess = () => {
        const db = request.result
        // Une fermeture (versionchange / contexte invalidé par un reload dev)
        // ne doit pas figer la promesse : la prochaine écriture rouvrira.
        db.onversionchange = () => {
          db.close()
          dbPromise = null
        }
        db.onclose = () => {
          dbPromise = null
        }
        console.log(
          '[segment-store] IndexedDB ouverte :',
          db.name,
          'v' + db.version
        )
        resolve(db)
      }

      request.onerror = () => {
        dbPromise = null
        reject(request.error)
      }

      request.onblocked = () => {
        console.warn(
          '[segment-store] Ouverture IndexedDB bloquée (connexion concurrente)'
        )
      }
    })
  }
  return dbPromise
}

export async function saveAudioSegment(segment: AudioSegment): Promise<void> {
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(SEGMENTS_STORE, 'readwrite')
    transaction.objectStore(SEGMENTS_STORE).add(segment)
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export async function countSegments(sessionId: string): Promise<number> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(SEGMENTS_STORE, 'readonly')
    const index = transaction.objectStore(SEGMENTS_STORE).index('bySession')
    const request = index.count(IDBKeyRange.only(sessionId))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
