from contextlib import asynccontextmanager
import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.config import FRONTEND_DIR, settings
from backend.database import Base, engine, ensure_schema_updates
from backend.routers import auth, ethics, projects, voice
from backend.services.f5_engine import f5_engine


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    ensure_schema_updates()
    if os.getenv("PRELOAD_F5", "0") == "1":
        f5_engine.load_model()
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(ethics.router)
app.include_router(projects.router)
app.include_router(voice.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.app_name}


DIST_DIR = FRONTEND_DIR / "dist"
ASSETS_DIR = DIST_DIR / "assets"

if ASSETS_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(ASSETS_DIR)), name="assets")
elif FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/mascot.png")
def serve_mascot():
    dist_img = DIST_DIR / "mascot.png"
    if dist_img.exists():
        return FileResponse(str(dist_img))
    pub_img = FRONTEND_DIR / "public" / "mascot.png"
    if pub_img.exists():
        return FileResponse(str(pub_img))
    return {"detail": "Not found"}


@app.get("/")
def serve_frontend():
    dist_index = DIST_DIR / "index.html"
    if dist_index.exists():
        return FileResponse(str(dist_index))
    index_file = FRONTEND_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return {"message": "API Plataforma Web Clonación Vocal IA activa. Revisa /docs"}
