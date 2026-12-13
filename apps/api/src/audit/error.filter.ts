import { ArgumentsHost, Catch, HttpException, Inject, Injectable, type ExceptionFilter } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { randomUUID } from 'node:crypto';
import { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';

@Catch()
@Injectable()
export class AuditErrorFilter implements ExceptionFilter {
  constructor(@Inject(HttpAdapterHost) private readonly adapter: HttpAdapterHost, @Inject(FirebaseAdminService) private readonly firebase: FirebaseAdminService) {}
  async catch(error: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<AuthenticatedRequest>();
    const status = error instanceof HttpException ? error.getStatus() : 500;
    const requestId = randomUUID();
    const roomId = request.url?.match(/^\/api\/v1\/rooms\/([a-zA-Z0-9_-]{1,100})(?:\/|$)/)?.[1] ?? request.integration?.roomId;
    if (status >= 500 && roomId && request.user) {
      // Never store headers, payloads, exception objects or SDK stacks: they may contain secrets.
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        // The write may fail after the timeout wins the race; handling it here prevents an unhandled rejection
        // from terminating the serverless process.
        const actorId = request.user.uid;
        const write = Promise.resolve().then(() => this.firebase.firestore.collection('rooms').doc(roomId).collection('audit').doc(requestId).set({ at: new Date().toISOString(), kind: 'error', action: 'request-error', message: 'Falha interna na operação.', status, requestId, actorId: actorId, source: request.integration ? 'muse' : 'web', method: request.method ?? '', path: (request.url ?? '').split('?')[0] }))
          .catch(() => { console.error('Não foi possível registrar a falha de requisição:', requestId); });
        await Promise.race([write, new Promise<void>(resolve => { timeout = setTimeout(resolve, 1500); })]);
      } catch { console.error('Não foi possível registrar a falha de requisição:', requestId); }
      finally { if (timeout) clearTimeout(timeout); }
    }
    const payload = status >= 500 ? { statusCode: status, message: 'Serviço temporariamente indisponível. Tente novamente.', requestId } : error instanceof HttpException ? error.getResponse() : { statusCode: status, message: 'Falha na operação.', requestId };
    this.adapter.httpAdapter.reply(context.getResponse(), payload, status);
  }
}
