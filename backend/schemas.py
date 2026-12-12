from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=180)
    password: str = Field(..., min_length=6, max_length=128)


class UserLogin(BaseModel):
    email: str
    password: str


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class EthicsSignIn(BaseModel):
    signer_name: str = Field(..., min_length=2, max_length=120)
    signature_data: str = Field(..., min_length=2)
    accepted_authorization: bool = True


class EthicsStatusOut(BaseModel):
    signed: bool
    version: str
    signer_name: Optional[str] = None
    signed_at: Optional[datetime] = None


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    description: str = Field(default="", max_length=1000)


class ProjectOut(BaseModel):
    id: int
    name: str
    description: str
    created_at: datetime

    model_config = {"from_attributes": True}


class VoiceReferenceOut(BaseModel):
    id: int
    project_id: int
    label: str
    emotion_tag: str
    ref_text: str = ""
    duration_sec: float
    created_at: datetime

    model_config = {"from_attributes": True}


class SynthesizeRequest(BaseModel):
    project_id: int
    reference_id: int
    text_content: str = Field(..., min_length=2, max_length=500)
    emotion: str = Field(default="neutral", max_length=50)
    language: str = Field(default="es", max_length=16)


class AudioGenerationOut(BaseModel):
    id: int
    project_id: int
    reference_id: Optional[int]
    text_content: str
    emotion: str
    language: str
    status: str
    error_message: Optional[str] = None
    created_at: datetime
    completed_at: Optional[datetime] = None

    model_config = {"from_attributes": True}
