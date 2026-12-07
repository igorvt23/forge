import { useState, type FormEvent } from 'react';
import { useDemoRoom } from '../demo/DemoRoomContext';
import { ProjectFields } from './ProjectFields';

export function ProjectCreate({ onCreated, initialPlannedDate = '', label = 'Novo projeto' }: { onCreated: (id: string) => void; initialPlannedDate?: string; label?: string }) {
  const context = useDemoRoom();
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState({ name: '', description: '', priority: 100, color: '#F5A623', plannedDate: initialPlannedDate });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!context || busy || !fields.name.trim()) return;
    setBusy(true); setError('');
    try {
      const id = await context.createProject(fields.name.trim(), fields.description.trim(), { priority: fields.priority, color: fields.color, plannedDate: fields.plannedDate || null });
      if (!id) { setError('Não foi possível criar o projeto. Confira a mensagem da sala e tente novamente.'); return; }
      setFields({ name: '', description: '', priority: 100, color: '#F5A623', plannedDate: initialPlannedDate }); setOpen(false); onCreated(id);
    } catch { setError('Não foi possível criar o projeto. Tente novamente.'); }
    finally { setBusy(false); }
  }
  if (context?.role === "worker") return null;
  if (!context) return <button className="button button-primary" disabled title="Crie ou selecione uma sala primeiro">Novo projeto</button>;
  return <div>
    <button className="button button-primary" type="button" disabled={busy} onClick={() => setOpen(value => !value)}>{label}</button>
    {open && <form className="project-create-form" onSubmit={submit}>
      <ProjectFields prefix="new-project" value={fields} onChange={setFields} disabled={busy} />
      <div className="form-actions"><button className="button button-secondary" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button><button className="button button-primary" disabled={busy || !fields.name.trim()}>{busy ? 'Criando…' : 'Criar projeto'}</button></div>
      {error && <p role="alert">{error}</p>}
    </form>}
  </div>;
}
