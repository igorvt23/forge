import { describe, expect, it } from 'vitest';
import { closeTimer, timerEnd, validateTimerStart } from './time-rules.js';
import { defaultColumns, validateColumns } from './board-rules.js';
import { applyCommand, projectMetadata, objectBody, type Project } from './project-rules.js';
const project: Project = { id: 'p', name: 'Projeto', description: '', columnId: 'in-progress', executionState: 'active', pauseReason: null, createdAt: '2026-12-07T00:00:00Z', completedAt: null, activities: [] };
describe('cronômetro individual', () => {
  it('permite repetição da mesma sessão e rejeita outro projeto ou sala', () => {
    expect(() => validateTimerStart(project, { roomId: 'r', projectId: 'p' }, 'r')).not.toThrow();
    expect(() => validateTimerStart(project, { roomId: 'other', projectId: 'p' }, 'r')).toThrow();
    expect(() => validateTimerStart(project, { roomId: 'r', projectId: 'other' }, 'r')).toThrow();
    expect(() => validateTimerStart({ ...project, executionState: 'paused' }, undefined, 'r')).toThrow();
    expect(() => validateTimerStart({ ...project, archivedAt: 'now' }, undefined, 'r')).toThrow();
  });
  it('contabiliza somente a sessão encerrada do usuário sem encerrar colegas', () => {
    const running = { ...project, openTimers: { one: '2026-12-07T10:00:00Z', two: '2026-12-07T10:10:00Z' }, workedMilliseconds: 1000, workedByUser: { one: 1000 } };
    const closed = closeTimer(running, 'one', '2026-12-07T11:00:00Z');
    expect(closed.workedByUser?.one).toBe(3601000); expect(closed.workedMilliseconds).toBe(3601000);
    expect(closed.openTimers).toEqual({ two: '2026-12-07T10:10:00Z' });
    expect(closeTimer(closed, 'one', '2026-12-07T12:00:00Z')).toEqual(closed);
    expect(running.openTimers.one).toBeTruthy();
  });
  it('revisão não permite fim no futuro, antes do início ou inválido', () => {
    const start = '2026-12-07T10:00:00Z', now = '2026-12-07T12:00:00Z';
    expect(timerEnd(start, '2026-12-07T11:00:00Z', now)).toBe('2026-12-07T11:00:00.000Z');
    for (const end of ['invalid', '2026-12-07T09:00:00Z', '2026-12-07T13:00:00Z']) expect(() => timerEnd(start, end, now)).toThrow();
  });
});
describe('colunas e prioridades', () => {
  it.each([null, undefined, [], true, 'text', 1])('rejeita corpo JSON não estruturado antes de acessar serviços: %s', body => {
    expect(() => objectBody(body)).toThrow();
  });
  it('aceita renomear/reordenar e criar coluna própria mantendo IDs estruturais', () => {
    const columns = validateColumns([{ id: 'done', label: 'Entregue' }, { id: 'backlog', label: 'Entrada' }, { id: 'custom', label: 'Personalizada' }, { id: 'in-progress', label: 'Produção' }]);
    expect(columns[0].label).toBe('Entregue');
    expect(applyCommand(project, { action: 'move', columnId: 'custom' }, 'p', 'manager', new Date().toISOString(), columns).columnId).toBe('custom');
    expect(() => applyCommand(project, { action: 'move', columnId: 'invalid' }, 'p', 'manager', new Date().toISOString(), columns)).toThrow();
  });
  it('rejeita coluna estrutural ausente, duplicação e nomes vazios', () => {
    expect(() => validateColumns(defaultColumns.filter(column => column.id !== 'done'))).toThrow();
    expect(() => validateColumns([...defaultColumns, defaultColumns[0]])).toThrow();
    expect(() => validateColumns([...defaultColumns, { id: 'new', label: ' ' }])).toThrow();
  });
  it('valida prioridades numéricas inteiras positivas', () => {
    expect(projectMetadata({ priority: 1 })).toEqual({ priority: 1 });
    for (const priority of [-1, 0, 1.5, '1', null, Number.MAX_SAFE_INTEGER + 1]) expect(() => projectMetadata({ priority })).toThrow();
  });
});
