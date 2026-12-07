import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Project } from './project-rules.js';
export function validateTimerStart(project: Project, current: { roomId: string; projectId: string } | undefined, roomId: string) {
  if (project.completedAt || project.archivedAt || project.executionState !== 'active') throw new ConflictException('O projeto precisa estar em execução para iniciar seu cronômetro.');
  if (current && (current.roomId !== roomId || current.projectId !== project.id)) throw new ConflictException('Você já possui um cronômetro aberto em outro projeto ou sala.');
}
export function timerEnd(startedAt: string, requestedEnd: unknown, now: string): string {
  const end = requestedEnd === undefined ? now : requestedEnd;
  if (typeof end !== 'string' || !Number.isFinite(Date.parse(end)) || Date.parse(end) < Date.parse(startedAt) || Date.parse(end) > Date.parse(now)) throw new BadRequestException('O fim deve estar entre o início da sessão e o horário atual.');
  return new Date(end).toISOString();
}
export function closeTimer(project: Project, uid: string, endedAt: string): Project {
  const startedAt = project.openTimers?.[uid];
  if (!startedAt) return project;
  const milliseconds = Math.max(0, Date.parse(endedAt) - Date.parse(startedAt));
  const openTimers = { ...project.openTimers }; delete openTimers[uid];
  return { ...project, openTimers, workedMilliseconds: (project.workedMilliseconds ?? 0) + milliseconds, workedByUser: { ...project.workedByUser, [uid]: (project.workedByUser?.[uid] ?? 0) + milliseconds } };
}
