import hmac
import io
import json
import logging
import math
import struct
import time
import wave
from contextlib import asynccontextmanager
<<<<<<< HEAD
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel

from . import ai, config, db, offline

log = logging.getLogger(__name__)
=======
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import ai, config, db, study
>>>>>>> origin/main


@asynccontextmanager
async def lifespan(_: FastAPI):
    config.DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db.init()
    if not config.DEMO_MODE:
        offline.preload()
    yield


app = FastAPI(title="Biʼire API", lifespan=lifespan)
<<<<<<< HEAD

# Built by `npm run build` in frontend/. Absent during `npm run dev`, where Vite serves the UI.
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
OPEN_API = {"/api/health", "/api/login"}


@app.middleware("http")
async def require_password(request: Request, call_next):
    if (
        config.APP_PASSWORD
        and request.url.path.startswith("/api")
        and request.url.path not in OPEN_API
        and not hmac.compare_digest(request.headers.get("x-app-password", ""), config.APP_PASSWORD)
    ):
        return JSONResponse({"detail": "Sign in required"}, status_code=401)
    return await call_next(request)
=======
>>>>>>> origin/main


class SessionIn(BaseModel):
    course_name: str = ""


# Holds sessions whose course was left blank until the AI names the subject at the end.
AUTO_NOTEBOOK = ""


def _notebook_id(conn, course: str) -> int:
    conn.execute("INSERT OR IGNORE INTO notebooks (course_name, created_at) VALUES (?, ?)", (course, time.time()))
    return conn.execute("SELECT id FROM notebooks WHERE course_name = ?", (course,)).fetchone()["id"]


class BookmarkIn(BaseModel):
    at_sec: float
    trigger_type: str = "tap"


class EndIn(BaseModel):
    out_lang: str = "en"
    # lecture = classroom recording; dictation = student spoke a personal notebook entry.
    mode: str = "lecture"


def _segment(row) -> dict:
    return {
        "id": row["id"],
        "seq": row["seq"],
        "start_sec": row["start_sec"],
        "end_sec": row["end_sec"],
        "langs": json.loads(row["langs"]),
        "text": row["text"],
        "engine": row["engine"],
    }


def _wav_rms(data: bytes) -> float:
    """Loudness of a 16-bit PCM WAV, 0..1. 0 when the file is not that format."""
    try:
        with wave.open(io.BytesIO(data)) as w:
            raw = w.readframes(w.getnframes())
            width = w.getsampwidth()
    except wave.Error:
        return 0.0
    if width != 2 or len(raw) < 2:
        return 0.0
    n = len(raw) // 2
    acc = 0.0
    for (sample,) in struct.iter_unpack("<h", raw[: n * 2]):
        acc += sample * sample
    return math.sqrt(acc / n) / 32768.0


def _save_audio(session_id: int, seq: int, data: bytes) -> Path:
    folder = config.AUDIO_DIR / str(session_id)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{seq}-{time.time_ns()}.audio"
    path.write_bytes(data)
    return path


async def _retry_pending(session_id: int) -> int:
    """Sends saved audio to Gemini again. Returns how many chunks are still waiting."""
    with db.db() as conn:
        pending = conn.execute(
            "SELECT * FROM pending_chunks WHERE session_id = ? ORDER BY start_sec", (session_id,)
        ).fetchall()
    for i, p in enumerate(pending):
        path = Path(p["audio_path"])
        if not path.exists():
            with db.db() as conn:
                conn.execute("DELETE FROM pending_chunks WHERE id = ?", (p["id"],))
            continue
        with db.db() as conn:
            prev = conn.execute(
                "SELECT text FROM segments WHERE session_id = ? AND start_sec < ? AND engine = 'gemini' "
                "ORDER BY start_sec DESC LIMIT 1",
                (session_id, p["start_sec"]),
            ).fetchone()
        try:
            result = await ai.transcribe(path.read_bytes(), p["mime"], prev["text"] if prev else "", p["seq"])
        except ai.AIError as e:
            log.warning("Session %s: %d chunks still waiting for Gemini: %s", session_id, len(pending) - i, e)
            return len(pending) - i
        text = result.get("text", "").strip()
        langs = json.dumps(result.get("languages", []))
        with db.db() as conn:
            if p["segment_id"] and text:
                conn.execute(
                    "UPDATE segments SET text = ?, langs = ?, engine = 'gemini' WHERE id = ?", (text, langs, p["segment_id"])
                )
            elif p["segment_id"]:
                conn.execute("DELETE FROM segments WHERE id = ?", (p["segment_id"],))
            elif text:
                conn.execute(
                    "INSERT INTO segments (session_id, seq, start_sec, end_sec, langs, text) VALUES (?, ?, ?, ?, ?, ?)",
                    (session_id, p["seq"], p["start_sec"], p["end_sec"], langs, text),
                )
            conn.execute("DELETE FROM pending_chunks WHERE id = ?", (p["id"],))
        path.unlink(missing_ok=True)
    return 0


def _get_session(conn, session_id: int):
    row = conn.execute("SELECT * FROM sessions WHERE id = ?", (session_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Session not found")
    return row


def _note_payload(conn, note_id: int) -> dict:
    row = conn.execute(
        """SELECT n.*, nb.course_name FROM notes n
           JOIN sessions s ON s.id = n.session_id
           JOIN notebooks nb ON nb.id = s.notebook_id
           WHERE n.id = ?""",
        (note_id,),
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Note not found")
    segments = conn.execute(
        "SELECT * FROM segments WHERE session_id = ? ORDER BY start_sec", (row["session_id"],)
    ).fetchall()
    bookmarks = conn.execute(
        "SELECT at_sec, trigger_type FROM bookmarks WHERE session_id = ? ORDER BY at_sec", (row["session_id"],)
    ).fetchall()
    return {
        "id": row["id"],
        "session_id": row["session_id"],
        "course_name": row["course_name"],
        "out_lang": row["out_lang"],
        "title": row["title"],
        "summary": row["summary"],
        "definitions": json.loads(row["definitions"]),
        "takeaways": json.loads(row["takeaways"]),
        "exam_hints": json.loads(row["exam_hints"]),
        "created_at": row["created_at"],
        "segments": [_segment(s) for s in segments],
        "bookmarks": [dict(b) for b in bookmarks],
    }


@app.get("/api/health")
def health():
    return {
        "ok": True,
        "demo_mode": config.DEMO_MODE,
<<<<<<< HEAD
        "model": config.GEMINI_MODEL,
        "offline_asr": offline.status(),
        "auth_required": bool(config.APP_PASSWORD),
    }


class LoginIn(BaseModel):
    password: str = ""


@app.post("/api/login")
def login(body: LoginIn):
    if config.APP_PASSWORD and not hmac.compare_digest(body.password, config.APP_PASSWORD):
        raise HTTPException(401, "Wrong password")
    return {"ok": True}
=======
        "model": "addis-scribe",
        "build": config.BUILD_ID,
    }
>>>>>>> origin/main


@app.post("/api/sessions")
def create_session(body: SessionIn):
    course = body.course_name.strip() or AUTO_NOTEBOOK
    with db.db() as conn:
        notebook_id = _notebook_id(conn, course)
        cur = conn.execute("INSERT INTO sessions (notebook_id, started_at) VALUES (?, ?)", (notebook_id, time.time()))
        return {"session_id": cur.lastrowid}


@app.get("/api/sessions/unfinished")
def unfinished_sessions():
    """Lectures with captured speech but no notes, e.g. the tab closed or notes failed while offline."""
    with db.db() as conn:
        rows = conn.execute(
            """SELECT s.id AS session_id, nb.course_name, s.started_at,
                      (SELECT COUNT(*) FROM segments g WHERE g.session_id = s.id)
                    + (SELECT COUNT(*) FROM pending_chunks p WHERE p.session_id = s.id AND p.segment_id IS NULL) AS parts
               FROM sessions s JOIN notebooks nb ON nb.id = s.notebook_id
               WHERE s.status != 'done' AND s.started_at > ?
                 AND NOT EXISTS (SELECT 1 FROM notes n WHERE n.session_id = s.id)
               ORDER BY s.started_at DESC""",
            (time.time() - 14 * 86400,),
        ).fetchall()
        return [dict(r) for r in rows if r["parts"] > 0]


def _delete_session(conn, session_id: int) -> None:
    for p in conn.execute("SELECT audio_path FROM pending_chunks WHERE session_id = ?", (session_id,)).fetchall():
        Path(p["audio_path"]).unlink(missing_ok=True)
    note = conn.execute("SELECT id FROM notes WHERE session_id = ?", (session_id,)).fetchone()
    if note:
        conn.execute("DELETE FROM quiz_attempts WHERE note_id = ?", (note["id"],))
        conn.execute("DELETE FROM notes WHERE id = ?", (note["id"],))
    for table in ("pending_chunks", "received_chunks", "bookmarks", "segments"):
        conn.execute(f"DELETE FROM {table} WHERE session_id = ?", (session_id,))
    conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))


@app.delete("/api/sessions/{session_id}")
def discard_session(session_id: int):
    """Throws away an unfinished lecture. Lectures that have notes are deleted through their note."""
    with db.db() as conn:
        _get_session(conn, session_id)
        if conn.execute("SELECT 1 FROM notes WHERE session_id = ?", (session_id,)).fetchone():
            raise HTTPException(409, "This lecture has notes; delete the note instead")
        _delete_session(conn, session_id)
    return {"ok": True}


def _received_chunk(conn, session_id: int, seq: int) -> dict | None:
    """The stored result for a part already handled, so a retried upload gets the same answer."""
    if not conn.execute(
        "SELECT 1 FROM received_chunks WHERE session_id = ? AND seq = ?", (session_id, seq)
    ).fetchone():
        return None
    row = conn.execute("SELECT * FROM segments WHERE session_id = ? AND seq = ?", (session_id, seq)).fetchone()
    pending = conn.execute(
        "SELECT 1 FROM pending_chunks WHERE session_id = ? AND seq = ?", (session_id, seq)
    ).fetchone()
    return {"segment": _segment(row) if row else None, "saved_for_retry": pending is not None, "warning": ""}


@app.post("/api/sessions/{session_id}/chunks")
async def add_chunk(
    session_id: int,
    audio: UploadFile = File(...),
    seq: int = Form(...),
    start_sec: float = Form(...),
    end_sec: float = Form(...),
):
    # Accepted in any status: a part saved in the browser can arrive after the notes were built,
    # and refusing it would make the browser throw the audio away.
    with db.db() as conn:
        _get_session(conn, session_id)
        done = _received_chunk(conn, session_id, seq)
        if done:
            return done
        prev = conn.execute(
            "SELECT text FROM segments WHERE session_id = ? AND start_sec < ? ORDER BY start_sec DESC LIMIT 1",
            (session_id, start_sec),
        ).fetchone()

    data = await audio.read()
    mime = audio.content_type or "audio/wav"
    path: Path | None = None
    try:
        result = await ai.transcribe(data, mime, prev["text"] if prev else "", seq)
        engine = "gemini"
        error = ""
        # Gemini sometimes answers with empty text for a chunk that does contain speech.
        # Keep an English offline transcript in that case; there is nothing to retry on Gemini.
        loudness = _wav_rms(data)
        if not result.get("text", "").strip() and loudness >= 0.01:
            heard = (await offline.transcribe(data)).strip()
            log.info("Session %s chunk %s: Gemini returned no words (rms %.3f)", session_id, seq, loudness)
            if heard:
                result = {"text": heard, "languages": ["en"]}
                engine = "offline"
    except ai.AIError as e:
        # Keep the audio for a Gemini retry, and show English-only offline text meanwhile.
        error = str(e)
        path = _save_audio(session_id, seq, data)
        text = await offline.transcribe(data)
        result = {"text": text, "languages": ["en"] if text else []}
        engine = "offline"

    text = result.get("text", "").strip()
    with db.db() as conn:
        claimed = conn.execute(
            "INSERT OR IGNORE INTO received_chunks (session_id, seq) VALUES (?, ?)", (session_id, seq)
        ).rowcount
        if not claimed:
            # The same part was uploaded twice at once and the other request already saved it.
            if path is not None:
                path.unlink(missing_ok=True)
            return _received_chunk(conn, session_id, seq)
        row = None
        if text:
            cur = conn.execute(
                "INSERT INTO segments (session_id, seq, start_sec, end_sec, langs, text, engine) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (session_id, seq, start_sec, end_sec, json.dumps(result.get("languages", [])), text, engine),
            )
            row = conn.execute("SELECT * FROM segments WHERE id = ?", (cur.lastrowid,)).fetchone()
        if path is not None:
            conn.execute(
                "INSERT INTO pending_chunks (session_id, segment_id, seq, start_sec, end_sec, mime, audio_path) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (session_id, row["id"] if row else None, seq, start_sec, end_sec, mime, str(path)),
            )
        return {"segment": _segment(row) if row else None, "saved_for_retry": path is not None, "warning": error}


@app.post("/api/sessions/{session_id}/bookmarks")
def add_bookmark(session_id: int, body: BookmarkIn):
    with db.db() as conn:
        _get_session(conn, session_id)
        cur = conn.execute(
            "INSERT INTO bookmarks (session_id, at_sec, trigger_type) VALUES (?, ?, ?)",
            (session_id, body.at_sec, body.trigger_type),
        )
        return {"id": cur.lastrowid, "at_sec": body.at_sec}


@app.post("/api/sessions/{session_id}/end")
async def end_session(session_id: int, body: EndIn):
    out_lang = body.out_lang if body.out_lang in config.LANGS else "en"
    with db.db() as conn:
        session = _get_session(conn, session_id)
        existing = conn.execute("SELECT id FROM notes WHERE session_id = ?", (session_id,)).fetchone()
        if existing:
            return _note_payload(conn, existing["id"])

    waiting = await _retry_pending(session_id)
    if waiting:
        with db.db() as conn:
            conn.execute("UPDATE sessions SET status = 'failed', ended_at = ? WHERE id = ?", (time.time(), session_id))
        raise HTTPException(
            503,
            f"Gemini still can't be reached. {waiting} part(s) of this lecture are saved and will be "
            "transcribed in all languages when you try again online.",
        )

    with db.db() as conn:
        course = conn.execute("SELECT course_name FROM notebooks WHERE id = ?", (session["notebook_id"],)).fetchone()
        known_subjects = [
            r["course_name"]
            for r in conn.execute(
                """SELECT DISTINCT nb.course_name FROM notebooks nb JOIN sessions s ON s.notebook_id = nb.id
                   WHERE s.status = 'done' AND nb.course_name != ''"""
            )
        ]
        segments = [
            _segment(r)
            for r in conn.execute("SELECT * FROM segments WHERE session_id = ? ORDER BY start_sec", (session_id,))
        ]
        bookmarks = [r["at_sec"] for r in conn.execute("SELECT at_sec FROM bookmarks WHERE session_id = ?", (session_id,))]
        conn.execute("UPDATE sessions SET status = 'processing', ended_at = ? WHERE id = ?", (time.time(), session_id))

    if not segments:
        with db.db() as conn:
            conn.execute("UPDATE sessions SET status = 'failed' WHERE id = ?", (session_id,))
        raise HTTPException(422, "No speech was captured in this session")

    # A bookmark marks what was just said, so attach it to the latest segment that started before it.
    bookmarked_ids = set()
    for at in bookmarks:
        before = [s for s in segments if s["start_sec"] <= at]
        if before:
            bookmarked_ids.add(before[-1]["id"])

    try:
        mode = body.mode if body.mode in {"lecture", "dictation"} else "lecture"
        notes = await ai.make_notes(
            segments, bookmarked_ids, out_lang, course["course_name"], known_subjects, mode=mode
        )
    except ai.AIError as e:
        with db.db() as conn:
            conn.execute("UPDATE sessions SET status = 'failed' WHERE id = ?", (session_id,))
        raise HTTPException(502, str(e)) from e

    with db.db() as conn:
        if course["course_name"] == AUTO_NOTEBOOK:
            subject = " ".join(str(notes.get("subject", "")).split())[:60] or (
                "My notes" if mode == "dictation" else "General"
            )
            match = conn.execute(
                "SELECT course_name FROM notebooks WHERE lower(course_name) = lower(?) AND course_name != ''", (subject,)
            ).fetchone()
            nb = _notebook_id(conn, match["course_name"] if match else subject)
            conn.execute("UPDATE sessions SET notebook_id = ? WHERE id = ?", (nb, session_id))
        cur = conn.execute(
            """INSERT INTO notes (session_id, out_lang, title, summary, definitions, takeaways, exam_hints, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                session_id,
                out_lang,
                notes["title"],
                notes["summary"],
                json.dumps(notes["definitions"], ensure_ascii=False),
                json.dumps(notes["takeaways"], ensure_ascii=False),
                json.dumps(notes["exam_hints"], ensure_ascii=False),
                time.time(),
            ),
        )
        conn.execute("UPDATE sessions SET status = 'done' WHERE id = ?", (session_id,))
        return _note_payload(conn, cur.lastrowid)


@app.get("/api/notebooks")
def list_notebooks():
    with db.db() as conn:
        rows = conn.execute(
            """SELECT nb.id, nb.course_name, COUNT(n.id) AS note_count, MAX(n.created_at) AS last_at
               FROM notebooks nb
               JOIN sessions s ON s.notebook_id = nb.id
               JOIN notes n ON n.session_id = s.id
               GROUP BY nb.id ORDER BY last_at DESC"""
        ).fetchall()
        return [dict(r) for r in rows]


def _like(text: str) -> str:
    return "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"


@app.get("/api/notes")
def list_notes(notebook_id: int | None = None, q: str = ""):
    """Every note, newest first. `q` searches titles, note content and the transcript."""
    where, args = [], []
    if notebook_id is not None:
        where.append("nb.id = ?")
        args.append(notebook_id)
    if q.strip():
        like = _like(q.strip())
        where.append(
            """(n.title LIKE ? ESCAPE '\\' OR n.summary LIKE ? ESCAPE '\\' OR n.definitions LIKE ? ESCAPE '\\'
                OR n.takeaways LIKE ? ESCAPE '\\' OR n.exam_hints LIKE ? ESCAPE '\\'
                OR EXISTS (SELECT 1 FROM segments g WHERE g.session_id = s.id AND g.text LIKE ? ESCAPE '\\'))"""
        )
        args += [like] * 6
    with db.db() as conn:
        rows = conn.execute(
            f"""SELECT n.id, n.title, n.created_at, nb.id AS notebook_id, nb.course_name FROM notes n
                JOIN sessions s ON s.id = n.session_id
                JOIN notebooks nb ON nb.id = s.notebook_id
                {"WHERE " + " AND ".join(where) if where else ""}
                ORDER BY n.created_at DESC""",
            args,
        ).fetchall()
        return [dict(r) for r in rows]


@app.get("/api/notes/{note_id}")
def get_note(note_id: int):
    with db.db() as conn:
        return _note_payload(conn, note_id)


class NoteUpdate(BaseModel):
    title: str


@app.patch("/api/notes/{note_id}")
def rename_note(note_id: int, body: NoteUpdate):
    title = body.title.strip()
    if not title:
        raise HTTPException(422, "The title cannot be empty")
    with db.db() as conn:
        _note_payload(conn, note_id)
        conn.execute("UPDATE notes SET title = ? WHERE id = ?", (title[:200], note_id))
        return _note_payload(conn, note_id)


@app.delete("/api/notes/{note_id}")
def delete_note(note_id: int):
    """Deletes the note together with its lecture: transcript, bookmarks and quiz history."""
    with db.db() as conn:
        note = _note_payload(conn, note_id)
        _delete_session(conn, note["session_id"])
    return {"ok": True}


@app.post("/api/notes/{note_id}/quiz")
async def create_quiz(note_id: int):
    with db.db() as conn:
        note = _note_payload(conn, note_id)
    study = {k: note[k] for k in ("title", "summary", "definitions", "takeaways", "exam_hints")}
    try:
        questions = await ai.make_quiz(study, note["out_lang"])
    except ai.AIError as e:
        raise HTTPException(502, str(e)) from e

    now = time.time()
    out = []
    with db.db() as conn:
        for q in questions:
            cur = conn.execute(
                "INSERT INTO quiz_attempts (note_id, question, expected, created_at) VALUES (?, ?, ?, ?)",
                (note_id, q["question"], q["expected_answer"], now),
            )
            out.append({"id": cur.lastrowid, "question": q["question"]})
    return {"out_lang": note["out_lang"], "questions": out}


@app.post("/api/quiz-attempts/{attempt_id}/answer")
async def answer_quiz(attempt_id: int, audio: UploadFile = File(...)):
    with db.db() as conn:
        row = conn.execute(
            "SELECT qa.*, n.out_lang FROM quiz_attempts qa JOIN notes n ON n.id = qa.note_id WHERE qa.id = ?",
            (attempt_id,),
        ).fetchone()
    if row is None:
        raise HTTPException(404, "Quiz question not found")

    data = await audio.read()
    try:
        result = await ai.grade_spoken_answer(
            data, audio.content_type or "audio/wav", row["question"], row["expected"], row["out_lang"]
        )
    except ai.AIError as e:
        raise HTTPException(502, str(e)) from e

    with db.db() as conn:
        conn.execute(
            "UPDATE quiz_attempts SET spoken_answer = ?, correct = ?, feedback = ? WHERE id = ?",
            (result["heard"], int(result["correct"]), result["feedback"], attempt_id),
        )
    return {**result, "expected": row["expected"]}


<<<<<<< HEAD
def _frontend_file(full_path: str) -> FileResponse:
    root = FRONTEND_DIST.resolve()
    index = root / "index.html"
    if not index.is_file():
        raise HTTPException(404, "The frontend is not built. In frontend/, run npm run build.")
    candidate = (root / full_path).resolve() if full_path else index
    if candidate.is_file() and candidate.is_relative_to(root):
        return FileResponse(candidate)
    return FileResponse(index)


@app.get("/", include_in_schema=False)
def frontend_root():
    return _frontend_file("")


@app.get("/{full_path:path}", include_in_schema=False)
def frontend(full_path: str):
    return _frontend_file(full_path)
=======
# ---------- Study tools: materials, flashcards, study plan, chat tutor ----------

EXT_MIME = {".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
            ".webp": "image/webp", ".txt": "text/plain", ".md": "text/markdown"}


class PlanIn(BaseModel):
    days: int = 7
    minutes: int = 30
    refresh: bool = False


def _materials(conn, note_id: int, with_data: bool = False) -> list[dict]:
    cols = "id, filename, mime, size, analysis, created_at" + (", data" if with_data else "")
    out = []
    for r in conn.execute(f"SELECT {cols} FROM materials WHERE note_id = ? ORDER BY id", (note_id,)):
        m = dict(r)
        m["analysis"] = json.loads(m["analysis"]) if m["analysis"] else None
        out.append(m)
    return out


def _cached(conn, note_id: int, kind: str):
    row = conn.execute("SELECT data FROM study_items WHERE note_id = ? AND kind = ?", (note_id, kind)).fetchone()
    return json.loads(row["data"]) if row else None


def _cache(conn, note_id: int, kind: str, data) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO study_items (note_id, kind, data, created_at) VALUES (?, ?, ?, ?)",
        (note_id, kind, json.dumps(data, ensure_ascii=False), time.time()),
    )


@app.get("/api/notes/{note_id}/materials")
def list_materials(note_id: int):
    with db.db() as conn:
        _note_payload(conn, note_id)
        return _materials(conn, note_id)


@app.post("/api/notes/{note_id}/materials")
async def upload_material(note_id: int, file: UploadFile = File(...)):
    name = (file.filename or "material").strip()
    ext = ("." + name.rsplit(".", 1)[-1].lower()) if "." in name else ""
    mime = (file.content_type or "").split(";")[0].strip()
    if mime not in study.SUPPORTED_MIME:
        mime = EXT_MIME.get(ext, mime)
    if mime not in study.SUPPORTED_MIME:
        raise HTTPException(415, "Use a PDF, an image (PNG/JPG) or a text file. Save Word or PowerPoint files as PDF first.")
    data = await file.read()
    if not data:
        raise HTTPException(400, "The file is empty")
    if len(data) > study.MAX_MATERIAL_BYTES:
        raise HTTPException(413, "The file is larger than 8 MB")

    with db.db() as conn:
        note = _note_payload(conn, note_id)
        cur = conn.execute(
            "INSERT INTO materials (note_id, filename, mime, size, data, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            (note_id, name, mime, len(data), data, time.time()),
        )
        material_id = cur.lastrowid
        # New material changes what the flashcards and plan should cover.
        conn.execute("DELETE FROM study_items WHERE note_id = ?", (note_id,))

    material = {"id": material_id, "filename": name, "mime": mime, "size": len(data), "data": data}
    warning = None
    try:
        analysis = await study.link_material(note, material)
        with db.db() as conn:
            conn.execute("UPDATE materials SET analysis = ? WHERE id = ?", (json.dumps(analysis, ensure_ascii=False), material_id))
    except ai.AIError as e:
        warning = f"Saved, but it could not be linked to the lecture yet: {e}"
    with db.db() as conn:
        saved = next(m for m in _materials(conn, note_id) if m["id"] == material_id)
    return {**saved, "warning": warning}


@app.delete("/api/materials/{material_id}")
def delete_material(material_id: int):
    with db.db() as conn:
        row = conn.execute("SELECT note_id FROM materials WHERE id = ?", (material_id,)).fetchone()
        if row is None:
            raise HTTPException(404, "Material not found")
        conn.execute("DELETE FROM materials WHERE id = ?", (material_id,))
        conn.execute("DELETE FROM study_items WHERE note_id = ?", (row["note_id"],))
    return {"ok": True}


@app.post("/api/notes/{note_id}/flashcards")
async def flashcards(note_id: int, refresh: bool = False):
    with db.db() as conn:
        note = _note_payload(conn, note_id)
        cached = None if refresh else _cached(conn, note_id, "flashcards")
        materials = _materials(conn, note_id, with_data=True)
    if cached is not None:
        return {"cards": cached}
    try:
        cards = await study.make_flashcards(note, materials)
    except ai.AIError as e:
        raise HTTPException(502, str(e)) from e
    with db.db() as conn:
        _cache(conn, note_id, "flashcards", cards)
    return {"cards": cards}


@app.get("/api/notes/{note_id}/plan")
def get_plan(note_id: int):
    with db.db() as conn:
        _note_payload(conn, note_id)
        return {"plan": _cached(conn, note_id, "plan")}


@app.post("/api/notes/{note_id}/plan")
async def make_plan(note_id: int, body: PlanIn):
    days = max(1, min(body.days, 30))
    minutes = max(10, min(body.minutes, 240))
    with db.db() as conn:
        note = _note_payload(conn, note_id)
        cached = _cached(conn, note_id, "plan")
        materials = _materials(conn, note_id, with_data=True)
    if cached and not body.refresh and cached.get("params") == [days, minutes]:
        return {"plan": cached}
    try:
        plan = await study.make_study_plan(note, materials, days, minutes)
    except ai.AIError as e:
        raise HTTPException(502, str(e)) from e
    plan["params"] = [days, minutes]
    with db.db() as conn:
        _cache(conn, note_id, "plan", plan)
    return {"plan": plan}


def _chat_row(r) -> dict:
    return {"id": r["id"], "role": r["role"], "text": r["text"], "sources": json.loads(r["sources"]), "created_at": r["created_at"]}


@app.get("/api/notes/{note_id}/chat")
def chat_history(note_id: int):
    with db.db() as conn:
        _note_payload(conn, note_id)
        rows = conn.execute("SELECT * FROM chat_messages WHERE note_id = ? ORDER BY id", (note_id,)).fetchall()
        return [_chat_row(r) for r in rows]


@app.post("/api/notes/{note_id}/chat")
async def chat(note_id: int, text: str = Form(""), audio: UploadFile | None = File(None)):
    question = text.strip()
    audio_bytes = await audio.read() if audio else None
    if not question and not audio_bytes:
        raise HTTPException(400, "Ask a question by voice or text")
    with db.db() as conn:
        note = _note_payload(conn, note_id)
        materials = _materials(conn, note_id, with_data=True)
        history = [dict(r) for r in conn.execute("SELECT role, text FROM chat_messages WHERE note_id = ? ORDER BY id", (note_id,))]
    try:
        result = await study.chat(note, materials, history, question, audio_bytes, (audio.content_type if audio else None) or "audio/wav")
    except ai.AIError as e:
        raise HTTPException(502, str(e)) from e

    heard = (result.get("heard") or question).strip() or "(question)"
    sources = {"source_ids": result.get("source_ids", []), "materials": result.get("materials", [])}
    now = time.time()
    with db.db() as conn:
        q = conn.execute(
            "INSERT INTO chat_messages (note_id, role, text, created_at) VALUES (?, 'user', ?, ?)", (note_id, heard, now)
        )
        a = conn.execute(
            "INSERT INTO chat_messages (note_id, role, text, sources, created_at) VALUES (?, 'assistant', ?, ?, ?)",
            (note_id, result["answer"], json.dumps(sources, ensure_ascii=False), now),
        )
        rows = conn.execute("SELECT * FROM chat_messages WHERE id IN (?, ?) ORDER BY id", (q.lastrowid, a.lastrowid)).fetchall()
        return [_chat_row(r) for r in rows]


# ---------- Production: serve the built Vite app from the same origin as /api ----------

_STATIC = config.FRONTEND_DIST
if _STATIC.is_dir() and (_STATIC / "index.html").is_file():
    _assets = _STATIC / "assets"
    if _assets.is_dir():
        app.mount("/assets", StaticFiles(directory=_assets), name="assets")

    @app.get("/")
    def spa_index():
        return FileResponse(_STATIC / "index.html")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(404, "Not found")
        candidate = (_STATIC / full_path).resolve()
        try:
            candidate.relative_to(_STATIC.resolve())
        except ValueError:
            raise HTTPException(404, "Not found") from None
        if candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(_STATIC / "index.html")
>>>>>>> origin/main
