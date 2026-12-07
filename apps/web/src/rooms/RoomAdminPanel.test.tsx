import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { RoomAdminPanel } from './RoomAdminPanel';
vi.mock('../firebase', () => ({ firebaseAuth: {} }));
vi.mock('firebase/auth', () => ({ sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined) }));
afterEach(cleanup);
async function submit(requiresPasswordSetup: boolean) {
  const api = vi.fn(async (path: string) => path.includes('/audit') ? { items: [] } : path.endsWith('/members') ? [] : { email: 'invited@example.com', requiresPasswordSetup });
  render(<RoomAdminPanel roomId="r1" api={api} />);
  fireEvent.change(screen.getByLabelText('E-mail do convite'), { target: { value: 'invited@example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Convidar para esta sala' }));
  return api;
}
it('vincula conta existente sem enviar recuperação de senha', async () => {
  const api = await submit(false);
  expect(await screen.findByText('Conta vinculada à sala. A pessoa pode entrar usando a senha atual.')).toBeTruthy();
  expect(sendPasswordResetEmail).not.toHaveBeenCalled();
  expect(api).toHaveBeenCalledWith('/r1/invitations', { email: 'invited@example.com', role: 'worker' });
});
it('solicita e-mail para conta nova após o vínculo na sala', async () => {
  await submit(true);
  expect(await screen.findByText('Conta vinculada. E-mail para cadastro de senha solicitado ao Firebase.')).toBeTruthy();
  expect(sendPasswordResetEmail).toHaveBeenCalledWith({}, 'invited@example.com');
});
it('informa vínculo preservado se a entrega falhar', async () => {
  vi.mocked(sendPasswordResetEmail).mockRejectedValueOnce(new Error('offline'));
  await submit(true);
  expect(await screen.findByText('Conta vinculada, mas o e-mail não foi enviado. Repita o convite para tentar novamente.')).toBeTruthy();
});
it('mostra logs com autor, ação traduzida e filtro de erros', async () => {
  const items = [
    { id: 'a', at: '2026-12-07T10:00:00.000Z', kind: 'action', action: 'pause', actorId: 'u1', actorName: 'Ana', projectName: 'Site', source: 'web' },
    { id: 'b', at: '2026-12-07T09:00:00.000Z', kind: 'error', action: 'request-error', actorId: 'u1', actorName: 'Ana', status: 500, method: 'POST', path: '/api/v1/rooms/r1/board', requestId: 'req-9', source: 'web' },
  ];
  const api = vi.fn(async (path: string) => path.includes('/audit') ? { items, truncated: false } : []);
  render(<RoomAdminPanel roomId="r1" api={api} />);
  expect(await screen.findByText('Execução pausada')).toBeTruthy();
  expect(screen.getByText('Site')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Tipo de registro'), { target: { value: 'error' } });
  expect(screen.queryByText('Execução pausada')).toBeNull();
  expect(screen.getByText('POST · /api/v1/rooms/r1/board · HTTP 500 · ID req-9')).toBeTruthy();
});
it('consulta períodos predefinidos em UTC', async () => {
  const api = vi.fn(async (path: string) => path.includes('/audit') ? { items: [] } : []);
  render(<RoomAdminPanel roomId="r1" api={api} />);
  await screen.findByText('Nenhum registro no período.');
  fireEvent.click(screen.getByRole('button', { name: '7 dias' }));
  const today = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10);
  expect(api).toHaveBeenCalledWith(`/r1/audit?from=${start}&to=${today}`);
});
