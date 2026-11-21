"""Downloads the offline English speech model once, while you still have internet.

Usage (from backend/):  python scripts/download_offline_model.py
The model name comes from OFFLINE_ASR_MODEL in .env (default base.en, about 145 MB).
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import config  # noqa: E402

try:
    from faster_whisper.utils import download_model
except ImportError:
    sys.exit("faster-whisper is not installed. See requirements-offline.txt.")

if not config.OFFLINE_ASR_MODEL:
    sys.exit("OFFLINE_ASR_MODEL is empty in .env, so the offline fallback is disabled.")

print(f"Downloading {config.OFFLINE_ASR_MODEL} into {config.MODELS_DIR} ...")
path = download_model(config.OFFLINE_ASR_MODEL, cache_dir=str(config.MODELS_DIR))
print("Done:", path)
