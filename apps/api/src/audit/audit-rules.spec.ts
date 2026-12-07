import { describe, expect, it } from 'vitest';
import { parseAuditRange, withActors } from './audit-rules.js';

const now = new Date('2026-12-07T15:00:00.000Z');
describe('intervalo da auditoria', () => {
  it('usa o dia atual em UTC quando nenhuma data é enviada', () => {
    expect(parseAuditRange(undefined, undefined, now)).toEqual({ start: '2026-12-07', end: '2026-12-07', exclusiveEnd: '2026-12-08T00:00:00.000Z' });
  });
  it('inclui o dia final inteiro', () => {
    expect(parseAuditRange('2026-12-01', '2026-12-31', now).exclusiveEnd).toBe('2027-01-01T00:00:00.000Z');
  });
  it.each([['2026-02-30', '2026-03-01'], ['07/12/2026', '2026-12-07'], ['2026-12-08', '2026-12-07']])('rejeita %s → %s com 400', (from, to) => {
    expect(() => parseAuditRange(from, to, now)).toThrow(expect.objectContaining({ status: 400 }));
  });
  it('limita consultas a 366 dias', () => {
    expect(() => parseAuditRange('2024-01-01', '2026-12-07', now)).toThrow('366');
    expect(parseAuditRange('2025-12-07', '2026-12-07', now).start).toBe('2025-12-07');
  });
});
describe('identidade nos registros', () => {
  it('adiciona nome e e-mail conhecidos sem remover IDs', () => {
    const people = new Map([['u1', { uid: 'u1', name: 'Ana', email: 'ana@example.com' }], ['u2', { uid: 'u2', name: null, email: 'bia@example.com' }]]);
    expect(withActors([{ actorId: 'u1', targetId: 'u2' }, { actorId: 'x' }], people)).toEqual([
      { actorId: 'u1', targetId: 'u2', actorName: 'Ana', actorEmail: 'ana@example.com', targetName: null, targetEmail: 'bia@example.com' },
      { actorId: 'x', actorName: null, actorEmail: null },
    ]);
  });
});
