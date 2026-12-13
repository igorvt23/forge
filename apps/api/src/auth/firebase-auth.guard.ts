import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Inject,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { FirebaseAdminService } from "../firebase/firebase-admin.service.js";
import { AuthenticatedRequest } from "./authenticated-request.js";
import { IS_PUBLIC_KEY } from "./public.decorator.js";
import { createHash } from 'node:crypto';
import type { DecodedIdToken } from 'firebase-admin/auth';

const invalidTokenCodes = new Set([
  "auth/argument-error",
  "auth/id-token-expired",
  "auth/id-token-revoked",
  "auth/invalid-id-token",
  "auth/user-disabled",
  "auth/user-not-found",
]);

@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(FirebaseAdminService) private readonly firebase: FirebaseAdminService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.headers.authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
    if (!token) throw new UnauthorizedException("Envie um Bearer token válido.");

    if (token.startsWith('forge_')) {
      const tokenId = createHash('sha256').update(token).digest('hex');
      const snapshot = await this.firebase.firestore.collection('integrationTokens').doc(tokenId).get();
      const record = snapshot.data();
      if (!record || record.revoked || Date.parse(record.expiresAt) <= Date.now() || !Number.isFinite(Date.parse(record.expiresAt))) throw new UnauthorizedException('Token de integração inválido ou expirado.');
      const path = new URL(request.url ?? '/', 'http://localhost').pathname;
      // Integration credentials cannot reach accounts, invitations or token administration.
      // The JARVIS API derives the room from this token, so it never accepts a room chosen by the caller.
      const allowed = [`/api/v1/rooms/${record.roomId}/projects`, '/api/v1/jarvis'];
      if (!allowed.some(prefix => path === prefix || path.startsWith(prefix + '/'))) throw new UnauthorizedException('Token restrito aos projetos da sala vinculada.');
      request.user = { uid: record.uid } as DecodedIdToken;
      request.integration = { tokenId, roomId: record.roomId };
      return true;
    }

    try {
      request.user = await this.firebase.auth.verifyIdToken(token);
      return true;
    } catch (error) {
      const code = typeof error === "object" && error !== null && "code" in error
        ? String(error.code)
        : "";

      if (invalidTokenCodes.has(code)) {
        throw new UnauthorizedException("Token Firebase inválido ou expirado.");
      }

      throw new ServiceUnavailableException("Serviço de autenticação indisponível.");
    }
  }
}
