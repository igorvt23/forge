import { useState, type FormEvent } from 'react';
import { useDemoRoom } from '../demo/DemoRoomContext';
import { ProjectFields } from './ProjectFields';
import { Icon } from './Icon';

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
  if (!context) return <button className="button button-primary" disabled title="Crie ou selecione uma sala primeiro"><Icon name="plus" size={16} /> {label}</button>;
  return <div className="project-create">
    <button className="button button-primary" type="button" disabled={busy} onClick={() => setOpen(value => !value)}><Icon name="plus" size={16} /> {label}</button>
    {open && <div className="dialog-backdrop" onClick={event => { if (event.target === event.currentTarget && !busy) setOpen(false); }} onKeyDown={event => { if (event.key === 'Escape' && !busy) setOpen(false); }}>
      <section aria-labelledby="project-create-title" aria-modal="true" className="project-dialog project-create-dialog" role="dialog">
        <header className="project-dialog-header">
          <div><p className="eyebrow">{context.room.name.toUpperCase()}</p><h2 id="project-create-title">{label}</h2></div>
          <button aria-label="Fechar cadastro" className="icon-button" disabled={busy} onClick={() => setOpen(false)} type="button"><Icon name="close" size={18} /></button>
        </header>
        <form className="project-create-form" onSubmit={submit}>
          <ProjectFields prefix="new-project" value={fields} onChange={setFields} disabled={busy} />
          {error && <p className="inline-feedback is-error" role="alert">{error}</p>}
          <div className="form-actions"><button className="subtle-button" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button><button className="button button-primary" disabled={busy || !fields.name.trim()}>{busy ? 'Criando…' : 'Criar projeto'}</button></div>
        </form>
      </section>
    </div>}
  </div>;
}
