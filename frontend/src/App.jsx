import { useEffect, useState } from "react";
import { apiFetch } from "./api";
import AuthView from "./components/AuthView";
import ConfirmModal from "./components/ConfirmModal";
import EthicsModal from "./components/EthicsModal";
import SidebarProjects from "./components/SidebarProjects";
import VoiceStudio from "./components/VoiceStudio";

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem("ia_voz_token"));
  const [user, setUser] = useState(null);
  const [ethics, setEthics] = useState({ signed: false, version: "v1.0" });
  const [ethicsOpen, setEthicsOpen] = useState(false);
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [projectToDelete, setProjectToDelete] = useState(null);
  const [deletingProject, setDeletingProject] = useState(false);

  useEffect(() => {
    if (!token) return;
    (async () => {
      try {
        const me = await apiFetch("/api/auth/me", {}, token);
        setUser(me);
        await refreshAppState(token);
      } catch {
        localStorage.removeItem("ia_voz_token");
        setToken(null);
        setUser(null);
      }
    })();
  }, [token]);

  async function refreshAppState(activeToken = token) {
    const [eth, projs] = await Promise.all([
      apiFetch("/api/ethics/status", {}, activeToken),
      apiFetch("/api/projects", {}, activeToken),
    ]);
    setEthics(eth);
    setProjects(projs);
    if (projs.length > 0) {
      setActiveProjectId((prev) =>
        prev && projs.some((p) => p.id === prev) ? prev : projs[0].id
      );
    } else {
      setActiveProjectId(null);
    }
  }

  function handleAuthenticated(data) {
    localStorage.setItem("ia_voz_token", data.access_token);
    setToken(data.access_token);
    setUser(data.user);
  }

  function handleLogout() {
    localStorage.removeItem("ia_voz_token");
    setToken(null);
    setUser(null);
    setProjects([]);
    setActiveProjectId(null);
  }

  async function handleCreateProject(name, description) {
    const created = await apiFetch(
      "/api/projects",
      { method: "POST", body: JSON.stringify({ name, description }) },
      token
    );
    await refreshAppState(token);
    setActiveProjectId(created.id);
  }

  async function confirmDeleteProject() {
    if (!projectToDelete) return;
    setDeletingProject(true);
    try {
      await apiFetch(`/api/projects/${projectToDelete.id}`, { method: "DELETE" }, token);
      setProjectToDelete(null);
      await refreshAppState(token);
    } finally {
      setDeletingProject(false);
    }
  }

  const activeProject = projects.find((p) => p.id === activeProjectId) || null;

  return (
    <div className="relative min-h-screen bg-[#09090b] text-zinc-100">
      {/* Subtle studio ambient light */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-48 left-1/3 h-96 w-96 rounded-full bg-violet-600/12 blur-[150px]" />
        <div className="absolute bottom-0 right-1/4 h-80 w-80 rounded-full bg-fuchsia-600/10 blur-[150px]" />
      </div>

      {!user ? (
        <main className="relative z-10 flex min-h-screen items-center justify-center p-5">
          <AuthView onAuthenticated={handleAuthenticated} />
        </main>
      ) : (
        <div className="relative z-10 mx-auto min-h-screen max-w-[1600px] lg:grid lg:h-screen lg:grid-cols-[260px_1fr] lg:overflow-hidden">
          <SidebarProjects
            projects={projects}
            activeProjectId={activeProjectId}
            onSelectProject={setActiveProjectId}
            onCreateProject={handleCreateProject}
            onDeleteProject={(proj) => setProjectToDelete(proj)}
            user={user}
            ethics={ethics}
            onOpenEthics={() => setEthicsOpen(true)}
            onLogout={handleLogout}
          />

          <div className="flex min-h-0 flex-col">
            {!ethics.signed && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/20 bg-amber-500/[0.07] px-6 py-2.5 text-xs text-amber-200">
                <span>
                  <strong className="font-semibold">Consentimiento ético pendiente:</strong> Firma
                  la autorización de uso vocal para habilitar la síntesis.
                </span>
                <button
                  type="button"
                  onClick={() => setEthicsOpen(true)}
                  className="rounded-full bg-amber-400 px-3.5 py-1 text-xs font-semibold text-zinc-950 transition hover:bg-amber-300"
                >
                  Firmar acuerdo
                </button>
              </div>
            )}

            {activeProject ? (
              <VoiceStudio project={activeProject} token={token} />
            ) : (
              <div className="flex flex-1 items-center justify-center p-10 text-center text-sm text-zinc-500">
                Crea o selecciona un proyecto en el panel izquierdo para comenzar.
              </div>
            )}
          </div>
        </div>
      )}

      <EthicsModal
        open={ethicsOpen}
        onClose={() => setEthicsOpen(false)}
        user={user}
        token={token}
        onSigned={() => refreshAppState(token)}
      />

      <ConfirmModal
        open={Boolean(projectToDelete)}
        title="Eliminar proyecto"
        message={
          projectToDelete
            ? `¿Seguro que deseas eliminar "${projectToDelete.name}"? Se borrarán también sus voces y audios generados.`
            : ""
        }
        loading={deletingProject}
        onCancel={() => setProjectToDelete(null)}
        onConfirm={confirmDeleteProject}
      />
    </div>
  );
}
