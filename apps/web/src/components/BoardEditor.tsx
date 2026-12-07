import { useEffect, useState } from 'react';
import { projectColumns, useDemoRoom, type BoardColumn } from '../demo/DemoRoomContext';
export function BoardEditor() {
  const context = useDemoRoom();
  const [columns, setColumns] = useState<BoardColumn[]>([]);
  const [target, setTarget] = useState('backlog'); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  useEffect(() => { setColumns((context?.room.columns ?? projectColumns).map(column => ({ ...column }))); }, [context?.room.id, context?.room.boardVersion]);
  if (!context || context.role === 'worker') return null;
  function reorder(index: number, offset: number) {
    setColumns(current => { const next = [...current]; [next[index], next[index + offset]] = [next[index + offset], next[index]]; return next; });
  }
  return <details className="panel board-editor"><summary><span>Configurar colunas do Kanban</span><small>Gestor e admin</small></summary>
    <p className="muted-copy">Renomeie, reordene ou adicione colunas. Entrada, execução e conclusão são preservadas para manter o ciclo de vida.</p>
    <form onSubmit={async event => { event.preventDefault(); if (busy) return; setBusy(true); setMessage(''); try { setMessage(await context.saveColumns(columns, target) ? 'Colunas salvas.' : 'Não foi possível salvar. Atualize o quadro e confira a mensagem da sala.'); } finally { setBusy(false); } }}>
      {columns.map((column, index) => <div className="board-column-row" key={column.id}>
        <label className="field">Nome da coluna {index + 1}<input required maxLength={80} disabled={busy} value={column.label} onChange={event => setColumns(current => current.map(item => item.id === column.id ? { ...item, label: event.target.value } : item))} /></label>
        <button className="icon-button" type="button" disabled={busy || index === 0} aria-label={`Mover ${column.label} para esquerda`} onClick={() => reorder(index, -1)}>←</button>
        <button className="icon-button" type="button" disabled={busy || index === columns.length - 1} aria-label={`Mover ${column.label} para direita`} onClick={() => reorder(index, 1)}>→</button>
        <button className="subtle-button danger" type="button" disabled={busy || ['backlog', 'in-progress', 'done'].includes(column.id)} aria-label={`Remover ${column.label}`} onClick={() => setColumns(current => current.filter(item => item.id !== column.id))}>Remover</button>
      </div>)}
      <button className="subtle-button" type="button" disabled={busy} onClick={() => setColumns(current => [...current, { id: crypto.randomUUID(), label: 'Nova coluna' }])}>Adicionar coluna</button>
      <label className="field">Mover projetos das colunas removidas para<select disabled={busy} value={target} onChange={event => setTarget(event.target.value)}>{columns.filter(column => column.id !== 'done').map(column => <option key={column.id} value={column.id}>{column.label}</option>)}</select></label>
      <div className="form-actions"><button className="button button-primary" disabled={busy}>Salvar colunas</button></div>
    </form>{message && <p className="inline-feedback is-info" role="status">{message}</p>}
  </details>;
}
