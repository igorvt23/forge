import { useEffect, useState, type FormEvent } from "react";
import { getProjectProgress, projectColumns, useDemoRoom, type DemoProject, type ProjectColumnId } from "../demo/DemoRoomContext";
import { Icon } from "./Icon";

interface ProjectDetailsDialogProps {
  project: DemoProject;
  onClose: () => void;
}

export function ProjectDetailsDialog({ project, onClose }: ProjectDetailsDialogProps) {
  const roomContext = useDemoRoom();
  const [activityTitle, setActivityTitle] = useState("");
  const [pauseReason, setPauseReason] = useState("");
  const [message, setMessage] = useState("");
  const progress = getProjectProgress(project);
  const isCompleted = project.columnId === "done";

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

        {project.description && <p className="project-dialog-description">{project.description}</p>}

        <section className="project-progress-section" aria-label="Progresso do projeto">
          <div className="progress-label-row"><strong>Progresso</strong><span>{progress}%</span></div>
          <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
          <small>{project.activities.filter((activity) => activity.completedAt).length} de {project.activities.length} atividades concluídas</small>
        </section>

        <section className="project-state-section">
          <div className="project-state-heading"><h3>Execução</h3><span className={`execution-badge state-${project.executionState}`}>{project.executionState === "active" ? "Em execução" : project.executionState === "paused" ? "Pausado" : isCompleted ? "Encerrado" : "Não iniciada"}</span></div>
          {project.executionState === "paused" && <p className="pause-reason"><strong>Motivo da pausa:</strong> {project.pauseReason}</p>}
          {!isCompleted && project.executionState === "idle" && <button className="button button-secondary compact-button" onClick={() => handleExecutionAction("start")} type="button">Iniciar execução</button>}
          {!isCompleted && project.executionState === "active" && (
            <form className="pause-form" onSubmit={handlePause}>
              <label htmlFor="pause-reason">Motivo da pausa</label>
              <div className="inline-form-row"><input id="pause-reason" onChange={(event) => setPauseReason(event.target.value)} placeholder="Ex.: mudou o foco" required value={pauseReason} /><button className="button button-secondary compact-button" type="submit">Pausar</button></div>
            </form>
          )}
          {!isCompleted && project.executionState === "paused" && <button className="button button-secondary compact-button" onClick={() => handleExecutionAction("resume")} type="button">Retomar</button>}
        </section>

        <section className="project-column-section">
          <label htmlFor="project-column">Coluna do Kanban</label>
          <select disabled={isCompleted} id="project-column" onChange={(event) => moveProject(event.target.value as ProjectColumnId)} value={project.columnId}>
            {projectColumns.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
          </select>
          {isCompleted && <small>O ciclo foi encerrado. Progresso permanece em 100%.</small>}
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
