import { useEffect, useRef, useState } from 'react'
import { ArrowCounterClockwise, ArrowLeft, Cards, Check, Trophy } from '@phosphor-icons/react'
import type { Note } from '../lib/api'
import { announce } from '../lib/announce'
import { answer, buildDeck } from '../lib/flashcards'
import { useControls } from '../lib/hooks'
import { cues, speak, stopSpeaking } from '../lib/voice'
import { BigButton } from '../components/BigButton'

interface Props {
  note: Note
  onExit: () => void
}

/** Hands-free flashcards from the note's key definitions: hear the term, flip, then say whether you knew it. */
export function Flashcards({ note, onExit }: Props) {
  const [deck, setDeck] = useState(() => buildDeck(note))
  const [flipped, setFlipped] = useState(false)
  const total = useRef(deck.queue.length)
  const card = deck.queue[0]
  const lang = note.out_lang

  useEffect(() => {
    if (!card) {
      cues.correct()
      const msg = `All ${total.current} cards done. ${deck.missed.size} needed another try.`
      announce(msg)
      speak(msg, 'en')
    } else if (!flipped) {
      speak(card.front, lang)
    } else {
      speak(card.back, lang)
    }
    return stopSpeaking
    // Speak only when the visible side changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card, flipped])

  function flip() {
    if (card && !flipped) setFlipped(true)
  }

  function mark(knew: boolean) {
    if (!card || !flipped) return
    if (knew) cues.correct()
    else cues.wrong()
    setFlipped(false)
    setDeck((d) => answer(d, knew))
  }

  function restart() {
    const fresh = buildDeck(note)
    total.current = fresh.queue.length
    setFlipped(false)
    setDeck(fresh)
  }

  useControls(
    {
      flip,
      gotit: () => mark(true),
      again: () => (card ? mark(false) : restart()),
      nod: () => (flipped ? mark(true) : flip()),
      home: onExit,
    },
    { Space: () => (flipped ? mark(true) : flip()), a: () => mark(false), Escape: onExit },
  )

  const done = total.current - deck.queue.length

  return (
    <main id="main" tabIndex={-1} className="mx-auto flex min-h-screen max-w-4xl flex-col gap-5 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-border bg-card px-6 py-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Cards aria-hidden="true" weight="bold" className="size-7 shrink-0" />
          <span lang={lang}>{note.title}</span> · Flashcards
        </h1>
        {total.current > 0 && (
          <span className="text-2xl font-bold tabular-nums" aria-label={`${done} of ${total.current} cards done`}>
            {done} / {total.current}
          </span>
        )}
      </header>

      {total.current === 0 ? (
        <p className="rounded-2xl border-2 border-border bg-card p-8 text-2xl">
          These notes have no key definitions, so there are no flashcards. Try “Quiz me” instead.
        </p>
      ) : card ? (
        <section
          aria-live="polite"
          className={`flex flex-1 flex-col justify-center gap-4 rounded-2xl border-2 border-l-8 bg-card p-8 ${
            flipped ? 'border-border border-l-accent' : 'border-border border-l-primary'
          }`}
        >
          <p className="text-xl font-bold tracking-wide text-muted-foreground uppercase">{flipped ? 'Answer' : 'Term'}</p>
          <p lang={lang} className="font-display text-4xl leading-snug font-bold">
            {card.front}
          </p>
          {flipped && (
            <p lang={lang} className="max-w-[50ch] text-3xl leading-relaxed">
              {card.back}
            </p>
          )}
        </section>
      ) : (
        <section aria-live="polite" className="flex flex-1 flex-col items-center justify-center gap-4 rounded-2xl border-2 border-border bg-card p-8 text-center">
          <Trophy aria-hidden="true" weight="bold" className="size-16 text-accent" />
          <p className="text-3xl font-bold">All {total.current} cards done</p>
          <p className="text-2xl text-muted-foreground">
            {deck.missed.size === 0 ? 'You knew every one first time.' : `${deck.missed.size} needed another try.`}
          </p>
        </section>
      )}

      {card && !flipped && (
        <BigButton tone="primary" icon={Cards} onClick={flip} hint='Say "flip", nod twice or press Space' className="min-h-[20vh]">
          Show answer
        </BigButton>
      )}
      {card && flipped && (
        <div className="grid gap-4 sm:grid-cols-2">
          <BigButton tone="accent" icon={Check} onClick={() => mark(true)} hint='Say "got it", nod twice or press Space' className="min-h-[20vh]">
            Got it
          </BigButton>
          <BigButton tone="highlight" icon={ArrowCounterClockwise} onClick={() => mark(false)} hint='Say "again" or press A' className="min-h-[20vh]">
            Again
          </BigButton>
        </div>
      )}
      {!card && total.current > 0 && (
        <BigButton tone="primary" icon={ArrowCounterClockwise} onClick={restart} hint='Say "again"'>
          Go through them again
        </BigButton>
      )}
      <BigButton tone="neutral" icon={ArrowLeft} onClick={onExit} hint='Press Escape or say "go home"'>
        Back to notes
      </BigButton>
    </main>
  )
}
