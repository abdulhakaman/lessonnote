// Records the microphone as standalone 16 kHz mono WAV chunks. Unlike MediaRecorder
// timeslices, every chunk is a complete file that any speech API can decode on its own.

const WORKLET = `
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(Float32Array.from(ch));
    return true;
  }
}
registerProcessor('capture', Capture);
`

export type ChunkHandler = (wav: Blob, startSec: number, endSec: number) => void

const PAUSE_SEC = 0.35
const PAUSE_RATIO = 0.15
/**
 * Some laptop microphone drivers add a large constant offset, even beyond full scale.
 * Chrome's filter settling on it makes a full-scale spike when capture starts, so the first
 * moment is muted and the offset removed (one-pole DC blocker, ~13 Hz cutoff at 16 kHz).
 */
const WARMUP_SEC = 0.5
const DC_POLE = 0.995

export async function listMicrophones() {
  if (!navigator.mediaDevices?.enumerateDevices) return []
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((d) => d.kind === 'audioinput' && d.deviceId)
}

export class ChunkRecorder {
  private ctx?: AudioContext
  private stream?: MediaStream
  private node?: AudioWorkletNode
<<<<<<< HEAD
  /** Holds the capture graph open without playing the mic back through the speakers. */
  private sink?: MediaStreamAudioDestinationNode
=======
  private silent?: GainNode
>>>>>>> origin/main
  private frames: Float32Array[] = []
  private frameSamples = 0
  private totalSamples = 0
  private chunkStartSample = 0
  private currentLevel = 0
<<<<<<< HEAD
  private quietSamples = 0
  private speechPeak = 0
  private dcIn: number | null = null
  private dcOut = 0

  /**
   * Chunks whose loudness is below `minPeak` (0..1) are treated as silence:
   * `onSilent` is called instead of `onChunk`. 0 keeps everything.
   * With `minSec` below `chunkSec`, a chunk is cut at the first pause after `minSec`,
   * so text arrives sooner and words are not split; `chunkSec` is the upper limit.
=======

  /**
   * Chunks whose loudest sample is below `minPeak` (0..1) are treated as silence:
   * `onSilent` is called instead of `onChunk`. 0 keeps everything.
>>>>>>> origin/main
   */
  constructor(
    private chunkSec: number,
    private onChunk: ChunkHandler,
    private minPeak = 0,
    private onSilent: () => void = () => {},
<<<<<<< HEAD
    private minSec = chunkSec,
=======
>>>>>>> origin/main
  ) {}

  /** The input device the browser picked, e.g. "Microphone Array (Realtek)". */
  deviceName() {
    return this.stream?.getAudioTracks()[0]?.label ?? ''
  }

  /** Recent microphone loudness, 0..1, for a live level meter. */
  level() {
    return this.currentLevel
  }

<<<<<<< HEAD
  async start(deviceId = '') {
    // Chrome's processing outputs pure silence for some drivers' offset signal; gain and offset are handled here instead.
    const audio: MediaTrackConstraints = {
      channelCount: 1,
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    }
    if (deviceId) audio.deviceId = { exact: deviceId }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio })
    } catch (e) {
      if (!deviceId || !(e instanceof OverconstrainedError)) throw e
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
    }
=======
  async start() {
    // Soft speech: AGC on, noise suppression / AEC off (AEC often zeros quiet lecture mics).
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true,
      },
    })
>>>>>>> origin/main
    try {
      this.ctx = new AudioContext({ sampleRate: 16000 })
    } catch {
      this.ctx = new AudioContext()
    }
<<<<<<< HEAD
    await this.ctx.resume()
    if (this.ctx.state !== 'running') {
      throw new Error('Chrome blocked microphone audio. Click Start class again.')
    }
=======
    if (this.ctx.state === 'suspended') await this.ctx.resume()

>>>>>>> origin/main
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
    await this.ctx.audioWorklet.addModule(url)
    URL.revokeObjectURL(url)

    const source = this.ctx.createMediaStreamSource(this.stream)
    this.node = new AudioWorkletNode(this.ctx, 'capture')
<<<<<<< HEAD
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => this.push(new Float32Array(e.data))
    source.connect(this.node)
    // Playing the mic into the speakers makes the recording empty on this driver. Keep the graph alive without playback.
    this.sink = this.ctx.createMediaStreamDestination()
    this.node.connect(this.sink)
=======
    this.node.port.onmessage = (e: MessageEvent<Float32Array>) => this.push(e.data)

    // Worklet only runs when connected into the graph. Mute the output so speakers
    // stay quiet (avoids feedback) without dropping the capture path.
    this.silent = this.ctx.createGain()
    this.silent.gain.value = 0
    source.connect(this.node)
    this.node.connect(this.silent)
    this.silent.connect(this.ctx.destination)
>>>>>>> origin/main
  }

  elapsedSec() {
    return this.ctx ? this.totalSamples / this.ctx.sampleRate : 0
  }

  /** Seconds recorded since the last chunk was sent. */
  chunkElapsedSec() {
    return this.ctx ? this.frameSamples / this.ctx.sampleRate : 0
  }

  async stop() {
    if (!this.ctx) return
    const rate = this.ctx.sampleRate
    if (this.frameSamples > rate * 0.5) this.flush()
    try {
      this.node?.disconnect()
      this.silent?.disconnect()
    } catch {
      /* already disconnected */
    }
    this.stream?.getTracks().forEach((t) => t.stop())
    await this.ctx.close()
    this.ctx = undefined
    this.node = undefined
    this.silent = undefined
    this.stream = undefined
  }

  private removeOffset(frame: Float32Array) {
    this.dcIn ??= frame[0]
    for (let i = 0; i < frame.length; i++) {
      const x = frame[i]
      this.dcOut = x - this.dcIn + DC_POLE * this.dcOut
      this.dcIn = x
      frame[i] = this.dcOut
    }
    if (this.ctx && this.totalSamples < WARMUP_SEC * this.ctx.sampleRate) frame.fill(0)
  }

  private push(frame: Float32Array) {
<<<<<<< HEAD
    this.removeOffset(frame)
=======
>>>>>>> origin/main
    let p = 0
    for (let i = 0; i < frame.length; i++) p = Math.max(p, Math.abs(frame[i]))
    this.currentLevel = Math.max(p, this.currentLevel * 0.85)
    this.frames.push(frame)
    this.frameSamples += frame.length
    this.totalSamples += frame.length
    if (!this.ctx) return
    const rate = this.ctx.sampleRate

    // A pause is a stretch well below recent speech loudness (room noise varies too much for a fixed level).
    this.speechPeak = Math.max(p, this.speechPeak * 0.9995)
    const quiet = p < Math.max(this.minPeak, this.speechPeak * PAUSE_RATIO)
    this.quietSamples = quiet ? this.quietSamples + frame.length : 0

    const atPause = this.frameSamples >= this.minSec * rate && this.quietSamples >= PAUSE_SEC * rate
    if (atPause || this.frameSamples >= this.chunkSec * rate) this.flush()
  }

  private flush() {
    const rate = this.ctx!.sampleRate
    const samples = new Float32Array(this.frameSamples)
    let offset = 0
    for (const f of this.frames) {
      samples.set(f, offset)
      offset += f.length
    }
    const start = this.chunkStartSample / rate
    this.chunkStartSample += this.frameSamples
    this.frames = []
    this.frameSamples = 0
<<<<<<< HEAD
    // One full-scale click must not hide quiet speech, or count as speech by itself.
    limitSpikes(samples)
    const p = peak(samples)
    if (this.minPeak > 0 && rms(samples) < this.minPeak * 0.25) {
=======
    const p = peak(samples)
    if (this.minPeak > 0 && p < this.minPeak) {
>>>>>>> origin/main
      this.onSilent()
      return
    }
    normalize(samples, p)
    this.onChunk(encodeWav(samples, rate), start, this.chunkStartSample / rate)
  }
}

<<<<<<< HEAD
function rms(samples: Float32Array): number {
  let s = 0
  for (let i = 0; i < samples.length; i++) s += samples[i] * samples[i]
  return Math.sqrt(s / samples.length)
}

/** Caps rare spikes (driver settling, a bump on the laptop) so the rest of the chunk can be gained up. */
function limitSpikes(samples: Float32Array) {
  const limit = Math.max(0.05, rms(samples) * 8)
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i]
    if (x > limit) samples[i] = limit
    else if (x < -limit) samples[i] = -limit
  }
}

=======
>>>>>>> origin/main
function peak(samples: Float32Array): number {
  let p = 0
  for (let i = 0; i < samples.length; i++) p = Math.max(p, Math.abs(samples[i]))
  return p
}

<<<<<<< HEAD
/** Boosts quiet recordings (far-away lecturer, laptop mic) so speech models hear them, up to 8x. */
function normalize(samples: Float32Array, p: number) {
  if (p <= 0) return
  const gain = Math.min(8, 0.9 / p)
=======
/** Boosts quiet / low-level recordings so speech models hear them (up to 32x). */
function normalize(samples: Float32Array, p: number) {
  if (p <= 0) return
  const gain = Math.min(32, 0.95 / p)
>>>>>>> origin/main
  if (gain <= 1) return
  for (let i = 0; i < samples.length; i++) samples[i] *= gain
}

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const v = new DataView(buffer)
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + samples.length * 2, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, samples.length * 2, true)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

/** Records one answer: stops after `maxSec`, or earlier when `stopSignal` resolves. */
export async function recordOnce(maxSec: number, stopSignal: Promise<void>): Promise<Blob | null> {
  let result: Blob | null = null
  const rec = new ChunkRecorder(maxSec + 5, (wav) => {
    result = wav
  })
  await rec.start()
  await Promise.race([new Promise((r) => setTimeout(r, maxSec * 1000)), stopSignal])
  await rec.stop()
  return result
}
