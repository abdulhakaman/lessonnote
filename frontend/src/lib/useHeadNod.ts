import { useEffect, useRef, useState } from 'react'
import { HeadNodWatcher, listCameras, type NodSensitivity } from './nod'
import { dispatchCommand } from './voice'

export type NodStatus = 'off' | 'loading' | 'watching' | 'no-face' | 'error'

const CAMERA_ERRORS: Record<string, string> = {
  NotAllowedError: 'Camera permission was refused. Allow it with the camera icon in the address bar.',
  NotFoundError: 'No camera was found on this device.',
  NotReadableError: 'The camera is missing or being used by another app.',
  OverconstrainedError: 'The chosen camera is not connected. Pick another one.',
}

/** Runs the head-nod watcher while `enabled`, sending a `nod` command to the visible screen on each double nod. */
export function useHeadNod(enabled: boolean, sensitivity: NodSensitivity, deviceId: string, onDoubleNod: () => void) {
  const [status, setStatus] = useState<NodStatus>('off')
  const [error, setError] = useState('')
  const [nods, setNods] = useState(0)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])
  const watcher = useRef<HeadNodWatcher | null>(null)
  const onDouble = useRef(onDoubleNod)
  onDouble.current = onDoubleNod

  useEffect(() => {
    if (!enabled) {
      setStatus('off')
      return
    }
    setStatus('loading')
    setError('')
    const w = new HeadNodWatcher(
      sensitivity,
      () => {
        onDouble.current()
        dispatchCommand('nod')
      },
      () => setNods((n) => n + 1),
      (seen) => setStatus(seen ? 'watching' : 'no-face'),
      deviceId,
    )
    watcher.current = w
    w.start()
      .then(() => {
        setStream(w.mediaStream)
        setStatus((s) => (s === 'loading' ? 'no-face' : s))
      })
      .catch((e: Error) => {
        setStatus('error')
        setError(CAMERA_ERRORS[e.name] ?? (e.message || 'The camera could not start.'))
      })
      // Camera names are only readable once permission has been asked for.
      .finally(() => listCameras().then(setCameras).catch(() => {}))
    return () => {
      w.stop()
      watcher.current = null
      setStream(null)
    }
    // Sensitivity is applied live below, so changing it does not restart the camera.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, deviceId])

  useEffect(() => {
    watcher.current?.setSensitivity(sensitivity)
  }, [sensitivity])

  return { status, error, nods, stream, cameras }
}
