import { useState, type DragEvent, type FormEvent } from "react";
import { ProjectCard } from "../components/ProjectCard";
import { ProjectDetailsDialog } from "../components/ProjectDetailsDialog";
import { EmptyState } from "../components/EmptyState";
import { projectColumns, useDemoRoom, type ProjectColumnId } from "../demo/DemoRoomContext";

export function KanbanPage() {
  const roomContext = useDemoRoom();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [projectDescription, setProjectDescription] = useState("");
  const [message, setMessage] = useState("");
  const selectedProject = roomContext?.room.projects.find((project) => project.id === selectedProjectId);

  async function handleCreateProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!roomContext || !projectName.trim()) return;
    const projectId = await roomContext.createProject(projectName.trim(), projectDescription.trim());
    if (!projectId) return;
    setProjectName("");
    setProjectDescription("");
    setIsCreating(false);
    setSelectedProjectId(projectId);
  }

  async function handleMove(projectId: string, columnId: ProjectColumnId) {
    if (!(await roomContext?.moveProject(projectId, columnId))) {
      setMessage("Projeto concluído encerra o ciclo e não pode ser reaberto.");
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
        {roomContext && <button className="button button-primary" onClick={() => setIsCreating((visible) => !visible)} type="button">Novo projeto</button>}
      </section>

      {isCreating && roomContext && (
        <form className="project-create-form" onSubmit={handleCreateProject}>
          <label htmlFor="new-project-name">Nome do projeto</label>
          <input autoFocus id="new-project-name" onChange={(event) => setProjectName(event.target.value)} placeholder="Ex.: aplicativo de portfólio" required value={projectName} />
          <label htmlFor="new-project-description">Descrição <span>(opcional)</span></label>
          <textarea id="new-project-description" onChange={(event) => setProjectDescription(event.target.value)} rows={2} value={projectDescription} />
          <div className="form-actions"><button className="button button-secondary" onClick={() => setIsCreating(false)} type="button">Cancelar</button><button className="button button-primary" type="submit">Criar projeto</button></div>
        </form>
      )}

      {message && <p className="auth-message" role="status">{message}</p>}
      {roomContext ? (
        <div className="kanban-board" aria-label="Projetos por coluna do Kanban">
          {projectColumns.map((column) => {
            const projects = roomContext.room.projects.filter((project) => project.columnId === column.id);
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
