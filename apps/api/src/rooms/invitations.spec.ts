import { describe, expect, it, vi } from 'vitest';
import { RoomsController } from './rooms.controller.js';
import type { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';

const request = { user: { uid: 'owner', email: 'owner@example.com' } } as AuthenticatedRequest;
function setup(role = 'admin') {
  const member = { get: async () => ({ data: () => ({ role }) }) };
  const room = { get: async () => ({ exists: true, data: () => ({ name: 'Sala' }) }), collection: () => ({ doc: () => member }) };
  const batch = { set: vi.fn(), commit: vi.fn().mockResolvedValue(undefined) };
  const account = { uid: 'invited', providerData: [{ providerId: 'password' }] };
  const auth = { getUserByEmail: vi.fn().mockResolvedValue(account), createUser: vi.fn().mockResolvedValue({ uid: 'new', providerData: [] }) };
  const userRef = { collection: () => ({ doc: () => ({}) }) };
  const firebase = { auth, firestore: { collection: (name: string) => ({ doc: () => name === 'rooms' ? room : userRef }), batch: () => batch } } as unknown as FirebaseAdminService;
  return { controller: new RoomsController(firebase), auth, batch };
}
describe('convites por admin', () => {
  it('vincula conta existente sem exigir redefinição de senha', async () => {
    const { controller, auth, batch } = setup();
    const result = await controller.invite(request, 'r1', { email: ' Invited@Example.com ', role: 'manager' });
    expect(result).toMatchObject({ email: 'invited@example.com', role: 'manager', requiresPasswordSetup: false });
    expect(auth.createUser).not.toHaveBeenCalled(); expect(batch.set).toHaveBeenCalledTimes(3); expect(batch.commit).toHaveBeenCalledOnce();
  });
  it('cria conta sem senha e solicita configuração apenas quando necessário', async () => {
    const { controller, auth } = setup(); auth.getUserByEmail.mockRejectedValueOnce({ code: 'auth/user-not-found' });
    expect(await controller.invite(request, 'r1', { email: 'new@example.com', role: 'worker' })).toMatchObject({ requiresPasswordSetup: true });
    expect(auth.createUser).toHaveBeenCalledWith({ email: 'new@example.com' });
  });
  it.each(['worker', 'manager'])('impede convites por %s', async role => {
    const { controller, auth } = setup(role);
    await expect(controller.invite(request, 'r1', { email: 'new@example.com', role: 'worker' })).rejects.toThrow(); expect(auth.getUserByEmail).not.toHaveBeenCalled();
  });
  it.each([{ email: 'invalid', role: 'worker' }, { email: 'new@example.com', role: 'superadmin' }, { email: 'owner@example.com', role: 'worker' }])('rejeita entradas e rebaixamento próprio antes de criar conta', async body => {
    const { controller, auth, batch } = setup();
    await expect(controller.invite(request, 'r1', body)).rejects.toThrow(); expect(auth.getUserByEmail).not.toHaveBeenCalled(); expect(batch.commit).not.toHaveBeenCalled();
  });
  it('não cria outra conta quando a consulta Firebase falha', async () => {
    const { controller, auth } = setup(); auth.getUserByEmail.mockRejectedValueOnce({ code: 'auth/internal-error' });
    await expect(controller.invite(request, 'r1', { email: 'new@example.com', role: 'worker' })).rejects.toBeDefined(); expect(auth.createUser).not.toHaveBeenCalled();
  });
});
