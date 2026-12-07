import { useState, type FormEvent } from 'react';
import { useDemoRoom } from '../demo/DemoRoomContext';

export function ProjectCreate({ onCreated }: { onCreated: (id: string) => void }) {
  const context = useDemoRoom();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!context || busy || !name.trim()) return;
    setBusy(true); setError('');
    try {
      const id = await context.createProject(name.trim(), description.trim());
      if (!id) { setError('Não foi possível criar o projeto. Confira a mensagem da sala e tente novamente.'); return; }
      setName(''); setDescription(''); setOpen(false); onCreated(id);
    } catch { setError('Não foi possível criar o projeto. Tente novamente.'); }
    finally { setBusy(false); }
  }
  if (context?.role === "worker") return null;
  if (!context) return <button className="button button-primary" disabled title="Crie ou selecione uma sala primeiro">Novo projeto</button>;
  return <div>
    <button className="button button-primary" type="button" disabled={busy} onClick={() => setOpen(value => !value)}>Novo projeto</button>
    {open && <form className="project-create-form" onSubmit={submit}>
      <label htmlFor="new-project-name">Nome do projeto</label><input autoFocus id="new-project-name" required maxLength={200} disabled={busy} value={name} onChange={event => setName(event.target.value)} />
      <label htmlFor="new-project-description">Descrição <span>(opcional)</span></label><textarea id="new-project-description" maxLength={4000} rows={2} disabled={busy} value={description} onChange={event => setDescription(event.target.value)} />
      <div className="form-actions"><button className="button button-secondary" type="button" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button><button className="button button-primary" disabled={busy || !name.trim()}>{busy ? 'Criando…' : 'Criar projeto'}</button></div>
      {error && <p role="alert">{error}</p>}
    </form>}
  </div>;
}
