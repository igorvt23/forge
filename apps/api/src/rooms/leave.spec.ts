import { expect, it, vi } from 'vitest';
import { RoomsController } from './rooms.controller.js';
import type { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
function setup(role: string, admins = 1, runningRoom?: string) {
  const ref: any = { collection: () => ref, doc: () => ref, where: () => ref, limit: () => ref };
  const transaction = { getAll: async () => [{ data: () => ({ role }) }, { data: () => runningRoom ? { roomId: runningRoom } : undefined }], get: async () => ({ size: admins }), delete: vi.fn(), set: vi.fn() };
  const firebase = { firestore: { collection: () => ref, runTransaction: async (callback: (tx: typeof transaction) => unknown) => callback(transaction) } } as unknown as FirebaseAdminService;
  return { controller: new RoomsController(firebase), transaction };
}
const request = { user: { uid: 'owner' } } as AuthenticatedRequest;
it('impede que o último admin abandone a sala', async () => {
  const { controller, transaction } = setup('admin');
  await expect(controller.leave(request, 'r1')).rejects.toThrow('administrador'); expect(transaction.delete).not.toHaveBeenCalled();
});
it('impede sair com sessão de trabalho aberta na sala', async () => {
  const { controller, transaction } = setup('worker', 1, 'r1');
  await expect(controller.leave(request, 'r1')).rejects.toThrow('cronômetro'); expect(transaction.delete).not.toHaveBeenCalled();
});
it('remove apenas associação e índice pessoal, mantendo projetos e auditoria', async () => {
  const { controller, transaction } = setup('worker');
  expect(await controller.leave(request, 'r1')).toEqual({ left: true });
  expect(transaction.delete).toHaveBeenCalledTimes(2); expect(transaction.set).toHaveBeenCalledOnce();
});
