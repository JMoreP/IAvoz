# 0.0 Plataforma Web de Clonación Vocal IA — Arquitectura, Reglas y Fases

Documento base de diseño e implementación para el sistema web de clonación de voz, alineado con la estructura de módulos definida para el proyecto y adaptado para correr **100% en local y gratuito** con **FastAPI + Coqui XTTS-v2**.

---

## 1. Mapeo de Módulos (Diagrama Base)

| Módulo | Submódulo | Responsabilidad en el sistema | Tecnología principal |
| :--- | :--- | :--- | :--- |
| **1.0 Seguridad** | **1.1 Login y Reg.** | Registro, inicio de sesión y control de acceso por usuario. | FastAPI + JWT (`python-jose`) + `passlib/bcrypt` |
| **1.0 Seguridad** | **1.2 Ética y Firma** | Consentimiento informado obligatorio y firma digital/registro antes de clonar una voz. | Formulario web + registro con timestamp/IP/firma en BD |
| **2.0 Motor IA** | **2.1 Encoder Hablante** | Extracción de características vocales desde un audio de referencia (6–15 s). | Coqui XTTS-v2 (`speaker_wav` / latentes) |
| **2.0 Motor IA** | **2.2 Sínt. Emocional** | Síntesis de voz en español transfiriendo estilo, ritmo y emoción del audio guía. | Coqui XTTS-v2 (`tts_to_file`, idioma `es`) |
| **3.0 Gestión** | **3.1 Proy. y Textos** | Gestión de proyectos, guiones/textos, muestras de voz y audios generados. | SQLite + SQLAlchemy + almacenamiento local (`storage/`) |
| **3.0 Gestión** | **3.2 Exp. WAV/MP3** | Descarga del audio resultante en formato `.wav` nativo o convertido a `.mp3`. | `ffmpeg` / `pydub` + `FileResponse` (FastAPI) |

---

## 2. Arquitectura del Sistema

### 2.1 Stack Tecnológico
- **Backend / API:** Python 3.10–3.11 + **FastAPI** + Uvicorn.
- **Motor IA:** **Coqui TTS (`XTTS-v2`)** ejecutándose en CPU (con opción transparente de usar GPU si se despliega luego en Colab/servidor).
- **Base de Datos:** **SQLite** (archivo local `app.db`, sin necesidad de instalar motores externos) con **SQLAlchemy**.
- **Procesamiento de Audio:** `ffmpeg` y `pydub` para normalizar entradas y convertir `.wav` ↔ `.mp3`.
- **Frontend Web:** HTML5 + CSS3 + JavaScript moderno (o React/Vite si se desea escalar), consumiendo la API REST de FastAPI.

### 2.2 Diagrama de Arquitectura

```mermaid
flowchart TD
    U["Usuario (Navegador Web)"] --> FE["Frontend Web\n(Login, Firma Ética, Proyectos, Estudio Voz)"]
    FE -->|HTTP / REST + JWT| API["Backend FastAPI"]

    subgraph SEC["1.0 Módulo Seguridad"]
        API --> AUTH["1.1 Auth / JWT"]
        API --> ETH["1.2 Ética y Firma"]
    end

    subgraph GEST["3.0 Módulo Gestión"]
        API --> DB[("SQLite\nUsuarios, Firmas, Proyectos, Textos")]
        API --> FS[("Storage Local\n/references, /outputs")]
        API --> EXP["3.2 Exportador WAV/MP3\n(ffmpeg / pydub)"]
    end

    subgraph IA["2.0 Módulo Motor IA (Singleton en RAM)"]
        API -->|Cola / BackgroundTask| ENC["2.1 Encoder Hablante\n(Extracción de voz guía)"]
        ENC --> SYN["2.2 Síntesis Emocional\n(XTTS-v2 en Español)"]
        SYN --> FS
    end
```

### 2.3 Estructura de Carpetas Propuesta

```text
IA Voz/
├── ARQUITECTURA.md
├── requirements.txt
├── .env
├── backend/
│   ├── main.py                 # Punto de entrada FastAPI
│   ├── config.py               # Configuración (rutas, JWT secret, límites)
│   ├── database.py             # Conexión SQLite y sesión SQLAlchemy
│   ├── models.py               # Tablas: User, EthicsConsent, Project, AudioGeneration
│   ├── schemas.py              # Esquemas Pydantic (request/response)
│   ├── routers/
│   │   ├── auth.py             # 1.1 Login y Registro
│   │   ├── ethics.py           # 1.2 Ética y Firma
│   │   ├── projects.py         # 3.1 Proyectos y Textos
│   │   └── voice.py            # 2.0 Motor IA + 3.2 Exportación WAV/MP3
│   └── services/
│       ├── xtts_engine.py      # Carga única de XTTS-v2, encoder y síntesis
│       └── audio_utils.py      # Validación de audio y conversión WAV -> MP3
├── storage/
│   ├── references/             # Audios de muestra subidos por usuario
│   └── outputs/                # Audios clonados generados
└── frontend/
    ├── index.html
    ├── styles.css
    └── app.js
```

---

## 3. Reglas del Sistema (Técnicas, Seguridad y Ética)

### 3.1 Reglas de Rendimiento y Hardware (CPU + 14 GB RAM)
1. **Carga única del modelo (Singleton):** XTTS-v2 debe cargarse **una sola vez** al iniciar el servidor (`lifespan` de FastAPI), nunca por cada petición, para evitar agotar la RAM o tardar minutos en cada generación.
2. **Procesamiento secuencial / asíncrono:** Al correr en CPU (8 núcleos, sin GPU NVIDIA), solo se debe ejecutar **1 síntesis a la vez** (usando un `Lock` o cola simple) y devolver estado (`pendiente` / `procesando` / `listo`) para que el navegador no haga *timeout*.
3. **Límites de entrada:**
   - Texto por síntesis: máximo **300–500 caracteres** por bloque (evita esperas largas en CPU; textos largos se dividen por párrafos).
   - Audio de referencia: duración recomendada **6 a 20 segundos**, formato `.wav` o `.mp3` limpio (sin música de fondo), máximo **10 MB**.

### 3.2 Reglas de Seguridad (Módulo 1.1)
1. **Contraseñas cifradas:** Nunca almacenar contraseñas en texto plano; usar hash `bcrypt`.
2. **Endpoints protegidos:** Toda operación de proyectos, textos, clonación y descarga exige token **JWT válido** y verifica que el recurso pertenezca al usuario autenticado.
3. **Nombres de archivo seguros:** Guardar archivos usando `UUID` en `storage/`, nunca usando directamente el nombre original subido por el usuario.

### 3.3 Reglas Éticas y de Consentimiento (Módulo 1.2)
1. **Bloqueo estricto sin firma:** Ningún usuario puede acceder al endpoint de clonación (`2.0 Motor IA`) si no tiene un registro activo de **Ética y Firma** en la base de datos.
2. **Trazabilidad:** Cada firma guarda `user_id`, versión del acuerdo ético aceptado, nombre/trazo de firma, fecha/hora UTC y declaración de que cuenta con autorización del titular de la voz.
3. **Uso responsable:** El sistema debe mostrar de forma visible que el audio fue generado con IA y prohibir suplantación de identidad o uso sin consentimiento.

---

## 4. Fases de Implementación

### Fase 0 — Entorno y Validación del Motor IA
- Crear entorno virtual Python (`venv`) e instalar dependencias (`coqui-tts`, `torch`, `fastapi`, `uvicorn`, `pydub`).
- Verificar instalación de `ffmpeg` en el sistema.
- Ejecutar un script mínimo de prueba con **XTTS-v2** en CPU con un audio corto en español para medir tiempo real de generación y consumo de RAM.

### Fase 1 — Base del Backend y Módulo 1.0 (Seguridad)
- Configurar FastAPI, SQLite y modelos de base de datos.
- Implementar **1.1 Login y Registro** (`/auth/register`, `/auth/login`, validación JWT).
- Implementar **1.2 Ética y Firma** (`/ethics/sign`, `/ethics/status`) y el *middleware/dependency* que bloquea la síntesis si no hay firma registrada.

### Fase 2 — Módulo 2.0 (Motor IA) y 3.2 (Exportación)
- Implementar `xtts_engine.py` como servicio singleton con bloqueo de concurrencia en CPU.
- Conectar **2.1 Encoder Hablante** (validación y guardado de voz de referencia) y **2.2 Síntesis Emocional** (generación en español con estado de progreso).
- Implementar **3.2 Exportación WAV/MP3** convirtiendo el `.wav` de salida a `.mp3` bajo demanda.

### Fase 3 — Módulo 3.0 (Gestión) y Frontend Web
- Implementar CRUD de **3.1 Proyectos y Textos** (`/projects`, guardar textos, asociar audios generados y reproducir historial).
- Construir la interfaz web:
  1. Pantalla de Login / Registro.
  2. Modal/pantalla de Acuerdo Ético y Firma digital.
  3. Panel de Proyectos, subida/grabación de voz guía, selector de emoción (audio guía/preset), editor de texto, reproductor y botones de descarga `.wav` / `.mp3`.

### Fase 4 — Pruebas, Ajustes y Documentación Final
- Probar el flujo completo extremo a extremo (Registro → Firma → Subir voz → Generar → Descargar WAV/MP3).
- Ajustar tiempos de espera, mensajes de error claros y limpieza de archivos temporales.
- Preparar guía de ejecución (`README.md`) para presentar y defender el proyecto ante la tutora.
