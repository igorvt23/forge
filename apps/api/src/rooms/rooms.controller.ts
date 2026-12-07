import { Body, Controller, Get, Post, Param, Query, Req, BadRequestException, ConflictException, ForbiddenException, NotFoundException, Inject } from '@nestjs/common';
import { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import { applyCommand, authorize, text, projectMetadata, type Project } from './project-rules.js';
import { createHash, randomBytes } from 'node:crypto';

@Controller('rooms')
export class RoomsController {
  constructor(@Inject(FirebaseAdminService) private readonly firebase: FirebaseAdminService) {}
  private uid(request: AuthenticatedRequest) { return request.user!.uid; }
  private room(id: string) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new NotFoundException('Sala inválida.');
    return this.firebase.firestore.collection('rooms').doc(id);
  }
  @Get()
  async list(@Req() request: AuthenticatedRequest) {
    const snapshots = await this.firebase.firestore.collection('users').doc(this.uid(request)).collection('rooms').get();
    return snapshots.docs.map(doc => ({ ...doc.data(), id: doc.id }));
  }
  @Post()
  async create(@Req() request: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    if (request.user?.admin !== true) throw new ForbiddenException('Somente admin cria salas.');
    const name = text(body.name); const ref = this.firebase.firestore.collection('rooms').doc();
    const uid = this.uid(request); const batch = this.firebase.firestore.batch();
    batch.set(ref, { name, activeProjectId: null, createdAt: new Date().toISOString() });
    batch.set(ref.collection('members').doc(uid), { role: 'admin' });
    batch.set(this.firebase.firestore.collection('users').doc(uid).collection('rooms').doc(ref.id), { name, role: 'admin' });
    await batch.commit(); return { id: ref.id, name, role: 'admin' };
  }
  @Get(':roomId/projects')
  async projects(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId);
    const member = await room.collection('members').doc(this.uid(request)).get(); authorize(member.data()?.role);
    const snapshot = await room.collection('projects').orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(doc => doc.data());
  }
  @Post(':roomId/invitations')
  async invite(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string, @Body() body: Record<string, unknown>) {
    const room = this.room(roomId); const member = await room.collection('members').doc(this.uid(request)).get();
    if (member.data()?.role !== 'admin') throw new ForbiddenException('Somente admin convida pessoas.');
    const email = text(body.email, 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException('E-mail inválido.');
    const role = body.role; authorize(role);
    if (email === request.user?.email?.toLowerCase() && role !== 'admin') throw new ConflictException('Você não pode remover seu próprio perfil admin por um convite.');
    let account;
    try { account = await this.firebase.auth.getUserByEmail(email); }
    catch (error) {
      if ((error as { code?: string }).code !== 'auth/user-not-found') throw error;
      account = await this.firebase.auth.createUser({ email });
    }
    const roomSnapshot = await room.get();
    if (!roomSnapshot.exists) throw new NotFoundException();
    const batch = this.firebase.firestore.batch();
    batch.set(room.collection('members').doc(account.uid), { role });
    batch.set(this.firebase.firestore.collection('users').doc(account.uid).collection('rooms').doc(roomId), { name: roomSnapshot.data()!.name, role });
    batch.set(room.collection('audit').doc(), { at: new Date().toISOString(), actorId: this.uid(request), action: 'invite', targetId: account.uid, role, kind: 'action', source: 'web' });
    await batch.commit();
    // Delivery uses Firebase Authentication's password setup e-mail in the client.
    return { email, uid: account.uid, role, requiresPasswordSetup: !account.providerData.some(provider => provider.providerId === 'password') };
  }
  @Post(':roomId/projects/:projectId')
  async command(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string, @Param('projectId') projectId: string, @Body() body: Record<string, unknown>) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(projectId)) throw new NotFoundException('Projeto inválido.');
    const room = this.room(roomId); const projectRef = room.collection('projects').doc(projectId);
    const auditRef = room.collection('audit').doc(); const now = new Date().toISOString();
    return this.firebase.firestore.runTransaction(async transaction => {
      const [roomSnapshot, member, snapshot] = await transaction.getAll(room, room.collection('members').doc(this.uid(request)), projectRef);
      if (!roomSnapshot.exists) throw new NotFoundException('Sala não encontrada.');
      const role = member.data()?.role; authorize(role, body.action === 'create');
      let project: Project;
      if (body.action === 'create') {
        if (snapshot.exists) return snapshot.data();
        project = { id: projectId, name: text(body.name), description: '', color: '#F5A623', plannedDate: null, timeline: [], ...projectMetadata(body), columnId: 'backlog', executionState: 'idle', pauseReason: null, activities: [], createdAt: now, completedAt: null };
      } else {
        if (!snapshot.exists) throw new NotFoundException('Projeto não encontrado.');
        project = applyCommand(snapshot.data() as Project, body, roomSnapshot.data()?.activeProjectId ?? null, role, now);
      }
      transaction.set(projectRef, project);
      const activeId = roomSnapshot.data()?.activeProjectId ?? null;
      if (project.executionState === 'active') transaction.update(room, { activeProjectId: projectId });
      else if (activeId === projectId) transaction.update(room, { activeProjectId: null });
      transaction.set(auditRef, { at: now, actorId: this.uid(request), action: body.action, projectId, kind: 'action', source: request.integration ? 'muse' : 'web', tokenId: request.integration?.tokenId ?? null });
      return project;
    });
  }
  @Post(':roomId/integration-tokens')
  async issueToken(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId); const member = await room.collection('members').doc(this.uid(request)).get();
    if (member.data()?.role !== 'admin') throw new ForbiddenException('Somente admin emite tokens.');
    const token = 'forge_' + randomBytes(32).toString('base64url');
    const tokenId = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString();
    await this.firebase.firestore.collection('integrationTokens').doc(tokenId).set({ uid: this.uid(request), roomId, expiresAt, revoked: false });
    return { token, tokenId, expiresAt };
  }
  @Post(':roomId/integration-tokens/:tokenId/revoke')
  async revokeToken(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string, @Param('tokenId') tokenId: string) {
    const room = this.room(roomId); const member = await room.collection('members').doc(this.uid(request)).get();
    if (member.data()?.role !== 'admin') throw new ForbiddenException();
    if (!/^[a-f0-9]{64}$/.test(tokenId)) throw new NotFoundException();
    const ref = this.firebase.firestore.collection('integrationTokens').doc(tokenId);
    await this.firebase.firestore.runTransaction(async transaction => {
      const record = await transaction.get(ref);
      if (record.data()?.roomId !== roomId) throw new NotFoundException();
      transaction.update(ref, { revoked: true });
    });
    return { revoked: true };
  }
  @Get(':roomId/audit')
  async audit(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string, @Query('from') from: string, @Query('to') to: string) {
    const room = this.room(roomId); const member = await room.collection('members').doc(this.uid(request)).get();
    if (member.data()?.role !== 'admin') throw new ForbiddenException('Somente admin consulta auditoria.');
    const today = new Date().toISOString().slice(0, 10);
    const start = from ?? today; const end = to ?? today;
    if (![start, end].every(day => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day) || start > end) throw new ForbiddenException('Intervalo inválido.');
    const exclusiveEnd = new Date(end); exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
    const result = await room.collection('audit').where('at', '>=', start).where('at', '<', exclusiveEnd.toISOString()).orderBy('at', 'desc').limit(500).get();
    return { items: result.docs.map(doc => ({ id: doc.id, ...doc.data() })), truncated: result.size === 500 };
  }
}
