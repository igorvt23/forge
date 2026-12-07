import { ProjectDetailsDialog } from "../components/ProjectDetailsDialog";
import { apiRequest } from "../api/client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { DemoRoomContext, type DemoRoom, type DemoRoomContextValue, type DemoProject, type RunningTimer } from '../demo/DemoRoomContext';
import { RoomToolbarContext } from './RoomToolbar';
import { Icon } from '../components/Icon';
import { roleLabels } from './audit';

export function CloudRoomProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [rooms, setRooms] = useState<{ id: string; name: string; role: string }[]>([]);
  const [room, setRoom] = useState<DemoRoom | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [timerProjectId, setTimerProjectId] = useState<string | null>(null);
  const [activeTimer, setActiveTimer] = useState<RunningTimer | null>(null);
  const [admin, setAdmin] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const operationPending = useRef(false);
  const revision = useRef(0);
  const api = useCallback(async (path: string, body?: unknown) => {
    return apiRequest(user!, '/rooms' + path, body);
  }, [user]);
  async function load() {
    if (operationPending.current) return;
    operationPending.current = true; revision.current += 1; setBusy(true);
    try {
      setError('');
      setAdmin((await user!.getIdTokenResult()).claims.admin === true);
      const available = await api(''); setRooms(available);
      const selected = available.find((item: { id: string }) => item.id === room?.id) ?? available[0];
      if (selected) { const state = await api(`/${selected.id}/state`); setRoom({ id: selected.id, name: selected.name, role: state.role, projects: state.projects ?? [], columns: state.columns, boardVersion: state.boardVersion ?? 0 }); setActiveTimer(state.timer ?? null); }
      else setRoom(null);
    }
    catch { setError('Não foi possível carregar as salas. Confira a conexão e a configuração da API.'); }
    finally { operationPending.current = false; setBusy(false); }
  }
  useEffect(() => { void load(); }, [user?.uid]);
  useEffect(() => {
    if (!room) return;
    const roomId = room.id;
    let disposed = false;
    let refreshing = false;
    const refresh = async () => {
      if (document.visibilityState === 'hidden' || operationPending.current || refreshing) return;
      const expectedRevision = revision.current; refreshing = true;
      try {
        const state = await api(`/${roomId}/state`);
        if (!disposed && !operationPending.current && revision.current === expectedRevision) {
          setRoom(current => current?.id === roomId ? { ...current, role: state.role, projects: state.projects, columns: state.columns, boardVersion: state.boardVersion } : current);
          setActiveTimer(state.timer ?? null);
        }
      } catch { if (!disposed) setError('A sincronização com a sala falhou. Clique em Atualizar para tentar novamente.'); }
      finally { refreshing = false; }
    };
    const interval = setInterval(() => void refresh(), 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => { disposed = true; clearInterval(interval); document.removeEventListener('visibilitychange', refresh); };
  }, [room?.id, api]);
  async function select(id: string) {
    if (operationPending.current) return;
    operationPending.current = true; revision.current += 1;
    setBusy(true); setError('');
    try { const selected = rooms.find(item => item.id === id)!; const state = await api(`/${id}/state`); setRoom({ id, name: selected.name, role: state.role, projects: state.projects ?? [], columns: state.columns, boardVersion: state.boardVersion ?? 0 }); setActiveTimer(state.timer ?? null); }
    catch (failure) { setError((failure as Error).message); }
    finally { operationPending.current = false; setBusy(false); }
  }
  async function command(projectId: string, body: Record<string, unknown>) {
    if (!room || operationPending.current) return false;
    operationPending.current = true; revision.current += 1;
    setBusy(true); setError('');
    try {
      const project: DemoProject = await api(`/${room.id}/projects/${projectId}`, body);
      setRoom(current => current && current.id === room.id ? { ...current, projects: [project, ...current.projects.filter(item => item.id !== project.id)] } : current);
      if (project.openTimers?.[user!.uid]) setActiveTimer({ roomId: room.id, projectId, startedAt: project.openTimers[user!.uid] });
      else setActiveTimer(current => current?.roomId === room.id && current.projectId === projectId ? null : current);
      return true;
    } catch (failure) { setError((failure as Error).message); return false; }
    finally { operationPending.current = false; setBusy(false); }
  }
  async function leaveRoom() {
    if (!room || operationPending.current) return;
    operationPending.current = true; revision.current += 1; setBusy(true); setError('');
    try {
      await api(`/${room.id}/leave`, {});
      setRooms(current => current.filter(item => item.id !== room.id)); setRoom(null); setTimerProjectId(null);
    } catch (failure) { setError((failure as Error).message); }
    finally { operationPending.current = false; setBusy(false); }
  }
  async function createRoom(event: React.FormEvent) {
    event.preventDefault();
    if (operationPending.current) return;
    operationPending.current = true; revision.current += 1; setBusy(true); setError('');
    try {
      const created = await api('', { name: name.trim() });
      setRooms(current => [...current, created]);
      setRoom({ id: created.id, name: created.name, role: created.role, projects: [] }); setName(''); setCreatingRoom(false);
    } catch (failure) { setError((failure as Error).message); }
    finally { operationPending.current = false; setBusy(false); }
  }
  async function saveColumns(columns: import('../demo/DemoRoomContext').BoardColumn[], targetColumnId: string) {
    if (!room || operationPending.current) return false;
    operationPending.current = true; revision.current += 1; setBusy(true); setError('');
    try {
      const result = await api(`/${room.id}/board`, { columns, version: room.boardVersion ?? 0, targetColumnId });
      const projects = await api(`/${room.id}/projects`);
      setRoom(current => current?.id === room.id ? { ...current, columns: result.columns, boardVersion: result.version, projects } : current);
      return true;
    } catch (failure) { setError((failure as Error).message); return false; }
    finally { operationPending.current = false; setBusy(false); }
  }
  const value: DemoRoomContextValue | null = room ? {
    room, userId: user?.uid, activeTimer, saveColumns,
    ...(room.role === 'admin' ? { admin: { roomId: room.id, api } } : {}),
    timerAction: (id, action, endedAt) => command(id, { action: action === "start" ? "timer-start" : "timer-stop", ...(endedAt ? { endedAt } : {}) }),
    role: (room.role ?? rooms.find(item => item.id === room.id)?.role) as "worker" | "manager" | "admin",
    createProject: async (name, description, options) => { const id = crypto.randomUUID(); return await command(id, { action: 'create', name, description, ...options }) ? id : ''; },
    updateProject: (id, details) => command(id, { action: 'update', ...details }),
    archiveProject: (id, restore = false) => command(id, { action: restore ? 'restore' : 'archive' }),
    moveProject: (id, columnId) => command(id, { action: 'move', columnId }),
    startProject: id => command(id, { action: 'start' }),
    pauseProject: (id, reason) => command(id, { action: 'pause', reason }),
    resumeProject: id => command(id, { action: 'resume' }),
    addActivity: (id, title) => command(id, { action: 'add-activity', title, activityId: crypto.randomUUID() }),
    toggleActivity: async (id, activityId) => { const activity = room.projects.find(item => item.id === id)?.activities.find(item => item.id === activityId); await command(id, { action: 'set-activity', activityId, completed: !activity?.completedAt }); },
  } : null;
  const timerProject = room?.projects.find(project => project.id === timerProjectId);
  const showCreate = admin && (creatingRoom || rooms.length === 0);
  const toolbar = <div className="room-toolbar-stack">
    <section className="room-toolbar" aria-label="Sala na nuvem">
      <label className="room-select">
        <span>Sala</span>
        <select disabled={busy} value={room?.id ?? ''} onChange={event => void select(event.target.value)}>
          <option value="" disabled>Selecione uma sala</option>
          {rooms.map(item => <option key={item.id} value={item.id}>{item.name} · {roleLabels[item.role] ?? item.role}</option>)}
        </select>
      </label>
      <span className={'sync-indicator' + (busy ? ' is-busy' : error ? ' is-error' : '')} role={busy ? 'status' : undefined}>{busy ? 'Sincronizando…' : error ? 'Falha na sincronização' : room ? 'Sincronizado' : 'Sem sala'}</span>
      <div className="room-toolbar-actions">
        <button className="subtle-button" type="button" disabled={busy} onClick={() => void (room ? select(room.id) : load())}><Icon name="refresh" size={15} /> Atualizar</button>
        {admin && rooms.length > 0 && <button className="subtle-button" type="button" disabled={busy} aria-expanded={creatingRoom} onClick={() => setCreatingRoom(value => !value)}><Icon name="plus" size={15} /> Nova sala</button>}
        {room && <button className="subtle-button" type="button" disabled={busy} onClick={() => { if (window.confirm(`Sair da sala "${room.name}"? Projetos e histórico continuam na sala; voltar exige novo convite.`)) void leaveRoom(); }}><Icon name="logout" size={15} /> Sair desta sala</button>}
      </div>
      {showCreate && <form className="room-create-form" onSubmit={createRoom}>
        <label className="field">Nova sala<input disabled={busy} value={name} required maxLength={200} placeholder="Ex.: Produção 2027" onChange={event => setName(event.target.value)} /></label>
        <button className="button button-primary" disabled={busy || !name.trim()}>Criar sala</button>
      </form>}
      {!room && !error && !busy && <p className="room-toolbar-note">{admin ? 'Crie ou selecione uma sala para cadastrar seus projetos.' : 'Você ainda não participa de nenhuma sala. Peça um convite ao admin.'}</p>}
      {error && <p className="inline-feedback is-error" role="alert">{error}</p>}
    </section>
    {activeTimer && <section className="timer-banner" role="status">
      <span className="timer-banner-icon"><Icon name="clock" size={18} /></span>
      <p>Sessão de cronômetro aberta desde <strong>{new Date(activeTimer.startedAt).toLocaleString('pt-BR')}</strong>. Revise o período ao retornar.</p>
      <button className="subtle-button" type="button" disabled={busy} onClick={async () => { if (room?.id !== activeTimer.roomId) await select(activeTimer.roomId); setTimerProjectId(activeTimer.projectId); }}>Abrir projeto com cronômetro</button>
    </section>}
  </div>;
  return <RoomToolbarContext.Provider value={toolbar}>
    <DemoRoomContext.Provider value={value}>{children}{timerProject && <ProjectDetailsDialog key={timerProject.id} project={timerProject} onClose={() => setTimerProjectId(null)} />}</DemoRoomContext.Provider>
  </RoomToolbarContext.Provider>;
}
