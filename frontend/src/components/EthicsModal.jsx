import { useEffect, useRef, useState } from "react";
import { FileSignature, Eraser, X } from "lucide-react";
import { apiFetch } from "../api";

export default function EthicsModal({ open, onClose, user, token, onSigned }) {
  const canvasRef = useRef(null);
  const [signerName, setSignerName] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open && user) {
      setSignerName(user.full_name || "");
      setError("");
    }
  }, [open, user]);

  if (!open) return null;

  function getPos(evt) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) * canvas.width) / rect.width,
      y: ((evt.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function handlePointerDown(e) {
    const ctx = canvasRef.current.getContext("2d");
    const p = getPos(e);
    setDrawing(true);
    setHasDrawn(true);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }

  function handlePointerMove(e) {
    if (!drawing) return;
    const ctx = canvasRef.current.getContext("2d");
    const p = getPos(e);
    ctx.strokeStyle = "#c084fc";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!hasDrawn) {
      setError("Por favor dibuja tu firma en el recuadro.");
      return;
    }
    setSaving(true);
    try {
      await apiFetch(
        "/api/ethics/sign",
        {
          method: "POST",
          body: JSON.stringify({
            signer_name: signerName,
            signature_data: canvasRef.current.toDataURL("image/png"),
            accepted_authorization: accepted,
          }),
        },
        token
      );
      onSigned();
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-[#111116] p-6 shadow-2xl ring-1 ring-inset ring-white/[0.04]">
        <div className="mb-4 flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <FileSignature className="h-5 w-5 text-violet-400" />
            <div>
              <h3 className="text-base font-bold text-white">
                Acuerdo de Uso Ético y Consentimiento
              </h3>
              <p className="text-xs text-zinc-400">Autorización responsable de uso vocal</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mb-4 rounded-2xl border border-white/[0.08] bg-[#09090b] p-3.5 text-xs leading-relaxed text-zinc-300">
          Declaro bajo mi responsabilidad que cuento con el consentimiento explícito del titular de
          cualquier voz utilizada en esta plataforma. Entiendo que está prohibido usar la clonación
          vocal para suplantación de identidad o fraude.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-xs font-medium text-zinc-300">
            Nombre completo del firmante
            <input
              type="text"
              required
              minLength={2}
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none"
            />
          </label>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs text-zinc-400">
              <span>Firma manuscrita:</span>
              <button
                type="button"
                onClick={clearCanvas}
                className="flex items-center gap-1 rounded-full border border-white/10 px-2.5 py-1 text-[11px] hover:bg-white/10"
              >
                <Eraser className="h-3 w-3" />
                Limpiar
              </button>
            </div>
            <canvas
              ref={canvasRef}
              width={460}
              height={130}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => setDrawing(false)}
              onPointerLeave={() => setDrawing(false)}
              className="h-32 w-full cursor-crosshair touch-none rounded-2xl border border-dashed border-white/15 bg-[#09090b]"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-zinc-200">
            <input
              type="checkbox"
              required
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-black text-violet-600"
            />
            Acepto los términos éticos y certifico autorización de uso vocal.
          </label>

          {error && (
            <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/10"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2 text-xs font-semibold text-white shadow-[0_0_18px_rgba(139,92,246,0.35)] hover:brightness-110 disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Firmar y Guardar"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
