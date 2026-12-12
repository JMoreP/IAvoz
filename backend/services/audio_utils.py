from pathlib import Path
from pydub import AudioSegment, effects


def normalize_reference_to_wav(source_path: Path, target_wav_path: Path) -> float:
    """Convert any supported audio to 24kHz mono WAV, clean low rumble, and normalize level."""
    audio = AudioSegment.from_file(str(source_path))
    audio = audio.set_channels(1).set_frame_rate(24000)
    audio = audio.high_pass_filter(80)
    audio = effects.normalize(audio)
    target_wav_path.parent.mkdir(parents=True, exist_ok=True)
    audio.export(str(target_wav_path), format="wav")
    return round(len(audio) / 1000.0, 2)


def export_wav_to_mp3(wav_path: Path, mp3_path: Path) -> Path:
    """Convert generated WAV file to MP3 (192 kbps) for Module 3.2 export."""
    if not mp3_path.exists():
        audio = AudioSegment.from_wav(str(wav_path))
        mp3_path.parent.mkdir(parents=True, exist_ok=True)
        audio.export(str(mp3_path), format="mp3", bitrate="192k")
    return mp3_path
