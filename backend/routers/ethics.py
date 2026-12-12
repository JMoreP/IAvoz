from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.config import settings
from backend.database import get_db
from backend.models import EthicsConsent, User
from backend.schemas import EthicsSignIn, EthicsStatusOut
from backend.security import get_current_user

router = APIRouter(prefix="/api/ethics", tags=["1.2 Ética y Firma"])


@router.get("/status", response_model=EthicsStatusOut)
def ethics_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    consent = (
        db.query(EthicsConsent)
        .filter(
            EthicsConsent.user_id == current_user.id,
            EthicsConsent.version == settings.ethics_version,
            EthicsConsent.accepted_authorization.is_(True),
        )
        .order_by(EthicsConsent.signed_at.desc())
        .first()
    )
    if not consent:
        return EthicsStatusOut(signed=False, version=settings.ethics_version)
    return EthicsStatusOut(
        signed=True,
        version=consent.version,
        signer_name=consent.signer_name,
        signed_at=consent.signed_at,
    )


@router.post("/sign", response_model=EthicsStatusOut)
def sign_ethics(
    payload: EthicsSignIn,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.accepted_authorization:
        raise HTTPException(
            status_code=400,
            detail="Debes confirmar que cuentas con autorización ética para clonar la voz.",
        )

    consent = EthicsConsent(
        user_id=current_user.id,
        version=settings.ethics_version,
        signer_name=payload.signer_name.strip(),
        signature_data=payload.signature_data.strip(),
        accepted_authorization=True,
    )
    db.add(consent)
    db.commit()
    db.refresh(consent)

    return EthicsStatusOut(
        signed=True,
        version=consent.version,
        signer_name=consent.signer_name,
        signed_at=consent.signed_at,
    )
