import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

<<<<<<< HEAD
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3-flash-preview").strip()
# Tried in order when the main model is overloaded, rate-limited or times out.
GEMINI_FALLBACK_MODELS = [
    m.strip()
    for m in os.getenv(
        "GEMINI_FALLBACK_MODELS",
        "gemini-3.5-flash-lite,gemini-flash-lite-latest,gemini-3.1-flash-lite-preview,"
        "gemini-3.8-flash,gemini-3.5-flash,gemini-3.1-flash-lite",
    ).split(",")
    if m.strip()
]
GEMINI_TIMEOUT = float(os.getenv("GEMINI_TIMEOUT", "45"))
DEMO_MODE = os.getenv("DEMO_MODE", "0").lower() in {"1", "true", "yes"} or not GEMINI_API_KEY
DB_PATH = Path(os.getenv("DB_PATH", str(BASE_DIR / "lissannote.db")))
# Audio of chunks Gemini could not transcribe, kept until a retry succeeds.
AUDIO_DIR = Path(os.getenv("AUDIO_DIR", str(BASE_DIR / "audio")))
# faster-whisper model for offline English transcription. Empty disables the fallback.
OFFLINE_ASR_MODEL = os.getenv("OFFLINE_ASR_MODEL", "base.en").strip()
MODELS_DIR = Path(os.getenv("MODELS_DIR", str(BASE_DIR / "models")))
# Shared password for every API call except health and sign-in. Empty leaves the app open,
# which is fine on localhost and wrong on a public address.
APP_PASSWORD = os.getenv("APP_PASSWORD", "").strip()
=======
ADDIS_API_KEY = os.getenv("ADDIS_API_KEY", "").strip()
ADDIS_BASE = os.getenv("ADDIS_BASE", "https://api.addisassistant.com").rstrip("/")
# Scribe languages for each lecture chunk: en English, am Amharic, om Afaan Oromo.
_STT_CODES = {"en", "am", "om"}
ADDIS_STT_LANGS = [
    code
    for code in (part.strip() for part in os.getenv("ADDIS_STT_LANG", "en,am,om").split(","))
    if code in _STT_CODES
] or ["en"]
ADDIS_STT_LANG = ADDIS_STT_LANGS[0]
ADDIS_TIMEOUT = float(os.getenv("ADDIS_TIMEOUT", "60"))
DEMO_MODE = os.getenv("DEMO_MODE", "0").lower() in {"1", "true", "yes"} or not ADDIS_API_KEY
# Bumped on each deploy so we can tell if Render is serving the latest image.
BUILD_ID = os.getenv("BUILD_ID", "2026-11-22b").strip()
DB_PATH = Path(os.getenv("DB_PATH", str(BASE_DIR / "lissannote.db")))
# Built Vite app (production). Empty in local `npm run dev` (Vite proxies /api).
FRONTEND_DIST = Path(os.getenv("FRONTEND_DIST", str(BASE_DIR.parent / "frontend" / "dist")))
>>>>>>> origin/main

LANGS = {"en": "English", "am": "Amharic", "om": "Afaan Oromo"}
