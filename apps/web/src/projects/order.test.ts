import { expect, it } from 'vitest';
import { compareProjects, formatDuration } from './order';
import type { DemoProject } from '../demo/DemoRoomContext';
it('execução vem primeiro por antiguidade; demais seguem prioridade', () => {
  const base: DemoProject = { id: 'base', name: '', description: '', columnId: 'todo', executionState: 'idle', pauseReason: null, activities: [], createdAt: '2026-12-01T00:00:00Z', completedAt: null };
  const entries = [{ ...base, id: 'normal', priority: 100 }, { ...base, id: 'urgent', priority: 1 }, { ...base, id: 'active-new', executionState: 'active' as const, createdAt: '2026-12-02T00:00:00Z' }, { ...base, id: 'active-old', executionState: 'active' as const }];
  expect(entries.sort(compareProjects).map(project => project.id)).toEqual(['active-old', 'active-new', 'urgent', 'normal']);
  expect(formatDuration(3601000)).toBe('1:00:01');
});
