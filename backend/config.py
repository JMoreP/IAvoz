import os
from pathlib import Path
from dataclasses import dataclass

BASE_DIR = Path(__file__).resolve().parent.parent
STORAGE_DIR = BASE_DIR / "storage"
REFERENCES_DIR = STORAGE_DIR / "references"
OUTPUTS_DIR = STORAGE_DIR / "outputs"
FRONTEND_DIR = BASE_DIR / "frontend"


def _load_dotenv(env_path: Path) -> None:
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        val = val.strip().strip('"').strip("'")
        os.environ.setdefault(key, val)


_load_dotenv(BASE_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "Plataforma Web Clonación Vocal IA")
    secret_key: str = os.getenv("SECRET_KEY", "dev-secret-key-ia-voz")
    algorithm: str = os.getenv("ALGORITHM", "HS256")
    access_token_expire_minutes: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "720"))
    database_url: str = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'app.db'}")
    ethics_version: str = os.getenv("ETHICS_VERSION", "v1.0")
    max_text_length: int = int(os.getenv("MAX_TEXT_LENGTH", "500"))
    max_audio_bytes: int = int(os.getenv("MAX_AUDIO_MB", "10")) * 1024 * 1024


settings = Settings()

REFERENCES_DIR.mkdir(parents=True, exist_ok=True)
OUTPUTS_DIR.mkdir(parents=True, exist_ok=True)
