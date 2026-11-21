import { useEffect, useState } from 'react'
import { BookOpenText, CaretRight, Check, MagnifyingGlass, Trash } from '@phosphor-icons/react'
import { api, type Notebook, type NoteSummary } from '../lib/api'
import { announce } from '../lib/announce'

const SEARCH_DELAY_MS = 300

/** FR8: every note, grouped into course notebooks, with search across notes and transcripts. */
export function Notebooks({ onOpenNote }: { onOpenNote: (id: number) => void }) {
  const [notebooks, setNotebooks] = useState<Notebook[]>([])
  const [notebookId, setNotebookId] = useState<number | undefined>()
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState<NoteSummary[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.listNotebooks().then(setNotebooks).catch(() => setNotebooks([]))
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      api
        .listNotes({ notebookId, q: query })
        .then((list) => {
          setNotes(list)
          setError('')
          if (query.trim()) announce(`${list.length} ${list.length === 1 ? 'note' : 'notes'} found`)
        })
        .catch((e: Error) => setError(e.message))
    }, SEARCH_DELAY_MS)
    return () => clearTimeout(t)
  }, [notebookId, query])

  function remove(n: NoteSummary) {
    if (!window.confirm(`Delete "${n.title}"? Its notes, transcript and quiz results cannot be recovered.`)) return
    api
      .deleteNote(n.id)
      .then(() => {
        setNotes((list) => list?.filter((x) => x.id !== n.id) ?? null)
        setNotebooks((list) =>
          list
            .map((b) => (b.id === n.notebook_id ? { ...b, note_count: b.note_count - 1 } : b))
            .filter((b) => b.note_count > 0),
        )
        announce('Note deleted')
      })
      .catch((e: Error) => setError(`Could not delete: ${e.message}`))
  }

  const total = notebooks.reduce((sum, b) => sum + b.note_count, 0)
  const filters: [number | undefined, string, number][] = [
    [undefined, 'All courses', total],
    ...notebooks.map((b): [number, string, number] => [b.id, b.course_name, b.note_count]),
  ]

  return (
    <section aria-labelledby="notebooks-title" className="flex flex-col gap-4">
      <h1 id="notebooks-title" className="flex items-center gap-2 text-3xl font-bold">
        <BookOpenText aria-hidden="true" weight="bold" className="size-8" />
        Your notebooks
      </h1>

      {notebooks.length > 1 && (
        <div role="group" aria-label="Course" className="flex flex-wrap gap-2">
          {filters.map(([id, label, count]) => {
            const pressed = notebookId === id
            return (
              <button
                key={id ?? 'all'}
                type="button"
                aria-pressed={pressed}
                onClick={() => setNotebookId(id)}
                className={`flex min-h-12 items-center gap-2 rounded-xl border-2 px-4 text-xl font-bold transition-colors duration-200 ${
                  pressed ? 'border-primary bg-primary text-on-primary' : 'border-border bg-background hover:bg-muted'
                }`}
              >
                {pressed && <Check aria-hidden="true" weight="bold" className="size-5 shrink-0" />}
                {`${label} (${count})`}
              </button>
            )
          })}
        </div>
      )}

      <label className="flex min-w-0 flex-col gap-2 text-xl font-semibold">
        Search notes and transcripts
        <span className="relative flex">
          <MagnifyingGlass
            aria-hidden="true"
            weight="bold"
            className="pointer-events-none absolute top-1/2 left-4 size-6 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            className="min-h-14 w-full min-w-0 rounded-xl border-2 border-border bg-background pr-4 pl-12 text-2xl text-foreground"
          />
        </span>
      </label>

      {error && (
        <p role="alert" className="text-xl font-semibold text-destructive">
          {error}
        </p>
      )}

      {notes === null ? (
        <p className="text-xl text-muted-foreground">Loading…</p>
      ) : notes.length === 0 ? (
        <p className="text-xl text-muted-foreground">
          {query.trim() ? `Nothing found for “${query.trim()}”.` : 'No notes yet. Start a class and your notes will appear here.'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {notes.map((n) => (
            <li key={n.id} className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenNote(n.id)}
                className="flex min-h-16 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-muted px-5 py-3 text-left text-xl transition-colors duration-200 hover:bg-border"
              >
                <span className="font-semibold">{n.title}</span>
                <span className="flex items-center gap-2 text-muted-foreground">
                  {n.course_name} · {new Date(n.created_at * 1000).toLocaleDateString()}
                  <CaretRight aria-hidden="true" weight="bold" className="size-5" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => remove(n)}
                aria-label={`Delete ${n.title}`}
                className="flex min-h-16 items-center gap-2 rounded-xl border-2 border-border px-4 text-xl font-semibold transition-colors duration-200 hover:bg-muted"
              >
                <Trash aria-hidden="true" weight="bold" className="size-6" />
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
