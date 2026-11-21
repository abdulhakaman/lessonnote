import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowClockwise, ArrowLeft, Ear, Microphone, MicrophoneSlash, PenNib, VideoCamera, Warning } from '@phosphor-icons/react'
import { api, authPassword, setAuthPassword, type Lang, type Note } from './lib/api'
import { SHORTCUTS_KEY, useStoredState } from './lib/hooks'
import { announce } from './lib/announce'
import { flushOutbox } from './lib/outbox'
import { CommandListener, cues, registerCommandListener, speak, voiceCommandsSupported } from './lib/voice'
import type { NodSensitivity } from './lib/nod'
import { useHeadNod, type NodStatus } from './lib/useHeadNod'
import { BigButton } from './components/BigButton'
import { Home } from './screens/Home'
import { Recording, type LiveSpeed } from './screens/Recording'
import { Notes } from './screens/Notes'
import { Quiz } from './screens/Quiz'
import { Flashcards } from './screens/Flashcards'

type Screen =
  | { name: 'home' }
  | { name: 'recording'; key: number }
  | { name: 'processing'; sessionId: number }
  | { name: 'notes' }
  | { name: 'quiz' }
  | { name: 'flashcards' }
  | { name: 'error'; message: string; retrySessionId?: number }

const NOD_STATUS: Record<NodStatus, string> = {
  off: '',
  loading: 'Starting camera…',
  watching: 'Watching for nods',
  'no-face': 'Camera can’t see your face',
  error: 'Head-nod unavailable',
}

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const [lang, setLang] = useStoredState<Lang>('ln.lang', 'en')
  const [course, setCourse] = useStoredState('ln.course', 'Data Structures')
  const [note, setNote] = useState<Note | null>(null)
  const [answerSec, setAnswerSec] = useStoredState('ln.answerSec', 15)
  const [shortcuts, setShortcuts] = useStoredState(SHORTCUTS_KEY, true)
  const [demoMode, setDemoMode] = useState<boolean | null>(null)
  const [gate, setGate] = useState<'loading' | 'open' | 'locked'>('loading')
  const [password, setPassword] = useState('')
  const [signInError, setSignInError] = useState(false)
  const [heard, setHeard] = useState('')
  const [listening, setListening] = useState(false)
  const [headNodOn, setHeadNodOn] = useStoredState('ln.headNod', false)
  const [nodSensitivity, setNodSensitivity] = useStoredState<NodSensitivity>('ln.nodSensitivity', 'normal')
  const [nodCamera, setNodCamera] = useStoredState('ln.nodCamera', '')
  const [liveSpeed, setLiveSpeed] = useStoredState<LiveSpeed>('ln.liveSpeed', 'fast')
  const [micId, setMicId] = useStoredState('ln.mic', '')
  const [requireWake, setRequireWake] = useStoredState('ln.requireWake', false)
  const listenerRef = useRef<CommandListener | null>(null)
  const headNod = useHeadNod(headNodOn, nodSensitivity, nodCamera, () => {
    setHeard('double nod')
    announce('Double nod')
  })

  useEffect(() => {
    const titles: Record<Screen['name'], string> = {
      home: 'Start a lecture',
      recording: 'Recording',
      processing: 'Building notes',
      notes: note?.title ?? 'Notes',
      quiz: 'Quiz',
      flashcards: 'Flashcards',
      error: 'Error',
    }
    document.title = `${titles[screen.name]} · Biʼire`
    if (screen.name !== 'home') document.getElementById('main')?.focus({ preventScroll: true })
  }, [screen, note])

  useEffect(() => {
    api.health()
      .then((h) => {
        setDemoMode(h.demo_mode)
        setGate(h.auth_required && !authPassword() ? 'locked' : 'open')
      })
      .catch(() => {
        setDemoMode(null)
        setGate('open')
      })
    const signedOut = () => setGate('locked')
    window.addEventListener('ln-signed-out', signedOut)
    const listener = new CommandListener(
      (_, text) => {
        setHeard(text)
        announce(`Heard: ${text}`)
      },
      setListening,
      () => {
        cues.listen()
        setHeard('Hey Biʼire')
        announce('Listening for a command')
      },
    )
    registerCommandListener(listener)
    listener.start()
    listenerRef.current = listener
    return () => {
      window.removeEventListener('ln-signed-out', signedOut)
      listener.stop()
      registerCommandListener(null)
    }
  }, [])

  useEffect(() => {
    if (listenerRef.current) listenerRef.current.requireWake = requireWake
  }, [requireWake])

  useEffect(() => {
    if (!heard) return
    const t = setTimeout(() => setHeard(''), 2500)
    return () => clearTimeout(t)
  }, [heard])

  const startClass = () => setScreen({ name: 'recording', key: Date.now() })

  /** With `withoutQueued`, parts still saved in this browser are left out of the notes (and upload later). */
  async function buildNotes(sessionId: number, withoutQueued = false) {
    setScreen({ name: 'processing', sessionId })
    try {
      if (!withoutQueued) {
        const left = await flushOutbox(sessionId)
        if (left > 0) {
          cues.error()
          setScreen({
            name: 'error',
            message: `${left} part${left === 1 ? ' of this lecture is' : 's of this lecture are'} still saved on this device because the server can't be reached. Try again when you're back online.`,
            retrySessionId: sessionId,
          })
          return
        }
      }
      const n = await api.endSession(sessionId, lang)
      setNote(n)
      setScreen({ name: 'notes' })
      cues.correct()
      announce(`Your notes are ready: ${n.title}`)
      speak(`Your notes are ready: ${n.title}. Say "read notes" or "quiz me".`, 'en')
    } catch (e) {
      cues.error()
      setScreen({ name: 'error', message: e instanceof Error ? e.message : 'Could not build notes', retrySessionId: sessionId })
    }
  }

  async function openNote(id: number) {
    try {
      setNote(await api.getNote(id))
      setScreen({ name: 'notes' })
    } catch (e) {
      setScreen({ name: 'error', message: e instanceof Error ? e.message : 'Could not open notes' })
    }
  }

  const voiceOn = voiceCommandsSupported()

  async function signIn(event: FormEvent) {
    event.preventDefault()
    setAuthPassword(password)
    try {
      await api.login(password)
      setSignInError(false)
      setGate('open')
    } catch {
      setAuthPassword('')
      setSignInError(true)
    }
  }

  if (gate !== 'open') {
    return (
      <main id="main" tabIndex={-1} className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
        <h1 className="flex items-center gap-2 font-display text-4xl font-bold">
          <PenNib aria-hidden="true" weight="bold" className="size-10 text-primary" />
          Biʼire
        </h1>
        {gate === 'loading' ? (
          <p className="text-2xl">Starting…</p>
        ) : (
          <form onSubmit={signIn} className="flex flex-col gap-4">
            <label className="flex flex-col gap-2 text-xl font-semibold">
              Password
              <input
                type="password"
                value={password}
                autoFocus
                autoComplete="current-password"
                onChange={(e) => setPassword(e.target.value)}
                className="min-h-14 rounded-xl border-2 border-border bg-background px-4 text-2xl"
              />
            </label>
            {signInError && (
              <p role="alert" className="text-xl font-semibold text-destructive">
                That password is wrong.
              </p>
            )}
            <button type="submit" className="min-h-16 rounded-2xl bg-accent text-2xl font-bold text-on-accent">
              Sign in
            </button>
          </form>
        )}
      </main>
    )
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main"
        className="sr-only rounded-xl bg-primary px-6 py-3 text-xl font-bold text-on-primary focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-20"
      >
        Skip to main content
      </a>
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 pt-4 text-lg">
        <span className="flex items-center gap-2 font-display text-2xl font-bold tracking-tight">
          <PenNib aria-hidden="true" weight="bold" className="size-8 text-primary" />
          <span lang="am">ብዕሬ</span>
          <span className="text-primary">Biʼire</span>
        </span>
        <span className="flex flex-wrap items-center gap-3">
          {demoMode && (
            <span className="rounded-md bg-highlight px-3 py-1 text-base font-bold text-on-highlight">Demo mode</span>
          )}
          <span className="flex items-center gap-2 font-semibold text-muted-foreground">
            {voiceOn && listening ? (
              <Microphone aria-hidden="true" weight="bold" className="size-6 text-accent" />
            ) : (
              <MicrophoneSlash aria-hidden="true" weight="bold" className="size-6" />
            )}
            {!voiceOn ? 'Voice control needs Chrome or Edge' : listening ? 'Listening' : 'Voice control off'}
          </span>
          {headNod.status !== 'off' && (
            <span className="flex items-center gap-2 font-semibold text-muted-foreground">
              <VideoCamera
                aria-hidden="true"
                weight="bold"
                className={`size-6 ${headNod.status === 'watching' ? 'text-accent' : ''}`}
              />
              {NOD_STATUS[headNod.status]}
            </span>
          )}
        </span>
      </header>

      {heard && (
        <div
          aria-hidden="true"
          className="fixed bottom-24 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-primary px-6 py-3 text-xl font-bold text-on-primary shadow-lg"
        >
          <Ear aria-hidden="true" weight="bold" className="size-6" />
          Heard: “{heard}”
        </div>
      )}

      {screen.name === 'home' && (
        <Home
          course={course}
          setCourse={setCourse}
          lang={lang}
          setLang={setLang}
          answerSec={answerSec}
          setAnswerSec={setAnswerSec}
          shortcuts={shortcuts}
          setShortcuts={setShortcuts}
          headNodOn={headNodOn}
          setHeadNodOn={setHeadNodOn}
          nodSensitivity={nodSensitivity}
          setNodSensitivity={setNodSensitivity}
          nodCamera={nodCamera}
          setNodCamera={setNodCamera}
          liveSpeed={liveSpeed}
          setLiveSpeed={setLiveSpeed}
          micId={micId}
          setMicId={setMicId}
          requireWake={requireWake}
          setRequireWake={setRequireWake}
          headNod={headNod}
          listening={listening}
          onStart={startClass}
          onOpenNote={openNote}
          onBuildNotes={(id) => buildNotes(id)}
        />
      )}

      {screen.name === 'recording' && (
        <Recording
          key={screen.key}
          course={course}
          speed={liveSpeed}
          micId={micId}
          onFinished={buildNotes}
          onFailed={(message) => setScreen({ name: 'error', message })}
        />
      )}

      {screen.name === 'processing' && (
        <main
          id="main"
          tabIndex={-1}
          aria-busy="true"
          className="flex min-h-[80vh] flex-col items-center justify-center gap-6 p-6 text-center"
        >
          <div aria-hidden="true" className="size-20 animate-spin rounded-full border-8 border-muted border-t-primary" />
          <h1 className="text-4xl font-bold">Building your notes…</h1>
          <p className="text-2xl text-muted-foreground">Definitions, exam hints and takeaways</p>
        </main>
      )}

      {screen.name === 'notes' && note && (
        <Notes
          note={note}
          onRenamed={setNote}
          onQuiz={() => setScreen({ name: 'quiz' })}
          onFlashcards={() => setScreen({ name: 'flashcards' })}
          onNewClass={startClass}
          onHome={() => setScreen({ name: 'home' })}
        />
      )}

      {screen.name === 'quiz' && note && (
        <Quiz note={note} answerSec={answerSec} onExit={() => setScreen({ name: 'notes' })} />
      )}

      {screen.name === 'flashcards' && note && (
        <Flashcards note={note} onExit={() => setScreen({ name: 'notes' })} />
      )}

      {screen.name === 'error' && (
        <main id="main" tabIndex={-1} className="mx-auto flex min-h-[80vh] max-w-3xl flex-col justify-center gap-6 p-6">
          <h1 className="flex items-center gap-3 text-4xl font-bold text-destructive">
            <Warning aria-hidden="true" weight="bold" className="size-10 shrink-0" />
            Something went wrong
          </h1>
          <p role="alert" className="text-2xl">
            {screen.message}
          </p>
          {screen.retrySessionId !== undefined && (
            <BigButton
              icon={ArrowClockwise}
              onClick={() => buildNotes(screen.retrySessionId!)}
              hint="Your recording is saved"
            >
              Try again
            </BigButton>
          )}
          <BigButton tone="neutral" icon={ArrowLeft} onClick={() => setScreen({ name: 'home' })}>
            Home
          </BigButton>
        </main>
      )}
    </div>
  )
}
