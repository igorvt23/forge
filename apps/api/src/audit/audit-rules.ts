import { BadRequestException } from '@nestjs/common';

export const auditLimit = 500;
export const maxAuditRangeDays = 366;

function isCivilDate(day: unknown): day is string {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day;
}

/** Converts civil UTC dates (YYYY-MM-DD) into an inclusive start and exclusive end instant. */
export function parseAuditRange(from: unknown, to: unknown, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const start = from === undefined || from === '' ? today : from;
  const end = to === undefined || to === '' ? today : to;
  if (!isCivilDate(start) || !isCivilDate(end)) throw new BadRequestException('Datas inválidas. Use o formato AAAA-MM-DD.');
  if (start > end) throw new BadRequestException('A data inicial deve ser anterior ou igual à final.');
  const exclusiveEnd = new Date(end); exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
  if ((exclusiveEnd.getTime() - Date.parse(start)) / 86400000 > maxAuditRangeDays) throw new BadRequestException(`Consulte no máximo ${maxAuditRangeDays} dias por vez.`);
  return { start, end, exclusiveEnd: exclusiveEnd.toISOString() };
}

export interface Person { uid: string; name: string | null; email: string | null }

/** Adds readable actor identity to audit records without exposing anything beyond name and e-mail. */
export function withActors<T extends { actorId?: unknown; targetId?: unknown }>(items: T[], people: Map<string, Person>) {
  return items.map(item => {
    const actor = typeof item.actorId === 'string' ? people.get(item.actorId) : undefined;
    const target = typeof item.targetId === 'string' ? people.get(item.targetId) : undefined;
    return { ...item, actorName: actor?.name ?? null, actorEmail: actor?.email ?? null, ...(target ? { targetName: target.name, targetEmail: target.email } : {}) };
  });
}
