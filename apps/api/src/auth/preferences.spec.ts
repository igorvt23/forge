import { expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller.js';
import type { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from './authenticated-request.js';
it('salva somente preferências da conta autenticada, ignorando UID fornecido', async () => {
  const set = vi.fn().mockResolvedValue(undefined); const doc = vi.fn(() => ({ set }));
  const controller = new AuthController({ firestore: { collection: () => ({ doc }) } } as unknown as FirebaseAdminService);
  const request = { user: { uid: 'owner' } } as AuthenticatedRequest;
  expect(await controller.savePreferences(request, { uid: 'other', name: ' Igor ', theme: 'light' })).toEqual({ name: 'Igor', theme: 'light' });
  expect(doc).toHaveBeenCalledWith('owner'); expect(set).toHaveBeenCalledWith({ name: 'Igor', theme: 'light' }, { merge: true });
});
it('rejeita tema inválido e nome vazio antes de escrever', async () => {
  const controller = new AuthController({} as FirebaseAdminService);
  const request = { user: { uid: 'owner' } } as AuthenticatedRequest;
  await expect(controller.savePreferences(request, { name: ' ', theme: 'dark' })).rejects.toThrow();
  await expect(controller.savePreferences(request, { name: 'Igor', theme: 'script' })).rejects.toThrow();
});
