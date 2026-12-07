import { compareProjects } from "../projects/order";
import { ProjectCreate } from "../components/ProjectCreate";
import { useState } from "react";
import { EmptyState } from "../components/EmptyState";
import { ProjectCard } from "../components/ProjectCard";
import { ProjectDetailsDialog } from "../components/ProjectDetailsDialog";
import { useDemoRoom, type DemoProject } from "../demo/DemoRoomContext";

const projectFilters = [
  { id: "all", label: "Todos" },
  { id: "active", label: "Em andamento" },
  { id: "planned", label: "Planejados" },
  { id: "paused", label: "Pausados" },
  { id: "completed", label: "Concluídos" },
  { id: "archived", label: "Arquivados" },
] as const;

type ProjectFilter = (typeof projectFilters)[number]["id"];

function matchesFilter(project: DemoProject, filter: ProjectFilter) {
  if (filter === 'archived') return Boolean(project.archivedAt);
  if (project.archivedAt) return false;
  if (filter === "all") return true;
  if (filter === "active") return project.executionState === "active";
  if (filter === "planned") return project.columnId === "backlog" || project.columnId === "todo";
  if (filter === "paused") return project.executionState === "paused";
  if (filter === "completed") return project.columnId === "done";
  return false;
}

export function ProjectsPage() {
  const roomContext = useDemoRoom();
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const projects = roomContext?.room.projects.filter((project) => matchesFilter(project, filter)).sort(compareProjects) ?? [];
  const selectedProject = roomContext?.room.projects.find((project) => project.id === selectedProjectId);
  const selectedFilter = projectFilters.find((item) => item.id === filter)?.label.toLowerCase();

  return (
    <div className="page-stack">
      <section className="page-intro">
        <p className="eyebrow">CENTRAL DE GERENCIAMENTO {roomContext ? `· ${roomContext.room.name}` : ""}</p>
        <h2>Todos os projetos, com contexto.</h2>
        <p className="muted-copy">Acompanhe prioridades, status e histórico de cada iniciativa.</p>
      </section>

      <ProjectCreate onCreated={setSelectedProjectId} />

      <div aria-label="Filtrar projetos por status" className="filter-row" role="group">
        {projectFilters.map((item) => {
          const count = roomContext?.room.projects.filter((project) => matchesFilter(project, item.id)).length ?? 0;
          return (
            <button
              aria-pressed={filter === item.id}
              className={"filter-chip" + (filter === item.id ? " is-selected" : "")}
              key={item.id}
              onClick={() => setFilter(item.id)}
              type="button"
            >
              {item.label}<span className="filter-count">{count}</span>
            </button>
          );
        })}
      </div>

      {!roomContext ? (
        <section className="panel project-empty-panel"><EmptyState description="Entre em uma sala para ver projetos sincronizados na nuvem." icon="projects" title="Selecione uma sala" /></section>
      ) : projects.length ? (
        <section aria-label="Lista de projetos" className="project-list">
          {projects.map((project) => <ProjectCard key={project.id} onMove={(columnId) => roomContext.moveProject(project.id, columnId)} onOpen={() => setSelectedProjectId(project.id)} project={project} />)}
        </section>
      ) : (
        <section className="panel project-empty-panel">
          <EmptyState description={filter === "all" ? "Cadastre o primeiro projeto para acompanhar o ciclo de vida." : "Nenhum projeto " + selectedFilter + " no momento."} icon="projects" title="Nenhum projeto cadastrado" />
        </section>
      )}

      {selectedProject && <ProjectDetailsDialog onClose={() => setSelectedProjectId(null)} project={selectedProject} />}
    </div>
  );
}
