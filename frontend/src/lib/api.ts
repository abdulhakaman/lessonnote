export type Lang = 'en' | 'am' | 'om'

export interface Segment {
  id: number
  seq: number
  start_sec: number
  end_sec: number
  langs: string[]
  text: string
  /** `offline`: English-only local transcription, replaced by Gemini's when it is reachable again. */
  engine: 'gemini' | 'offline'
}

export interface ChunkResult {
  segment: Segment | null
  /** Gemini failed; the backend kept the audio to transcribe again before notes are built. */
  saved_for_retry: boolean
  warning: string
}

export interface UnfinishedSession {
  session_id: number
  course_name: string
  started_at: number
  parts: number
}

export interface Item {
  text: string
  source_ids: number[]
}

export interface Definition {
  term: string
  definition: string
  source_ids: number[]
}

export interface Note {
  id: number
  session_id: number
  course_name: string
  out_lang: Lang
  title: string
  summary: string
  definitions: Definition[]
  takeaways: Item[]
  exam_hints: Item[]
  created_at: number
  segments: Segment[]
  bookmarks: { at_sec: number; trigger_type: string }[]
}

export interface NoteSummary {
  id: number
  title: string
  notebook_id: number
  course_name: string
  created_at: number
}

export interface Notebook {
  id: number
  course_name: string
  note_count: number
  last_at: number
}

export interface QuizQuestion {
  id: number
  question: string
}

export interface QuizResult {
  heard: string
  correct: boolean
  feedback: string
  expected: string
}

<<<<<<< HEAD
export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status, or 0 when the backend could not be reached at all. */
    readonly status: number,
  ) {
    super(message)
  }

  /** Worth trying again later: the network or backend was down, not a bad request. */
  get retryable() {
    return this.status === 0 || this.status >= 500
  }
}

const AUTH_KEY = 'ln.password'

export function authPassword() {
  return localStorage.getItem(AUTH_KEY) ?? ''
}

export function setAuthPassword(password: string) {
  if (password) localStorage.setItem(AUTH_KEY, password)
  else localStorage.removeItem(AUTH_KEY)
=======
export interface MaterialAnalysis {
  summary: string
  links: { point: string; source_ids: number[] }[]
  extra: string[]
}

export interface Material {
  id: number
  filename: string
  mime: string
  size: number
  analysis: MaterialAnalysis | null
  created_at: number
  warning?: string | null
}

export interface Flashcard {
  front: string
  back: string
  source: string
  source_ids: number[]
}

export interface StudyPlan {
  goal: string
  days: { day: number; focus: string; minutes: number; tasks: string[] }[]
  params: [number, number]
}

export interface ChatMessage {
  id: number
  role: 'user' | 'assistant'
  text: string
  sources: { source_ids?: number[]; materials?: string[] }
  created_at: number
>>>>>>> origin/main
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  let r: Response
  const headers = new Headers(init?.headers)
  const password = authPassword()
  if (password) headers.set('X-App-Password', password)
  try {
    r = await fetch(`/api${path}`, { ...init, headers })
  } catch {
    throw new ApiError('Cannot reach the Biʼire server. Check the connection.', 0)
  }
  if (r.status === 401 && path !== '/login') {
    setAuthPassword('')
    window.dispatchEvent(new Event('ln-signed-out'))
  }
  if (!r.ok) {
    let msg = `${r.status} ${r.statusText}`
    try {
      msg = (await r.json()).detail ?? msg
    } catch {
      // non-JSON error body, e.g. the dev proxy's 502 when the backend is down
    }
<<<<<<< HEAD
    throw new ApiError(msg, r.status)
=======
    throw Object.assign(new Error(msg), { status: r.status })
>>>>>>> origin/main
  }
  return r.json()
}

/** Retries network failures and 5xx a few times; 4xx answers are final. */
async function withRetry<T>(fn: () => Promise<T>, attempts = 3, delayMs = 3000): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn()
    } catch (e) {
      const status = (e as { status?: number }).status
      if (i >= attempts || (status !== undefined && status < 500)) throw e
      await new Promise((r) => setTimeout(r, delayMs))
    }
  }
}

const post = (body?: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body ?? {}),
})

export const api = {
  health: () =>
    req<{ ok: boolean; demo_mode: boolean; model: string; auth_required: boolean }>('/health'),

  login: (password: string) => req<{ ok: boolean }>('/login', post({ password })),

  createSession: (course_name: string) => req<{ session_id: number }>('/sessions', post({ course_name })),

  sendChunk(sessionId: number, wav: Blob, seq: number, startSec: number, endSec: number) {
    const fd = new FormData()
    fd.append('audio', wav, `chunk-${seq}.wav`)
    fd.append('seq', String(seq))
    fd.append('start_sec', startSec.toFixed(2))
    fd.append('end_sec', endSec.toFixed(2))
<<<<<<< HEAD
    return req<ChunkResult>(`/sessions/${sessionId}/chunks`, { method: 'POST', body: fd })
=======
    return withRetry(() => req<{ segment: Segment | null }>(`/sessions/${sessionId}/chunks`, { method: 'POST', body: fd }))
>>>>>>> origin/main
  },

  unfinished: () => req<UnfinishedSession[]>('/sessions/unfinished'),

  discardSession: (sessionId: number) => req<{ ok: boolean }>(`/sessions/${sessionId}`, { method: 'DELETE' }),

  bookmark: (sessionId: number, at_sec: number, trigger_type: string) =>
    req<{ id: number; at_sec: number }>(`/sessions/${sessionId}/bookmarks`, post({ at_sec, trigger_type })),

  endSession: (sessionId: number, out_lang: Lang, mode: 'lecture' | 'dictation' = 'lecture') =>
    req<Note>(`/sessions/${sessionId}/end`, post({ out_lang, mode })),

  listNotebooks: () => req<Notebook[]>('/notebooks'),

  listNotes(filter: { notebookId?: number; q?: string } = {}) {
    const p = new URLSearchParams()
    if (filter.notebookId !== undefined) p.set('notebook_id', String(filter.notebookId))
    if (filter.q?.trim()) p.set('q', filter.q.trim())
    const qs = p.toString()
    return req<NoteSummary[]>(`/notes${qs ? `?${qs}` : ''}`)
  },

  getNote: (id: number) => req<Note>(`/notes/${id}`),

  renameNote: (id: number, title: string) =>
    req<Note>(`/notes/${id}`, { ...post({ title }), method: 'PATCH' }),

  deleteNote: (id: number) => req<{ ok: boolean }>(`/notes/${id}`, { method: 'DELETE' }),

  createQuiz: (noteId: number) =>
    req<{ out_lang: Lang; questions: QuizQuestion[] }>(`/notes/${noteId}/quiz`, { method: 'POST' }),

  answer(attemptId: number, wav: Blob) {
    const fd = new FormData()
    fd.append('audio', wav, 'answer.wav')
    return req<QuizResult>(`/quiz-attempts/${attemptId}/answer`, { method: 'POST', body: fd })
  },

  listMaterials: (noteId: number) => req<Material[]>(`/notes/${noteId}/materials`),

  uploadMaterial(noteId: number, file: File) {
    const fd = new FormData()
    fd.append('file', file, file.name)
    return req<Material>(`/notes/${noteId}/materials`, { method: 'POST', body: fd })
  },

  deleteMaterial: (id: number) => req<{ ok: boolean }>(`/materials/${id}`, { method: 'DELETE' }),

  flashcards: (noteId: number, refresh = false) =>
    req<{ cards: Flashcard[] }>(`/notes/${noteId}/flashcards${refresh ? '?refresh=true' : ''}`, { method: 'POST' }),

  getPlan: (noteId: number) => req<{ plan: StudyPlan | null }>(`/notes/${noteId}/plan`),

  makePlan: (noteId: number, days: number, minutes: number, refresh = false) =>
    req<{ plan: StudyPlan }>(`/notes/${noteId}/plan`, post({ days, minutes, refresh })),

  chatHistory: (noteId: number) => req<ChatMessage[]>(`/notes/${noteId}/chat`),

  ask(noteId: number, question: string | Blob) {
    const fd = new FormData()
    if (typeof question === 'string') fd.append('text', question)
    else fd.append('audio', question, 'question.wav')
    return req<ChatMessage[]>(`/notes/${noteId}/chat`, { method: 'POST', body: fd })
  },
}
