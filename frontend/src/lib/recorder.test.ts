import { describe, expect, it } from 'vitest'
import { ChunkRecorder } from './recorder'

const RATE = 16000
const FRAME = 128

type Piece = [sec: number, kind: 'speech' | 'pause']

/** Drives the recorder's worklet callback with synthetic audio and returns the chunk boundaries it produced. */
function record(pieces: Piece[], opts: { maxSec: number; minSec: number }) {
  const chunks: [number, number][] = []
  const rec = new ChunkRecorder(opts.maxSec, (_, start, end) => chunks.push([start, end]), 0.02, () => {}, opts.minSec)
  const internals = rec as unknown as { ctx: { sampleRate: number }; push: (f: Float32Array) => void }
  internals.ctx = { sampleRate: RATE }
  let n = 0
  for (const [sec, kind] of pieces) {
    for (let i = 0; i < (sec * RATE) / FRAME; i++) {
      const f = new Float32Array(FRAME)
      for (let j = 0; j < FRAME; j++, n++) f[j] = kind === 'speech' ? 0.4 * Math.sin(n / 7) : 0.003 * Math.sin(n)
      internals.push(f)
    }
  }
  return chunks.map(([s, e]) => [+s.toFixed(1), +e.toFixed(1)])
}

describe('ChunkRecorder pause splitting', () => {
  it('cuts at the first pause after the minimum length', () => {
    expect(record([[4, 'speech'], [0.5, 'pause'], [2, 'speech']], { minSec: 3, maxSec: 6 })).toEqual([[0, 4.4]])
  })

  it('ignores pauses before the minimum length', () => {
    expect(record([[1, 'speech'], [0.5, 'pause'], [6, 'speech']], { minSec: 3, maxSec: 6 })).toEqual([[0, 6]])
  })

  it('does not cut at short gaps between words', () => {
    expect(record([[4, 'speech'], [0.2, 'pause'], [3, 'speech']], { minSec: 3, maxSec: 6 })).toEqual([[0, 6]])
  })

  it('falls back to the maximum length during non-stop speech', () => {
    expect(record([[13, 'speech']], { minSec: 3, maxSec: 6 })).toEqual([
      [0, 6],
      [6, 12],
    ])
  })

  it('keeps fixed-length chunks when no minimum is given', () => {
    const chunks: number[] = []
    const rec = new ChunkRecorder(5, (_, s) => chunks.push(s))
    const internals = rec as unknown as { ctx: { sampleRate: number }; push: (f: Float32Array) => void }
    internals.ctx = { sampleRate: RATE }
    for (let i = 0; i < (11 * RATE) / FRAME; i++) internals.push(new Float32Array(FRAME).fill(i % 300 < 100 ? 0.3 : 0))
    expect(chunks).toEqual([0, 5])
  })
})
