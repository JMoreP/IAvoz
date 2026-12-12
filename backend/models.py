from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from backend.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    """Registered platform user."""

    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    consents = relationship("EthicsConsent", back_populates="user", cascade="all, delete-orphan")
    projects = relationship("Project", back_populates="user", cascade="all, delete-orphan")


class EthicsConsent(Base):
    """Ethical agreement and digital signature record (Module 1.2)."""

    __tablename__ = "ethics_consents"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    version = Column(String(32), nullable=False)
    signer_name = Column(String(120), nullable=False)
    signature_data = Column(Text, nullable=False)
    accepted_authorization = Column(Boolean, default=True, nullable=False)
    signed_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="consents")


class Project(Base):
    """User workspace grouping texts and cloned voices (Module 3.1)."""

    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    user = relationship("User", back_populates="projects")
    references = relationship("VoiceReference", back_populates="project", cascade="all, delete-orphan")
    generations = relationship("AudioGeneration", back_populates="project", cascade="all, delete-orphan")


class VoiceReference(Base):
    """Uploaded speaker reference audio for XTTS-v2 speaker encoder (Module 2.1)."""

    __tablename__ = "voice_references"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    label = Column(String(120), nullable=False)
    emotion_tag = Column(String(50), default="neutral", nullable=False)
    ref_text = Column(Text, default="", nullable=False)
    file_path = Column(String(500), nullable=False)
    duration_sec = Column(Float, default=0.0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    project = relationship("Project", back_populates="references")
    generations = relationship("AudioGeneration", back_populates="reference")


class AudioGeneration(Base):
    """Synthesized speech job and output metadata (Modules 2.2 & 3.2)."""

    __tablename__ = "audio_generations"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False, index=True)
    reference_id = Column(Integer, ForeignKey("voice_references.id", ondelete="SET NULL"), nullable=True)
    text_content = Column(Text, nullable=False)
    emotion = Column(String(50), default="neutral", nullable=False)
    language = Column(String(16), default="es", nullable=False)
    status = Column(String(24), default="pending", nullable=False)
    output_wav_path = Column(String(500), nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)
    completed_at = Column(DateTime(timezone=True), nullable=True)

    project = relationship("Project", back_populates="generations")
    reference = relationship("VoiceReference", back_populates="generations")
