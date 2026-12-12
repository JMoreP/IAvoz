import threading
from pathlib import Path
from typing import Optional

# Mapping from UI emotion selector (Module 2.2) to F5-TTS inference parameters
EMOTION_PRESETS = {
    "neutral": {"cfg_strength": 2.0, "speed": 1.0, "nfe_step": 16},
    "alegre": {"cfg_strength": 2.2, "speed": 1.03, "nfe_step": 18},
    "entusiasta": {"cfg_strength": 2.3, "speed": 1.05, "nfe_step": 18},
    "triste": {"cfg_strength": 1.8, "speed": 0.93, "nfe_step": 18},
    "serio": {"cfg_strength": 2.0, "speed": 0.97, "nfe_step": 16},
}


class F5TTSEngine:
    """Singleton wrapper around F5-TTS (Spanish fine-tune) for CPU-safe sequential synthesis."""

    MODEL_NAME = "jpgallegoar/F5-Spanish (F5-TTS)"
    HF_REPO = "jpgallegoar/F5-Spanish"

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
            from huggingface_hub import hf_hub_download
            from f5_tts.api import F5TTS

            self._device = "cuda" if torch.cuda.is_available() else "cpu"
            ckpt_file = hf_hub_download(self.HF_REPO, "model_1200000.safetensors")
            vocab_file = hf_hub_download(self.HF_REPO, "vocab.txt")
            self._tts = F5TTS(
                model="F5TTS_Base",
                ckpt_file=ckpt_file,
                vocab_file=vocab_file,
                device=self._device,
            )

    def synthesize(
        self,
        text: str,
        speaker_wav_path: Path,
        output_wav_path: Path,
        language: str = "es",
        emotion: str = "neutral",
        ref_text: str = "",
    ) -> Path:
        """Run speaker conditioning (2.1) + flow-matching synthesis (2.2) sequentially."""
        if not self.is_loaded:
            self.load_model()

        preset = EMOTION_PRESETS.get(emotion.lower(), EMOTION_PRESETS["neutral"])
        output_wav_path.parent.mkdir(parents=True, exist_ok=True)

        with self._infer_lock:
            self._tts.infer(
                ref_file=str(speaker_wav_path),
                ref_text=ref_text.strip(),
                gen_text=text.strip(),
                cfg_strength=preset["cfg_strength"],
                nfe_step=preset["nfe_step"],
                speed=preset["speed"],
                remove_silence=False,
                file_wave=str(output_wav_path),
            )
        return output_wav_path


f5_engine = F5TTSEngine()
