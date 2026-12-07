import { TimerControls } from "./TimerControls";
import { ProjectFields } from "./ProjectFields";
import { useEffect, useState, type FormEvent } from "react";
import { getProjectProgress, projectColumns, useDemoRoom, type DemoProject, type ProjectColumnId } from "../demo/DemoRoomContext";
import { Icon } from "./Icon";

interface ProjectDetailsDialogProps {
  project: DemoProject;
  onClose: () => void;
}

export function ProjectDetailsDialog({ project, onClose }: ProjectDetailsDialogProps) {
  const roomContext = useDemoRoom();
  const columns = roomContext?.room.columns ?? projectColumns;
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fields, setFields] = useState({ name: project.name, description: project.description, priority: project.priority ?? 100, color: project.color ?? "#F5A623", plannedDate: project.plannedDate ?? "" });
  async function saveDetails(event: FormEvent) {
    event.preventDefault();
    if (!roomContext || saving) return;
    setSaving(true);
    try {
      const saved = await roomContext.updateProject(project.id, { ...fields, plannedDate: fields.plannedDate || null });
      setMessage(saved ? "Dados do projeto atualizados." : "Não foi possível salvar. Confira a mensagem da sala.");
      if (saved) setEditing(false);
    } finally { setSaving(false); }
  }
  const [activityTitle, setActivityTitle] = useState("");
  const [pauseReason, setPauseReason] = useState("");
  const [message, setMessage] = useState("");
  const progress = getProjectProgress(project);
  const isCompleted = project.columnId === "done" || Boolean(project.archivedAt);

  useEffect(() => {
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  async function handleActivitySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roomContext || !(await roomContext.addActivity(project.id, activityTitle))) return;
    setActivityTitle("");
  }

  async function handlePause(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!(await roomContext?.pauseProject(project.id, pauseReason))) {
      setMessage("Informe um motivo para pausar.");
      return;
    }
    setPauseReason("");
    setMessage("");
  }

  async function moveProject(columnId: ProjectColumnId) {
    if (!(await roomContext?.moveProject(project.id, columnId))) {
      setMessage("O ciclo concluído não pode ser reaberto.");
      return;
    }
    setMessage("");
  }

  async function handleExecutionAction(action: "start" | "resume") {
    const changed = action === "start"
      ? await roomContext?.startProject(project.id)
      : await roomContext?.resumeProject(project.id);
    setMessage(changed ? "" : "Já existe outro projeto em execução nesta sala.");
  }

  return (
    <div className="dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section aria-labelledby="project-dialog-title" aria-modal="true" className="project-dialog" role="dialog">
        <header className="project-dialog-header">
          <div><p className="eyebrow">DETALHES DO PROJETO</p><h2 id="project-dialog-title">{project.name}</h2></div>
          <button aria-label="Fechar detalhes" className="icon-button" onClick={onClose} type="button"><Icon name="close" size={18} /></button>
        </header>

        <div className="dialog-meta-row">
          <span className="meta-chip"><span className="color-dot" style={{ background: project.color ?? "#F5A623" }} />Prioridade {project.priority ?? 100}</span>
          <span className="meta-chip">{columns.find(column => column.id === project.columnId)?.label ?? project.columnId}</span>
          {project.plannedDate && <span className="meta-chip">Planejado para {project.plannedDate.split("-").reverse().join("/")}</span>}
          {project.archivedAt && <span className="meta-chip is-muted">Arquivado</span>}
        </div>
        {project.description && <p className="project-dialog-description">{project.description}</p>}
        {roomContext?.role !== 'worker' && <div className="dialog-actions">
          {!isCompleted && <button className="subtle-button" type="button" aria-expanded={editing} onClick={() => { setFields({ name: project.name, description: project.description, priority: project.priority ?? 100, color: project.color ?? "#F5A623", plannedDate: project.plannedDate ?? "" }); setEditing(value => !value); }}>{editing ? 'Cancelar edição' : 'Editar projeto'}</button>}
          <button className="subtle-button" type="button" disabled={project.executionState === 'active'} title={project.executionState === 'active' ? 'Pause ou conclua antes de arquivar' : undefined} onClick={async () => { if (await roomContext?.archiveProject(project.id, Boolean(project.archivedAt))) onClose(); else setMessage('Não foi possível arquivar. Pause o projeto e tente novamente.'); }}>{project.archivedAt ? 'Restaurar projeto' : 'Arquivar projeto'}</button>
        </div>}
        {project.archivedAt && <p className="inline-feedback is-info">Projeto arquivado. Restaure para continuar trabalhando; um ciclo concluído permanece encerrado.</p>}
        {editing && <form className="project-create-form dialog-edit-form" onSubmit={saveDetails}><ProjectFields prefix="edit-project" value={fields} onChange={setFields} disabled={saving} /><div className="form-actions"><button className="button button-primary" disabled={saving}>{saving ? 'Salvando…' : 'Salvar alterações'}</button></div></form>}

        <section className="project-progress-section" aria-label="Progresso do projeto">
          <div className="progress-label-row"><strong>Progresso</strong><span>{progress}%</span></div>
          <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
          <small>{project.activities.filter((activity) => activity.completedAt).length} de {project.activities.length} atividades concluídas</small>
        </section>

        <section className="project-state-section">
          <div className="project-state-heading"><h3>Execução</h3><span className={`execution-badge state-${project.executionState}`}>{project.executionState === "active" ? "Em execução" : project.executionState === "paused" ? "Pausado" : isCompleted ? "Encerrado" : "Não iniciada"}</span></div>
          {project.executionState === "paused" && <p className="pause-reason"><strong>Motivo da pausa:</strong> {project.pauseReason}</p>}
          {!isCompleted && roomContext?.role !== "worker" && project.executionState === "idle" && <button className="button button-primary compact-button" onClick={() => handleExecutionAction("start")} type="button">Iniciar execução</button>}
          {!isCompleted && roomContext?.role !== "worker" && project.executionState === "active" && (
            <form className="pause-form" onSubmit={handlePause}>
              <label htmlFor="pause-reason">Motivo da pausa</label>
              <div className="inline-form-row"><input id="pause-reason" onChange={(event) => setPauseReason(event.target.value)} placeholder="Ex.: mudou o foco" required value={pauseReason} /><button className="button button-secondary compact-button" type="submit">Pausar</button></div>
            </form>
          )}
          {!isCompleted && roomContext?.role !== "worker" && project.executionState === "paused" && <button className="button button-primary compact-button" onClick={() => handleExecutionAction("resume")} type="button">Retomar</button>}
        </section>

        <TimerControls project={project} />
        <section className="project-column-section">
          <label htmlFor="project-column">Coluna do Kanban</label>
          <select disabled={isCompleted || roomContext?.role === "worker"} id="project-column" onChange={(event) => moveProject(event.target.value as ProjectColumnId)} value={project.columnId}>
            {columns.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
          </select>
          {project.columnId === 'done' && <small>O ciclo foi encerrado. Progresso permanece em 100%.</small>}
        </section>

        <section className="activity-section" aria-labelledby="activity-title">
          <div className="project-state-heading"><h3 id="activity-title">Atividades</h3><span className="column-count">{project.activities.length}</span></div>
          {!isCompleted && (
            <form className="inline-form-row activity-form" onSubmit={handleActivitySubmit}>
              <input aria-label="Nova atividade" onChange={(event) => setActivityTitle(event.target.value)} placeholder="Adicionar uma atividade" required value={activityTitle} />
              <button className="button button-primary compact-button" type="submit">Adicionar</button>
            </form>
          )}
          {project.activities.length > 0 ? (
            <ul className="activity-list">
              {project.activities.map((activity) => (
                <li className={activity.completedAt ? "activity-completed" : ""} key={activity.id}>
                  <label><input aria-label={`Concluir atividade: ${activity.title}`} checked={Boolean(activity.completedAt)} disabled={isCompleted} onChange={() => roomContext?.toggleActivity(project.id, activity.id)} type="checkbox" /><span>{activity.title}</span></label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-copy activity-empty">Nenhuma atividade. O progresso começa em 0%.</p>
          )}
        </section>
        {message && <p className="auth-message" role="status">{message}</p>}
      </section>
    </div>
  );
}
