import { useState } from "react";
import { LogIn, UserPlus } from "lucide-react";
import { apiFetch } from "../api";

export default function AuthView({ onAuthenticated }) {
  const [mode, setMode] = useState("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { full_name: fullName, email, password };
      const data = await apiFetch(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      onAuthenticated(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-3xl border border-white/[0.08] bg-[#111116]/90 p-8 shadow-[0_24px_80px_rgba(0,0,0,0.6)] ring-1 ring-inset ring-white/[0.04] backdrop-blur-2xl">
      <div className="mb-7 flex flex-col items-center text-center">
        <div className="animate-float-slow relative mb-3 flex h-24 items-center justify-center">
          <div className="absolute h-20 w-20 rounded-full bg-violet-500/20 blur-2xl" />
          <img
            src="/mascot.png"
            alt="VozIA Studio"
            className="relative h-24 w-auto object-contain drop-shadow-[0_0_20px_rgba(167,139,250,0.45)]"
          />
        </div>
        <h2 className="text-xl font-bold text-white">VozIA Studio</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Plataforma de clonación y síntesis vocal en español
        </p>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-full border border-white/[0.08] bg-[#09090b] p-1">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError("");
          }}
          className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition ${
            mode === "login"
              ? "bg-white/12 text-white shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <LogIn className="h-3.5 w-3.5" />
          Iniciar Sesión
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setError("");
          }}
          className={`flex items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold transition ${
            mode === "register"
              ? "bg-white/12 text-white shadow-sm"
              : "text-zinc-400 hover:text-zinc-200"
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" />
          Registrarse
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" && (
          <label className="block text-xs font-medium text-zinc-300">
            Nombre completo
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ej. Ana Pérez"
              className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-violet-500 focus:outline-none"
            />
          </label>
        )}

        <label className="block text-xs font-medium text-zinc-300">
          Correo electrónico
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="tu@correo.com"
            className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-violet-500 focus:outline-none"
          />
        </label>

        <label className="block text-xs font-medium text-zinc-300">
          Contraseña {mode === "register" && "(mín. 6 caracteres)"}
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1.5 w-full rounded-xl border border-white/[0.08] bg-[#09090b] px-3.5 py-2.5 text-sm text-white placeholder-zinc-600 focus:border-violet-500 focus:outline-none"
          />
        </label>

        {error && (
          <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(139,92,246,0.35)] transition hover:brightness-110 disabled:opacity-50"
        >
          {loading ? "Procesando..." : mode === "login" ? "Entrar al Estudio" : "Crear Cuenta"}
        </button>
      </form>
    </div>
  );
}
