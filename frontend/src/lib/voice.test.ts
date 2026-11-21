import { describe, expect, it } from 'vitest'
import { matchCommand } from './voice'

describe('matchCommand', () => {
  it('matches plain commands when no wake word is required', () => {
    expect(matchCommand('okay start the class now', false, false)).toEqual({ command: 'start' })
    expect(matchCommand('open my notebooks', false, false)).toEqual({ command: 'notebooks' })
    expect(matchCommand('and then we move on', false, false)).toEqual({})
  })

  it('understands the wake word and common mishearings of it', () => {
    for (const heard of ['hey biʼire bookmark', "hey bi'ire bookmark", 'hey be ira bookmark', 'ok, beery bookmark this', 'hi bia bookmark']) {
      expect(matchCommand(heard, true, false)).toEqual({ command: 'bookmark' })
    }
  })

  it('ignores commands without the wake word when it is required', () => {
    expect(matchCommand('stop the lecture', true, false)).toEqual({})
    expect(matchCommand('a beer and then stop the lecture', true, false)).toEqual({})
  })

  it('arms on a bare wake word, then takes the next command', () => {
    expect(matchCommand('hey biʼire', true, false)).toEqual({ woke: true })
    expect(matchCommand('stop the lecture', true, true)).toEqual({ command: 'stop' })
  })

  it('only looks for the command after the wake word', () => {
    expect(matchCommand('stop the class hey biʼire', true, false)).toEqual({ woke: true })
  })

  it('reads flashcard commands', () => {
    expect(matchCommand('flip it', false, false)).toEqual({ command: 'flip' })
    expect(matchCommand('show me the answer', false, false)).toEqual({ command: 'flip' })
    expect(matchCommand('got it', false, false)).toEqual({ command: 'gotit' })
    expect(matchCommand('again please', false, false)).toEqual({ command: 'again' })
    expect(matchCommand('flash cards', false, false)).toEqual({ command: 'flashcards' })
  })
})
