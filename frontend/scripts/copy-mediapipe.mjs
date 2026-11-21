// Copies MediaPipe's WebAssembly runtime into public/ so the head-nod detector loads it from
// this app rather than a CDN. Runs after `npm install`; the face model itself is committed.
import { cpSync, existsSync } from 'node:fs'

const from = 'node_modules/@mediapipe/tasks-vision/wasm'
if (existsSync(from)) cpSync(from, 'public/mediapipe', { recursive: true })
else console.warn(`copy-mediapipe: ${from} not found; the head-nod trigger will not work.`)
