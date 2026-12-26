<<<<<<< HEAD
﻿import { useEffect, useRef, useState } from 'react'
import { BookOpenText, CaretRight, Check, ClockCounterClockwise, GearSix, Microphone, Trash, type Icon } from '@phosphor-icons/react'
import { api, type Lang, type UnfinishedSession } from '../lib/api'
import { announce } from '../lib/announce'
import { useControls } from '../lib/hooks'
import { flushOutbox, outbox } from '../lib/outbox'
import { headNodSupported, type NodSensitivity } from '../lib/nod'
import type { useHeadNod } from '../lib/useHeadNod'
import { listMicrophones } from '../lib/recorder'
import { LIVE_SPEEDS, type LiveSpeed } from './Recording'
import { Notebooks } from './Notebooks'
=======
﻿import { useEffect, useState } from 'react'
import { BookOpenText, CaretRight, Check, GearSix, Microphone, PencilSimple } from '@phosphor-icons/react'
import { api, type Lang, type NoteSummary } from '../lib/api'
import { useControls } from '../lib/hooks'
import { announce } from '../lib/announce'
import { TabBar, type TabDef } from '../components/TabBar'
import { BigButton } from '../components/BigButton'
>>>>>>> origin/main

const LANG_LABELS: [Lang, string][] = [
  ['en', 'English'],
  ['am', 'አማርኛ'],
  ['om', 'Afaan Oromoo'],
]

export const ANSWER_TIMES = [8, 15, 30]
const UNFINISHED_SHOWN = 3

type Tab = 'start' | 'notebooks' | 'settings'

const TABS: { id: Tab; label: string; icon: Icon }[] = [
  { id: 'start', label: 'Start', icon: Microphone },
  { id: 'notebooks', label: 'Notebooks', icon: BookOpenText },
  { id: 'settings', label: 'Settings', icon: GearSix },
]

type Tab = 'start' | 'notebooks' | 'settings'

const TABS: TabDef<Tab>[] = [
  { id: 'start', label: 'Start', icon: Microphone },
  { id: 'notebooks', label: 'Notebooks', icon: BookOpenText },
  { id: 'settings', label: 'Settings', icon: GearSix },
]

interface Props {
  course: string
  setCourse: (c: string) => void
  lang: Lang
  setLang: (l: Lang) => void
  answerSec: number
  setAnswerSec: (s: number) => void
  shortcuts: boolean
  setShortcuts: (on: boolean) => void
<<<<<<< HEAD
  requireWake: boolean
  setRequireWake: (on: boolean) => void
  headNodOn: boolean
  setHeadNodOn: (on: boolean) => void
  nodSensitivity: NodSensitivity
  setNodSensitivity: (s: NodSensitivity) => void
  nodCamera: string
  setNodCamera: (id: string) => void
  liveSpeed: LiveSpeed
  setLiveSpeed: (s: LiveSpeed) => void
  micId: string
  setMicId: (id: string) => void
  headNod: ReturnType<typeof useHeadNod>
=======
>>>>>>> origin/main
  listening: boolean
  onStart: () => void
  onSpeakNote: () => void
  onOpenNote: (id: number) => void
  onBuildNotes: (sessionId: number) => void
}

export function Toggle({ pressed, onClick, children, lang }: { pressed: boolean; onClick: () => void; children: string; lang?: string }) {
  return (
    <button
      type="button"
      lang={lang}
      aria-pressed={pressed}
      onClick={onClick}
      className={`flex min-h-14 items-center justify-center gap-2 rounded-xl border-2 px-3 text-xl font-bold transition-colors duration-200 ${
        pressed ? 'border-primary bg-primary text-on-primary' : 'border-border bg-background text-foreground hover:bg-muted'
      }`}
    >
      {pressed && <Check aria-hidden="true" weight="bold" className="size-5 shrink-0" />}
      {children}
    </button>
  )
}

<<<<<<< HEAD
const SENSITIVITIES: [NodSensitivity, string][] = [
  ['low', 'Big nods'],
  ['normal', 'Normal'],
  ['high', 'Small nods'],
]
=======
const WAVE_HEIGHTS = [0.45, 0.8, 1, 0.65, 0.9, 0.55, 0.75]

/** Animated sound bars while the voice listener is live; nothing at all when it is not. */
function Wave({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-12 items-center gap-1.5">
      {on &&
        WAVE_HEIGHTS.map((h, i) => (
          <span
            key={i}
            className="ln-wave-bar w-2 rounded-full bg-current"
            style={{ height: `${h * 100}%`, animationDelay: `${i * 0.12}s` }}
          />
        ))}
    </span>
  )
}

export function Home(props: Props) {
  const {
    course,
    setCourse,
    lang,
    setLang,
    answerSec,
    setAnswerSec,
    shortcuts,
    setShortcuts,
    listening,
    onStart,
    onSpeakNote,
    onOpenNote,
  } = props
  const [tab, setTab] = useState<Tab>('start')
  const [notes, setNotes] = useState<NoteSummary[]>([])
>>>>>>> origin/main

/** Live mirror of the nod camera so the student can position it. The video never leaves the browser. */
function CameraPreview({ stream }: { stream: MediaStream | null }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
<<<<<<< HEAD
    if (video.current) video.current.srcObject = stream
  }, [stream])
  if (!stream) return null
  return (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      aria-label="Camera preview"
      className="aspect-[4/3] w-full max-w-sm -scale-x-100 rounded-xl border-2 border-border bg-muted object-cover"
    />
  )
}

const WAVE_HEIGHTS = [0.45, 0.8, 1, 0.65, 0.9, 0.55, 0.75]

/** Animated sound bars while the voice listener is live; nothing at all when it is not. */
function Wave({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className="flex h-12 items-center gap-1.5">
      {on &&
        WAVE_HEIGHTS.map((h, i) => (
          <span
            key={i}
            className="ln-wave-bar w-2 rounded-full bg-current"
            style={{ height: `${h * 100}%`, animationDelay: `${i * 0.12}s` }}
          />
        ))}
    </span>
  )
}

export function Home(props: Props) {
  const { course, setCourse, lang, setLang, answerSec, setAnswerSec, shortcuts, setShortcuts, listening, onStart, onOpenNote } = props
  const { headNodOn, setHeadNodOn, nodSensitivity, setNodSensitivity, nodCamera, setNodCamera, headNod } = props
  const activeCamera = headNod.stream?.getVideoTracks()[0]?.getSettings().deviceId ?? nodCamera
  const [tab, setTab] = useState<Tab>('start')
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [unfinished, setUnfinished] = useState<UnfinishedSession[]>([])
  const [stillQueued, setStillQueued] = useState(0)
  const [showAllUnfinished, setShowAllUnfinished] = useState(false)

  useEffect(() => {
    if (tab !== 'settings') return
    let cancel = false
    ;(async () => {
      let list = await listMicrophones()
      if (!list.some((d) => d.label)) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
          stream.getTracks().forEach((t) => t.stop())
          list = await listMicrophones()
        } catch {
          list = []
        }
      }
      if (!cancel) setMics(list)
    })()
    return () => {
      cancel = true
    }
  }, [tab])

  useEffect(() => {
    flushOutbox()
      .catch(() => 0)
      .then((left) => {
        setStillQueued(left)
        return api.unfinished()
      })
      .then(setUnfinished)
      .catch(() => setUnfinished([]))
  }, [])

  useControls({ start: onStart, nod: onStart, notebooks: () => setTab('notebooks') }, { Space: onStart, Enter: onStart })

  function discard(u: UnfinishedSession) {
    if (!window.confirm(`Discard the ${u.course_name} lecture? Its transcript cannot be recovered.`)) return
    api
      .discardSession(u.session_id)
      .then(() => outbox.removeSession(u.session_id))
      .then(() => outbox.list())
      .then((left) => {
        setStillQueued(left.length)
        setUnfinished((list) => list.filter((x) => x.session_id !== u.session_id))
        announce('Lecture discarded')
      })
      .catch((e: Error) => announce(`Could not discard: ${e.message}`))
  }

  const ways = [listening && (props.requireWake ? 'say "Hey Biʼire, start class"' : 'say "start class"'), headNodOn && 'nod twice', 'tap', shortcuts && 'press Space'].filter(Boolean)
  const hint = ways.length > 1 ? `${ways.slice(0, -1).join(', ')} or ${ways[ways.length - 1]}` : String(ways[0])

  return (
    <>
      <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 pb-28 sm:p-6 sm:pb-28">
        {tab === 'start' && (
          <>
            <h1 className="sr-only">Biʼire: start a lecture</h1>
            <div className="flex min-h-[calc(100dvh-12rem)] flex-col items-center justify-center gap-6">
              <button
                type="button"
                onClick={onStart}
                aria-describedby="start-hint"
                className="flex size-[min(80vw,52dvh,26rem)] shrink-0 flex-col items-center justify-center gap-3 rounded-full bg-accent font-display text-4xl font-bold text-on-accent shadow-lg ring-accent/30 transition-[filter] duration-200 hover:brightness-110 sm:text-5xl data-[on=true]:ring-[1.25rem]"
                data-on={listening}
              >
                <Microphone aria-hidden="true" weight="bold" className="size-[1.6em]" />
                Start class
                <Wave on={listening} />
              </button>
              <p id="start-hint" className="text-center text-xl font-medium text-muted-foreground">
                {listening ? `Listening… ${hint}` : `${hint[0].toUpperCase()}${hint.slice(1)} to start`}
              </p>
            </div>
            {(unfinished.length > 0 || stillQueued > 0) && (
              <section aria-labelledby="unfinished-title" className="flex flex-col gap-2 rounded-2xl border-2 border-highlight bg-card p-4">
                <h2 id="unfinished-title" className="flex items-center gap-2 text-2xl font-bold">
                  <ClockCounterClockwise aria-hidden="true" weight="bold" className="size-7 shrink-0" />
                  Unfinished lectures
                </h2>
                {stillQueued > 0 && (
                  <p className="text-xl">
                    {stillQueued} recorded part{stillQueued === 1 ? ' is' : 's are'} saved on this device and will upload when the
                    server can be reached.
                  </p>
                )}
                <ul className="flex flex-col gap-2">
                  {(showAllUnfinished ? unfinished : unfinished.slice(0, UNFINISHED_SHOWN)).map((u) => (
                    <li key={u.session_id} className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => props.onBuildNotes(u.session_id)}
                        className="flex min-h-16 min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-muted px-5 py-3 text-left text-xl transition-colors duration-200 hover:bg-border"
                      >
                        <span className="font-semibold">
                          Build notes: {u.course_name} · {new Date(u.started_at * 1000).toLocaleString()}
                        </span>
                        <span className="flex items-center gap-2 text-muted-foreground">
                          {`${u.parts} ${u.parts === 1 ? 'part' : 'parts'}`}
                          <CaretRight aria-hidden="true" weight="bold" className="size-5" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => discard(u)}
                        aria-label={`Discard ${u.course_name} lecture from ${new Date(u.started_at * 1000).toLocaleString()}`}
                        className="flex min-h-16 items-center gap-2 rounded-xl border-2 border-border px-4 text-xl font-semibold transition-colors duration-200 hover:bg-muted"
                      >
                        <Trash aria-hidden="true" weight="bold" className="size-6" />
                        Discard
                      </button>
                    </li>
                  ))}
                </ul>
                {unfinished.length > UNFINISHED_SHOWN && (
                  <button
                    type="button"
                    onClick={() => setShowAllUnfinished((v) => !v)}
                    aria-expanded={showAllUnfinished}
                    className="flex min-h-12 items-center gap-2 self-start text-xl font-semibold underline-offset-4 hover:underline"
                  >
                    {showAllUnfinished ? 'Show fewer' : `Show all ${unfinished.length}`}
                  </button>
                )}
              </section>
            )}
          </>
        )}

        {tab === 'notebooks' && <Notebooks onOpenNote={onOpenNote} />}

        {tab === 'settings' && (
          <section aria-labelledby="setup-title" className="flex flex-col gap-6">
            <h1 id="setup-title" className="flex items-center gap-2 text-3xl font-bold">
              <GearSix aria-hidden="true" weight="bold" className="size-8" />
              Class setup
            </h1>
            <div className="grid gap-6 md:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-2 text-xl font-semibold">
                Course
                <input
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  autoComplete="off"
                  className="min-h-14 w-full min-w-0 rounded-xl border-2 border-border bg-background px-4 text-2xl text-foreground"
                />
              </label>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-xl font-semibold">Notes language</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {LANG_LABELS.map(([code, label]) => (
                    <Toggle key={code} lang={code} pressed={lang === code} onClick={() => setLang(code)}>
                      {label}
                    </Toggle>
                  ))}
                </div>
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-xl font-semibold">Time to answer quiz questions</legend>
                <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
                  {ANSWER_TIMES.map((s) => (
                    <Toggle key={s} pressed={answerSec === s} onClick={() => setAnswerSec(s)}>
                      {`${s} sec`}
                    </Toggle>
                  ))}
                </div>
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-2 md:col-span-2">
                <legend className="mb-2 text-xl font-semibold">Live transcript speed</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(Object.keys(LIVE_SPEEDS) as LiveSpeed[]).map((s) => (
                    <Toggle key={s} pressed={props.liveSpeed === s} onClick={() => props.setLiveSpeed(s)}>
                      {LIVE_SPEEDS[s].label}
                    </Toggle>
                  ))}
                </div>
                <p className="text-base text-muted-foreground">
                  Faster text sends more requests to Gemini. On the free plan, use Quota saver for long lectures.
                </p>
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-2 md:col-span-2">
                <legend className="mb-2 text-xl font-semibold">Microphone</legend>
                {mics.length === 0 ? (
                  <p className="text-xl text-muted-foreground">Allow the microphone, then reopen Settings to choose it.</p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Toggle pressed={props.micId === ''} onClick={() => props.setMicId('')}>
                      Chrome default
                    </Toggle>
                    {mics.map((m, i) => (
                      <Toggle key={m.deviceId} pressed={props.micId === m.deviceId} onClick={() => props.setMicId(m.deviceId)}>
                        {m.label || `Microphone ${i + 1}`}
                      </Toggle>
                    ))}
                  </div>
                )}
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-xl font-semibold">Single-key shortcuts (Space, Q, N…)</legend>
                <div className="grid grid-cols-2 gap-2">
                  <Toggle pressed={shortcuts} onClick={() => setShortcuts(true)}>
                    On
                  </Toggle>
                  <Toggle pressed={!shortcuts} onClick={() => setShortcuts(false)}>
                    Off
                  </Toggle>
                </div>
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-xl font-semibold">Voice commands need “Hey Biʼire”</legend>
                <div className="grid grid-cols-2 gap-2">
                  <Toggle pressed={props.requireWake} onClick={() => props.setRequireWake(true)}>
                    On
                  </Toggle>
                  <Toggle pressed={!props.requireWake} onClick={() => props.setRequireWake(false)}>
                    Off
                  </Toggle>
                </div>
                <p className="text-base text-muted-foreground">
                  Turn on if the lecturer’s words set off commands. Say “Hey Biʼire, bookmark”, or “Hey Biʼire”, wait for
                  the beep, then the command.
                </p>
              </fieldset>
              {headNodSupported() && (
                <fieldset className="flex min-w-0 flex-col gap-2 md:col-span-2">
                  <legend className="mb-2 text-xl font-semibold">Head-nod trigger (nod twice to start or bookmark)</legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Toggle pressed={headNodOn} onClick={() => setHeadNodOn(true)}>
                      On
                    </Toggle>
                    <Toggle pressed={!headNodOn} onClick={() => setHeadNodOn(false)}>
                      Off
                    </Toggle>
                  </div>
                  {headNodOn && (
                    <>
                      <div className="mt-2 grid gap-2 sm:grid-cols-3">
                        {SENSITIVITIES.map(([s, label]) => (
                          <Toggle key={s} pressed={nodSensitivity === s} onClick={() => setNodSensitivity(s)}>
                            {label}
                          </Toggle>
                        ))}
                      </div>
                      {headNod.cameras.length > 1 && (
                        <div className="mt-2 grid gap-2 sm:grid-cols-2" role="group" aria-label="Camera">
                          {headNod.cameras.map((c, i) => (
                            <Toggle key={c.deviceId} pressed={activeCamera === c.deviceId} onClick={() => setNodCamera(c.deviceId)}>
                              {c.label || `Camera ${i + 1}`}
                            </Toggle>
                          ))}
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap items-start gap-4">
                        <CameraPreview stream={headNod.stream} />
                        <p className="max-w-[40ch] text-xl" aria-live="polite">
                          {headNod.status === 'error'
                            ? headNod.error
                            : headNod.status === 'loading'
                              ? 'Starting camera…'
                              : headNod.status === 'no-face'
                                ? 'Move so the camera can see your face.'
                                : `Nods seen: ${headNod.nods}. Nod twice quickly to test.`}
                          <span className="mt-2 block text-base text-muted-foreground">
                            The video is processed on this device only. It is never uploaded or saved.
                          </span>
                        </p>
                      </div>
                    </>
                  )}
                </fieldset>
              )}
            </div>
          </section>
        )}
      </main>

      <nav aria-label="Home sections" className="fixed inset-x-0 bottom-0 z-10 border-t-2 border-border bg-card">
        <ul className="mx-auto grid max-w-4xl grid-cols-3">
          {TABS.map(({ id, label, icon: TabIcon }) => {
            const current = tab === id
            return (
              <li key={id}>
                <button
                  type="button"
                  aria-current={current ? 'page' : undefined}
                  onClick={() => setTab(id)}
                  className={`flex min-h-16 w-full flex-col items-center justify-center gap-1 py-2 text-base font-bold transition-colors duration-200 ${
                    current ? 'text-primary' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <TabIcon aria-hidden="true" weight={current ? 'fill' : 'bold'} className="size-7" />
                  {label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
=======
    api.listNotes().then(setNotes).catch(() => setNotes([]))
  }, [tab])

  function goTab(next: Tab, label: string) {
    setTab(next)
    announce(label)
  }

  useControls(
    {
      // "start" is handled globally in App (setPrimaryHandler) so it always fires.
      speaknote: () => {
        setTab('notebooks')
        onSpeakNote()
      },
      starttab: () => goTab('start', 'Start'),
      notebooks: () => goTab('notebooks', 'Notebooks'),
      settings: () => goTab('settings', 'Settings'),
    },
    tab === 'start'
      ? { Space: onStart, Enter: onStart }
      : tab === 'notebooks'
        ? { Space: onSpeakNote, n: onSpeakNote }
        : {},
  )

  const notebooks = notes.reduce<{ course: string; notes: NoteSummary[] }[]>((groups, n) => {
    const courseName = n.course_name || 'My notes'
    const g = groups.find((x) => x.course === courseName)
    if (g) g.notes.push(n)
    else groups.push({ course: courseName, notes: [n] })
    return groups
  }, [])

  return (
    <>
      <main id="main" tabIndex={-1} className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 pb-28 sm:p-6 sm:pb-28">
        {tab === 'start' && (
          <>
            <h1 className="sr-only">Biʼire: start a lecture</h1>
            <div className="flex min-h-[calc(100dvh-12rem)] flex-col items-center justify-center gap-6">
              <button
                type="button"
                onClick={onStart}
                aria-describedby="start-hint"
                className="flex aspect-square w-[min(80vw,52dvh,26rem)] flex-col items-center justify-center gap-3 rounded-full bg-accent font-display text-4xl font-bold text-on-accent shadow-lg ring-accent/30 transition-[filter] duration-200 hover:brightness-110 sm:text-5xl data-[on=true]:ring-[1.25rem]"
                data-on={listening}
              >
                <Microphone aria-hidden="true" weight="bold" className="size-[1.6em]" />
                Start
                <Wave on={listening} />
              </button>
              <p id="start-hint" className="text-center text-xl font-medium text-muted-foreground">
                {listening
                  ? shortcuts
                    ? 'Listening... say "start", tap, or press Space'
                    : 'Listening... say "start" or tap'
                  : shortcuts
                    ? 'Say "start", tap, or press Space'
                    : 'Say "start" or tap'}
              </p>
            </div>
          </>
        )}

        {tab === 'notebooks' && (
          <section aria-labelledby="notebooks-title" className="flex flex-col gap-5">
            <h1 id="notebooks-title" className="flex items-center gap-2 text-3xl font-bold">
              <BookOpenText aria-hidden="true" weight="bold" className="size-8" />
              Your notebooks
            </h1>
            <p className="text-xl text-muted-foreground">
              Speak a note with your voice and Biʼire saves it here, next to your lecture notes.
            </p>
            <BigButton
              tone="accent"
              icon={PencilSimple}
              onClick={onSpeakNote}
              hint={shortcuts ? 'Say "take a note", tap, or press Space' : 'Say "take a note" or tap'}
              className="min-h-[22vh]"
            >
              Speak a note
            </BigButton>

            {notes.length === 0 ? (
              <p className="rounded-2xl border-2 border-dashed border-border p-6 text-xl text-muted-foreground">
                No notes yet. Speak a note, or start a class.
              </p>
            ) : (
              <div className="flex flex-col gap-6">
                {notebooks.map((nb) => (
                  <section key={nb.course} aria-labelledby={`nb-${nb.course}`}>
                    <h2 id={`nb-${nb.course}`} className="mb-3 text-2xl font-bold text-primary">
                      {nb.course}
                      <span className="ml-2 text-lg font-medium text-muted-foreground">
                        {nb.notes.length} {nb.notes.length === 1 ? 'note' : 'notes'}
                      </span>
                    </h2>
                    <ul className="flex flex-col gap-2">
                      {nb.notes.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => onOpenNote(n.id)}
                            className="flex min-h-16 w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl bg-muted px-5 py-3 text-left text-xl transition-colors duration-200 hover:bg-border"
                          >
                            <span className="font-semibold">{n.title}</span>
                            <span className="flex items-center gap-2 text-muted-foreground">
                              {new Date(n.created_at * 1000).toLocaleDateString()}
                              <CaretRight aria-hidden="true" weight="bold" className="size-5" />
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </section>
        )}

        {tab === 'settings' && (
          <section aria-labelledby="setup-title" className="flex flex-col gap-6">
            <h1 id="setup-title" className="flex items-center gap-2 text-3xl font-bold">
              <GearSix aria-hidden="true" weight="bold" className="size-8" />
              Class setup
            </h1>
            <div className="grid gap-6 md:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <label htmlFor="course" className="text-xl font-semibold">
                  Course (optional)
                </label>
                <input
                  id="course"
                  value={course}
                  onChange={(e) => setCourse(e.target.value)}
                  autoComplete="off"
                  placeholder="Detected automatically"
                  aria-describedby="course-hint"
                  className="min-h-14 w-full min-w-0 rounded-xl border-2 border-border bg-background px-4 text-2xl text-foreground placeholder:text-muted-foreground"
                />
                <p id="course-hint" className="text-base text-muted-foreground">
                  Leave empty and Biʼire will work out the subject from the lecture.
                </p>
              </div>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-xl font-semibold">Notes language</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {LANG_LABELS.map(([code, label]) => (
                    <Toggle key={code} lang={code} pressed={lang === code} onClick={() => setLang(code)}>
                      {label}
                    </Toggle>
                  ))}
                </div>
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-xl font-semibold">Time to answer quiz questions</legend>
                <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
                  {ANSWER_TIMES.map((s) => (
                    <Toggle key={s} pressed={answerSec === s} onClick={() => setAnswerSec(s)}>
                      {`${s} sec`}
                    </Toggle>
                  ))}
                </div>
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className="mb-2 text-xl font-semibold">Single-key shortcuts (Space, Q, N…)</legend>
                <div className="grid grid-cols-2 gap-2">
                  <Toggle pressed={shortcuts} onClick={() => setShortcuts(true)}>
                    On
                  </Toggle>
                  <Toggle pressed={!shortcuts} onClick={() => setShortcuts(false)}>
                    Off
                  </Toggle>
                </div>
              </fieldset>
            </div>
          </section>
        )}
      </main>

      <TabBar label="Home sections" tabs={TABS} current={tab} onChange={setTab} />
>>>>>>> origin/main
    </>
  )
}
