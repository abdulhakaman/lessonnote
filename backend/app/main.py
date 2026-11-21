import json
import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from pydantic import BaseModel

from . import ai, config, db, offline

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init()
    if not config.DEMO_MODE:
        offline.preload()
    yield


app = FastAPI(title="Biʼire API", lifespan=lifespan)


class SessionIn(BaseModel):
    course_name: str = "General"


class BookmarkIn(BaseModel):
    at_sec: float
    trigger_type: str = "tap"


class EndIn(BaseModel):
    out_lang: str = "en"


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
    return {"ok": True, "demo_mode": config.DEMO_MODE, "model": config.GEMINI_MODEL, "offline_asr": offline.status()}


@app.post("/api/sessions")
def create_session(body: SessionIn):
    course = body.course_name.strip() or "General"
    now = time.time()
    with db.db() as conn:
        conn.execute("INSERT OR IGNORE INTO notebooks (course_name, created_at) VALUES (?, ?)", (course, now))
        notebook_id = conn.execute("SELECT id FROM notebooks WHERE course_name = ?", (course,)).fetchone()["id"]
        cur = conn.execute("INSERT INTO sessions (notebook_id, started_at) VALUES (?, ?)", (notebook_id, now))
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
    for table in ("pending_chunks", "bookmarks", "segments"):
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


@app.post("/api/sessions/{session_id}/chunks")
async def add_chunk(
    session_id: int,
    audio: UploadFile = File(...),
    seq: int = Form(...),
    start_sec: float = Form(...),
    end_sec: float = Form(...),
):
    with db.db() as conn:
        # "failed" too: chunks saved in the browser may arrive after a notes attempt failed offline.
        if _get_session(conn, session_id)["status"] not in ("recording", "failed"):
            raise HTTPException(409, "Session is no longer recording")
        prev = conn.execute(
            "SELECT text FROM segments WHERE session_id = ? AND start_sec < ? ORDER BY start_sec DESC LIMIT 1",
            (session_id, start_sec),
        ).fetchone()

    data = await audio.read()
    mime = audio.content_type or "audio/wav"
    try:
        result = await ai.transcribe(data, mime, prev["text"] if prev else "", seq)
        engine = "gemini"
        error = ""
    except ai.AIError as e:
        # Keep the audio for a Gemini retry, and show English-only offline text meanwhile.
        error = str(e)
        path = _save_audio(session_id, seq, data)
        text = await offline.transcribe(data)
        result = {"text": text, "languages": ["en"] if text else []}
        engine = "offline"

    text = result.get("text", "").strip()
    with db.db() as conn:
        row = None
        if text:
            cur = conn.execute(
                "INSERT INTO segments (session_id, seq, start_sec, end_sec, langs, text, engine) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (session_id, seq, start_sec, end_sec, json.dumps(result.get("languages", [])), text, engine),
            )
            row = conn.execute("SELECT * FROM segments WHERE id = ?", (cur.lastrowid,)).fetchone()
        if engine == "offline":
            conn.execute(
                "INSERT INTO pending_chunks (session_id, segment_id, seq, start_sec, end_sec, mime, audio_path) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (session_id, row["id"] if row else None, seq, start_sec, end_sec, mime, str(path)),
            )
        return {"segment": _segment(row) if row else None, "saved_for_retry": engine == "offline", "warning": error}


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
        notes = await ai.make_notes(segments, bookmarked_ids, out_lang, course["course_name"])
    except ai.AIError as e:
        with db.db() as conn:
            conn.execute("UPDATE sessions SET status = 'failed' WHERE id = ?", (session_id,))
        raise HTTPException(502, str(e)) from e

    with db.db() as conn:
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
