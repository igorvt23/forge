import { BoardEditor } from "../components/BoardEditor";
import { compareProjects } from "../projects/order";
import { ProjectCreate } from "../components/ProjectCreate";
import { useState, type DragEvent } from "react";
import { ProjectCard } from "../components/ProjectCard";
import { ProjectDetailsDialog } from "../components/ProjectDetailsDialog";
import { EmptyState } from "../components/EmptyState";
import { projectColumns, useDemoRoom, type ProjectColumnId } from "../demo/DemoRoomContext";

export function KanbanPage() {
  const roomContext = useDemoRoom();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const selectedProject = roomContext?.room.projects.find((project) => project.id === selectedProjectId);

  async function handleMove(projectId: string, columnId: ProjectColumnId) {
    if (!(await roomContext?.moveProject(projectId, columnId))) {
      setMessage("Não foi possível mover o projeto. Confira as permissões e a mensagem da sala.");
      return;
    }
    setMessage("");
  }

  function handleDrop(event: DragEvent<HTMLElement>, columnId: ProjectColumnId) {
    event.preventDefault();
    const projectId = event.dataTransfer.getData("text/plain");
    if (projectId) handleMove(projectId, columnId);
  }

  return (
    <div className="page-stack">
      <section className="page-intro kanban-intro">
        <div>
          <p className="eyebrow">FLUXO VISUAL {roomContext ? `· ${roomContext.room.name}` : ""}</p>
          <h2>Quadro Kanban</h2>
          <p className="muted-copy">Cada cartão representa um projeto. Atividades ficam dentro do projeto.</p>
        </div>
        <ProjectCreate onCreated={setSelectedProjectId} />
      </section>

      <BoardEditor />
      {message && <p className="auth-message" role="status">{message}</p>}
      {roomContext ? (
        <div className="kanban-board" aria-label="Projetos por coluna do Kanban">
          {(roomContext.room.columns ?? projectColumns).map((column) => {
            const projects = roomContext.room.projects.filter((project) => !project.archivedAt && project.columnId === column.id).sort(compareProjects);
            return (
              <section
                className="kanban-column"
                key={column.id}
                aria-labelledby={`column-${column.id}`}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => handleDrop(event, column.id)}
              >
                <div className="kanban-column-heading">
                  <h3 id={`column-${column.id}`}>{column.label}</h3>
                  <span className="column-count">{projects.length}</span>
                </div>
                {projects.length ? projects.map((project) => (
                  <div className="project-card-drag" draggable={project.columnId !== "done"} key={project.id} onDragStart={(event) => event.dataTransfer.setData("text/plain", project.id)}>
                    <ProjectCard project={project} onMove={(columnId) => handleMove(project.id, columnId)} onOpen={() => setSelectedProjectId(project.id)} />
                  </div>
                )) : <EmptyState compact description="Arraste um projeto para esta coluna." icon="kanban" title="Coluna vazia" />}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="panel project-empty-panel">
          <EmptyState description="Entre em uma sala para ver projetos sincronizados na nuvem." icon="projects" title="Selecione uma sala" />
        </section>
      )}

      {selectedProject && <ProjectDetailsDialog onClose={() => setSelectedProjectId(null)} project={selectedProject} />}
    </div>
  );
}
