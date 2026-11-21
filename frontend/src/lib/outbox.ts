// Lecture audio chunks that could not reach the backend, kept in IndexedDB so a dropped
// connection, a backend restart or a closed tab never loses part of a lecture.

import { api, ApiError, type ChunkResult } from './api'

export interface QueuedChunk {
  id?: number
  sessionId: number
  seq: number
  startSec: number
  endSec: number
  wav: Blob
}

const DB_NAME = 'lissannote'
const STORE = 'outbox'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

export const outbox = {
  add: (c: QueuedChunk) => run('readwrite', (s) => s.add(c)),
  remove: (id: number) => run('readwrite', (s) => s.delete(id)),
  async list(sessionId?: number): Promise<QueuedChunk[]> {
    const all = await run<QueuedChunk[]>('readonly', (s) => s.getAll())
    return all.filter((c) => sessionId === undefined || c.sessionId === sessionId).sort((a, b) => a.seq - b.seq)
  },
}

let flushing: Promise<number> | null = null

/**
 * Uploads queued chunks in order, stopping at the first one the server still cannot take.
 * Chunks the server rejects for good (e.g. the lecture was already turned into notes) are dropped.
 * Resolves to how many are still waiting.
 */
export function flushOutbox(sessionId?: number, onUploaded: (c: QueuedChunk, r: ChunkResult) => void = () => {}) {
  flushing ??= (async () => {
    try {
      const queued = await outbox.list(sessionId)
      for (let i = 0; i < queued.length; i++) {
        const c = queued[i]
        try {
          onUploaded(c, await api.sendChunk(c.sessionId, c.wav, c.seq, c.startSec, c.endSec))
        } catch (e) {
          if (e instanceof ApiError && e.retryable) return queued.length - i
        }
        await outbox.remove(c.id!)
      }
      return 0
    } finally {
      flushing = null
    }
  })()
  return flushing
}
