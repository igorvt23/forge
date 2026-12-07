import { getProjectProgress, projectColumns, useDemoRoom, type DemoProject, type ProjectColumnId } from "../demo/DemoRoomContext";

interface ProjectCardProps {
  project: DemoProject;
  onOpen: () => void;
  onMove: (columnId: ProjectColumnId) => void;
}

export function ProjectCard({ project, onOpen, onMove }: ProjectCardProps) {
  const context = useDemoRoom();
  const columns = context?.room.columns ?? projectColumns;
  const progress = getProjectProgress(project);
  const completed = project.columnId === "done" || Boolean(project.archivedAt);

  return (
    <article className="project-card" style={{ borderLeft: `3px solid ${project.color ?? "#F5A623"}` }}>
      <button className="project-card-title" onClick={onOpen} type="button">{project.name}</button>
      {project.description && <p className="project-card-description">{project.description}</p>}
      <div className="project-card-meta">
        {project.executionState === "active" && <span className="execution-badge state-active">Em execução</span>}
        {project.executionState === "paused" && <span className="execution-badge state-paused">Pausado</span>}
        <span>Prioridade {project.priority ?? 100}</span><span>{progress}%</span>
      </div>
      <div aria-label={`Progresso ${progress}%`} className="progress-track"><span style={{ width: `${progress}%` }} /></div>
      {project.executionState === "paused" && project.pauseReason && <p className="project-card-pause">Pausa: {project.pauseReason}</p>}
      <label className="project-card-move">
        <span>Mover para</span>
        <select aria-label={`Mover ${project.name}`} disabled={completed || context?.role === "worker"} onChange={(event) => onMove(event.target.value as ProjectColumnId)} value={project.columnId}>
          {columns.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
        </select>
      </label>
    </article>
  );
}
