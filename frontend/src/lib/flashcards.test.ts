import { describe, expect, it } from 'vitest'
import { answer, buildDeck } from './flashcards'

const def = (term: string, definition = `${term} means something`) => ({ term, definition, source_ids: [] })

describe('flashcards', () => {
  it('makes one card per definition and skips empty or repeated terms', () => {
    const deck = buildDeck({ definitions: [def('Stack'), def('Queue'), def('Stack', 'again'), def(' ', 'x'), def('Heap', '')] })
    expect(deck.queue.map((c) => c.front)).toEqual(['Stack', 'Queue'])
    expect(deck.queue[0].back).toBe('Stack means something')
  })

  it('removes known cards and repeats missed ones at the end', () => {
    let deck = buildDeck({ definitions: [def('A'), def('B'), def('C')] })
    deck = answer(deck, false)
    expect(deck.queue.map((c) => c.front)).toEqual(['B', 'C', 'A'])
    deck = answer(deck, true)
    deck = answer(deck, true)
    deck = answer(deck, true)
    expect(deck.queue).toEqual([])
    expect(deck.known).toBe(3)
    expect([...deck.missed]).toEqual(['A'])
  })

  it('ignores answers once the deck is empty', () => {
    const empty = buildDeck({ definitions: [] })
    expect(answer(empty, true)).toBe(empty)
  })
})
