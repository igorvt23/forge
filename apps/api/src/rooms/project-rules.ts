import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';

export type Role = 'worker' | 'manager' | 'admin';
export interface Project {
  id: string; name: string; description: string; columnId: string;
  executionState: 'idle' | 'active' | 'paused'; pauseReason: string | null;
  activities: { id: string; title: string; completedAt: string | null }[];
  createdAt: string; completedAt: string | null;
}
export function text(value: unknown, max = 200): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new BadRequestException('Texto inválido.');
  return value.trim();
}
export function authorize(role: unknown, management = false): asserts role is Role {
  if (!['worker', 'manager', 'admin'].includes(String(role)) || (management && role === 'worker')) throw new ForbiddenException('Ação não permitida para este perfil.');
}
export function applyCommand(project: Project, input: Record<string, unknown>, activeId: string | null, role: Role, now: string): Project {
  authorize(role, !['add-activity', 'set-activity'].includes(String(input.action)));
  if (project.completedAt || project.columnId === 'done') throw new ConflictException('O ciclo deste projeto já foi encerrado.');
  const next = structuredClone(project);
  switch (input.action) {
    case 'move':
      if (!['backlog', 'todo', 'in-progress', 'review', 'done'].includes(String(input.columnId))) throw new BadRequestException('Coluna inválida.');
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
  return next;
}
