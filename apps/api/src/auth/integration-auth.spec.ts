import { describe, expect, it, vi } from 'vitest';
import { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { FirebaseAuthGuard } from './firebase-auth.guard.js';
import type { FirebaseAdminService } from '../firebase/firebase-admin.service.js';

function setup(record: unknown, url = '/api/v1/rooms/r1/projects') {
  const request = { url, headers: { authorization: 'Bearer forge_secret' } };
  const firebase = { firestore: { collection: () => ({ doc: () => ({ get: async () => ({ data: () => record }) }) }) } } as unknown as FirebaseAdminService;
  const reflector = { getAllAndOverride: vi.fn(() => false) } as unknown as Reflector;
  const context = { getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => request }) } as unknown as ExecutionContext;
  return { guard: new FirebaseAuthGuard(reflector, firebase), context, request };
}
describe('token dedicado ao Muse', () => {
  const valid = { uid: 'igor', roomId: 'r1', expiresAt: '2099-01-01T00:00:00Z', revoked: false };
  it('aceita token apenas para projetos da sala vinculada', async () => {
    const { guard, context, request } = setup(valid);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request).toMatchObject({ user: { uid: 'igor' }, integration: { roomId: 'r1' } });
  });
  it.each(['/api/v1/jarvis', '/api/v1/jarvis/projects', '/api/v1/jarvis/projects/p1/tasks?x=1'])('aceita rotas JARVIS com sala derivada do token: %s', async path => {
    const { guard, context, request } = setup(valid, path);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request).toMatchObject({ integration: { roomId: 'r1' } });
  });
  it.each([undefined, { ...valid, revoked: true }, { ...valid, expiresAt: '2000-01-01' }, { ...valid, expiresAt: 'invalid' }])('rejeita token inválido, expirado ou revogado', async record => {
    const { guard, context } = setup(record); await expect(guard.canActivate(context)).rejects.toThrow();
  });
  it.each(['/api/v1/rooms/r2/projects', '/api/v1/rooms/r1/integration-tokens', '/api/v1/auth/me', '/api/v1/rooms/r1/projects-other', '/api/v1/jarvis-admin'])('impede acesso fora do escopo: %s', async path => {
    const { guard, context } = setup(valid, path); await expect(guard.canActivate(context)).rejects.toThrow();
  });
});
