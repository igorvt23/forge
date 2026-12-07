import { describe, expect, it } from 'vitest';
import { actionLabel, actorLabel, auditCsv, auditDetails, filterAudit, formatUtc, shiftDay, type AuditRecord } from './audit';

const records: AuditRecord[] = [
  { id: '1', at: '2026-12-07T13:05:09.000Z', kind: 'action', action: 'pause', actorId: 'u1', actorName: 'Ana', actorEmail: 'ana@example.com', projectId: 'p1', projectName: 'Site', source: 'web' },
  { id: '2', at: '2026-12-07T12:00:00.000Z', kind: 'error', action: 'request-error', actorId: 'u2abcdefgh', status: 500, method: 'POST', path: '/api/v1/rooms/r1/board', requestId: 'req-1', source: 'muse' },
  { id: '3', at: '2026-12-06T23:59:00.000Z', kind: 'action', action: 'invite', actorId: 'u1', actorName: 'Ana', targetId: 'u3', targetEmail: 'bia@example.com', role: 'manager', source: 'web' },
];

describe('apresentação dos logs', () => {
  it('traduz ações conhecidas e mantém códigos novos', () => {
    expect(actionLabel('timer-start')).toBe('Cronômetro iniciado');
    expect(actionLabel('nova-acao')).toBe('nova-acao');
  });
  it('mostra autor por nome, e-mail ou ID abreviado', () => {
    expect(actorLabel(records[0])).toBe('Ana');
    expect(actorLabel(records[1])).toBe('u2abcdef…');
  });
  it('descreve detalhes de ações e erros', () => {
    expect(auditDetails(records[0])).toBe('Site');
    expect(auditDetails(records[1])).toBe('POST · /api/v1/rooms/r1/board · HTTP 500 · ID req-1');
    expect(auditDetails(records[2])).toBe('bia@example.com como Gestor');
  });
  it('formata o horário em UTC, sem deslocamento artificial', () => {
    expect(formatUtc('2026-12-06T23:59:00.000Z')).toBe('06/12/2026 23:59:00');
  });
  it('filtra por tipo e pesquisa no texto exibido', () => {
    expect(filterAudit(records, 'error', '').map(record => record.id)).toEqual(['2']);
    expect(filterAudit(records, 'all', 'pausada').map(record => record.id)).toEqual(['1']);
    expect(filterAudit(records, 'action', 'BIA@').map(record => record.id)).toEqual(['3']);
  });
  it('desloca datas civis entre meses', () => {
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
    expect(shiftDay('2026-12-07', -29)).toBe('2026-11-08');
  });
  it('exporta CSV com separador ; e células de fórmula neutralizadas', () => {
    const csv = auditCsv([{ ...records[0], actorName: '=HYPERLINK("x")' }]);
    expect(csv.startsWith('﻿Data/hora (UTC);Tipo;Ação')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('07/12/2026 13:05:09;Ação;Execução pausada');
  });
});
