import type { Lang } from './api'

// ---------- Text-to-speech ----------

const BCP47: Record<Lang, string> = { en: 'en-US', am: 'am-ET', om: 'om-ET' }
let voices: SpeechSynthesisVoice[] = []
let speechToken = 0

if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  const load = () => (voices = speechSynthesis.getVoices())
  load()
  speechSynthesis.onvoiceschanged = load
}

export function hasVoice(lang: Lang) {
  return voices.some((v) => v.lang.toLowerCase().startsWith(lang))
}

/** Speaks sentence by sentence (Chrome cuts off long utterances). Resolves when done or cancelled. */
export function speak(text: string, lang: Lang = 'en'): Promise<void> {
  stopSpeaking()
  const token = speechToken
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window) || !text.trim()) return resolve()
    const voice = voices.find((v) => v.lang.toLowerCase().startsWith(lang))
    const parts = text.match(/[^.!?።\n]+[.!?።]?/g) ?? [text]
    let i = 0
    const next = () => {
      if (token !== speechToken || i >= parts.length) return resolve()
      const u = new SpeechSynthesisUtterance(parts[i++].trim())
      u.lang = voice?.lang ?? BCP47[lang]
      if (voice) u.voice = voice
      u.rate = 0.95
      u.onend = next
      u.onerror = next
      speechSynthesis.speak(u)
    }
    next()
  })
}

export function stopSpeaking() {
  speechToken++
  if ('speechSynthesis' in window) speechSynthesis.cancel()
}

// ---------- Audio cues (so the student never has to look at the screen) ----------

let cueCtx: AudioContext | null = null

function beep(freq: number, ms: number, delay = 0) {
  cueCtx ??= new AudioContext()
  const t = cueCtx.currentTime + delay / 1000
  const osc = cueCtx.createOscillator()
  const gain = cueCtx.createGain()
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0.18, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000)
  osc.connect(gain).connect(cueCtx.destination)
  osc.start(t)
  osc.stop(t + ms / 1000)
}

export const cues = {
  start: () => (beep(660, 120), beep(880, 180, 140)),
  stop: () => (beep(880, 120), beep(660, 180, 140)),
  bookmark: () => beep(1175, 140),
  listen: () => beep(740, 220),
  correct: () => (beep(784, 120), beep(1047, 200, 130)),
  wrong: () => beep(330, 300),
  error: () => beep(220, 400),
}

// ---------- Voice commands (English wake phrases via the Web Speech API) ----------

/** `nod` comes from the head-nod watcher, not from speech. */
export type Command =
  | 'start'
  | 'stop'
  | 'bookmark'
  | 'quiz'
  | 'flashcards'
  | 'flip'
  | 'gotit'
  | 'again'
  | 'read'
  | 'done'
  | 'home'
  | 'notebooks'
  | 'nod'

const PATTERNS: [Command, RegExp][] = [
  ['start', /\b(start|begin) (the )?(class|lecture|recording)\b/],
  ['stop', /\b(end|stop|finish) (the )?(class|lecture|recording)\b/],
  ['bookmark', /\b(bookmark|mark (this|that))\b/],
  ['quiz', /\b(start (the )?quiz|quiz me|test me)\b/],
  ['flashcards', /\b(flash ?cards?|study cards)\b/],
  ['flip', /\b(flip( it| the card)?|show (me )?(the )?answer|turn (it )?over)\b/],
  ['gotit', /\b(got it|i knew (it|that))\b/],
  ['again', /\b(again|i forgot|didn'?t know)\b/],
  ['read', /\bread (my |the )?notes\b/],
  ['done', /\b(i'?m done|that'?s my answer|next question)\b/],
  ['home', /\b(go home|main menu)\b/],
  ['notebooks', /\b(open|show) (my |the )?(notebooks?|notes list)\b/],
]

/**
 * "Hey Biʼire", plus the ways English speech recognition tends to mishear the name. The greeting
 * is required because the loose spellings ("beer", "bear") are ordinary words on their own.
 */
const WAKE = /\b(?:hey|hi|ok|okay),? (?:bi[ʼ'’]?ire|bee? ?ire|bee? ?ira|bihire|biere|beery?|bear|biri|bira|biya|bia)\b/

/** How long a bare wake phrase keeps the listener ready for a command. */
export const WAKE_WINDOW_MS = 5000

export interface Match {
  command?: Command
  /** The wake phrase was heard with no command after it. */
  woke?: boolean
}

/**
 * With `requireWake`, a command counts only after the wake phrase, either in the same breath
 * ("hey Biʼire, bookmark") or within WAKE_WINDOW_MS of saying it alone (`armed`).
 */
export function matchCommand(heard: string, requireWake: boolean, armed: boolean): Match {
  const text = heard.toLowerCase()
  const wake = WAKE.exec(text)
  const rest = wake ? text.slice(wake.index + wake[0].length) : text
  if (!wake && requireWake && !armed) return {}
  const hit = PATTERNS.find(([, re]) => re.test(rest))
  if (hit) return { command: hit[0] }
  return wake ? { woke: true } : {}
}

type Handler = (c: Command) => void
let activeHandler: Handler | null = null

/** The currently visible screen registers what each command does. */
export function setCommandHandler(h: Handler | null) {
  activeHandler = h
}

export function dispatchCommand(c: Command) {
  activeHandler?.(c)
}

export function voiceCommandsSupported() {
  const w = window as unknown as Record<string, unknown>
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition)
}

export class CommandListener {
  private rec: any = null
  private running = false
  private fired = new Set<number>()
  private woken = new Set<number>()
  private lastFire = 0
  private armedUntil = 0
  requireWake = false

  constructor(
    private onHeard: (cmd: Command, heard: string) => void,
    private onListening: (on: boolean) => void = () => {},
    private onWake: () => void = () => {},
  ) {}

  start() {
    const w = window as any
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!SR || this.running) return
    this.running = true
    const rec = new SR()
    rec.lang = 'en-US'
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (e: any) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (this.fired.has(i)) continue
        const heard: string = e.results[i][0].transcript.toLowerCase()
        const now = Date.now()
        const { command, woke } = matchCommand(heard, this.requireWake, now < this.armedUntil)
        if (woke && !this.woken.has(i)) {
          this.woken.add(i)
          this.armedUntil = now + WAKE_WINDOW_MS
          this.onWake()
        }
        if (!command || now - this.lastFire < 1500) continue
        this.fired.add(i)
        this.lastFire = now
        this.armedUntil = 0
        this.onHeard(command, heard.trim())
        dispatchCommand(command)
      }
    }
    rec.onaudiostart = () => this.onListening(true)
    rec.onerror = (e: any) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') this.running = false
    }
    this.rec = rec
    rec.onend = () => {
      // A replaced recognizer (stop, then start) must not restart the old one.
      if (this.rec !== rec) return
      this.fired.clear()
      this.woken.clear()
      // Chrome ends recognition every so often; we restart right away, so only report a real stop.
      if (this.running) setTimeout(() => this.running && this.rec === rec && safeStart(rec), 250)
      else this.onListening(false)
    }
    safeStart(rec)
  }

  stop() {
    this.running = false
    const rec = this.rec
    this.rec = null
    rec?.abort()
    this.onListening(false)
  }
}

let commandListener: CommandListener | null = null

export function registerCommandListener(listener: CommandListener | null) {
  commandListener = listener
}

/**
 * Stops speech recognition before lecture capture opens the microphone.
 * If recognition is already holding the mic, Chrome often gives the recorder a silent track.
 */
export function yieldMicToRecorder(): Promise<void> {
  commandListener?.stop()
  return new Promise((resolve) => setTimeout(resolve, 300))
}

export function resumeCommandListener() {
  commandListener?.start()
}

function safeStart(rec: any) {
  try {
    rec.start()
  } catch {
    // already started
  }
}
