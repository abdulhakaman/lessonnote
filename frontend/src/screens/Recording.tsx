import { useEffect, useRef, useState } from 'react'
<<<<<<< HEAD
import { BookmarkSimple, CloudSlash, MicrophoneSlash, Stop, Warning } from '@phosphor-icons/react'
import { api, ApiError, type ChunkResult, type Segment } from '../lib/api'
=======
import { MicrophoneSlash, Stop, Warning } from '@phosphor-icons/react'
import { api, type Segment } from '../lib/api'
>>>>>>> origin/main
import { ChunkRecorder } from '../lib/recorder'
import { flushOutbox, outbox } from '../lib/outbox'
import { useControls } from '../lib/hooks'
<<<<<<< HEAD
import { cues, resumeCommandListener, yieldMicToRecorder } from '../lib/voice'
import { announce } from '../lib/announce'
import { BigButton } from '../components/BigButton'

// Each chunk is one Gemini request, and the free tier allows ~20 per model per day, so faster text costs quota.
// A chunk is sent at the first pause after `min` seconds, or at `max` during non-stop speech.
export const LIVE_SPEEDS = {
  fast: { min: 3, max: 6, label: 'Fast (3–6 s)' },
  balanced: { min: 6, max: 12, label: 'Balanced (6–12 s)' },
  saver: { min: 12, max: 20, label: 'Quota saver (12–20 s)' },
}
export type LiveSpeed = keyof typeof LIVE_SPEEDS
// Loudest sample below this = nobody spoke in the chunk, so it is not sent.
const SILENCE_PEAK = 0.02
const QUIET_WARN_SEC = 6
const RETRY_MS = 5000
=======
import { cues, looksLikeStop } from '../lib/voice'
import { announce } from '../lib/announce'
import { BigButton } from '../components/BigButton'

// Short chunks so saying "over" shows up in the transcript quickly.
const CHUNK_SEC = 4
// Loudest sample below this = nobody spoke in the chunk, so it is not sent.
// Near-zero: send almost every chunk; quiet lecture mics often peak under 0.01.
const SILENCE_PEAK = 0.001
const QUIET_WARN_SEC = 6
>>>>>>> origin/main

interface Props {
  course: string
  speed: LiveSpeed
  micId: string
  onFinished: (sessionId: number, withoutQueued?: boolean) => void
  onFailed: (message: string) => void
  onHome: () => void
  registerFinish?: (fn: (() => void) | null) => void
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const BAR_SHAPE = [0.35, 0.6, 0.85, 1, 0.85, 0.6, 0.35]

function LevelWave({ level }: { level: number }) {
  const amp = Math.min(1, Math.sqrt(level) * 1.6)
  return (
    <span aria-hidden="true" className="flex h-10 items-center gap-1">
      {BAR_SHAPE.map((s, i) => (
        <span
          key={i}
          className="w-1.5 rounded-full bg-accent transition-[height] duration-100"
          style={{ height: `${Math.max(12, s * amp * 100)}%` }}
        />
      ))}
    </span>
  )
}

<<<<<<< HEAD
export function Recording({ course, speed, micId, onFinished, onFailed }: Props) {
  const { min: minSec, max: maxSec } = LIVE_SPEEDS[speed] ?? LIVE_SPEEDS.fast
  const [phase, setPhase] = useState<'starting' | 'recording' | 'finishing' | 'waiting'>('starting')
=======
export function Recording({ course, onFinished, onFailed, onHome, registerFinish }: Props) {
  const [phase, setPhase] = useState<'starting' | 'recording' | 'finishing'>('starting')
>>>>>>> origin/main
  const [segments, setSegments] = useState<Segment[]>([])
  const [elapsed, setElapsed] = useState(0)
  const [level, setLevel] = useState(0)
  const [quiet, setQuiet] = useState(false)
  const [silentChunk, setSilentChunk] = useState(false)
  const [chunkError, setChunkError] = useState('')
  const [inFlight, setInFlight] = useState(0)
  // Chunks the server saved because Gemini was unreachable, and chunks this browser saved because the server was.
  const [savedOnServer, setSavedOnServer] = useState(0)
  const [queued, setQueued] = useState(0)

  const sessionId = useRef(0)
  const savedCount = useRef(0)
  const recorder = useRef<ChunkRecorder | null>(null)
  const pending = useRef(new Set<Promise<void>>())
  const seq = useRef(0)
  const segmentCount = useRef(0)
  const lastHeard = useRef(0)
  const started = useRef(false)
  const deviceName = useRef('')
  const sentChunks = useRef(0)
  const transcriptEnd = useRef<HTMLDivElement>(null)
  const finishRef = useRef<() => Promise<void>>(async () => {})

  function accept(r: ChunkResult) {
    if (r.segment) {
      segmentCount.current++
      setSegments((s) => [...s, r.segment!].sort((a, b) => a.start_sec - b.start_sec))
    }
    if (r.saved_for_retry) {
      savedCount.current++
      setSavedOnServer((n) => n + 1)
    }
    setChunkError('')
  }

  async function retryQueued() {
    const left = await flushOutbox(sessionId.current, (_, r) => accept(r))
    setQueued(left)
    return left
  }

  useEffect(() => {
    const retry = () => {
      if (sessionId.current) retryQueued()
    }
    const timer = window.setInterval(retry, RETRY_MS)
    window.addEventListener('online', retry)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', retry)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (started.current) return
    started.current = true
    let timer = 0
    let cancelled = false
    ;(async () => {
      try {
        // Speech recognition already holds the mic; opening capture while it does records silence.
        await yieldMicToRecorder()
        if (cancelled) {
          resumeCommandListener()
          return
        }
        const { session_id } = await api.createSession(course)
        sessionId.current = session_id
        const rec = new ChunkRecorder(
<<<<<<< HEAD
          maxSec,
          (wav, start, end) => {
            setSilentChunk(false)
            sentChunks.current++
=======
          CHUNK_SEC,
          (wav, start, end) => {
            setSilentChunk(false)
>>>>>>> origin/main
            const n = seq.current++
            setInFlight((c) => c + 1)
            const p: Promise<void> = api
              .sendChunk(session_id, wav, n, start, end)
<<<<<<< HEAD
              .then(accept)
              .catch(async (e: Error) => {
                if (e instanceof ApiError && e.retryable) {
                  await outbox.add({ sessionId: session_id, seq: n, startSec: start, endSec: end, wav })
                  setQueued((q) => q + 1)
                } else {
                  setChunkError(e.message)
                }
              })
=======
              .then(({ segment }) => {
                if (segment) {
                  segmentCount.current++
                  setSegments((s) => [...s, segment].sort((a, b) => a.start_sec - b.start_sec))
                  // Backup when Web Speech loses the mic to the recorder: "over" in the transcript ends class.
                  if (looksLikeStop(segment.text)) {
                    finishRef.current().catch(() => {})
                  }
                }
                setChunkError('')
              })
              .catch((e: Error) => setChunkError(e.message))
>>>>>>> origin/main
              .finally(() => {
                pending.current.delete(p)
                setInFlight((c) => c - 1)
              })
            pending.current.add(p)
          },
          SILENCE_PEAK,
          () => setSilentChunk(true),
<<<<<<< HEAD
          minSec,
        )
        await rec.start(micId)
        deviceName.current = rec.deviceName()
=======
        )
        await rec.start()
>>>>>>> origin/main
        recorder.current = rec
        // Recognition starts only after the capture stream exists. Starting it first records silence.
        resumeCommandListener()
        setPhase('recording')
        cues.start()
<<<<<<< HEAD
        announce('Recording started')
=======
        announce('Recording started. Say over when you are done.')
>>>>>>> origin/main
        timer = window.setInterval(() => {
          const t = rec.elapsedSec()
          const l = rec.level()
          if (l > SILENCE_PEAK) lastHeard.current = t
          setElapsed(t)
          setLevel(l)
          setQuiet(t - lastHeard.current > QUIET_WARN_SEC)
        }, 100)
      } catch (e) {
        resumeCommandListener()
        cues.error()
        onFailed(e instanceof Error ? e.message : 'Could not start recording')
      }
    })()
    return () => {
      cancelled = true
      window.clearInterval(timer)
      recorder.current?.stop()
      resumeCommandListener()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    transcriptEnd.current?.scrollIntoView({ behavior: 'smooth' })
  }, [segments])
<<<<<<< HEAD

  useEffect(() => {
    if (quiet) announce('The microphone cannot hear anything')
  }, [quiet])
=======
>>>>>>> origin/main

  useEffect(() => {
    if (quiet) announce('The microphone cannot hear anything')
  }, [quiet])

  async function finish() {
    if (phase !== 'recording' || !recorder.current) return
    setPhase('finishing')
    cues.stop()
    await recorder.current.stop()
    recorder.current = null
    await Promise.allSettled([...pending.current])
<<<<<<< HEAD
    if ((await retryQueued()) > 0) {
      setPhase('waiting')
      cues.error()
      announce('Some of the lecture is saved on this device and will upload when the connection returns')
      return
    }
    complete()
  }

  useEffect(() => {
    if (phase === 'waiting' && queued === 0) complete()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, queued])

  function complete(withoutQueued = false) {
    if (segmentCount.current === 0 && savedCount.current === 0) {
      cues.error()
      const mic = deviceName.current ? ` Chrome is using “${deviceName.current}”.` : ''
      onFailed(
        chunkError
          ? `No speech could be transcribed: ${chunkError}`
          : sentChunks.current > 0
            ? `The microphone picked up sound, but no words were recognized.${mic} Move closer and speak for a few seconds, or choose another microphone in Settings.`
            : `No speech was heard.${mic} Check that Chrome is using the right microphone and speak for a few seconds before ending.`,
      )
      return
    }
    onFinished(sessionId.current, withoutQueued)
  }

  useControls(
    { bookmark: () => bookmark('voice'), nod: () => bookmark('nod'), stop: finish },
    { Space: () => bookmark('key'), b: () => bookmark('key'), Enter: finish, Escape: finish },
  )
=======
    if (segmentCount.current === 0) {
      cues.error()
      onFailed(
        chunkError
          ? `No speech could be transcribed: ${chunkError}`
          : 'No speech was heard. Check that Chrome is using the right microphone and speak for at least 15 seconds.',
      )
      return
    }
    onFinished(sessionId.current)
  }

  finishRef.current = finish

  useEffect(() => {
    registerFinish?.(() => {
      void finishRef.current()
    })
    return () => registerFinish?.(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useControls({ stop: finish, home: onHome }, { Enter: finish, Escape: finish, Space: finish })

  const nextIn = Math.max(1, Math.ceil(CHUNK_SEC - (elapsed % CHUNK_SEC)))
>>>>>>> origin/main

  const nextIn = Math.max(1, Math.ceil(maxSec - (recorder.current?.chunkElapsedSec() ?? 0)))

  return (
    <main id="main" tabIndex={-1} className="flex min-h-screen flex-col gap-4 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-border bg-card px-6 py-4">
        <h1 className="flex items-center gap-3 text-2xl font-bold">
          <span
            aria-hidden="true"
            className={`size-5 shrink-0 rounded-full ${phase === 'recording' ? 'animate-pulse bg-destructive' : 'bg-muted-foreground'}`}
          />
          <span aria-live="polite">
<<<<<<< HEAD
            {phase === 'starting'
              ? 'Starting…'
              : phase === 'finishing'
                ? 'Saving last words…'
                : phase === 'waiting'
                  ? 'Waiting for the connection…'
                  : `Recording · ${course}`}
=======
            {phase === 'starting' ? 'Starting...' : phase === 'finishing' ? 'Saving last words...' : course.trim() ? `Recording - ${course.trim()}` : 'Recording'}
>>>>>>> origin/main
          </span>
        </h1>
        <span className="flex items-center gap-4">
          {phase === 'recording' && (
            <>
              <LevelWave level={level} />
              <span aria-hidden="true" className="text-lg text-muted-foreground">
<<<<<<< HEAD
                next text within {nextIn}s
=======
                next text in {nextIn}s
>>>>>>> origin/main
              </span>
            </>
          )}
          <span className="font-mono text-3xl tabular-nums">
            <span className="sr-only">Elapsed time </span>
            {fmt(elapsed)}
          </span>
        </span>
      </header>

      {phase === 'recording' && quiet && (
        <p className="flex items-center gap-3 rounded-2xl bg-highlight px-6 py-4 text-xl font-bold text-on-highlight">
          <MicrophoneSlash aria-hidden="true" weight="bold" className="size-7 shrink-0" />
          <span>
<<<<<<< HEAD
            The microphone can’t hear anything.
            {recorder.current?.deviceName() && ` Chrome is using “${recorder.current.deviceName()}”.`} Pick another one with
            the microphone icon in the address bar, or check that it isn’t muted.
          </span>
        </p>
      )}

      {(queued > 0 || savedOnServer > 0) && (
        <p className="flex items-center gap-3 rounded-2xl bg-highlight px-6 py-4 text-xl font-bold text-on-highlight">
          <CloudSlash aria-hidden="true" weight="bold" className="size-7 shrink-0" />
          <span>
            {queued > 0
              ? `The server can’t be reached. ${queued} part${queued === 1 ? ' is' : 's are'} saved on this device and will upload automatically.`
              : `Gemini can’t be reached, so new text is English-only from the offline model. All ${savedOnServer} part${
                  savedOnServer === 1 ? ' is' : 's are'
                } saved and will be transcribed in every language when the connection returns.`}
=======
            The microphone can't hear anything.
            {recorder.current?.deviceName() && ` Chrome is using "${recorder.current.deviceName()}".`} Pick another one with
            the microphone icon in the address bar, or check that it isn't muted.
>>>>>>> origin/main
          </span>
        </p>
      )}

      <div className="grid flex-1 gap-4 md:grid-cols-[2fr_1fr]">
        <section
          aria-label="Live transcript"
          aria-live="polite"
          aria-relevant="additions"
          tabIndex={0}
          className="max-h-[60vh] overflow-y-auto rounded-2xl border-2 border-border bg-card p-6 text-2xl leading-relaxed md:max-h-none"
        >
          {segments.length === 0 && inFlight === 0 && (
<<<<<<< HEAD
            <p className="text-muted-foreground">Listening… text appears at each pause, at most {maxSec} seconds apart.</p>
=======
            <p className="text-muted-foreground">Listening... the transcript appears every {CHUNK_SEC} seconds.</p>
>>>>>>> origin/main
          )}
          {segments.map((s) => (
            <p key={s.id} lang={s.langs.length === 1 ? s.langs[0] : undefined} className="mb-4 max-w-[70ch]">
              <span className="mr-2 rounded-md bg-muted px-2 py-0.5 align-middle text-sm font-bold uppercase tracking-wide text-muted-foreground">
<<<<<<< HEAD
                {fmt(s.start_sec)} · {s.langs.join(' + ') || '—'}
                {s.engine === 'offline' && ' · offline'}
=======
                {fmt(s.start_sec)} - {s.langs.join(' + ') || '-'}
>>>>>>> origin/main
              </span>
              {s.text}
            </p>
          ))}
<<<<<<< HEAD
          {inFlight > 0 && <p className="text-lg text-muted-foreground">Transcribing…</p>}
          {silentChunk && inFlight === 0 && (
            <p className="text-lg text-muted-foreground">No speech in the last few seconds.</p>
=======
          {inFlight > 0 && <p className="text-lg text-muted-foreground">Transcribing...</p>}
          {silentChunk && inFlight === 0 && (
            <p className="text-lg text-muted-foreground">No speech in the last {CHUNK_SEC} seconds.</p>
>>>>>>> origin/main
          )}
          {chunkError && (
            <p className="flex items-center gap-2 text-lg font-semibold text-destructive" role="alert">
              <Warning aria-hidden="true" weight="bold" className="size-6 shrink-0" />
              {chunkError}
            </p>
          )}
          <div ref={transcriptEnd} />
        </section>

        {phase === 'waiting' ? (
          <div className="flex flex-col gap-4">
            <p className="rounded-2xl border-2 border-border bg-card p-6 text-2xl">
              {queued} part{queued === 1 ? ' is' : 's are'} still on this device. Notes will be built as soon as they upload. You
              can also close this page; they will upload next time you open Biʼire.
            </p>
            <BigButton tone="neutral" icon={Stop} onClick={() => complete(true)} hint="The saved parts will not be in these notes">
              Build notes without them
            </BigButton>
          </div>
        ) : (
        <div className="flex flex-col gap-4">
          <BigButton
<<<<<<< HEAD
            tone="highlight"
            icon={BookmarkSimple}
            onClick={() => bookmark()}
            disabled={phase !== 'recording'}
            hint={`Say "bookmark"${localStorage.getItem('ln.headNod') === 'true' ? ', nod twice' : ''} or press Space · ${bookmarks.length} saved`}
            className="flex-[2]"
          >
            Bookmark
          </BigButton>
          <BigButton
=======
>>>>>>> origin/main
            tone="destructive"
            icon={Stop}
            onClick={finish}
            disabled={phase !== 'recording'}
            hint='Say "over" or press Enter'
            className="min-h-[30vh] flex-1"
          >
            Over
          </BigButton>
        </div>
        )}
      </div>
    </main>
  )
}
