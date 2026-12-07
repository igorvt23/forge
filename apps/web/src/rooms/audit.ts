export interface AuditRecord {
  id: string;
  at: string;
  kind?: 'action' | 'error' | string;
  action?: string;
  actorId?: string;
  actorName?: string | null;
  actorEmail?: string | null;
  targetId?: string;
  targetName?: string | null;
  targetEmail?: string | null;
  projectId?: string;
  projectName?: string;
  roomName?: string;
  role?: string;
  source?: string;
  tokenId?: string | null;
  movedProjects?: number;
  status?: number;
  method?: string;
  path?: string;
  requestId?: string;
  message?: string;
}

export type AuditKind = 'all' | 'action' | 'error';

const actionLabels: Record<string, string> = {
  create: 'Projeto criado',
  update: 'Projeto editado',
  move: 'Projeto movido',
  start: 'Execução iniciada',
  pause: 'Execução pausada',
  resume: 'Execução retomada',
  archive: 'Projeto arquivado',
  restore: 'Projeto restaurado',
  'add-activity': 'Atividade adicionada',
  'set-activity': 'Atividade atualizada',
  'timer-start': 'Cronômetro iniciado',
  'timer-stop': 'Cronômetro encerrado',
  'board-update': 'Colunas do quadro alteradas',
  invite: 'Convite enviado',
  'room-create': 'Sala criada',
  'room-left': 'Saída da sala',
  'token-issue': 'Token do Muse gerado',
  'token-revoke': 'Token do Muse revogado',
  'request-error': 'Erro interno na requisição',
};

export const roleLabels: Record<string, string> = { worker: 'Trabalhador', manager: 'Gestor', admin: 'Admin/dev' };

export function actionLabel(action?: string) {
  return (action && actionLabels[action]) ?? action ?? 'Registro';
}

export function actorLabel(record: AuditRecord) {
  return record.actorName || record.actorEmail || (record.actorId ? `${record.actorId.slice(0, 8)}…` : 'Desconhecido');
}

export function auditDetails(record: AuditRecord) {
  if (record.kind === 'error') return [record.method, record.path, record.status && `HTTP ${record.status}`, record.requestId && `ID ${record.requestId}`].filter(Boolean).join(' · ');
  const parts: string[] = [];
  if (record.projectName) parts.push(record.projectName);
  else if (record.projectId) parts.push(`Projeto ${record.projectId.slice(0, 8)}…`);
  if (record.roomName) parts.push(record.roomName);
  if (record.targetId) parts.push(`${record.targetName || record.targetEmail || record.targetId.slice(0, 8) + '…'}${record.role ? ` como ${roleLabels[record.role] ?? record.role}` : ''}`);
  if (typeof record.movedProjects === 'number' && record.movedProjects > 0) parts.push(`${record.movedProjects} projeto(s) migrado(s)`);
  if (record.tokenId) parts.push(`Token ${record.tokenId.slice(0, 10)}…`);
  return parts.join(' · ');
}

/** Formats an ISO instant in UTC, matching the audit query, as DD/MM/AAAA HH:MM:SS. */
export function formatUtc(at: string) {
  const date = new Date(at);
  if (!Number.isFinite(date.getTime())) return at;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getUTCDate())}/${pad(date.getUTCMonth() + 1)}/${date.getUTCFullYear()} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
}

export function filterAudit(records: AuditRecord[], kind: AuditKind, search: string) {
  const query = search.trim().toLocaleLowerCase('pt-BR');
  return records.filter(record => (kind === 'all' || record.kind === kind)
    && (!query || [actionLabel(record.action), actorLabel(record), auditDetails(record), record.actorEmail, record.source, formatUtc(record.at)].join(' ').toLocaleLowerCase('pt-BR').includes(query)));
}

/** Shifts a civil UTC date (YYYY-MM-DD) by whole days. */
export function shiftDay(day: string, days: number) {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function csvCell(value: unknown) {
  const text = value === undefined || value === null ? '' : String(value);
  // Prefix formula-like cells so spreadsheets do not evaluate them.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function auditCsv(records: AuditRecord[]) {
  const header = ['Data/hora (UTC)', 'Tipo', 'Ação', 'Autor', 'E-mail do autor', 'Origem', 'Detalhes'];
  const rows = records.map(record => [formatUtc(record.at), record.kind === 'error' ? 'Erro' : 'Ação', actionLabel(record.action), actorLabel(record), record.actorEmail ?? '', record.source ?? '', auditDetails(record)]);
  return '﻿' + [header, ...rows].map(row => row.map(csvCell).join(';')).join('\r\n');
}
