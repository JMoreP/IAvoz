import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  Upload,
  Sparkles,
  Trash2,
  Plus,
  Volume2,
  Download,
  RotateCcw,
} from "lucide-react";
import { apiFetch, fetchAudioBlob } from "../api";
import ConfirmModal from "./ConfirmModal";
import WaveformPlayer from "./WaveformPlayer";

const EMOTIONS = [
  { value: "neutral", label: "Neutral" },
  { value: "alegre", label: "Alegre" },
  { value: "entusiasta", label: "Entusiasta" },
  { value: "triste", label: "Triste" },
  { value: "serio", label: "Serio" },
];

function formatSeconds(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export default function VoiceStudio({ project, token }) {
  const [rightTab, setRightTab] = useState("outputs");
  const [references, setReferences] = useState([]);
  const [generations, setGenerations] = useState([]);

  // Reference state
  const [refLabel, setRefLabel] = useState("");
  const [refEmotion, setRefEmotion] = useState("neutral");
  const [refText, setRefText] = useState("");
  const [refFile, setRefFile] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [micLevels, setMicLevels] = useState(() => Array(14).fill(12));
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [recordStatus, setRecordStatus] = useState("");
  const [refFeedback, setRefFeedback] = useState({ msg: "", error: false });
  const [savingRef, setSavingRef] = useState(false);

  // Synthesis state
  const [selectedRefId, setSelectedRefId] = useState("");
  const [synthEmotion, setSynthEmotion] = useState("neutral");
  const [synthLanguage, setSynthLanguage] = useState("es");
  const [synthText, setSynthText] = useState("");
  const [synthFeedback, setSynthFeedback] = useState("");
  const [synthesizing, setSynthesizing] = useState(false);

  const [audioUrls, setAudioUrls] = useState({});
  const [confirmItem, setConfirmItem] = useState(null); // { type: 'ref' | 'gen', id, label }
  const [deletingItem, setDeletingItem] = useState(false);
  const mediaRecorderRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const timerRef = useRef(null);
  const pollRef = useRef(null);

  useEffect(() => {
    loadProjectData();
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
      stopMicVisualizer();
    };
  }, [project.id]);

  function stopMicVisualizer() {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevels(Array(14).fill(12));
  }

  function startMicVisualizer(stream) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      audioCtxRef.current = ctx;

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const bars = Array.from({ length: 14 }, (_, i) => {
          const val = data[i + 1] || 0;
          return Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
        });
        setMicLevels(bars);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      // Fallback silently if Web Audio is unavailable
    }
  }

  async function loadProjectData() {
    const [refs, gens] = await Promise.all([
      apiFetch(`/api/projects/${project.id}/references`, {}, token),
      apiFetch(`/api/projects/${project.id}/generations`, {}, token),
    ]);
    setReferences(refs);
    setGenerations(gens);
    if (refs.length > 0 && !refs.some((r) => String(r.id) === String(selectedRefId))) {
      setSelectedRefId(String(refs[0].id));
    } else if (refs.length === 0) {
      setSelectedRefId("");
    }
    const hasActive = gens.some((g) => g.status === "pending" || g.status === "processing");
    if (hasActive && !pollRef.current) {
      startPolling();
    }
  }

  function startPolling() {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      const gens = await apiFetch(`/api/projects/${project.id}/generations`, {}, token);
      setGenerations(gens);
      const stillRunning = gens.some((g) => g.status === "pending" || g.status === "processing");
      if (!stillRunning) {
        clearInterval(pollRef.current);
        pollRef.current = null;
        setSynthFeedback("");
      }
    }, 3000);
  }

  async function toggleRecording() {
    setRefFeedback({ msg: "", error: false });
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      stopMicVisualizer();
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      setRecordStatus("El micrófono requiere abrir la página en http://localhost:8001.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const mimeType = rec.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type: mimeType });
        setRecordedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
        setRecordStatus("Grabación lista. Escúchala o guárdala.");
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorderRef.current = rec;
      setRecordedBlob(null);
      setPreviewUrl("");
      setRecordSeconds(0);
      setRecordStatus("Habla claro de 6 a 12 s");
      rec.start(250);
      setRecording(true);
      startMicVisualizer(stream);
      timerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      const reasons = {
        NotAllowedError: "Permiso de micrófono denegado en el navegador.",
        NotFoundError: "No se encontró ningún micrófono conectado.",
        NotReadableError: "El micrófono está siendo usado por otra aplicación.",
      };
      setRecordStatus(reasons[err.name] || `No se pudo acceder al micrófono (${err.name || err.message}).`);
    }
  }

  function discardRecording() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setRecordedBlob(null);
    setPreviewUrl("");
    setRecordStatus("");
    setRecordSeconds(0);
  }

  async function handleSaveReference(e) {
    e.preventDefault();
    setRefFeedback({ msg: "", error: false });
    if (recording) {
      setRefFeedback({ msg: "Primero detén la grabación antes de guardar.", error: true });
      return;
    }
    let audioFile = refFile;
    if (!audioFile && recordedBlob) {
      const ext = recordedBlob.type.includes("ogg") ? "ogg" : "webm";
      audioFile = new File([recordedBlob], `grabacion.${ext}`, { type: recordedBlob.type });
    }
    if (!audioFile) {
      setRefFeedback({ msg: "Selecciona un archivo de audio o graba con el micrófono.", error: true });
      return;
    }

    const fd = new FormData();
    fd.append("project_id", project.id);
    fd.append("label", refLabel);
    fd.append("emotion_tag", refEmotion);
    fd.append("ref_text", refText);
    fd.append("file", audioFile);

    setSavingRef(true);
    try {
      const saved = await apiFetch("/api/voice/references", { method: "POST", body: fd }, token);
      setRefLabel("");
      setRefText("");
      setRefFile(null);
      discardRecording();
      setRefFeedback({ msg: `Voz "${saved.label}" guardada (${saved.duration_sec}s).`, error: false });
      await loadProjectData();
      setSelectedRefId(String(saved.id));
    } catch (err) {
      setRefFeedback({ msg: err.message, error: true });
    } finally {
      setSavingRef(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmItem) return;
    setDeletingItem(true);
    try {
      if (confirmItem.type === "ref") {
        await apiFetch(`/api/voice/references/${confirmItem.id}`, { method: "DELETE" }, token);
      } else {
        await apiFetch(`/api/voice/generations/${confirmItem.id}`, { method: "DELETE" }, token);
        setAudioUrls((prev) => {
          const copy = { ...prev };
          if (copy[confirmItem.id]) URL.revokeObjectURL(copy[confirmItem.id]);
          delete copy[confirmItem.id];
          return copy;
        });
      }
      setConfirmItem(null);
      await loadProjectData();
    } finally {
      setDeletingItem(false);
    }
  }

  async function handleSynthesize(e) {
    e.preventDefault();
    if (!selectedRefId) {
      setSynthFeedback("Primero selecciona o agrega una voz de referencia.");
      setRightTab("record");
      return;
    }
    setSynthesizing(true);
    setSynthFeedback("Encolando síntesis...");
    setRightTab("outputs");
    try {
      await apiFetch(
        "/api/voice/synthesize",
        {
          method: "POST",
          body: JSON.stringify({
            project_id: project.id,
            reference_id: Number(selectedRefId),
            text_content: synthText,
            emotion: synthEmotion,
            language: synthLanguage,
          }),
        },
        token
      );
      setSynthFeedback("Sintetizando en CPU (~2-3 min)...");
      await loadProjectData();
      startPolling();
    } catch (err) {
      setSynthFeedback(err.message);
    } finally {
      setSynthesizing(false);
    }
  }

  async function ensureAudioUrl(genId) {
    if (audioUrls[genId]) return audioUrls[genId];
    const blob = await fetchAudioBlob(genId, "wav", token);
    const url = URL.createObjectURL(blob);
    setAudioUrls((prev) => ({ ...prev, [genId]: url }));
    return url;
  }

  async function handleDownload(genId, format) {
    const blob = await fetchAudioBlob(genId, format, token);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `clon_voz_${genId}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const isProcessing = generations.some(
    (g) => g.status === "pending" || g.status === "processing"
  );

  return (
    <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_380px]">
      {/* COLUMNA CENTRAL: ESTUDIO */}
      <section className="flex min-h-0 flex-col justify-between overflow-y-auto p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">{project.name}</h2>
            <p className="text-xs text-zinc-400">
              {project.description || "Estudio de síntesis y clonación vocal"}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-zinc-300">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isProcessing || recording ? "animate-ping bg-fuchsia-400" : "bg-emerald-400"
              }`}
            />
            F5-TTS · Español
          </span>
        </div>

        {/* Mascot + Voice Selector */}
        <div className="my-5 flex flex-col items-center text-center">
          <div className="animate-float-slow relative mb-3 flex h-32 items-center justify-center">
            <div
              className={`absolute h-28 w-28 rounded-full blur-2xl transition-all duration-700 ${
                recording
                  ? "scale-125 bg-rose-500/30"
                  : isProcessing
                  ? "scale-125 animate-pulse bg-fuchsia-500/30"
                  : "bg-violet-500/20"
              }`}
            />
            <img
              src="/mascot.png"
              alt="Asistente IA"
              className="relative h-32 w-auto object-contain drop-shadow-[0_0_24px_rgba(167,139,250,0.45)]"
            />
          </div>

          <h3 className="text-xl font-bold text-white">Elige una Voz</h3>
          <p className="mt-0.5 text-xs text-zinc-400">
            Selecciona una muestra vocal o graba una nueva para sintetizar
          </p>

          <div className="mt-4 flex w-full max-w-2xl flex-wrap items-stretch justify-center gap-2.5">
            {references.map((ref) => {
              const selected = String(ref.id) === String(selectedRefId);
              return (
                <div
                  key={ref.id}
                  onClick={() => setSelectedRefId(String(ref.id))}
                  className={`group relative flex w-44 cursor-pointer flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                    selected
                      ? "border-violet-400/60 bg-white/[0.08] ring-1 ring-inset ring-violet-400/25 shadow-[0_8px_30px_rgba(139,92,246,0.18)]"
                      : "border-white/[0.08] bg-[#111116] hover:border-white/15 hover:bg-white/[0.05]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <Volume2 className={`h-4 w-4 ${selected ? "text-violet-400" : "text-zinc-500"}`} />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmItem({ type: "ref", id: ref.id, label: ref.label });
                      }}
                      title="Eliminar voz"
                      className="rounded-lg p-1 text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5">
                    <p className="truncate text-sm font-semibold text-white">{ref.label}</p>
                    <p className="font-mono text-[11px] tabular-nums text-zinc-400">
                      {ref.emotion_tag} · {ref.duration_sec}s
                    </p>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setRightTab("record")}
              className="flex w-44 flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-3.5 text-xs font-semibold text-zinc-300 transition hover:border-violet-400/50 hover:bg-white/[0.05] hover:text-white"
            >
              <Plus className="h-4 w-4 text-violet-400" />
              Nueva Voz
            </button>
          </div>
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSynthesize}
          className="mx-auto w-full max-w-2xl rounded-3xl border border-white/10 bg-[#111116]/90 p-4 shadow-2xl ring-1 ring-inset ring-white/[0.04] backdrop-blur-xl"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {EMOTIONS.map((em) => (
                <button
                  key={em.value}
                  type="button"
                  onClick={() => setSynthEmotion(em.value)}
                  className={`rounded-full px-3 py-1 text-[11px] font-medium transition ${
                    synthEmotion === em.value
                      ? "bg-white text-zinc-950 font-semibold"
                      : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                  }`}
                >
                  {em.label}
                </button>
              ))}
            </div>

            <select
              value={synthLanguage}
              onChange={(e) => setSynthLanguage(e.target.value)}
              className="rounded-full border border-white/10 bg-[#09090b] px-3 py-1 text-xs font-medium text-zinc-300 focus:outline-none"
            >
              <option value="es">Español</option>
              <option value="en">Inglés</option>
            </select>
          </div>

          <textarea
            rows={3}
            maxLength={500}
            required
            value={synthText}
            onChange={(e) => setSynthText(e.target.value)}
            placeholder="Escribe el texto que quieres sintetizar con la voz seleccionada..."
            className="w-full resize-none rounded-2xl border border-white/[0.08] bg-[#09090b] px-4 py-3 text-sm text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] tabular-nums text-zinc-500">
              {synthFeedback || `${synthText.length} / 500`}
            </span>
            <button
              type="submit"
              disabled={synthesizing}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2 text-xs font-semibold text-white shadow-[0_0_24px_rgba(139,92,246,0.4)] transition hover:brightness-110 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {synthesizing ? "Encolando..." : "Sintetizar Voz"}
            </button>
          </div>
        </form>
      </section>

      {/* COLUMNA DERECHA: HISTORIAL / GRABADOR */}
      <aside className="flex min-h-0 flex-col border-t border-white/[0.08] bg-[#0c0c10] lg:border-t-0 lg:border-l">
        <div className="border-b border-white/[0.08] p-3.5">
          <div className="grid grid-cols-2 gap-1 rounded-full border border-white/[0.08] bg-[#09090b] p-1">
            <button
              type="button"
              onClick={() => setRightTab("outputs")}
              className={`rounded-full py-1.5 text-xs font-semibold transition ${
                rightTab === "outputs"
                  ? "bg-white/12 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Audios ({generations.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab("record")}
              className={`rounded-full py-1.5 text-xs font-semibold transition ${
                rightTab === "record"
                  ? "bg-white/12 text-white"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              Grabar / Subir
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5">
          {rightTab === "outputs" ? (
            <div className="space-y-2.5">
              {generations.length === 0 ? (
                <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-6 text-center text-xs text-zinc-500">
                  Tus audios generados aparecerán aquí listos para reproducir o exportar.
                </div>
              ) : (
                generations.map((gen) => (
                  <div
                    key={gen.id}
                    className="group space-y-2 rounded-2xl border border-white/[0.08] bg-[#111116] p-3 transition hover:border-white/15"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[11px] text-zinc-400">
                        <span className="font-mono tabular-nums text-zinc-500">#{gen.id}</span>
                        <span className="font-medium text-zinc-200 capitalize">{gen.emotion}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            gen.status === "completed"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : gen.status === "failed"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {gen.status === "completed"
                            ? "Listo"
                            : gen.status === "failed"
                            ? "Error"
                            : "Procesando"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1">
                        {gen.status === "completed" && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleDownload(gen.id, "wav")}
                              title="Descargar WAV"
                              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-semibold text-zinc-200 transition hover:bg-white/12"
                            >
                              <Download className="h-2.5 w-2.5" />
                              WAV
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(gen.id, "mp3")}
                              title="Descargar MP3"
                              className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-1 text-[10px] font-semibold text-white transition hover:bg-violet-500"
                            >
                              <Download className="h-2.5 w-2.5" />
                              MP3
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setSynthText(gen.text_content)}
                          title="Reutilizar texto"
                          className="rounded-full p-1 text-zinc-500 transition hover:bg-white/10 hover:text-zinc-200"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmItem({ type: "gen", id: gen.id, label: `#${gen.id}` })}
                          title="Eliminar audio"
                          className="rounded-full p-1 text-zinc-500 transition hover:bg-rose-500/15 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <p className="line-clamp-2 text-xs leading-snug text-zinc-300">
                      {gen.text_content}
                    </p>

                    {(gen.status === "pending" || gen.status === "processing") && (
                      <div className="space-y-1.5 pt-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                          <div className="animate-indeterminate h-full w-2/5 rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500" />
                        </div>
                        <p className="text-[10px] text-zinc-400">Generando voz con F5-TTS...</p>
                      </div>
                    )}

                    {gen.status === "completed" && (
                      <WaveformPlayer
                        src={audioUrls[gen.id]}
                        onEnsureSrc={() => ensureAudioUrl(gen.id)}
                      />
                    )}

                    {gen.status === "failed" && gen.error_message && (
                      <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-[11px] text-rose-200">
                        {gen.error_message}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : (
            <form onSubmit={handleSaveReference} className="space-y-3.5">
              <div className="rounded-2xl border border-white/[0.08] bg-[#111116] p-4 text-center">
                <button
                  type="button"
                  onClick={toggleRecording}
                  className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full transition ${
                    recording
                      ? "bg-rose-600 text-white shadow-[0_0_28px_rgba(244,63,94,0.65)]"
                      : "bg-gradient-to-tr from-violet-600 to-fuchsia-600 text-white shadow-[0_0_20px_rgba(139,92,246,0.4)] hover:scale-105"
                  }`}
                >
                  {recording ? <Square className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>

                {/* Live mic level visualizer */}
                {recording && (
                  <div className="mx-auto mt-3 flex h-7 max-w-[180px] items-center justify-center gap-1">
                    {micLevels.map((lvl, idx) => (
                      <span
                        key={idx}
                        style={{ height: `${Math.max(4, Math.round((lvl / 100) * 26))}px` }}
                        className="w-1 rounded-full bg-gradient-to-t from-rose-500 to-fuchsia-400 transition-all duration-75"
                      />
                    ))}
                  </div>
                )}

                <p className="mt-2.5 font-mono text-xs font-semibold tabular-nums text-white">
                  {recording ? `Grabando ${formatSeconds(recordSeconds)}` : "Toca para grabar tu voz"}
                </p>
                {recordStatus && <p className="mt-1 text-[11px] text-zinc-400">{recordStatus}</p>}
              </div>

              {previewUrl && (
                <div className="space-y-2">
                  <WaveformPlayer src={previewUrl} />
                  <button
                    type="button"
                    onClick={discardRecording}
                    className="flex w-full items-center justify-center gap-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Descartar grabación
                  </button>
                </div>
              )}

              <label className="block text-xs text-zinc-300">
                Nombre de la voz
                <input
                  type="text"
                  required
                  value={refLabel}
                  onChange={(e) => setRefLabel(e.target.value)}
                  placeholder="Ej. Voz Tutora"
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-zinc-300">
                Emoción base
                <select
                  value={refEmotion}
                  onChange={(e) => setRefEmotion(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                >
                  {EMOTIONS.map((em) => (
                    <option key={em.value} value={em.value}>
                      {em.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs text-zinc-300">
                ¿Qué dices en el audio? (opcional)
                <input
                  type="text"
                  maxLength={300}
                  value={refText}
                  onChange={(e) => setRefText(e.target.value)}
                  placeholder="Mejora la naturalidad..."
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3 py-2 text-xs text-white focus:border-violet-500 focus:outline-none"
                />
              </label>

              <label className="block text-xs text-zinc-300">
                O sube un archivo (WAV, MP3, OGG)
                <input
                  type="file"
                  accept="audio/*"
                  onChange={(e) => setRefFile(e.target.files?.[0] || null)}
                  className="mt-1 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3 py-1.5 text-xs text-zinc-300 file:mr-2 file:rounded-full file:border-0 file:bg-violet-600 file:px-3 file:py-1 file:text-[11px] file:font-semibold file:text-white"
                />
              </label>

              {refFeedback.msg && (
                <p
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    refFeedback.error
                      ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
                      : "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                  }`}
                >
                  {refFeedback.msg}
                </p>
              )}

              <button
                type="submit"
                disabled={savingRef}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2.5 text-xs font-semibold text-white shadow-[0_0_18px_rgba(139,92,246,0.35)] hover:brightness-110 disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                {savingRef ? "Guardando..." : "Guardar Voz en Proyecto"}
              </button>
            </form>
          )}
        </div>
      </aside>

      <ConfirmModal
        open={Boolean(confirmItem)}
        title={confirmItem?.type === "ref" ? "Eliminar voz de referencia" : "Eliminar audio generado"}
        message={
          confirmItem?.type === "ref"
            ? `¿Seguro que deseas eliminar la voz "${confirmItem?.label}"?`
            : `¿Seguro que deseas eliminar el audio ${confirmItem?.label}? Esta acción borrará el archivo permanentemente.`
        }
        loading={deletingItem}
        onCancel={() => setConfirmItem(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
