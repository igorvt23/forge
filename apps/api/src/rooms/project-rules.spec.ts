import { describe, expect, it } from 'vitest';
import { applyCommand, authorize, type Project } from './project-rules.js';
const project: Project = { id: 'p1', name: 'Teste', description: '', columnId: 'in-progress', executionState: 'active', pauseReason: null, activities: [{ id: 'a1', title: 'Atividade', completedAt: null }], createdAt: '2026-12-07T00:00:00Z', completedAt: null };
const now = '2026-12-07T12:00:00Z';
describe('regras de projeto no backend', () => {
  it('pausa sem mover coluna e exige motivo', () => {
    expect(() => applyCommand(project, { action: 'pause', reason: ' ' }, 'p1', 'manager', now)).toThrow();
    expect(applyCommand(project, { action: 'pause', reason: 'Mudou o foco' }, 'p1', 'manager', now)).toMatchObject({ columnId: 'in-progress', executionState: 'paused', pauseReason: 'Mudou o foco' });
  });
  it('impede segundo projeto ativo e retomada de projeto não pausado', () => {
    expect(() => applyCommand({ ...project, executionState: 'idle' }, { action: 'start' }, 'outro', 'admin', now)).toThrow();
    expect(() => applyCommand(project, { action: 'resume' }, 'p1', 'admin', now)).toThrow();
  });
  it('encerra ciclo e impede novas alterações', () => {
    const done = applyCommand(project, { action: 'move', columnId: 'done' }, 'p1', 'admin', now);
    expect(done).toMatchObject({ completedAt: now, executionState: 'idle' });
    expect(() => applyCommand(done, { action: 'add-activity', title: 'Extra', activityId: 'a2' }, null, 'worker', now)).toThrow();
  });
  it('trabalhador conclui atividade mas não move projetos', () => {
    expect(applyCommand(project, { action: 'set-activity', activityId: 'a1', completed: true }, 'p1', 'worker', now).activities[0].completedAt).toBe(now);
    expect(() => applyCommand(project, { action: 'move', columnId: 'done' }, 'p1', 'worker', now)).toThrow();
    expect(() => authorize(undefined)).toThrow();
  });
  it('rejeita entradas inválidas e evita atividade duplicada em retries', () => {
    expect(() => applyCommand(project, { action: 'set-activity', activityId: 'a1', completed: 'true' }, 'p1', 'worker', now)).toThrow();
    expect(() => applyCommand(project, { action: 'move', columnId: 'invalid' }, 'p1', 'admin', now)).toThrow();
    expect(applyCommand(project, { action: 'add-activity', activityId: 'a1', title: 'Repetida' }, 'p1', 'worker', now).activities).toHaveLength(1);
    expect(project.activities[0].completedAt).toBeNull();
  });
});
