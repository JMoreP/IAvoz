import uuid
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.config import OUTPUTS_DIR, REFERENCES_DIR, settings
from backend.database import SessionLocal, get_db
from backend.models import AudioGeneration, Project, User, VoiceReference
from backend.schemas import AudioGenerationOut, SynthesizeRequest, VoiceReferenceOut
from backend.security import get_current_user, require_ethics_signed
from backend.services.audio_utils import export_wav_to_mp3, normalize_reference_to_wav
from backend.services.f5_engine import EMOTION_PRESETS, f5_engine

router = APIRouter(prefix="/api/voice", tags=["2.0 Motor IA y 3.2 Exportación"])


def _run_synthesis_job(generation_id: int, speaker_wav_path: Path, ref_text: str = "") -> None:
    """Execute F5-TTS synthesis in background thread and update DB status."""
    db = SessionLocal()
    try:
        gen = db.query(AudioGeneration).filter(AudioGeneration.id == generation_id).first()
        if not gen:
            return
        gen.status = "processing"
        db.commit()

        output_wav = OUTPUTS_DIR / f"gen_{generation_id}_{uuid.uuid4().hex[:8]}.wav"
        f5_engine.synthesize(
            text=gen.text_content,
            speaker_wav_path=speaker_wav_path,
            output_wav_path=output_wav,
            language=gen.language,
            emotion=gen.emotion,
            ref_text=ref_text,
        )

        gen.output_wav_path = str(output_wav)
        gen.status = "completed"
        gen.completed_at = datetime.now(timezone.utc)
        db.commit()
    except Exception as exc:
        gen = db.query(AudioGeneration).filter(AudioGeneration.id == generation_id).first()
        if gen:
            gen.status = "failed"
            gen.error_message = str(exc)
            db.commit()
    finally:
        db.close()


@router.get("/engine-status")
def engine_status():
    return {
        "model": f5_engine.MODEL_NAME,
        "loaded": f5_engine.is_loaded,
        "device": f5_engine.device,
        "emotions": list(EMOTION_PRESETS.keys()),
    }


@router.post("/references", response_model=VoiceReferenceOut, status_code=status.HTTP_201_CREATED)
async def upload_voice_reference(
    project_id: int = Form(...),
    label: str = Form(...),
    emotion_tag: str = Form("neutral"),
    ref_text: str = Form(""),
    file: UploadFile = File(...),
    current_user: User = Depends(require_ethics_signed),
    db: Session = Depends(get_db),
):
    """Module 2.1: Upload and normalize speaker reference audio."""
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="El archivo de audio está vacío.")
    if len(raw_bytes) > settings.max_audio_bytes:
        raise HTTPException(status_code=400, detail="El archivo supera el límite máximo permitido (10 MB).")

    ext = Path(file.filename or "audio.wav").suffix.lower() or ".wav"
    uid = uuid.uuid4().hex
    temp_raw_path = REFERENCES_DIR / f"raw_{uid}{ext}"
    normalized_wav_path = REFERENCES_DIR / f"ref_{uid}.wav"

    temp_raw_path.write_bytes(raw_bytes)
    try:
        duration_sec = normalize_reference_to_wav(temp_raw_path, normalized_wav_path)
    except Exception as exc:
        normalized_wav_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=f"No se pudo procesar el audio: {exc}")
    finally:
        temp_raw_path.unlink(missing_ok=True)

    if duration_sec < 2.0:
        normalized_wav_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="El audio de referencia debe durar al menos 2 segundos (ideal 6-15 s).")

    ref = VoiceReference(
        user_id=current_user.id,
        project_id=project.id,
        label=label.strip(),
        emotion_tag=emotion_tag.strip().lower(),
        ref_text=ref_text.strip(),
        file_path=str(normalized_wav_path),
        duration_sec=duration_sec,
    )
    db.add(ref)
    db.commit()
    db.refresh(ref)
    return ref


@router.delete("/references/{reference_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_voice_reference(
    reference_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a saved speaker reference audio and remove its file from disk."""
    ref = (
        db.query(VoiceReference)
        .filter(VoiceReference.id == reference_id, VoiceReference.user_id == current_user.id)
        .first()
    )
    if not ref:
        raise HTTPException(status_code=404, detail="Voz de referencia no encontrada.")

    Path(ref.file_path).unlink(missing_ok=True)
    db.delete(ref)
    db.commit()


@router.post("/synthesize", response_model=AudioGenerationOut, status_code=status.HTTP_202_ACCEPTED)
def synthesize_voice(
    payload: SynthesizeRequest,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(require_ethics_signed),
    db: Session = Depends(get_db),
):
    """Module 2.2: Queue emotional speech synthesis using XTTS-v2."""
    project = (
        db.query(Project)
        .filter(Project.id == payload.project_id, Project.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")

    ref = (
        db.query(VoiceReference)
        .filter(
            VoiceReference.id == payload.reference_id,
            VoiceReference.project_id == project.id,
            VoiceReference.user_id == current_user.id,
        )
        .first()
    )
    if not ref:
        raise HTTPException(status_code=404, detail="Muestra de voz de referencia no encontrada.")

    speaker_wav_path = Path(ref.file_path)
    if not speaker_wav_path.exists():
        raise HTTPException(status_code=404, detail="El archivo de voz de referencia no existe en disco.")

    gen = AudioGeneration(
        user_id=current_user.id,
        project_id=project.id,
        reference_id=ref.id,
        text_content=payload.text_content.strip(),
        emotion=payload.emotion.strip().lower(),
        language=payload.language.strip().lower(),
        status="pending",
    )
    db.add(gen)
    db.commit()
    db.refresh(gen)

    background_tasks.add_task(_run_synthesis_job, gen.id, speaker_wav_path, ref.ref_text or "")
    return gen


@router.get("/generations/{generation_id}", response_model=AudioGenerationOut)
def get_generation_status(
    generation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    gen = (
        db.query(AudioGeneration)
        .filter(AudioGeneration.id == generation_id, AudioGeneration.user_id == current_user.id)
        .first()
    )
    if not gen:
        raise HTTPException(status_code=404, detail="Generación no encontrada.")
    return gen


@router.get("/generations/{generation_id}/export")
def export_generation_audio(
    generation_id: int,
    format: str = Query("wav", pattern="^(wav|mp3)$"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Module 3.2: Export generated speech as WAV or MP3."""
    gen = (
        db.query(AudioGeneration)
        .filter(AudioGeneration.id == generation_id, AudioGeneration.user_id == current_user.id)
        .first()
    )
    if not gen:
        raise HTTPException(status_code=404, detail="Generación no encontrada.")
    if gen.status != "completed" or not gen.output_wav_path:
        raise HTTPException(status_code=409, detail="El audio aún no está listo para exportar.")

    wav_path = Path(gen.output_wav_path)
    if not wav_path.exists():
        raise HTTPException(status_code=404, detail="Archivo WAV no encontrado en disco.")

    if format == "wav":
        return FileResponse(
            path=str(wav_path),
            media_type="audio/wav",
            filename=f"clon_voz_{gen.id}.wav",
        )

    mp3_path = wav_path.with_suffix(".mp3")
    export_wav_to_mp3(wav_path, mp3_path)
    return FileResponse(
        path=str(mp3_path),
        media_type="audio/mpeg",
        filename=f"clon_voz_{gen.id}.mp3",
    )


@router.delete("/generations/{generation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_generation(
    generation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a synthesized audio generation and its WAV/MP3 files from disk."""
    gen = (
        db.query(AudioGeneration)
        .filter(AudioGeneration.id == generation_id, AudioGeneration.user_id == current_user.id)
        .first()
    )
    if not gen:
        raise HTTPException(status_code=404, detail="Generación no encontrada.")

    if gen.output_wav_path:
        wav_path = Path(gen.output_wav_path)
        wav_path.unlink(missing_ok=True)
        wav_path.with_suffix(".mp3").unlink(missing_ok=True)

    db.delete(gen)
    db.commit()
