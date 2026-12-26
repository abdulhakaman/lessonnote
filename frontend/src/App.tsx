<<<<<<< HEAD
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
=======
import { useEffect, useRef, useState } from 'react'
import { ArrowClockwise, ArrowLeft, Ear, Microphone, MicrophoneSlash, PenNib, Warning } from '@phosphor-icons/react'
import { api, type Lang, type Note } from './lib/api'
import { SHORTCUTS_KEY, useStoredState } from './lib/hooks'
import { announce } from './lib/announce'
import { CommandListener, cues, setPrimaryHandler, speak, voiceCommandsSupported } from './lib/voice'
import { BigButton } from './components/BigButton'
import { Home } from './screens/Home'
import { Recording } from './screens/Recording'
import { SpeakNote } from './screens/SpeakNote'
import { Study } from './screens/Study'
>>>>>>> origin/main
import { Quiz } from './screens/Quiz'
import { Flashcards } from './screens/Flashcards'

type Screen =
  | { name: 'home' }
  | { name: 'recording'; key: number }
  | { name: 'speak'; key: number }
  | { name: 'processing'; sessionId: number; mode: 'lecture' | 'dictation' }
  | { name: 'notes' }
  | { name: 'quiz' }
<<<<<<< HEAD
  | { name: 'flashcards' }
  | { name: 'error'; message: string; retrySessionId?: number }
=======
  | { name: 'error'; message: string; retrySessionId?: number; retryMode?: 'lecture' | 'dictation' }
>>>>>>> origin/main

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
  const [course, setCourse] = useStoredState('ln.course.v2', '')
  const [note, setNote] = useState<Note | null>(null)
  const [answerSec, setAnswerSec] = useStoredState('ln.answerSec', 15)
  const [shortcuts, setShortcuts] = useStoredState(SHORTCUTS_KEY, true)
  const [demoMode, setDemoMode] = useState<boolean | null>(null)
  const [gate, setGate] = useState<'loading' | 'open' | 'locked'>('loading')
  const [password, setPassword] = useState('')
  const [signInError, setSignInError] = useState(false)
  const [heard, setHeard] = useState('')
  const [listening, setListening] = useState(false)
<<<<<<< HEAD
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
=======
  const [voiceError, setVoiceError] = useState('')
  const screenRef = useRef(screen)
  const finishRef = useRef<(() => void) | null>(null)
  screenRef.current = screen
>>>>>>> origin/main

  useEffect(() => {
    const titles: Record<Screen['name'], string> = {
      home: 'Start a lecture',
      recording: 'Recording',
      speak: 'Speak a note',
      processing: 'Saving note',
      notes: note?.title ?? 'Notes',
      quiz: 'Quiz',
      flashcards: 'Flashcards',
      error: 'Error',
    }
    document.title = `${titles[screen.name]} · Biʼire`
    if (screen.name !== 'home') document.getElementById('main')?.focus({ preventScroll: true })
  }, [screen, note])

  useEffect(() => {
<<<<<<< HEAD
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
=======
    api.health().then((h) => setDemoMode(h.demo_mode)).catch(() => setDemoMode(null))
    const listener = new CommandListener(
      (cmd, text) => {
        setHeard(text)
        if (cmd) announce(`Heard: ${text}`)
      },
      setListening,
      setVoiceError,
    )
    ;(window as unknown as { __biireVoice?: CommandListener }).__biireVoice = listener
    void listener.enable()

    // start / over always handled here — do not depend on the visible screen's useControls.
    setPrimaryHandler((cmd) => {
      if (cmd === 'start' && screenRef.current.name === 'home') {
        setScreen({ name: 'recording', key: Date.now() })
      }
      if (cmd === 'stop') {
        finishRef.current?.()
      }
    })

    return () => {
      setPrimaryHandler(null)
      delete (window as unknown as { __biireVoice?: CommandListener }).__biireVoice
      listener.stop()
>>>>>>> origin/main
    }
  }, [])

  useEffect(() => {
<<<<<<< HEAD
    if (listenerRef.current) listenerRef.current.requireWake = requireWake
  }, [requireWake])
=======
    const voice = (window as unknown as { __biireVoice?: CommandListener }).__biireVoice
    if (!voice) return
    // While recording, the lecture mic owns the device — pause commands.
    // "over" is still caught from the live transcript (and Enter).
    if (screen.name === 'recording' || screen.name === 'speak') {
      voice.stop()
      setListening(false)
    } else {
      void voice.enable()
    }
  }, [screen])
>>>>>>> origin/main

  useEffect(() => {
    if (!heard) return
    const t = setTimeout(() => setHeard(''), 2500)
    return () => clearTimeout(t)
  }, [heard])

  const startClass = () => setScreen({ name: 'recording', key: Date.now() })
  const startSpeakNote = () => setScreen({ name: 'speak', key: Date.now() })
  const registerFinish = (fn: (() => void) | null) => {
    finishRef.current = fn
  }

<<<<<<< HEAD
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
=======
  async function buildNotes(sessionId: number, mode: 'lecture' | 'dictation' = 'lecture') {
    setScreen({ name: 'processing', sessionId, mode })
    try {
      const n = await api.endSession(sessionId, lang, mode)
>>>>>>> origin/main
      setNote(n)
      setScreen({ name: 'notes' })
      cues.correct()
      announce(`Saved to ${n.course_name}: ${n.title}`)
      speak(
        mode === 'dictation'
          ? `Your note is saved in ${n.course_name}: ${n.title}.`
          : `Your notes are ready: ${n.title}. Press Q for a quiz, or open flashcards from the tabs.`,
        'en',
      )
    } catch (e) {
      cues.error()
      setScreen({
        name: 'error',
        message: e instanceof Error ? e.message : 'Could not save notes',
        retrySessionId: sessionId,
        retryMode: mode,
      })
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
<<<<<<< HEAD
            {!voiceOn ? 'Voice control needs Chrome or Edge' : listening ? 'Listening' : 'Voice control off'}
=======
            {!voiceOn ? 'Voice needs Chrome or Edge' : listening ? 'Listening' : 'Voice off'}
>>>>>>> origin/main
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

      {voiceError && (
        <p role="alert" className="mx-6 mt-3 rounded-xl bg-destructive/15 px-4 py-3 text-lg font-semibold text-destructive">
          {voiceError}
        </p>
      )}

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
<<<<<<< HEAD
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
=======
>>>>>>> origin/main
          listening={listening}
          onStart={startClass}
          onSpeakNote={startSpeakNote}
          onOpenNote={openNote}
          onBuildNotes={(id) => buildNotes(id)}
        />
      )}

      {screen.name === 'recording' && (
        <Recording
          key={screen.key}
          course={course}
<<<<<<< HEAD
          speed={liveSpeed}
          micId={micId}
          onFinished={buildNotes}
=======
          onFinished={(id) => buildNotes(id, 'lecture')}
>>>>>>> origin/main
          onFailed={(message) => setScreen({ name: 'error', message })}
          onHome={() => setScreen({ name: 'home' })}
          registerFinish={registerFinish}
        />
      )}

      {screen.name === 'speak' && (
        <SpeakNote
          key={screen.key}
          course={course}
          onFinished={(id) => buildNotes(id, 'dictation')}
          onFailed={(message) => setScreen({ name: 'error', message })}
          onHome={() => setScreen({ name: 'home' })}
          registerFinish={registerFinish}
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
          <h1 className="text-4xl font-bold">
            {screen.mode === 'dictation' ? 'Saving your note…' : 'Building your notes…'}
          </h1>
          <p className="text-2xl text-muted-foreground">
            {screen.mode === 'dictation'
              ? 'Cleaning up what you said and filing it in your notebooks'
              : 'Definitions, exam hints and takeaways'}
          </p>
        </main>
      )}

      {screen.name === 'notes' && note && (
<<<<<<< HEAD
        <Notes
          note={note}
          onRenamed={setNote}
          onQuiz={() => setScreen({ name: 'quiz' })}
          onFlashcards={() => setScreen({ name: 'flashcards' })}
=======
        <Study
          key={note.id}
          note={note}
          answerSec={answerSec}
          onQuiz={() => setScreen({ name: 'quiz' })}
>>>>>>> origin/main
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
              onClick={() => buildNotes(screen.retrySessionId!, screen.retryMode ?? 'lecture')}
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
