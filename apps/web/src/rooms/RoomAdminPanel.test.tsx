import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { RoomAdminPanel } from './RoomAdminPanel';
vi.mock('../firebase', () => ({ firebaseAuth: {} }));
vi.mock('firebase/auth', () => ({ sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined) }));
afterEach(cleanup);
async function submit(requiresPasswordSetup: boolean) {
  const api = vi.fn(async (path: string) => path.includes('/audit') ? { items: [] } : { email: 'invited@example.com', requiresPasswordSetup });
  render(<RoomAdminPanel roomId="r1" api={api} />);
  fireEvent.click(screen.getByText('Administração da sala'));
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
