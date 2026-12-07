import { BadRequestException, ConflictException } from '@nestjs/common';
export interface BoardColumn { id: string; label: string }
export const defaultColumns: BoardColumn[] = [
  { id: 'backlog', label: 'Backlog' }, { id: 'todo', label: 'A fazer' },
  { id: 'in-progress', label: 'Em andamento' }, { id: 'review', label: 'Em revisão' }, { id: 'done', label: 'Concluído' },
];
export function validateColumns(value: unknown): BoardColumn[] {
  if (!Array.isArray(value) || value.length < 3) throw new BadRequestException('Preserve ao menos as 3 colunas estruturais.');
  const columns: BoardColumn[] = value.map(column => {
    if (!column || typeof column.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(column.id) || typeof column.label !== 'string' || !column.label.trim() || column.label.trim().length > 80) throw new BadRequestException('Coluna inválida.');
    return { id: column.id, label: column.label.trim() };
  });
  if (new Set(columns.map(column => column.id)).size !== columns.length) throw new BadRequestException('IDs de coluna duplicados.');
  if (!['backlog', 'in-progress', 'done'].every(id => columns.some(column => column.id === id))) throw new ConflictException('Preserve as colunas de entrada, execução e conclusão.');
  return columns;
}
