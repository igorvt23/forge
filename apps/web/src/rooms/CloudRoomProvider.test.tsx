import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CloudRoomProvider } from './CloudRoomProvider';
import { ProjectsPage } from '../pages/ProjectsPage';
import { RoomToolbarSlot } from './RoomToolbar';
vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ user: account }) }));
const account = { uid: 'owner', getIdToken: async () => 'test-token', getIdTokenResult: async () => ({ claims: { admin: true } }) };
const fetchMock = vi.fn();
const reply = (body: unknown, status = 200) => ({ ok: status < 400, json: async () => body });
beforeEach(() => { vi.stubGlobal('fetch', fetchMock); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('seleciona sala existente ao entrar e permite criar pela aba Projetos', async () => {
  fetchMock.mockImplementation(async (path: string, options: RequestInit) => {
    if (path.endsWith('/rooms')) return reply([{ id: 'r1', name: 'Minha sala', role: 'admin' }]);
    if (options.method === 'GET') return reply([]);
    const body = JSON.parse(String(options.body)); return reply({ id: path.split('/').pop(), name: body.name, description: '', activities: [], columnId: 'backlog', executionState: 'idle', pauseReason: null, createdAt: '', completedAt: null });
  });
  render(<CloudRoomProvider><RoomToolbarSlot /><ProjectsPage /></CloudRoomProvider>);
  await screen.findByText('Nenhum projeto cadastrado');
  fireEvent.click(screen.getByRole('button', { name: 'Novo projeto' }));
  fireEvent.change(screen.getByLabelText('Nome do projeto'), { target: { value: 'Projeto real' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar projeto' }));
  expect(await screen.findByRole('dialog', { name: 'Projeto real' })).toBeTruthy();
  expect(fetchMock.mock.calls.some(([path, options]) => path.includes('/r1/projects/') && JSON.parse(options.body).action === 'create')).toBe(true);
});
it('seleciona a sala recém-criada e habilita projetos sem seleção manual', async () => {
  fetchMock.mockImplementation(async (_path: string, options: RequestInit) => reply(options.method === 'POST' ? { id: 'new-room', name: 'Nova', role: 'admin' } : []));
  render(<CloudRoomProvider><RoomToolbarSlot /><ProjectsPage /></CloudRoomProvider>);
  await screen.findByLabelText('Nova sala');
  expect((screen.getByRole('button', { name: 'Novo projeto' }) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Nova sala'), { target: { value: 'Nova' } });
  fireEvent.click(screen.getByRole('button', { name: 'Criar sala' }));
  await screen.findByText('Nenhum projeto cadastrado');
  expect((screen.getByRole('combobox', { name: 'Sala' }) as HTMLSelectElement).value).toBe('new-room');
  expect((screen.getByRole('button', { name: 'Novo projeto' }) as HTMLButtonElement).disabled).toBe(false);
});
it('mostra falha de conexão sem esconder os controles do admin', async () => {
  fetchMock.mockRejectedValue(new Error('offline'));
  render(<CloudRoomProvider><RoomToolbarSlot /><ProjectsPage /></CloudRoomProvider>);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Criar sala' })).toBeTruthy();
});
