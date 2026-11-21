import type { Note } from './api'

export interface Card {
  front: string
  back: string
}

export interface Deck {
  /** Cards still to answer; the first one is showing. */
  queue: Card[]
  known: number
  /** Cards answered "again" at least once. */
  missed: Set<string>
}

/** One card per key definition: the term on the front, its definition on the back. */
export function buildDeck(note: Pick<Note, 'definitions'>): Deck {
  const seen = new Set<string>()
  const queue = note.definitions
    .filter((d) => d.term.trim() && d.definition.trim())
    .filter((d) => !seen.has(d.term) && seen.add(d.term))
    .map((d) => ({ front: d.term, back: d.definition }))
  return { queue, known: 0, missed: new Set() }
}

/** "Got it" drops the card; "again" sends it to the back of the queue. */
export function answer(deck: Deck, knew: boolean): Deck {
  const [card, ...rest] = deck.queue
  if (!card) return deck
  if (knew) return { ...deck, queue: rest, known: deck.known + 1 }
  return { ...deck, queue: [...rest, card], missed: new Set(deck.missed).add(card.front) }
}
