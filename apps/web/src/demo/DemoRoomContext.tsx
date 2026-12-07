import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export const projectColumns = [
  { id: "backlog", label: "Backlog" },
  { id: "todo", label: "A fazer" },
  { id: "in-progress", label: "Em andamento" },
  { id: "review", label: "Em revisão" },
  { id: "done", label: "Concluído" },
] as const;

export type ProjectColumnId = (typeof projectColumns)[number]["id"];
export type ExecutionState = "idle" | "active" | "paused";

export interface DemoActivity {
  id: string;
  title: string;
  completedAt: string | null;
}

export interface ProjectOptions { color?: string; plannedDate?: string | null }
export interface ProjectUpdate extends ProjectOptions { name?: string; description?: string }
export interface ProjectPeriod { kind: "active" | "paused"; startedAt: string; endedAt: string | null; reason: string | null }
export interface DemoProject extends ProjectOptions {
  archivedAt?: string | null;
  timeline?: ProjectPeriod[];
  id: string;
  name: string;
  description: string;
  columnId: ProjectColumnId;
  executionState: ExecutionState;
  pauseReason: string | null;
  activities: DemoActivity[];
  createdAt: string;
  completedAt: string | null;
}

export interface DemoRoom {
  id: string;
  name: string;
  projects: DemoProject[];
}

export interface DemoRoomContextValue {
  role?: "worker" | "manager" | "admin";
  room: DemoRoom;
  createProject: (name: string, description: string, options?: ProjectOptions) => string | Promise<string>;
  updateProject: (projectId: string, details: ProjectUpdate) => boolean | Promise<boolean>;
  archiveProject: (projectId: string, restore?: boolean) => boolean | Promise<boolean>;
  moveProject: (projectId: string, columnId: ProjectColumnId) => boolean | Promise<boolean>;
  startProject: (projectId: string) => boolean | Promise<boolean>;
  pauseProject: (projectId: string, reason: string) => boolean | Promise<boolean>;
  resumeProject: (projectId: string) => boolean | Promise<boolean>;
  addActivity: (projectId: string, title: string) => boolean | Promise<boolean>;
  toggleActivity: (projectId: string, activityId: string) => void | Promise<void>;
}

const storageKey = "forge-demo-state";
export const DemoRoomContext = createContext<DemoRoomContextValue | null>(null);

function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createRoom(): DemoRoom {
  return { id: createId(), name: "Sala de demonstração", projects: [] };
}

function isDemoRoom(value: unknown): value is DemoRoom {
  if (!value || typeof value !== "object") return false;
  const room = value as Partial<DemoRoom>;
  return typeof room.id === "string" && typeof room.name === "string" && Array.isArray(room.projects);
}

function readRoom(): DemoRoom {
  try {
    const serialized = window.sessionStorage.getItem(storageKey);
    if (serialized) {
      const parsed: unknown = JSON.parse(serialized);
      if (isDemoRoom(parsed)) return parsed;
    }
  } catch {
    // Use an empty demo room when storage is unavailable or malformed.
  }
  return createRoom();
}

export function DemoRoomProvider({ children }: { children: ReactNode }) {
  const [room, setRoom] = useState(readRoom);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(room));
    } catch {
      // Demo remains usable in memory when browser storage is unavailable.
    }
  }, [room]);

  const value = useMemo<DemoRoomContextValue>(() => ({
    room,
    archiveProject: (projectId, restore = false) => {
      const project = room.projects.find(item => item.id === projectId);
      if (!project || project.executionState === 'active') return false;
      if (restore !== Boolean(project.archivedAt)) return true;
      setRoom(current => ({ ...current, projects: current.projects.map(item => item.id === projectId ? { ...item, timeline: recordPeriod(item, restore && item.executionState === 'paused' && !item.completedAt ? 'paused' : null, item.pauseReason), archivedAt: restore ? null : new Date().toISOString() } : item) }));
      return true;
    },
    createProject: (name, description, options) => {
      const projectId = createId();
      const newProject: DemoProject = {
        id: projectId,
        name,
        description,
        color: options?.color ?? "#F5A623", plannedDate: options?.plannedDate ?? null, timeline: [],
        columnId: "backlog",
        executionState: "idle",
        pauseReason: null,
        activities: [],
        createdAt: new Date().toISOString(),
        completedAt: null,
      };
      setRoom((current) => ({ ...current, projects: [newProject, ...current.projects] }));
      return projectId;
    },
    updateProject: (projectId, details) => {
      if (!room.projects.some(project => project.id === projectId && !project.completedAt && !project.archivedAt)) return false;
      setRoom(current => ({ ...current, projects: current.projects.map(project => project.id === projectId && !project.completedAt && !project.archivedAt ? { ...project, ...details } : project) }));
      return true;
    },
    moveProject: (projectId, columnId) => {
      const selectedProject = room.projects.find((project) => project.id === projectId);
      if (!selectedProject || selectedProject.columnId === "done" || selectedProject.archivedAt) return false;
      setRoom((current) => ({
        ...current,
        projects: current.projects.map((project) => {
          if (project.id !== projectId || project.columnId === "done") return project;
          if (columnId === "done") {
            return { ...project, timeline: recordPeriod(project, null), columnId, executionState: "idle", pauseReason: null, completedAt: new Date().toISOString() };
          }
          return { ...project, columnId };
        }),
      }));
      return true;
    },
    startProject: (projectId) => {
      const selectedProject = room.projects.find((project) => project.id === projectId);
      if (!selectedProject || selectedProject.columnId === "done" || selectedProject.archivedAt) return false;
      if (room.projects.some((project) => project.executionState === "active" && project.id !== projectId)) return false;
      setRoom((current) => ({
        ...current,
        projects: current.projects.map((project) => {
          if (project.id !== projectId || project.columnId === "done") return project;
          return { ...project, timeline: recordPeriod(project, "active"), columnId: "in-progress", executionState: "active", pauseReason: null };
        }),
      }));
      return true;
    },
    pauseProject: (projectId, reason) => {
      const justification = reason.trim();
      if (!justification) return false;
      const selectedProject = room.projects.find((project) => project.id === projectId);
      if (!selectedProject || selectedProject.executionState !== "active") return false;
      setRoom((current) => ({
        ...current,
        projects: current.projects.map((project) => {
          if (project.id !== projectId || project.executionState !== "active") return project;
          return { ...project, timeline: recordPeriod(project, "paused", justification), executionState: "paused", pauseReason: justification };
        }),
      }));
      return true;
    },
    resumeProject: (projectId) => {
      const selectedProject = room.projects.find((project) => project.id === projectId);
      if (!selectedProject || selectedProject.executionState !== "paused" || selectedProject.columnId === "done" || selectedProject.archivedAt) return false;
      if (room.projects.some((project) => project.executionState === "active" && project.id !== projectId)) return false;
      setRoom((current) => ({
        ...current,
        projects: current.projects.map((project) => {
          if (project.id !== projectId || project.executionState !== "paused" || project.columnId === "done") return project;
          return { ...project, timeline: recordPeriod(project, "active"), executionState: "active", pauseReason: null };
        }),
      }));
      return true;
    },
    addActivity: (projectId, title) => {
      const activityTitle = title.trim();
      if (!activityTitle) return false;
      const selectedProject = room.projects.find((project) => project.id === projectId);
      if (!selectedProject || selectedProject.columnId === "done" || selectedProject.archivedAt) return false;
      setRoom((current) => ({
        ...current,
        projects: current.projects.map((project) => {
          if (project.id !== projectId || project.columnId === "done") return project;
          return { ...project, activities: [...project.activities, { id: createId(), title: activityTitle, completedAt: null }] };
        }),
      }));
      return true;
    },
    toggleActivity: (projectId, activityId) => {
      setRoom((current) => ({
        ...current,
        projects: current.projects.map((project) => {
          if (project.id !== projectId || project.columnId === "done") return project;
          return {
            ...project,
            activities: project.activities.map((activity) => activity.id === activityId
              ? { ...activity, completedAt: activity.completedAt ? null : new Date().toISOString() }
              : activity),
          };
        }),
      }));
    },
  }), [room]);

  return <DemoRoomContext.Provider value={value}>{children}</DemoRoomContext.Provider>;
}

export function useDemoRoom() {
  return useContext(DemoRoomContext);
}

export function getProjectProgress(project: DemoProject) {
  if (project.columnId === "done") return 100;
  if (project.activities.length === 0) return 0;
  const completedCount = project.activities.filter((activity) => activity.completedAt).length;
  return Math.round((completedCount / project.activities.length) * 100);
}

function recordPeriod(project: DemoProject, kind: ProjectPeriod["kind"] | null, reason: string | null = null): ProjectPeriod[] {
  const now = new Date().toISOString();
  const periods = (project.timeline ?? []).map(period => period.endedAt ? period : { ...period, endedAt: now });
  if (kind) periods.push({ kind, startedAt: now, endedAt: null, reason });
  return periods;
}
