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

  it('removes a constant microphone offset before judging silence', async () => {
    const run = (speech: number) => {
      const wavs: Blob[] = []
      let silent = 0
      const rec = new ChunkRecorder(3, (wav) => wavs.push(wav), 0.02, () => silent++)
      const internals = rec as unknown as { ctx: { sampleRate: number }; push: (f: Float32Array) => void }
      internals.ctx = { sampleRate: RATE }
      let n = 0
      for (let i = 0; i < (6 * RATE) / FRAME; i++) {
        const f = new Float32Array(FRAME)
        for (let j = 0; j < FRAME; j++, n++) f[j] = -3.68 + speech * Math.sin(n / 7) + 0.002 * Math.sin(n)
        internals.push(f)
      }
      return { wavs, silent }
    }
    const quiet = run(0)
    expect(quiet).toEqual({ wavs: [], silent: 2 })

    const spoken = run(0.05)
    expect(spoken.silent).toBe(0)
    expect(spoken.wavs).toHaveLength(2)
    for (const wav of spoken.wavs) {
      const pcm = new Int16Array((await wav.arrayBuffer()).slice(44))
      const peak = Math.max(...pcm.map(Math.abs)) / 0x7fff
      // Boosted up to 8x from 0.05, not clamped to full scale by the offset.
      expect(peak).toBeGreaterThan(0.3)
      expect(peak).toBeLessThan(0.95)
    }
  })

  it('boosts quiet speech instead of letting one spike set the gain', async () => {
    const wavs: Blob[] = []
    const rec = new ChunkRecorder(3, (wav) => wavs.push(wav), 0.02)
    const internals = rec as unknown as { ctx: { sampleRate: number }; push: (f: Float32Array) => void }
    internals.ctx = { sampleRate: RATE }
    let n = 0
    for (let i = 0; i < (3 * RATE) / FRAME; i++) {
      const f = new Float32Array(FRAME)
      for (let j = 0; j < FRAME; j++, n++) f[j] = 0.04 * Math.sin(n / 7)
      if (i === 200) f[0] = 1
      internals.push(f)
    }
    expect(wavs).toHaveLength(1)
    const pcm = new Int16Array((await wavs[0].arrayBuffer()).slice(44))
    let loud = 0
    for (let i = pcm.length - 8000; i < pcm.length; i++) loud = Math.max(loud, Math.abs(pcm[i]))
    // 0.04 speech boosted after the click is ignored. A click-sized peak would leave it near 0.04.
    expect(loud / 0x7fff).toBeGreaterThan(0.12)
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
