import type { DemoProject } from '../demo/DemoRoomContext';
export function compareProjects(left: DemoProject, right: DemoProject) {
  const active = Number(right.executionState === 'active') - Number(left.executionState === 'active');
  if (active) return active;
  if (left.executionState !== 'active') {
    const priority = (left.priority ?? 100) - (right.priority ?? 100);
    if (priority) return priority;
  }
  return left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id);
}
export function formatDuration(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
