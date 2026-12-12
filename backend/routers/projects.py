from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.models import AudioGeneration, Project, User, VoiceReference
from backend.schemas import AudioGenerationOut, ProjectCreate, ProjectOut, VoiceReferenceOut
from backend.security import get_current_user

router = APIRouter(prefix="/api/projects", tags=["3.1 Proyectos y Textos"])


@router.get("", response_model=List[ProjectOut])
def list_projects(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Project)
        .filter(Project.user_id == current_user.id)
        .order_by(Project.created_at.desc())
        .all()
    )


@router.post("", response_model=ProjectOut, status_code=status.HTTP_201_CREATED)
def create_project(
    payload: ProjectCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = Project(
        user_id=current_user.id,
        name=payload.name.strip(),
        description=payload.description.strip(),
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_project(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")
    db.delete(project)
    db.commit()


@router.get("/{project_id}/references", response_model=List[VoiceReferenceOut])
def list_project_references(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")
    return (
        db.query(VoiceReference)
        .filter(VoiceReference.project_id == project_id, VoiceReference.user_id == current_user.id)
        .order_by(VoiceReference.created_at.desc())
        .all()
    )


@router.get("/{project_id}/generations", response_model=List[AudioGenerationOut])
def list_project_generations(
    project_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    project = (
        db.query(Project)
        .filter(Project.id == project_id, Project.user_id == current_user.id)
        .first()
    )
    if not project:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado.")
    return (
        db.query(AudioGeneration)
        .filter(AudioGeneration.project_id == project_id, AudioGeneration.user_id == current_user.id)
        .order_by(AudioGeneration.created_at.desc())
        .all()
    )
