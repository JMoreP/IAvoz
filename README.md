# 0.0 Plataforma Web de Clonación Vocal IA

Sistema web local y gratuito para clonación de voz en español con **FastAPI + Coqui XTTS-v2 + SQLite + ffmpeg**.

## Módulos implementados
- **1.0 Módulo Seguridad**
  - **1.1 Login y Registro:** Autenticación JWT y contraseñas cifradas con `bcrypt`.
  - **1.2 Ética y Firma:** Acuerdo ético obligatorio con firma digital en canvas antes de habilitar el Motor IA.
- **2.0 Módulo Motor IA (Coqui XTTS-v2)**
  - **2.1 Encoder Hablante:** Carga de audio o grabación directa desde el navegador, normalizado a WAV mono 22.05 kHz.
  - **2.2 Síntesis Emocional:** Generación en español con selector de emoción (`neutral`, `alegre`, `entusiasta`, `triste`, `serio`) ejecutado de forma secuencial en CPU.
- **3.0 Módulo Gestión**
  - **3.1 Proyectos y Textos:** Gestión de proyectos, voces de referencia e historial de generaciones.
  - **3.2 Exportación WAV/MP3:** Reproducción en navegador y descarga directa en `.wav` o `.mp3`.

## Cómo ejecutar el proyecto

1. **Activar el entorno virtual (Python 3.11):**
   ```bash
   source .venv/bin/activate
   ```
2. **Iniciar el servidor web (FastAPI + Frontend):**
   ```bash
   ./run.sh
   ```
   *(Usa el puerto `8001` por defecto; puedes pasar otro como `./run.sh 8080`)*
3. **Abrir en el navegador:**
   - Aplicación Web: `http://localhost:8001`
   - Documentación interactiva API (Swagger): `http://localhost:8001/docs`

> **Nota sobre rendimiento en CPU:** La primera vez que sintetices un audio, XTTS-v2 descargará automáticamente los pesos del modelo (~1.8 GB) y los mantendrá en caché local (`~/.local/share/tts`). En CPU sin GPU NVIDIA cada generación tarda varios segundos según la longitud del texto.
