import { expect, it } from 'vitest';
import { dateKey, projectDayKinds } from './calendar';
import type { DemoProject } from '../demo/DemoRoomContext';
const project: DemoProject = { id: 'p', name: 'Projeto', description: '', columnId: 'backlog', executionState: 'idle', pauseReason: null, activities: [], createdAt: '2026-01-01T00:00:00Z', completedAt: null };
it('usa a data civil selecionada para planejar sem inventar execução', () => {
  const day = new Date(2026, 11, 15);
  expect(dateKey(day)).toBe('2026-12-15');
  expect(projectDayKinds({ ...project, plannedDate: '2026-12-15' }, day)).toEqual(['Planejado']);
  expect(projectDayKinds(project, new Date(2026, 0, 1))).toEqual([]);
});
it('não ocupa o dia seguinte quando a execução termina à meia-noite', () => {
  const start = new Date(2026, 11, 15, 12).toISOString();
  const end = new Date(2026, 11, 16).toISOString();
  const tracked = { ...project, timeline: [{ kind: 'active' as const, startedAt: start, endedAt: end, reason: null }] };
  expect(projectDayKinds(tracked, new Date(2026, 11, 15))).toEqual(['Execução']);
  expect(projectDayKinds(tracked, new Date(2026, 11, 16))).toEqual([]);
});
it('mostra pausas abertas até agora e não ocupa dias futuros', () => {
  const tracked = { ...project, timeline: [{ kind: 'paused' as const, startedAt: new Date(2026, 11, 15, 12).toISOString(), endedAt: null, reason: 'Mudou foco' }] };
  expect(projectDayKinds(tracked, new Date(2026, 11, 16), new Date(2026, 11, 16, 13))).toEqual(['Pausa']);
  expect(projectDayKinds(tracked, new Date(2026, 11, 17), new Date(2026, 11, 16, 13))).toEqual([]);
});
