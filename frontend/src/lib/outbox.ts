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
  async removeSession(sessionId: number) {
    for (const c of await outbox.list(sessionId)) await outbox.remove(c.id!)
  },
}

/** The lecture was deleted, or the part itself is unusable: keeping it would block the queue forever. */
const GONE = new Set([400, 404, 413, 422])

let queue: Promise<unknown> = Promise.resolve()

/**
 * Uploads queued chunks in order, stopping at the first one the server cannot take yet.
 * Calls run one after another, each with its own filter and callback, so two flushes never
 * upload the same chunk at once. Resolves to how many chunks of `sessionId` (or all) are still waiting.
 */
export function flushOutbox(sessionId?: number, onUploaded: (c: QueuedChunk, r: ChunkResult) => void = () => {}) {
  const job = queue.then(async () => {
    const queued = await outbox.list(sessionId)
    for (let i = 0; i < queued.length; i++) {
      const c = queued[i]
      let result: ChunkResult
      try {
        result = await api.sendChunk(c.sessionId, c.wav, c.seq, c.startSec, c.endSec)
      } catch (e) {
        if (!(e instanceof ApiError && GONE.has(e.status))) return queued.length - i
        await outbox.remove(c.id!)
        continue
      }
      await outbox.remove(c.id!)
      onUploaded(c, result)
    }
    return 0
  })
  queue = job.catch(() => {})
  return job
}
