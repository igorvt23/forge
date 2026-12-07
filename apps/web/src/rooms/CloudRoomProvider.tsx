import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { DemoRoomContext, type DemoRoom, type DemoRoomContextValue, type DemoProject } from '../demo/DemoRoomContext';
import { RoomAdminPanel } from './RoomAdminPanel';

export function CloudRoomProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [rooms, setRooms] = useState<{ id: string; name: string; role: string }[]>([]);
  const [room, setRoom] = useState<DemoRoom | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [admin, setAdmin] = useState(false);
  const operationPending = useRef(false);
  const api = useCallback(async (path: string, body?: unknown) => {
    const token = await user!.getIdToken();
    const response = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/v1/rooms${path}`, {
      method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json().catch(() => { throw new Error('A API retornou uma resposta inválida. Confira se ela está iniciada.'); });
    if (!response.ok) throw new Error(payload.message ?? 'Não foi possível processar a operação.');
    return payload;
  }, [user]);
  async function load() {
    if (operationPending.current) return;
    operationPending.current = true; setBusy(true);
    try {
      setError('');
      setAdmin((await user!.getIdTokenResult()).claims.admin === true);
      const available = await api(''); setRooms(available);
      const selected = available.find((item: { id: string }) => item.id === room?.id) ?? available[0];
      if (selected) { const projects = await api(`/${selected.id}/projects`); setRoom({ id: selected.id, name: selected.name, projects }); }
      else setRoom(null);
    }
    catch { setError('Não foi possível carregar as salas. Confira a conexão e a configuração da API.'); }
    finally { operationPending.current = false; setBusy(false); }
  }
  useEffect(() => { void load(); }, [user?.uid]);
  async function select(id: string) {
    if (operationPending.current) return;
    operationPending.current = true;
    setBusy(true); setError('');
    try { const selected = rooms.find(item => item.id === id)!; const projects = await api(`/${id}/projects`); setRoom({ id, name: selected.name, projects }); }
    catch (failure) { setError((failure as Error).message); }
    finally { operationPending.current = false; setBusy(false); }
  }
  async function command(projectId: string, body: Record<string, unknown>) {
    if (!room || operationPending.current) return false;
    operationPending.current = true;
    setBusy(true); setError('');
    try {
      const project: DemoProject = await api(`/${room.id}/projects/${projectId}`, body);
      setRoom(current => current && current.id === room.id ? { ...current, projects: [project, ...current.projects.filter(item => item.id !== project.id)] } : current);
      return true;
    } catch (failure) { setError((failure as Error).message); return false; }
    finally { operationPending.current = false; setBusy(false); }
  }
  async function createRoom(event: React.FormEvent) {
    event.preventDefault();
    if (operationPending.current) return;
    operationPending.current = true; setBusy(true); setError('');
    try {
      const created = await api('', { name: name.trim() });
      setRooms(current => [...current, created]);
      setRoom({ id: created.id, name: created.name, projects: [] }); setName('');
    } catch (failure) { setError((failure as Error).message); }
    finally { operationPending.current = false; setBusy(false); }
  }
  const value: DemoRoomContextValue | null = room ? {
    room,
    role: rooms.find(item => item.id === room.id)?.role as "worker" | "manager" | "admin",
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
  return <>
    <section className="panel" aria-label="Sala na nuvem" style={{ padding: '1rem' }}>
      <label>Sala <select disabled={busy} value={room?.id ?? ''} onChange={event => void select(event.target.value)}><option value="" disabled>Selecione uma sala</option>{rooms.map(item => <option key={item.id} value={item.id}>{item.name} · {item.role}</option>)}</select></label>
      <button type="button" disabled={busy} onClick={() => void (room ? select(room.id) : load())}>Atualizar</button>
      {admin && <form onSubmit={createRoom}><label>Nova sala <input disabled={busy} value={name} required maxLength={200} onChange={event => setName(event.target.value)} /></label><button disabled={busy || !name.trim()}>Criar sala</button></form>}
      {!room && !error && <p>Crie ou selecione uma sala para cadastrar seus projetos.</p>}
      {busy && <p role="status">Sincronizando…</p>}{error && <p role="alert">{error}</p>}
      {room && rooms.find(item => item.id === room.id)?.role === 'admin' && <RoomAdminPanel key={room.id} roomId={room.id} api={api} />}
    </section>
    <DemoRoomContext.Provider value={value}>{children}</DemoRoomContext.Provider>
  </>;
}
