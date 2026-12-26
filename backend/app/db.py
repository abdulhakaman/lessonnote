import sqlite3
from contextlib import contextmanager

from .config import DB_PATH

SCHEMA = """
CREATE TABLE IF NOT EXISTS notebooks (
    id INTEGER PRIMARY KEY,
    course_name TEXT NOT NULL UNIQUE,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY,
    notebook_id INTEGER NOT NULL REFERENCES notebooks(id),
    started_at REAL NOT NULL,
    ended_at REAL,
    status TEXT NOT NULL DEFAULT 'recording'
);
CREATE TABLE IF NOT EXISTS segments (
    id INTEGER PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    seq INTEGER NOT NULL,
    start_sec REAL NOT NULL,
    end_sec REAL NOT NULL,
    langs TEXT NOT NULL,
    text TEXT NOT NULL,
    engine TEXT NOT NULL DEFAULT 'gemini'
);
-- Audio Gemini could not transcribe yet. segment_id points at the offline (English-only)
-- text shown meanwhile, if there was any. Retried before notes are built.
CREATE TABLE IF NOT EXISTS pending_chunks (
    id INTEGER PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    segment_id INTEGER REFERENCES segments(id),
    seq INTEGER NOT NULL,
    start_sec REAL NOT NULL,
    end_sec REAL NOT NULL,
    mime TEXT NOT NULL,
    audio_path TEXT NOT NULL
);
-- Every chunk the server has finished handling, so a retried upload is not transcribed twice.
CREATE TABLE IF NOT EXISTS received_chunks (
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    seq INTEGER NOT NULL,
    PRIMARY KEY (session_id, seq)
);
CREATE TABLE IF NOT EXISTS bookmarks (
    id INTEGER PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES sessions(id),
    at_sec REAL NOT NULL,
    trigger_type TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS notes (
    id INTEGER PRIMARY KEY,
    session_id INTEGER NOT NULL UNIQUE REFERENCES sessions(id),
    out_lang TEXT NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL,
    definitions TEXT NOT NULL,
    takeaways TEXT NOT NULL,
    exam_hints TEXT NOT NULL,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS quiz_attempts (
    id INTEGER PRIMARY KEY,
    note_id INTEGER NOT NULL REFERENCES notes(id),
    question TEXT NOT NULL,
    expected TEXT NOT NULL,
    spoken_answer TEXT,
    correct INTEGER,
    feedback TEXT,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS materials (
    id INTEGER PRIMARY KEY,
    note_id INTEGER NOT NULL REFERENCES notes(id),
    filename TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL,
    data BLOB NOT NULL,
    analysis TEXT,
    created_at REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS study_items (
    note_id INTEGER NOT NULL REFERENCES notes(id),
    kind TEXT NOT NULL,
    data TEXT NOT NULL,
    created_at REAL NOT NULL,
    PRIMARY KEY (note_id, kind)
);
CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY,
    note_id INTEGER NOT NULL REFERENCES notes(id),
    role TEXT NOT NULL,
    text TEXT NOT NULL,
    sources TEXT NOT NULL DEFAULT '{}',
    created_at REAL NOT NULL
);
"""


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def db():
    conn = _connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


# Columns added after the first release; CREATE TABLE IF NOT EXISTS does not add them to old databases.
MIGRATIONS = [("segments", "engine", "TEXT NOT NULL DEFAULT 'gemini'")]


def init() -> None:
    with db() as conn:
        conn.executescript(SCHEMA)
        for table, column, decl in MIGRATIONS:
            if column not in {r["name"] for r in conn.execute(f"PRAGMA table_info({table})")}:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {decl}")
