import { useEffect, useState } from 'react';
import { useDemoRoom, type DemoProject } from '../demo/DemoRoomContext';
import { formatDuration } from '../projects/order';
export function TimerControls({ project }: { project: DemoProject }) {
  const context = useDemoRoom(); const uid = context?.userId ?? 'demo';
  const startedAt = project.openTimers?.[uid];
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [review, setReview] = useState(Boolean(startedAt)); const [end, setEnd] = useState('');
  useEffect(() => { if (!startedAt) return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [startedAt]);
  async function act(action: 'start' | 'stop', endedAt?: string) {
    if (!context || busy) return; setBusy(true); setMessage('');
    try { const changed = await context.timerAction(project.id, action, endedAt); if (changed) setReview(false); else setMessage('Não foi possível atualizar o cronômetro. Confira a mensagem da sala.'); }
    catch { setMessage('Não foi possível atualizar o cronômetro. Tente novamente.'); }
    finally { setBusy(false); }
  }
  const other = context?.activeTimer && (context.activeTimer.projectId !== project.id || context.activeTimer.roomId !== context.room.id);
  return <section className="project-state-section timer-section" aria-label="Seu cronômetro">
    <div className="project-state-heading"><h3>Seu cronômetro</h3><span className="timer-total">Confirmado: <strong>{formatDuration(project.workedByUser?.[uid] ?? 0)}</strong></span></div>
    {startedAt ? <>
      <p className="timer-display" role="timer"><span>Sessão aberta</span>{formatDuration(now - Date.parse(startedAt))}</p>
      {review && <p className="inline-feedback is-info" role="status">Há uma sessão em aberto desde {new Date(startedAt).toLocaleString('pt-BR')}. Revise o período antes de confirmar as horas.</p>}
      <button className="button button-secondary compact-button" type="button" disabled={busy} onClick={() => void act('stop')}>Encerrar cronômetro agora</button>
      {review && <><button className="subtle-button" type="button" disabled={busy} onClick={() => setReview(false)}>Continuar sessão existente</button><form className="pause-form" onSubmit={event => { event.preventDefault(); if (end && Number.isFinite(Date.parse(end))) void act('stop', new Date(end).toISOString()); }}><label htmlFor="timer-review-end">Fim real da sessão</label><input id="timer-review-end" type="datetime-local" required value={end} onChange={event => setEnd(event.target.value)} /><button className="button button-secondary compact-button" disabled={busy}>Confirmar horário revisado</button></form></>}
    </> : <>
      {other && <p className="inline-feedback is-info">Você já tem um cronômetro aberto em outro projeto ou sala. Encerre-o antes de iniciar outro.</p>}
      <button className="button button-primary compact-button" type="button" disabled={busy || Boolean(other) || Boolean(project.completedAt || project.archivedAt) || project.executionState !== 'active'} onClick={() => void act('start')}>Iniciar meu cronômetro</button>
      {project.executionState !== 'active' && <small className="field-hint">O projeto precisa estar em execução. O cronômetro não inicia automaticamente.</small>}
    </>}
    {message && <p className="inline-feedback is-error" role="alert">{message}</p>}
  </section>;
}
