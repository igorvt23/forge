import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { defaultColumns, type BoardColumn } from './board-rules.js';

export type Role = 'worker' | 'manager' | 'admin';
export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequestException('Envie um objeto JSON válido.');
  return value as Record<string, unknown>;
}
export interface Project {
  id: string; name: string; description: string; columnId: string;
  executionState: 'idle' | 'active' | 'paused'; pauseReason: string | null;
  activities: { id: string; title: string; completedAt: string | null }[];
  createdAt: string; completedAt: string | null;
  color?: string; plannedDate?: string | null; archivedAt?: string | null;
  priority?: number; openTimers?: Record<string, string>; workedMilliseconds?: number; workedByUser?: Record<string, number>;
  timeline?: { kind: 'active' | 'paused'; startedAt: string; endedAt: string | null; reason: string | null }[];
}
export function projectMetadata(input: Record<string, unknown>) {
  const result: Partial<Pick<Project, 'name' | 'description' | 'color' | 'plannedDate' | 'priority'>> = {};
  if ('priority' in input) {
    if (!Number.isSafeInteger(input.priority) || Number(input.priority) < 1) throw new BadRequestException('Prioridade deve ser um inteiro positivo. Menores valores vêm primeiro.');
    result.priority = Number(input.priority);
  }
  if ('name' in input) result.name = text(input.name);
  if ('description' in input) {
    if (typeof input.description !== 'string' || input.description.length > 4000) throw new BadRequestException('Descrição inválida.');
    result.description = input.description.trim();
  }
  if ('color' in input) {
    if (typeof input.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(input.color)) throw new BadRequestException('Cor inválida.');
    result.color = input.color;
  }
  if ('plannedDate' in input) {
    const date = input.plannedDate;
    if (date !== null && (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date)) throw new BadRequestException('Data de planejamento inválida.');
    result.plannedDate = date as string | null;
  }
  return result;
}
export function text(value: unknown, max = 200): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new BadRequestException('Texto inválido.');
  return value.trim();
}
export function authorize(role: unknown, management = false): asserts role is Role {
  if (!['worker', 'manager', 'admin'].includes(String(role)) || (management && role === 'worker')) throw new ForbiddenException('Ação não permitida para este perfil.');
}
export function applyCommand(project: Project, input: Record<string, unknown>, activeId: string | null, role: Role, now: string, columns: BoardColumn[] = defaultColumns): Project {
  authorize(role, !['add-activity', 'set-activity'].includes(String(input.action)));
  if (input.action === 'archive' || input.action === 'restore') {
    if (project.executionState === 'active') throw new ConflictException('Pause ou conclua o projeto antes de arquivar.');
    if ((input.action === 'archive') === Boolean(project.archivedAt)) return structuredClone(project);
    const timeline = (project.timeline ?? []).map(period => period.endedAt ? { ...period } : { ...period, endedAt: now });
    if (input.action === 'restore' && project.executionState === 'paused' && !project.completedAt) timeline.push({ kind: 'paused', startedAt: now, endedAt: null, reason: project.pauseReason });
    return { ...project, timeline, archivedAt: input.action === 'archive' ? now : null };
  }
  if (project.archivedAt) throw new ConflictException('Restaure o projeto antes de alterá-lo.');
  if (project.completedAt || project.columnId === 'done') throw new ConflictException('O ciclo deste projeto já foi encerrado.');
  const next = structuredClone(project);
  switch (input.action) {
    case 'update': Object.assign(next, projectMetadata(input)); break;
    case 'move':
      if (!columns.some(column => column.id === input.columnId)) throw new BadRequestException('Coluna inválida.');
      next.columnId = String(input.columnId);
      if (next.columnId === 'done') { next.completedAt = now; next.executionState = 'idle'; next.pauseReason = null; }
      break;
    case 'start': case 'resume':
      if (activeId && activeId !== project.id) throw new ConflictException('Já existe um projeto em execução nesta sala.');
      if (input.action === 'resume' && project.executionState !== 'paused') throw new ConflictException('Projeto não está pausado.');
      if (input.action === 'start' && project.executionState !== 'idle') throw new ConflictException('Projeto já foi iniciado.');
      next.executionState = 'active'; next.pauseReason = null;
      if (input.action === 'start') next.columnId = 'in-progress';
      break;
    case 'pause':
      if (project.executionState !== 'active') throw new ConflictException('Projeto não está em execução.');
      next.pauseReason = text(input.reason, 1000); next.executionState = 'paused'; break;
    case 'add-activity':
      // Client supplies a stable UUID so network retries do not duplicate an activity.
      const id = text(input.activityId, 100);
      if (!next.activities.some(activity => activity.id === id)) next.activities.push({ id, title: text(input.title), completedAt: null });
      break;
    case 'set-activity':
      const activity = next.activities.find(item => item.id === input.activityId);
      if (!activity) throw new NotFoundException('Atividade não encontrada.');
      if (typeof input.completed !== 'boolean') throw new BadRequestException('Informe completed como booleano.');
      activity.completedAt = input.completed ? activity.completedAt ?? now : null; break;
    default: throw new BadRequestException('Ação desconhecida.');
  }
  // Calendar history records actual transitions only, never inferred past time.
  if (['start', 'resume', 'pause'].includes(String(input.action)) || next.completedAt) {
    next.timeline ??= [];
    for (const period of next.timeline) if (!period.endedAt) period.endedAt = now;
    if (!next.completedAt) next.timeline.push({ kind: next.executionState === 'active' ? 'active' : 'paused', startedAt: now, endedAt: null, reason: next.pauseReason });
  }
  return next;
}
