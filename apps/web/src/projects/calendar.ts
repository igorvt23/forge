import type { DemoProject } from '../demo/DemoRoomContext';

export function dateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function projectDayKinds(project: DemoProject, date: Date, now = new Date()): string[] {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
  const kinds: string[] = project.plannedDate === dateKey(date) ? ['Planejado'] : [];
  for (const period of project.timeline ?? []) {
    const periodStart = Date.parse(period.startedAt);
    const periodEnd = period.endedAt ? Date.parse(period.endedAt) : now.getTime();
    // Half-open intervals: ending at midnight does not occupy the following day.
    if (periodStart < end && periodEnd > start && periodEnd > periodStart) {
      const label = period.kind === 'active' ? 'Execução' : 'Pausa';
      if (!kinds.includes(label)) kinds.push(label);
    }
  }
  return kinds;
}
