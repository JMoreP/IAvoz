import { useEffect, useRef, useState } from "react";
import { Play, Pause, Loader2 } from "lucide-react";

const BARS = [
  28, 52, 78, 42, 24, 64, 92, 66, 36, 72, 96, 76, 44, 26, 56, 86, 62, 34, 68, 46,
];

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function WaveformPlayer({ src, onEnsureSrc }) {
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const onTime = () => setCurrentTime(el.currentTime);
    const onMeta = () => setDuration(el.duration || 0);
    const onEnd = () => setPlaying(false);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("ended", onEnd);
    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onMeta);
      el.removeEventListener("ended", onEnd);
    };
  }, [src]);

  async function togglePlay() {
    if (!src && onEnsureSrc) {
      setLoading(true);
      try {
        const url = await onEnsureSrc();
        if (url && audioRef.current) {
          audioRef.current.src = url;
          await audioRef.current.play();
          setPlaying(true);
        }
      } finally {
        setLoading(false);
      }
      return;
    }

    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
    } else {
      await el.play();
      setPlaying(true);
    }
  }

  function handleSeek(idx) {
    const el = audioRef.current;
    if (!el || !duration) return;
    el.currentTime = ((idx + 0.5) / BARS.length) * duration;
  }

  const progress = duration > 0 ? currentTime / duration : 0;

  return (
    <div className="flex h-10 items-center gap-2.5 rounded-full border border-white/10 bg-[#09090b]/90 px-1.5 pr-3.5 ring-1 ring-inset ring-white/[0.04] backdrop-blur-xl">
      <audio ref={audioRef} src={src || undefined} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        disabled={loading}
        title={playing ? "Pausar" : "Reproducir"}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white shadow-[0_0_12px_rgba(139,92,246,0.5)] transition hover:scale-105 disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : playing ? (
          <Pause className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
        )}
      </button>

      <div className="flex flex-1 items-center gap-[3px]">
        {BARS.map((heightPct, idx) => {
          const active = idx / BARS.length <= progress;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleSeek(idx)}
              style={{ height: `${Math.max(7, Math.round((heightPct / 100) * 20))}px` }}
              className={`w-[2.5px] flex-1 rounded-full transition-all ${
                active
                  ? "bg-gradient-to-t from-violet-400 to-fuchsia-300"
                  : "bg-zinc-600/70 hover:bg-zinc-400"
              }`}
            />
          );
        })}
      </div>

      <span className="shrink-0 font-mono text-[11px] font-medium tabular-nums text-zinc-300">
        {formatTime(playing || currentTime > 0 ? currentTime : duration)}
      </span>
    </div>
  );
}
