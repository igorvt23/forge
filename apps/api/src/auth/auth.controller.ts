import { Body, Controller, Get, Post, Inject, Req, BadRequestException, UnauthorizedException } from "@nestjs/common";
import { AuthenticatedRequest } from "./authenticated-request.js";
import { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import { objectBody } from '../rooms/project-rules.js';

@Controller("auth")
export class AuthController {
  constructor(@Inject(FirebaseAdminService) private readonly firebase: FirebaseAdminService) {}
  @Get('preferences')
  async preferences(@Req() request: AuthenticatedRequest) {
    const snapshot = await this.firebase.firestore.collection('users').doc(request.user!.uid).get();
    const data = snapshot.data();
    return { name: data?.name ?? request.user?.name ?? '', theme: data?.theme ?? 'dark' };
  }
  @Post('preferences')
  async savePreferences(@Req() request: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    body = objectBody(body);
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 120 || !['dark', 'light'].includes(String(body.theme))) throw new BadRequestException('Informe um nome e tema válidos.');
    const preferences = { name: body.name.trim(), theme: body.theme };
    await this.firebase.firestore.collection('users').doc(request.user!.uid).set(preferences, { merge: true });
    return preferences;
  }
  @Get("me")
  getCurrentUser(@Req() request: AuthenticatedRequest) {
    const user = request.user;
    if (!user) throw new UnauthorizedException();

    return {
      uid: user.uid,
      email: user.email ?? null,
      name: user.name ?? null,
      emailVerified: user.email_verified ?? false,
    };
  }
}
