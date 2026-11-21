// Double head-nod trigger. Webcam frames go into MediaPipe running in this tab (WASM model
// served from /mediapipe) and are never uploaded or stored (NFR4).

import type { FaceLandmarker } from '@mediapipe/tasks-vision'

export type NodSensitivity = 'low' | 'normal' | 'high'

// Change in nose-below-eyes distance, in eye-widths. 0.07 is roughly an 8 degree nod.
const THRESHOLD: Record<NodSensitivity, number> = { low: 0.1, normal: 0.07, high: 0.05 }
const MIN_NOD_MS = 80
const MAX_NOD_MS = 900
const DOUBLE_WINDOW_MS = 1500
const COOLDOWN_MS = 1500

/**
 * Turns a per-frame head-pitch signal into "nod" and "double nod" events.
 * A nod is a quick move away from the resting pose and back; holding a new pose
 * (looking down at a desk) just becomes the new resting pose.
 */
export class NodDetector {
  private smooth: number | null = null
  private baseline: number | null = null
  private awaySince: number | null = null
  private lastNod = -Infinity
  private cooldownUntil = -Infinity

  constructor(
    private sensitivity: NodSensitivity = 'normal',
    private onDoubleNod: () => void = () => {},
    private onNod: () => void = () => {},
  ) {}

  setSensitivity(s: NodSensitivity) {
    this.sensitivity = s
  }

  reset() {
    this.smooth = this.baseline = this.awaySince = null
    this.lastNod = -Infinity
  }

  push(pitch: number, t: number) {
    this.smooth = this.smooth === null ? pitch : this.smooth * 0.5 + pitch * 0.5
    if (this.baseline === null) {
      this.baseline = this.smooth
      return
    }
    const limit = THRESHOLD[this.sensitivity]
    const dev = Math.abs(this.smooth - this.baseline)

    if (this.awaySince === null) {
      if (dev > limit) this.awaySince = t
      else this.baseline = this.baseline * 0.95 + this.smooth * 0.05
      return
    }
    if (t - this.awaySince > MAX_NOD_MS) {
      if (dev > limit * 0.4) this.baseline = this.smooth
      this.awaySince = null
      return
    }
    if (dev < limit * 0.4) {
      const length = t - this.awaySince
      this.awaySince = null
      if (length >= MIN_NOD_MS) this.nod(t)
    }
  }

  private nod(t: number) {
    if (t < this.cooldownUntil) return
    this.onNod()
    if (t - this.lastNod <= DOUBLE_WINDOW_MS) {
      this.lastNod = -Infinity
      this.cooldownUntil = t + COOLDOWN_MS
      this.onDoubleNod()
    } else {
      this.lastNod = t
    }
  }
}

interface Point {
  x: number
  y: number
}

/** How far the nose tip sits below the line between the outer eye corners, in eye-widths. Grows when the head tips down. */
export function headPitch(landmarks: Point[], width: number, height: number): number | null {
  const nose = landmarks[1]
  const left = landmarks[33]
  const right = landmarks[263]
  if (!nose || !left || !right) return null
  const eyeWidth = Math.hypot((right.x - left.x) * width, (right.y - left.y) * height)
  if (eyeWidth < 1) return null
  return ((nose.y - (left.y + right.y) / 2) * height) / eyeWidth
}

export async function listCameras() {
  const devices = await navigator.mediaDevices.enumerateDevices()
  return devices.filter((d) => d.kind === 'videoinput' && d.deviceId)
}

export function headNodSupported() {
  return Boolean(navigator.mediaDevices?.getUserMedia) && typeof WebAssembly !== 'undefined'
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null

async function loadLandmarker(): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
  const files = await FilesetResolver.forVisionTasks('/mediapipe')
  const options = (delegate: 'GPU' | 'CPU') => ({
    baseOptions: { modelAssetPath: '/mediapipe/face_landmarker.task', delegate },
    runningMode: 'VIDEO' as const,
    numFaces: 1,
  })
  try {
    return await FaceLandmarker.createFromOptions(files, options('GPU'))
  } catch {
    return FaceLandmarker.createFromOptions(files, options('CPU'))
  }
}

const FRAME_MS = 66

/** Owns the webcam and the detection loop. */
export class HeadNodWatcher {
  private video: HTMLVideoElement | null = null
  private stream: MediaStream | null = null
  private timer = 0
  private stopped = false
  private detector: NodDetector
  private faceSeen = false

  constructor(
    sensitivity: NodSensitivity,
    onDoubleNod: () => void,
    onNod: () => void = () => {},
    private onFace: (seen: boolean) => void = () => {},
    private deviceId = '',
  ) {
    this.detector = new NodDetector(sensitivity, onDoubleNod, onNod)
  }

  /** The camera stream, so a settings screen can show a preview for positioning. */
  get mediaStream() {
    return this.stream
  }

  setSensitivity(s: NodSensitivity) {
    this.detector.setSensitivity(s)
  }

  async start() {
    landmarkerPromise ??= loadLandmarker().catch((e) => {
      landmarkerPromise = null
      throw e
    })
    const [landmarker, stream] = await Promise.all([
      landmarkerPromise,
      navigator.mediaDevices.getUserMedia({
        video: {
          width: 320,
          height: 240,
          ...(this.deviceId ? { deviceId: { exact: this.deviceId } } : { facingMode: 'user' }),
        },
        audio: false,
      }),
    ])
    if (this.stopped) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    this.stream = stream
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.srcObject = stream
    await video.play()
    this.video = video

    let lastTime = -1
    const tick = () => {
      if (this.stopped || !this.video) return
      const now = performance.now()
      if (video.readyState >= 2 && video.currentTime !== lastTime) {
        lastTime = video.currentTime
        const face = landmarker.detectForVideo(video, now).faceLandmarks[0]
        const pitch = face ? headPitch(face, video.videoWidth, video.videoHeight) : null
        if (pitch === null) {
          this.detector.reset()
        } else {
          this.detector.push(pitch, now)
        }
        if ((pitch !== null) !== this.faceSeen) {
          this.faceSeen = pitch !== null
          this.onFace(this.faceSeen)
        }
      }
      this.timer = window.setTimeout(tick, FRAME_MS)
    }
    tick()
  }

  stop() {
    this.stopped = true
    window.clearTimeout(this.timer)
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    if (this.video) this.video.srcObject = null
    this.video = null
  }
}
