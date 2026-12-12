import os
import threading
from pathlib import Path
from typing import Optional

os.environ.setdefault("COQUI_TOS_AGREED", "1")

# Mapping from UI emotion selector (Module 2.2) to XTTS-v2 sampling parameters
EMOTION_PRESETS = {
    "neutral": {"temperature": 0.65, "speed": 1.0},
    "alegre": {"temperature": 0.80, "speed": 1.06},
    "entusiasta": {"temperature": 0.85, "speed": 1.08},
    "triste": {"temperature": 0.55, "speed": 0.92},
    "serio": {"temperature": 0.50, "speed": 0.96},
}


class XTTSEngine:
    """Singleton wrapper around Coqui XTTS-v2 for CPU-safe sequential synthesis."""

    MODEL_NAME = "tts_models/multilingual/multi-dataset/xtts_v2"

    def __init__(self) -> None:
        self._tts = None
        self._load_lock = threading.Lock()
        self._infer_lock = threading.Lock()
        self._device: Optional[str] = None

    @property
    def is_loaded(self) -> bool:
        return self._tts is not None

    @property
    def device(self) -> str:
        return self._device or "unloaded"

    def load_model(self) -> None:
        if self._tts is not None:
            return
        with self._load_lock:
            if self._tts is not None:
                return
            import torch
            from TTS.api import TTS

            self._device = "cuda" if torch.cuda.is_available() else "cpu"
            self._tts = TTS(self.MODEL_NAME).to(self._device)

    def synthesize(
        self,
        text: str,
        speaker_wav_path: Path,
        output_wav_path: Path,
        language: str = "es",
        emotion: str = "neutral",
    ) -> Path:
        """Run speaker encoding (2.1) + emotional synthesis (2.2) sequentially."""
        if not self.is_loaded:
            self.load_model()

        preset = EMOTION_PRESETS.get(emotion.lower(), EMOTION_PRESETS["neutral"])
        output_wav_path.parent.mkdir(parents=True, exist_ok=True)

        with self._infer_lock:
            self._tts.tts_to_file(
                text=text,
                speaker_wav=str(speaker_wav_path),
                language=language,
                file_path=str(output_wav_path),
                temperature=preset["temperature"],
                speed=preset["speed"],
                split_sentences=True,
            )
        return output_wav_path


xtts_engine = XTTSEngine()
