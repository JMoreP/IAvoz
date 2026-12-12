import io
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from pydub.generators import Sine

# Use an isolated temporary database for tests
TEST_DIR = Path(tempfile.mkdtemp(prefix="ia_voz_test_"))
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DIR / 'test.db'}"

from backend.main import app  # noqa: E402
from backend.database import Base, engine  # noqa: E402


def _make_wav_bytes(duration_ms: int = 3000) -> bytes:
    tone = Sine(440).to_audio_segment(duration=duration_ms).set_frame_rate(22050).set_channels(1)
    buf = io.BytesIO()
    tone.export(buf, format="wav")
    return buf.getvalue()


class PlatformE2ETest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        Base.metadata.create_all(bind=engine)
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls) -> None:
        shutil.rmtree(TEST_DIR, ignore_errors=True)

    def test_full_platform_flow(self) -> None:
        # Health & Frontend
        r = self.client.get("/api/health")
        self.assertEqual(r.status_code, 200)
        r_html = self.client.get("/")
        self.assertEqual(r_html.status_code, 200)
        self.assertIn("VozIA Studio", r_html.text)

        # 1.1 Register & Login
        r_reg = self.client.post(
            "/api/auth/register",
            json={
                "full_name": "Juan Prueba",
                "email": "juan@ejemplo.com",
                "password": "password123",
            },
        )
        self.assertEqual(r_reg.status_code, 201)
        token = r_reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        r_bad_login = self.client.post(
            "/api/auth/login",
            json={"email": "juan@ejemplo.com", "password": "wrong"},
        )
        self.assertEqual(r_bad_login.status_code, 401)

        # 3.1 Create Project
        r_proj = self.client.post(
            "/api/projects",
            json={"name": "Proyecto Tesis", "description": "Pruebas iniciales"},
            headers=headers,
        )
        self.assertEqual(r_proj.status_code, 201)
        project_id = r_proj.json()["id"]

        # 1.2 Ethics enforcement: must block upload before signing
        wav_bytes = _make_wav_bytes(3000)
        r_blocked = self.client.post(
            "/api/voice/references",
            data={"project_id": str(project_id), "label": "Voz 1", "emotion_tag": "neutral"},
            files={"file": ("muestra.wav", wav_bytes, "audio/wav")},
            headers=headers,
        )
        self.assertEqual(r_blocked.status_code, 403)

        # Sign ethical agreement
        r_sign = self.client.post(
            "/api/ethics/sign",
            json={
                "signer_name": "Juan Prueba",
                "signature_data": "data:image/png;base64,iVBORw0KGgo=",
                "accepted_authorization": True,
            },
            headers=headers,
        )
        self.assertEqual(r_sign.status_code, 200)
        self.assertTrue(r_sign.json()["signed"])

        # 2.1 Upload reference audio (real pydub + ffmpeg normalization)
        r_ref = self.client.post(
            "/api/voice/references",
            data={"project_id": str(project_id), "label": "Voz Tutora", "emotion_tag": "alegre"},
            files={"file": ("muestra.wav", wav_bytes, "audio/wav")},
            headers=headers,
        )
        self.assertEqual(r_ref.status_code, 201)
        ref_id = r_ref.json()["id"]
        self.assertGreaterEqual(r_ref.json()["duration_sec"], 2.5)

        # 2.2 Synthesize (mock F5-TTS inference to write valid WAV, test real background task + 3.2 WAV/MP3 export)
        def fake_synthesize(text, speaker_wav_path, output_wav_path, language="es", emotion="neutral", ref_text=""):
            Path(output_wav_path).write_bytes(_make_wav_bytes(2000))
            return Path(output_wav_path)

        with patch("backend.routers.voice.f5_engine.synthesize", side_effect=fake_synthesize):
            r_synth = self.client.post(
                "/api/voice/synthesize",
                json={
                    "project_id": project_id,
                    "reference_id": ref_id,
                    "text_content": "Hola, esta es una prueba de clonación vocal en español.",
                    "emotion": "alegre",
                    "language": "es",
                },
                headers=headers,
            )
            self.assertEqual(r_synth.status_code, 202)
            gen_id = r_synth.json()["id"]

        r_gen = self.client.get(f"/api/voice/generations/{gen_id}", headers=headers)
        self.assertEqual(r_gen.status_code, 200)
        self.assertEqual(r_gen.json()["status"], "completed")

        # 3.2 Export WAV and MP3 (real ffmpeg conversion)
        r_wav = self.client.get(f"/api/voice/generations/{gen_id}/export?format=wav", headers=headers)
        self.assertEqual(r_wav.status_code, 200)
        self.assertTrue(r_wav.content.startswith(b"RIFF"))

        r_mp3 = self.client.get(f"/api/voice/generations/{gen_id}/export?format=mp3", headers=headers)
        self.assertEqual(r_mp3.status_code, 200)
        self.assertGreater(len(r_mp3.content), 1000)

        # Delete generated audio and saved voice reference
        r_del_gen = self.client.delete(f"/api/voice/generations/{gen_id}", headers=headers)
        self.assertEqual(r_del_gen.status_code, 204)

        r_del_ref = self.client.delete(f"/api/voice/references/{ref_id}", headers=headers)
        self.assertEqual(r_del_ref.status_code, 204)


if __name__ == "__main__":
    unittest.main()
