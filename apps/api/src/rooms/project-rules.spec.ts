import { describe, expect, it } from 'vitest';
import { applyCommand, authorize, projectMetadata, type Project } from './project-rules.js';
const project: Project = { id: 'p1', name: 'Teste', description: '', columnId: 'in-progress', executionState: 'active', pauseReason: null, activities: [{ id: 'a1', title: 'Atividade', completedAt: null }], createdAt: '2026-12-07T00:00:00Z', completedAt: null };
const now = '2026-12-07T12:00:00Z';
describe('regras de projeto no backend', () => {
  it('arquiva sem apagar ou reabrir o ciclo e impede arquivar execução ativa', () => {
    expect(() => applyCommand(project, { action: 'archive' }, project.id, 'manager', now)).toThrow();
    const done = applyCommand(project, { action: 'move', columnId: 'done' }, project.id, 'admin', now);
    const archived = applyCommand(done, { action: 'archive' }, null, 'admin', now);
    expect(archived.archivedAt).toBe(now); expect(archived.activities).toEqual(project.activities);
    const restored = applyCommand(archived, { action: 'restore' }, null, 'admin', now);
    expect(restored.archivedAt).toBeNull(); expect(restored.completedAt).toBe(now);
    expect(() => applyCommand(restored, { action: 'move', columnId: 'todo' }, null, 'admin', now)).toThrow();
    expect(() => applyCommand({ ...project, executionState: 'idle' }, { action: 'archive' }, null, 'worker', now)).toThrow();
  });
  it('não estende a pausa pelo período arquivado', () => {
    const paused = applyCommand(project, { action: 'pause', reason: 'Foco' }, project.id, 'admin', now);
    const archived = applyCommand(paused, { action: 'archive' }, null, 'admin', '2026-12-08T00:00:00Z');
    expect(archived.timeline?.[0].endedAt).toBe('2026-12-08T00:00:00Z');
    const restored = applyCommand(archived, { action: 'restore' }, null, 'admin', '2026-12-10T00:00:00Z');
    expect(restored.timeline?.[1]).toMatchObject({ kind: 'paused', startedAt: '2026-12-10T00:00:00Z', endedAt: null });
  });
  it('planeja e edita sem iniciar execução ou criar períodos', () => {
    const updated = applyCommand({ ...project, executionState: 'idle' }, { action: 'update', plannedDate: '2026-12-15', name: 'Nome novo', color: '#123456' }, null, 'manager', now);
    expect(updated).toMatchObject({ plannedDate: '2026-12-15', name: 'Nome novo', color: '#123456', executionState: 'idle' });
    expect(updated.timeline).toBeUndefined();
    expect(() => applyCommand(project, { action: 'update', plannedDate: '2026-12-15' }, null, 'worker', now)).toThrow();
  });
  it.each(['2026-02-30', '2026-13-01', '15/12/2026', 'invalid'])('rejeita data inválida %s', plannedDate => {
    expect(() => projectMetadata({ plannedDate })).toThrow();
  });
  it('aceita remover data e rejeita cor ou nome inválidos', () => {
    expect(projectMetadata({ plannedDate: null })).toEqual({ plannedDate: null });
    expect(() => projectMetadata({ color: 'red' })).toThrow();
    expect(() => projectMetadata({ name: ' ' })).toThrow();
  });
  it('registra segmentos separados sem preencher histórico antigo', () => {
    const idle = { ...project, executionState: 'idle' as const };
    const active = applyCommand(idle, { action: 'start' }, null, 'admin', now);
    const paused = applyCommand(active, { action: 'pause', reason: 'Mudou o foco' }, project.id, 'admin', '2026-12-07T13:00:00Z');
    const resumed = applyCommand(paused, { action: 'resume' }, null, 'admin', '2026-12-08T12:00:00Z');
    const done = applyCommand(resumed, { action: 'move', columnId: 'done' }, project.id, 'admin', '2026-12-08T14:00:00Z');
    expect(done.timeline?.map(period => period.kind)).toEqual(['active', 'paused', 'active']);
    expect(done.timeline?.map(period => period.endedAt)).toEqual(['2026-12-07T13:00:00Z', '2026-12-08T12:00:00Z', '2026-12-08T14:00:00Z']);
    expect(idle.timeline).toBeUndefined();
    const legacyPause = applyCommand(project, { action: 'pause', reason: 'Pausa' }, project.id, 'admin', now);
    expect(legacyPause.timeline).toHaveLength(1); expect(legacyPause.timeline?.[0].startedAt).toBe(now);
  });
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
