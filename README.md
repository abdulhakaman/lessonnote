# Biʼire

Biʼire (called LissanNote in the project documentation) is a hands-free lecture assistant for
students who can't take notes by hand. It records a lecture,
shows a live transcript, and turns it into structured notes (summary, key definitions, takeaways,
exam hints) in English, Amharic or Afaan Oromo. Everything can be done by voice, keyboard, a
double head nod, or large tap targets, and the app reads results aloud.

- **Backend:** FastAPI + SQLite, Gemini for transcription and notes (`backend/`)
- **Frontend:** React 19 + Vite + Tailwind (`frontend/`)

## Run it

You need Python 3.12+ and Node 20+. Voice commands need Chrome or Edge.

**Backend** (first terminal):

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # then put your Gemini key in .env
uvicorn app.main:app --reload --port 8000
```

Without a `GEMINI_API_KEY` the app runs in demo mode with a scripted lecture.

**Frontend** (second terminal):

```powershell
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The dev server forwards `/api` to the backend on port 8000.

On Windows PowerShell, if `npm` is blocked by the execution policy, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, or use `npm.cmd`.

### Optional: offline English transcription

When Gemini can't be reached, the backend can transcribe English locally with faster-whisper.
Those parts are marked "offline" and sent to Gemini again once it's reachable. Set it up while
you still have internet (from `backend/`, with the venv active):

```powershell
pip install -r requirements-offline.txt
pip install --no-deps faster-whisper
python scripts/download_offline_model.py   # about 145 MB, into backend/models
```

`GET /api/health` reports `offline_asr.available: true` once it's ready.

## Using it

| To | Say | Or |
| --- | --- | --- |
| Start a lecture | "start class" | Space, tap, or nod twice |
| Bookmark a moment | "bookmark" | B, or nod twice |
| End the lecture | "end class" | Escape |
| Hear the notes | "read notes" | Space on the notes screen |
| Quiz yourself | "quiz me" | Q |
| Flashcards | "flashcards", then "flip", "got it", "again" | F, then Space and A |
| Browse notes by course | "open notebooks" | Notebooks tab |
| Go home | "go home" | H |

Settings worth knowing:

- **Head-nod trigger:** off by default. Uses the webcam in the browser only; video never leaves the
  device. Pick the right camera if you have several (phone "virtual cameras" show black).
- **Voice commands need "Hey Biʼire":** turn on if the lecturer's words set off commands. Then
  say "Hey Biʼire, bookmark", or "Hey Biʼire", wait for the beep, and give the command.
- **Live transcript speed:** faster text uses more Gemini requests. On the free tier, pick
  "Quota saver" for long lectures.

If the connection drops during a lecture, audio is kept (in the browser and on the server) and
uploaded when it returns. Lectures that never got notes are listed under "Unfinished lectures" on
the home screen.

## Deploy

One process serves the site and the API. Chrome only allows the microphone on `https://` or
`localhost`, so a public address has to be HTTPS. The free Gemini plan is about 20 requests a
day per model, and each few seconds of lecture is one request, so use **Quota saver** or a paid
key for a real lecture.

```powershell
cd frontend
npm run build
cd ..\backend
# In .env, set APP_PASSWORD to something you can share with the student.
uvicorn app.main:app --port 8000
```

Open http://localhost:8000. `lissannote.db` and `audio/` stay in `backend/` (or wherever `DB_PATH`
and `AUDIO_DIR` point). Hosts that wipe the disk on restart will lose lectures.

For a public HTTPS address from this computer, with [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) installed:

```powershell
cloudflared tunnel --url http://127.0.0.1:8000
```

The password screen appears because `APP_PASSWORD` is set. Anyone with the address and the
password can read and delete the notes; there are no separate accounts.

## Tests

```powershell
cd frontend
npm test
```
