import { describe, expect, it, vi } from 'vitest';
import { RoomsController } from './rooms.controller.js';
import type { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';

const request = { user: { uid: 'owner' } } as AuthenticatedRequest;
function setup(role = 'admin', failIdentity = false) {
  const records = [{ id: 'a1', data: () => ({ at: '2026-12-07T10:00:00.000Z', actorId: 'owner', action: 'invite', targetId: 'w1', kind: 'action' }) }];
  const memberDocs = [{ id: 'owner', data: () => ({ role: 'admin' }) }, { id: 'w1', data: () => ({ role: 'worker' }) }];
  const query: any = { where: vi.fn(() => query), orderBy: () => query, limit: () => query, get: async () => ({ docs: records, size: records.length }) };
  const members = { doc: () => ({ get: async () => ({ data: () => ({ role }) }) }), get: async () => ({ docs: memberDocs }) };
  const room = { collection: (name: string) => name === 'members' ? members : query };
  const users = { doc: (uid: string) => ({ id: uid }) };
  const firestore = {
    collection: (name: string) => name === 'rooms' ? { doc: () => room } : users,
    getAll: vi.fn(async (...refs: { id: string }[]) => refs.map(ref => ({ id: ref.id, data: () => (ref.id === 'owner' ? { name: 'Igor' } : undefined) }))),
  };
  const auth = { getUsers: vi.fn(async () => { if (failIdentity) throw new Error('offline'); return { users: [{ uid: 'owner', email: 'owner@example.com' }, { uid: 'w1', email: 'w1@example.com', displayName: 'Bia' }] }; }) };
  return { controller: new RoomsController({ firestore, auth } as unknown as FirebaseAdminService), query, auth };
}

describe('auditoria e membros', () => {
  it('retorna registros com autor e alvo legíveis', async () => {
    const { controller, query } = setup();
    const result = await controller.audit(request, 'r1', '2026-12-01', '2026-12-07');
    expect(query.where).toHaveBeenCalledWith('at', '<', '2026-12-08T00:00:00.000Z');
    expect(result).toMatchObject({ truncated: false, from: '2026-12-01', to: '2026-12-07' });
    expect(result.items[0]).toMatchObject({ actorName: 'Igor', actorEmail: 'owner@example.com', targetName: 'Bia', targetEmail: 'w1@example.com' });
  });
  it('mantém os registros quando a identidade não pode ser consultada', async () => {
    const { controller } = setup('admin', true);
    const result = await controller.audit(request, 'r1', '2026-12-07', '2026-12-07');
    expect(result.items[0]).toMatchObject({ actorId: 'owner', actorEmail: null });
  });
  it('responde 400 para intervalo inválido', async () => {
    const { controller } = setup();
    await expect(controller.audit(request, 'r1', '2026-12-08', '2026-12-01')).rejects.toMatchObject({ status: 400 });
  });
  it.each(['worker', 'manager'])('bloqueia logs e membros para %s', async role => {
    const { controller } = setup(role);
    await expect(controller.audit(request, 'r1', '2026-12-07', '2026-12-07')).rejects.toMatchObject({ status: 403 });
    await expect(controller.members(request, 'r1')).rejects.toMatchObject({ status: 403 });
  });
  it('lista membros com papel, nome e e-mail', async () => {
    const { controller } = setup();
    expect(await controller.members(request, 'r1')).toEqual([
      { uid: 'owner', role: 'admin', name: 'Igor', email: 'owner@example.com' },
      { uid: 'w1', role: 'worker', name: 'Bia', email: 'w1@example.com' },
    ]);
  });
});
