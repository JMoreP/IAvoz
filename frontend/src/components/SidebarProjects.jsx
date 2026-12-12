import { useState } from "react";
import { FolderPlus, Trash2, Folder, ShieldCheck, ShieldAlert, LogOut, Plus } from "lucide-react";

export default function SidebarProjects({
  projects,
  activeProjectId,
  onSelectProject,
  onCreateProject,
  onDeleteProject,
  user,
  ethics,
  onOpenEthics,
  onLogout,
}) {
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      await onCreateProject(name, description);
      setName("");
      setDescription("");
      setShowNew(false);
    } finally {
      setCreating(false);
    }
  }

  return (
    <aside className="flex h-full flex-col justify-between border-b border-white/[0.08] bg-[#0c0c10] p-4 lg:border-r lg:border-b-0">
      <div className="space-y-4">
        {/* Brand */}
        <div className="flex items-center gap-2.5 px-1 pt-1">
          <img
            src="/mascot.png"
            alt="VozIA Studio"
            className="h-8 w-auto object-contain drop-shadow-[0_0_10px_rgba(167,139,250,0.4)]"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">VozIA Studio</p>
            <p className="text-[11px] text-zinc-500">F5-TTS · Español</p>
          </div>
        </div>

        {/* New project button */}
        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.06] py-2 text-xs font-semibold text-white transition hover:bg-white/[0.1]"
        >
          <Plus className="h-3.5 w-3.5" />
          Nuevo Proyecto
        </button>

        {showNew && (
          <form onSubmit={handleSubmit} className="space-y-2 rounded-2xl border border-white/[0.08] bg-[#09090b] p-3">
            <input
              type="text"
              required
              maxLength={150}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nombre del proyecto..."
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
            />
            <input
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Descripción (opcional)"
              className="w-full rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={creating}
              className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Guardar
            </button>
          </form>
        )}

        {/* Projects list */}
        <div>
          <p className="mb-2 px-2 text-[10px] font-semibold tracking-wider text-zinc-500 uppercase">
            Proyectos
          </p>
          <ul className="space-y-1">
            {projects.map((proj) => {
              const active = proj.id === activeProjectId;
              return (
                <li
                  key={proj.id}
                  onClick={() => onSelectProject(proj.id)}
                  className={`group flex cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition ${
                    active
                      ? "bg-white/[0.09] font-semibold text-white ring-1 ring-inset ring-white/10"
                      : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Folder className={`h-4 w-4 shrink-0 ${active ? "text-violet-400" : "text-zinc-500"}`} />
                    <span className="truncate text-xs">{proj.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteProject(proj);
                    }}
                    title="Eliminar proyecto"
                    className="rounded-lg p-1 text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Bottom user & ethics */}
      <div className="mt-6 space-y-2 border-t border-white/[0.08] pt-4">
        <button
          type="button"
          onClick={onOpenEthics}
          className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition ${
            ethics.signed
              ? "border-emerald-500/20 bg-emerald-500/[0.07] text-emerald-300 hover:bg-emerald-500/10"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/15"
          }`}
        >
          <span className="flex items-center gap-2">
            {ethics.signed ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            Consentimiento ético
          </span>
          <span className="text-[10px] font-semibold uppercase">{ethics.signed ? "Activo" : "Firmar"}</span>
        </button>

        {user && (
          <div className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-2 ring-1 ring-inset ring-white/[0.06]">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-white">{user.full_name}</p>
              <p className="truncate text-[10px] text-zinc-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Cerrar sesión"
              className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-500/15 hover:text-rose-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
