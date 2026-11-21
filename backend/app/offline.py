"""Offline English speech-to-text with faster-whisper, used when Gemini cannot be reached (NFR3).

The model must already be on disk (scripts/download_offline_model.py), because this
runs exactly when the internet is down. Without faster-whisper or the model, the
fallback is simply unavailable and audio is kept for a later retry instead.
"""

import asyncio
import io
import logging
import threading
import wave

from . import config

log = logging.getLogger(__name__)

_model = None
_load_error = ""
_load_lock = threading.Lock()
_run_lock = threading.Lock()

# Whisper invents short phrases ("Thank you.") on noise; drop segments it is unsure contain speech.
NO_SPEECH_PROB = 0.6
MIN_AVG_LOGPROB = -1.0


def _load():
    global _model, _load_error
    with _load_lock:
        if _model is not None or _load_error:
            return _model
        if not config.OFFLINE_ASR_MODEL:
            _load_error = "disabled (OFFLINE_ASR_MODEL is empty)"
            return None
        try:
            from faster_whisper import WhisperModel
            from faster_whisper.utils import download_model

            path = download_model(config.OFFLINE_ASR_MODEL, local_files_only=True, cache_dir=str(config.MODELS_DIR))
            _model = WhisperModel(path, device="cpu", compute_type="int8")
            log.info("Offline ASR ready: %s", config.OFFLINE_ASR_MODEL)
        except ImportError:
            _load_error = "faster-whisper is not installed"
        except Exception as e:  # noqa: BLE001 - any failure just means "no offline fallback"
            _load_error = f"model {config.OFFLINE_ASR_MODEL!r} not downloaded ({type(e).__name__})"
        if _load_error:
            log.warning("Offline ASR unavailable: %s", _load_error)
        return _model


def preload() -> None:
    """Loads the model in the background so the first fallback does not stall a lecture."""
    threading.Thread(target=_load, daemon=True).start()


def status() -> dict:
    return {"available": _model is not None, "model": config.OFFLINE_ASR_MODEL, "error": _load_error}


def _wav_samples(audio: bytes):
    """16 kHz mono float32 from the browser's 16-bit PCM WAV chunks (resampled if the mic ran at another rate).

    faster-whisper's own decoder relies on an older PyAV API, so WAV is read directly.
    """
    import numpy as np

    with wave.open(io.BytesIO(audio)) as w:
        if w.getsampwidth() != 2:
            raise ValueError(f"expected 16-bit WAV, got {w.getsampwidth() * 8}-bit")
        rate, channels = w.getframerate(), w.getnchannels()
        pcm = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2")
    samples = pcm.reshape(-1, channels).mean(axis=1).astype(np.float32) / 32768.0
    if rate != 16000 and len(samples):
        n = int(len(samples) * 16000 / rate)
        samples = np.interp(np.linspace(0, len(samples) - 1, n), np.arange(len(samples)), samples).astype(np.float32)
    return samples


def _transcribe_sync(audio: bytes) -> str:
    model = _load()
    if model is None:
        return ""
    samples = _wav_samples(audio)
    with _run_lock:
        segments, _ = model.transcribe(
            samples, language="en", beam_size=1, condition_on_previous_text=False, vad_filter=False
        )
        kept = [s.text.strip() for s in segments if s.no_speech_prob < NO_SPEECH_PROB and s.avg_logprob > MIN_AVG_LOGPROB]
    return " ".join(t for t in kept if t)


async def transcribe(audio: bytes) -> str:
    """English text, or "" when there was no clear speech or no offline model."""
    try:
        return await asyncio.to_thread(_transcribe_sync, audio)
    except Exception:  # noqa: BLE001 - the audio is already saved for a retry, so never fail the upload
        log.exception("Offline transcription failed")
        return ""
