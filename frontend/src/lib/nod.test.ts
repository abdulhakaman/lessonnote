import { describe, expect, it } from 'vitest'
import { headPitch, NodDetector } from './nod'

type Step = [ms: number, pitch: number]

const FRAME = 66
const rest: Step = [1000, 0.6]
const down: Step = [260, 0.75]
const back: Step = [260, 0.6]

/** Feeds a pitch track at ~15 fps with a little frame-to-frame jitter, like a real webcam. */
function run(steps: Step[]) {
  const counts = { double: 0, nods: 0 }
  const d = new NodDetector('normal', () => counts.double++, () => counts.nods++)
  let t = 0
  let jitter = 0.008
  for (const [ms, pitch] of steps) {
    for (let x = 0; x < ms; x += FRAME) {
      jitter = -jitter
      d.push(pitch + jitter, t)
      t += FRAME
    }
  }
  return counts
}

describe('NodDetector', () => {
  it('ignores a still face', () => {
    expect(run([[5000, 0.6]])).toEqual({ double: 0, nods: 0 })
  })

  it('counts one nod without triggering', () => {
    expect(run([rest, down, back, [2000, 0.6]])).toEqual({ double: 0, nods: 1 })
  })

  it('triggers on a double nod', () => {
    expect(run([rest, down, back, down, back, [1000, 0.6]])).toEqual({ double: 1, nods: 2 })
  })

  it('triggers on a double upward nod', () => {
    expect(run([rest, [260, 0.45], back, [260, 0.45], back, [1000, 0.6]])).toEqual({ double: 1, nods: 2 })
  })

  it('does not pair two nods that are far apart', () => {
    expect(run([rest, down, back, [2500, 0.6], down, back, [1000, 0.6]])).toEqual({ double: 0, nods: 2 })
  })

  it('treats looking down and staying there as a new resting pose', () => {
    expect(run([rest, [5000, 0.8]])).toEqual({ double: 0, nods: 0 })
  })

  it('still detects a double nod from the new pose', () => {
    expect(run([rest, [3000, 0.8], [260, 0.95], [260, 0.8], [260, 0.95], [260, 0.8], [1000, 0.8]])).toEqual({
      double: 1,
      nods: 2,
    })
  })

  it('ignores small fidgets', () => {
    expect(run([rest, [260, 0.64], back, [260, 0.64], back])).toEqual({ double: 0, nods: 0 })
  })

  it('fires once for three quick nods', () => {
    expect(run([rest, down, back, down, back, down, back, [500, 0.6]]).double).toBe(1)
  })
})

describe('headPitch', () => {
  const face = (noseY: number) => {
    const points = Array.from({ length: 300 }, () => ({ x: 0.5, y: 0.5 }))
    points[33] = { x: 0.4, y: 0.4 }
    points[263] = { x: 0.6, y: 0.4 }
    points[1] = { x: 0.5, y: noseY }
    return points
  }

  it('measures nose drop in eye-widths, independent of image size', () => {
    expect(headPitch(face(0.52), 320, 240)).toBeCloseTo((0.12 * 240) / (0.2 * 320))
    expect(headPitch(face(0.52), 640, 480)).toBeCloseTo((0.12 * 240) / (0.2 * 320))
  })

  it('grows when the head tips down', () => {
    expect(headPitch(face(0.56), 320, 240)!).toBeGreaterThan(headPitch(face(0.52), 320, 240)!)
  })
})
