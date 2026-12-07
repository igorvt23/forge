import { expect, it, vi } from 'vitest';
import { BadRequestException, type ArgumentsHost } from '@nestjs/common';
import { type HttpAdapterHost } from '@nestjs/core';
import { AuditErrorFilter } from './error.filter.js';
import type { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
it('registra erro interno sem segredos e devolve identificador rastreável', async () => {
  const save = vi.fn().mockResolvedValue(undefined); const reply = vi.fn();
  const auditDocument = { set: save };
  const roomRef = { collection: () => ({ doc: () => auditDocument }) };
  const firebase = { firestore: { collection: () => ({ doc: () => roomRef }) } } as unknown as FirebaseAdminService;
  const adapter = { httpAdapter: { reply } } as unknown as HttpAdapterHost;
  const request = { user: { uid: 'owner' }, method: 'POST', url: '/api/v1/rooms/r1/projects/p?secret=abc', headers: { authorization: 'Bearer SECRET' }, body: { password: 'SECRET' } };
  const host = { switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }) } as unknown as ArgumentsHost;
  await new AuditErrorFilter(adapter, firebase).catch(new Error('SDK secret: SECRET'), host);
  expect(save).toHaveBeenCalledOnce(); expect(JSON.stringify(save.mock.calls)).not.toContain('SECRET'); expect(JSON.stringify(save.mock.calls)).not.toContain('abc');
  expect(reply.mock.calls[0][1].requestId).toBeTruthy(); expect(reply.mock.calls[0][2]).toBe(500);
});
it('não cria escrita no banco para cada erro de validação', async () => {
  const reply = vi.fn(); const firebase = {} as FirebaseAdminService;
  const host = { switchToHttp: () => ({ getRequest: () => ({ url: '/', user: null }), getResponse: () => ({}) }) } as unknown as ArgumentsHost;
  await new AuditErrorFilter({ httpAdapter: { reply } } as unknown as HttpAdapterHost, firebase).catch(new BadRequestException('Inválido'), host);
  expect(reply.mock.calls[0][2]).toBe(400);
});
