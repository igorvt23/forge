import { describe, expect, it } from 'vitest';
import { JarvisController, projectProgress } from './jarvis.controller.js';
import type { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';

/** Minimal in-memory Firestore: enough for the room/project/audit paths the JARVIS routes touch. */
function fakeFirestore(seed: Record<string, Record<string, unknown>>) {
  const store = new Map(Object.entries(seed).map(([path, data]) => [path, structuredClone(data)]));
  let auto = 0;
  const doc = (path: string): any => ({
    id: path.split('/').pop(), path,
    collection: (name: string) => collection(`${path}/${name}`),
    get: async () => snapshot(path),
    set: async (data: unknown) => { store.set(path, structuredClone(data) as Record<string, unknown>); },
  });
  const snapshot = (path: string) => ({ id: path.split('/').pop(), exists: store.has(path), ref: doc(path), data: () => structuredClone(store.get(path)) });
  const collection = (path: string): any => {
    const query = (filters: [string, unknown][] = []): any => ({
      orderBy: () => query(filters), limit: () => query(filters),
      where: (field: string, _op: string, value: unknown) => query([...filters, [field, value]]),
      get: async () => {
        const docs = [...store.keys()].filter(key => key.startsWith(path + '/') && !key.slice(path.length + 1).includes('/')).map(snapshot)
          .filter(item => filters.every(([field, value]) => (item.data() as Record<string, unknown>)[field] === value));
        return { docs, size: docs.length };
      },
    });
    return { ...query(), doc: (id?: string) => doc(`${path}/${id ?? `auto${++auto}`}`) };
  };
  const transaction = {
    getAll: async (...refs: any[]) => refs.map(ref => snapshot(ref.path)),
    get: async (ref: any) => ref.get(),
    set: (ref: any, data: unknown) => { store.set(ref.path, structuredClone(data) as Record<string, unknown>); },
    update: (ref: any, data: Record<string, unknown>) => { store.set(ref.path, { ...store.get(ref.path), ...data }); },
    delete: (ref: any) => { store.delete(ref.path); },
  };
  const firestore = { collection, runTransaction: async (callback: (tx: typeof transaction) => unknown) => callback(transaction) };
  return { firebase: { firestore } as unknown as FirebaseAdminService, store };
}

function setup(role = 'admin') {
  const { firebase, store } = fakeFirestore({
    'rooms/r1': { name: 'Sala', activeProjectId: null, boardVersion: 0 },
    'rooms/r1/members/igor': { role },
    'rooms/r2': { name: 'Outra' },
    'rooms/r2/projects/alheio': { id: 'alheio', name: 'Outra sala', activities: [], columnId: 'backlog', createdAt: '2026-12-01T00:00:00Z' },
  });
  const request = { user: { uid: 'igor' }, integration: { tokenId: 'hash', roomId: 'r1' } } as AuthenticatedRequest;
  return { controller: new JarvisController(firebase), store, request };
}
const audits = (store: Map<string, Record<string, unknown>>) => [...store.entries()].filter(([key]) => key.startsWith('rooms/r1/audit/')).map(([, value]) => value);

describe('API JARVIS', () => {
  it('cria projeto no backlog de forma idempotente, auditado como muse', async () => {
    const { controller, store, request } = setup();
    const first = await controller.createProject(request, 'p-1', { name: ' Site novo ', priority: 5, planned_date: '2026-12-20' });
    expect(first.project).toMatchObject({ id: 'p-1', name: 'Site novo', column_id: 'backlog', column_label: 'Backlog', priority: 5, planned_date: '2026-12-20', progress: 0, tasks: [] });
    const again = await controller.createProject(request, 'p-1', { name: 'Outro nome' });
    expect(again.project.name).toBe('Site novo');
    expect(audits(store)[0]).toMatchObject({ action: 'create', source: 'muse', tokenId: 'hash', actorId: 'igor' });
  });

  it('exige Idempotency-Key e rejeita campos desconhecidos', async () => {
    const { controller, request } = setup();
    await expect(controller.createProject(request, undefined, { name: 'X' })).rejects.toThrow('Idempotency-Key');
    await expect(controller.createProject(request, 'p/../x', { name: 'X' })).rejects.toThrow('Idempotency-Key');
    await expect(controller.createProject(request, 'p-2', { name: 'X', column_id: 'done' })).rejects.toThrow('column_id');
  });

  it('trabalhador cria, lista e conclui tarefas, refletindo progresso', async () => {
    const { controller, request, store } = setup();
    await controller.createProject(request, 'p-1', { name: 'Projeto' });
    store.set('rooms/r1/members/igor', { role: 'worker' });
    const created = await controller.createTask(request, 'p-1', 't-1', { title: 'Escrever testes' });
    await controller.createTask(request, 'p-1', 't-1', { title: 'Escrever testes' });
    await controller.createTask(request, 'p-1', 't-2', { title: 'Revisar' });
    expect(created.task).toEqual({ id: 't-1', title: 'Escrever testes', completed: false, completed_at: null });
    expect((await controller.updateTask(request, 'p-1', 't-1', { completed: true })).task.completed).toBe(true);
    expect((await controller.listTasks(request, 'p-1')).tasks).toHaveLength(2);
    expect((await controller.getProject(request, 'p-1')).project).toMatchObject({ progress: 50, tasks_total: 2, tasks_done: 1 });
    await expect(controller.updateTask(request, 'p-1', 'nao-existe', { completed: true })).rejects.toThrow('Atividade não encontrada');
    await expect(controller.updateTask(request, 'p-1', 't-1', { completed: 'sim' })).rejects.toThrow();
    await expect(controller.createTask(request, 'p-1', 't-3', { title: 'X', done: true })).rejects.toThrow();
  });

  it('move projeto entre colunas; done conclui e bloqueia novas mudanças', async () => {
    const { controller, request, store } = setup();
    await controller.createProject(request, 'p-1', { name: 'Projeto' });
    expect((await controller.moveProject(request, 'p-1', { column_id: 'review' })).project.column_id).toBe('review');
    await expect(controller.moveProject(request, 'p-1', { column_id: 'inexistente' })).rejects.toThrow('Coluna inválida');
    await expect(controller.moveProject(request, 'p-1', { column_id: 'todo', name: 'x' })).rejects.toThrow();
    const done = await controller.moveProject(request, 'p-1', { column_id: 'done' });
    expect(done.project).toMatchObject({ column_id: 'done', progress: 100 });
    expect(done.project.completed_at).toBeTruthy();
    await expect(controller.moveProject(request, 'p-1', { column_id: 'todo' })).rejects.toThrow('encerrado');
    expect(store.has('rooms/r1/projects/p-1')).toBe(true);
  });

  it('trabalhador não cria nem move projetos', async () => {
    const { controller, request, store } = setup('worker');
    await expect(controller.createProject(request, 'p-1', { name: 'X' })).rejects.toThrow('perfil');
    store.set('rooms/r1/projects/p-1', { id: 'p-1', name: 'P', description: '', columnId: 'backlog', executionState: 'idle', pauseReason: null, activities: [], createdAt: '2026-12-01T00:00:00Z', completedAt: null });
    await expect(controller.moveProject(request, 'p-1', { column_id: 'todo' })).rejects.toThrow('perfil');
  });

  it('lista somente projetos da sala do token, sem arquivados por padrão', async () => {
    const { controller, request, store } = setup();
    await controller.createProject(request, 'p-1', { name: 'Ativo' });
    store.set('rooms/r1/projects/p-2', { id: 'p-2', name: 'Arquivado', description: '', columnId: 'backlog', executionState: 'idle', pauseReason: null, activities: [], createdAt: '2026-12-01T00:00:00Z', completedAt: null, archivedAt: '2026-12-02T00:00:00Z' });
    expect((await controller.listProjects(request)).projects.map(item => item.id)).toEqual(['p-1']);
    expect((await controller.listProjects(request, 'true')).projects.map(item => item.id).sort()).toEqual(['p-1', 'p-2']);
    expect((await controller.listProjects(request, undefined, 'todo')).projects).toEqual([]);
    await expect(controller.getProject(request, 'alheio')).rejects.toThrow('Projeto não encontrado');
    expect((await controller.columns(request)).columns.map(column => column.id)).toContain('in-progress');
  });

  it('recusa DELETE e chamadas sem token de integração', async () => {
    const { controller } = setup();
    expect(() => controller.refuseProjectDelete()).toThrow('não apaga');
    expect(() => controller.refuseTaskDelete()).toThrow('não apaga');
    await expect(controller.listProjects({ user: { uid: 'igor' } } as AuthenticatedRequest)).rejects.toThrow('forge_');
  });

  it('progresso: done = 100, sem tarefas = 0, demais pela proporção', () => {
    expect(projectProgress({ columnId: 'done', activities: [] })).toBe(100);
    expect(projectProgress({ columnId: 'todo', activities: [] })).toBe(0);
    expect(projectProgress({ columnId: 'todo', activities: [{ id: 'a', title: 'a', completedAt: 'x' }, { id: 'b', title: 'b', completedAt: null }, { id: 'c', title: 'c', completedAt: null }] })).toBe(33);
  });
});
