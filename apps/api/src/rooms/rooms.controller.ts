import { Body, Controller, Get, Post, Param, Query, Req, BadRequestException, ConflictException, ForbiddenException, NotFoundException, Inject } from '@nestjs/common';
import { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import { applyCommand, authorize, text, projectMetadata, objectBody, type Project } from './project-rules.js';
import { createHash, randomBytes } from 'node:crypto';
import { defaultColumns, validateColumns } from './board-rules.js';
import { closeTimer, timerEnd, validateTimerStart } from './time-rules.js';
import { auditLimit, parseAuditRange, withActors, type Person } from '../audit/audit-rules.js';

@Controller('rooms')
export class RoomsController {
  constructor(@Inject(FirebaseAdminService) private readonly firebase: FirebaseAdminService) {}
  private uid(request: AuthenticatedRequest) { return request.user!.uid; }
  /** Resolves display name and e-mail for audit/member listings; failures degrade to IDs only. */
  private async people(uids: string[]) {
    const people = new Map<string, Person>();
    const unique = [...new Set(uids.filter(uid => typeof uid === 'string' && uid))];
    if (!unique.length) return people;
    try {
      const users = this.firebase.firestore.collection('users');
      const profiles = await this.firebase.firestore.getAll(...unique.map(uid => users.doc(uid)));
      for (const profile of profiles) people.set(profile.id, { uid: profile.id, name: profile.data()?.name ?? null, email: null });
      for (let offset = 0; offset < unique.length; offset += 100) {
        const result = await this.firebase.auth.getUsers(unique.slice(offset, offset + 100).map(uid => ({ uid })));
        for (const account of result.users) {
          const current = people.get(account.uid);
          people.set(account.uid, { uid: account.uid, name: current?.name ?? account.displayName ?? null, email: account.email ?? null });
        }
      }
    } catch { /* Identity enrichment is optional; IDs stay available. */ }
    return people;
  }
  private room(id: string) {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw new NotFoundException('Sala inválida.');
    return this.firebase.firestore.collection('rooms').doc(id);
  }
  @Get()
  async list(@Req() request: AuthenticatedRequest) {
    const snapshots = await this.firebase.firestore.collection('users').doc(this.uid(request)).collection('rooms').get();
    return snapshots.docs.map(doc => ({ ...doc.data(), id: doc.id }));
  }
  @Get('timer')
  async currentTimer(@Req() request: AuthenticatedRequest) {
    const snapshot = await this.firebase.firestore.collection('users').doc(this.uid(request)).collection('runningTimer').doc('current').get();
    return { timer: snapshot.data() ?? null };
  }
  @Get(':roomId/board')
  async board(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId);
    const [member, snapshot] = await Promise.all([room.collection('members').doc(this.uid(request)).get(), room.get()]);
    authorize(member.data()?.role);
    return { columns: snapshot.data()?.columns ?? defaultColumns, version: snapshot.data()?.boardVersion ?? 0 };
  }
  @Get(':roomId/state')
  async state(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId);
    const member = await room.collection('members').doc(this.uid(request)).get(); authorize(member.data()?.role);
    const [snapshot, projects, timer] = await Promise.all([
      room.get(), room.collection('projects').orderBy('createdAt', 'desc').get(),
      this.firebase.firestore.collection('users').doc(this.uid(request)).collection('runningTimer').doc('current').get(),
    ]);
    return { projects: projects.docs.map(doc => doc.data()), columns: snapshot.data()?.columns ?? defaultColumns, boardVersion: snapshot.data()?.boardVersion ?? 0, timer: timer.data() ?? null, role: member.data()!.role };
  }
  @Post(':roomId/board')
  async saveBoard(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string, @Body() body: Record<string, unknown>) {
    body = objectBody(body);
    const columns = validateColumns(body.columns); const room = this.room(roomId);
    return this.firebase.firestore.runTransaction(async transaction => {
      const [snapshot, member] = await transaction.getAll(room, room.collection('members').doc(this.uid(request)));
      authorize(member.data()?.role, true);
      const version = snapshot.data()?.boardVersion ?? 0;
      if (body.version !== version) throw new ConflictException('O quadro mudou. Atualize antes de salvar.');
      const removed = (snapshot.data()?.columns ?? defaultColumns).filter((column: { id: string }) => !columns.some(item => item.id === column.id)).map((column: { id: string }) => column.id);
      const target = body.targetColumnId;
      if (removed.length && (target === 'done' || !columns.some(column => column.id === target))) throw new BadRequestException('Escolha uma coluna de destino que não seja a conclusão.');
      const affected = [];
      for (let offset = 0; offset < removed.length; offset += 30) {
        const projects = await transaction.get(room.collection('projects').where('columnId', 'in', removed.slice(offset, offset + 30)));
        affected.push(...projects.docs);
      }
      for (const project of affected) transaction.update(project.ref, { columnId: target });
      transaction.update(room, { columns, boardVersion: version + 1 });
      transaction.set(room.collection('audit').doc(), { at: new Date().toISOString(), actorId: this.uid(request), action: 'board-update', kind: 'action', movedProjects: affected.length, source: 'web' });
      return { columns, version: version + 1 };
    });
  }
  @Post()
  async create(@Req() request: AuthenticatedRequest, @Body() body: Record<string, unknown>) {
    body = objectBody(body);
    if (request.user?.admin !== true) throw new ForbiddenException('Somente admin cria salas.');
    const name = text(body.name); const ref = this.firebase.firestore.collection('rooms').doc();
    const uid = this.uid(request); const batch = this.firebase.firestore.batch();
    batch.set(ref, { name, activeProjectId: null, columns: defaultColumns, boardVersion: 0, createdAt: new Date().toISOString() });
    batch.set(ref.collection('members').doc(uid), { role: 'admin' });
    batch.set(this.firebase.firestore.collection('users').doc(uid).collection('rooms').doc(ref.id), { name, role: 'admin' });
    batch.set(ref.collection('audit').doc(), { at: new Date().toISOString(), actorId: uid, action: 'room-create', kind: 'action', source: 'web', roomName: name });
    await batch.commit(); return { id: ref.id, name, role: 'admin' };
  }
  @Get(':roomId/projects')
  async projects(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId);
    const member = await room.collection('members').doc(this.uid(request)).get(); authorize(member.data()?.role);
    const snapshot = await room.collection('projects').orderBy('createdAt', 'desc').get();
    return snapshot.docs.map(doc => doc.data());
  }
  @Post(':roomId/leave')
  async leave(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId); const uid = this.uid(request);
    return this.firebase.firestore.runTransaction(async transaction => {
      const memberRef = room.collection('members').doc(uid);
      const [member, timer] = await transaction.getAll(memberRef, this.firebase.firestore.collection('users').doc(uid).collection('runningTimer').doc('current'));
      authorize(member.data()?.role);
      if (timer.data()?.roomId === roomId) throw new ConflictException('Encerre seu cronômetro antes de sair da sala.');
      if (member.data()?.role === 'admin') {
        const admins = await transaction.get(room.collection('members').where('role', '==', 'admin').limit(2));
        if (admins.size < 2) throw new ConflictException('Convide outro admin antes de sair. A sala não pode ficar sem administrador.');
      }
      transaction.delete(memberRef);
      transaction.delete(this.firebase.firestore.collection('users').doc(uid).collection('rooms').doc(roomId));
      transaction.set(room.collection('audit').doc(), { at: new Date().toISOString(), actorId: uid, action: 'room-left', kind: 'action', source: 'web' });
      return { left: true };
    });
  }
  @Post(':roomId/invitations')
  async invite(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string, @Body() body: Record<string, unknown>) {
    body = objectBody(body);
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
    body = objectBody(body);
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(projectId)) throw new NotFoundException('Projeto inválido.');
    const room = this.room(roomId); const projectRef = room.collection('projects').doc(projectId);
    const auditRef = room.collection('audit').doc();
    return this.firebase.firestore.runTransaction(async transaction => {
      const [roomSnapshot, member, snapshot] = await transaction.getAll(room, room.collection('members').doc(this.uid(request)), projectRef);
      // Retry timestamps must follow the snapshot just read, including concurrent timer starts.
      const now = new Date().toISOString();
      if (!roomSnapshot.exists) throw new NotFoundException('Sala não encontrada.');
      const role = member.data()?.role; authorize(role, body.action === 'create');
      const columns = roomSnapshot.data()?.columns ?? defaultColumns;
      const uid = this.uid(request);
      const timerRef = this.firebase.firestore.collection('users').doc(uid).collection('runningTimer').doc('current');
      const sessions: { uid: string; startedAt: string; endedAt: string; reason: string }[] = [];
      let project: Project;
      if (body.action === 'create') {
        if (snapshot.exists) return snapshot.data();
        project = { id: projectId, name: text(body.name), description: '', priority: 100, color: '#F5A623', plannedDate: null, timeline: [], ...projectMetadata(body), columnId: 'backlog', executionState: 'idle', pauseReason: null, activities: [], createdAt: now, completedAt: null };
      } else {
        if (!snapshot.exists) throw new NotFoundException('Projeto não encontrado.');
        const previous = snapshot.data() as Project;
        if (body.action === 'timer-start' || body.action === 'timer-stop') {
          const lock = await transaction.get(timerRef); const current = lock.data();
          project = structuredClone(previous);
          if (body.action === 'timer-start') {
            validateTimerStart(project, current as { roomId: string; projectId: string } | undefined, roomId);
            const startedAt = current?.startedAt ?? now;
            project.openTimers = { ...project.openTimers, [uid]: startedAt };
            transaction.set(timerRef, { roomId, projectId, startedAt });
          } else {
            if (current && (current.roomId !== roomId || current.projectId !== projectId)) throw new ConflictException('O cronômetro aberto pertence a outro projeto.');
            const startedAt = project.openTimers?.[uid];
            if (startedAt) {
              const endedAt = timerEnd(startedAt, body.endedAt, now);
              sessions.push({ uid, startedAt, endedAt, reason: body.endedAt ? 'reviewed' : 'manual' });
              project = closeTimer(project, uid, endedAt);
            }
            transaction.delete(timerRef);
          }
        } else {
          project = applyCommand(previous, body, roomSnapshot.data()?.activeProjectId ?? null, role, now, columns);
          if (body.action === 'pause' || (body.action === 'move' && body.columnId === 'done')) {
            const entries = Object.entries(previous.openTimers ?? {});
            const refs = entries.map(([owner]) => this.firebase.firestore.collection('users').doc(owner).collection('runningTimer').doc('current'));
            const locks = refs.length ? await transaction.getAll(...refs) : [];
            for (const [index, [owner, startedAt]] of entries.entries()) {
              sessions.push({ uid: owner, startedAt, endedAt: now, reason: body.action === 'pause' ? 'project-paused' : 'project-completed' });
              project = closeTimer(project, owner, now);
              if (locks[index].data()?.roomId === roomId && locks[index].data()?.projectId === projectId) transaction.delete(refs[index]);
            }
          }
        }
      }
      for (const session of sessions) transaction.set(room.collection('timeSessions').doc(), { userId: session.uid, projectId, startedAt: session.startedAt, endedAt: session.endedAt, milliseconds: Date.parse(session.endedAt) - Date.parse(session.startedAt), reason: session.reason });
      transaction.set(projectRef, project);
      const activeId = roomSnapshot.data()?.activeProjectId ?? null;
      if (project.executionState === 'active') transaction.update(room, { activeProjectId: projectId });
      else if (activeId === projectId) transaction.update(room, { activeProjectId: null });
      transaction.set(auditRef, { at: now, actorId: this.uid(request), action: body.action, projectId, projectName: project.name, kind: 'action', source: request.integration ? 'muse' : 'web', tokenId: request.integration?.tokenId ?? null });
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
    const batch = this.firebase.firestore.batch();
    batch.set(this.firebase.firestore.collection('integrationTokens').doc(tokenId), { uid: this.uid(request), roomId, expiresAt, revoked: false });
    // Only the SHA-256 identifier is audited; the secret is returned once and never stored.
    batch.set(room.collection('audit').doc(), { at: new Date().toISOString(), actorId: this.uid(request), action: 'token-issue', tokenId, kind: 'action', source: 'web' });
    await batch.commit();
    return { token, tokenId, expiresAt };
  }
  @Get(':roomId/integration-tokens')
  async listTokens(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId); const uid = this.uid(request);
    const member = await room.collection('members').doc(uid).get();
    if (member.data()?.role !== 'admin') throw new ForbiddenException();
    const tokens = await this.firebase.firestore.collection('integrationTokens').where('roomId', '==', roomId).get();
    return tokens.docs.filter(doc => doc.data().uid === uid).map(doc => ({ tokenId: doc.id, expiresAt: doc.data().expiresAt, revoked: doc.data().revoked }));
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
      transaction.set(room.collection('audit').doc(), { at: new Date().toISOString(), actorId: this.uid(request), action: 'token-revoke', tokenId, kind: 'action', source: 'web' });
    });
    return { revoked: true };
  }
  @Get(':roomId/members')
  async members(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string) {
    const room = this.room(roomId); const member = await room.collection('members').doc(this.uid(request)).get();
    if (member.data()?.role !== 'admin') throw new ForbiddenException('Somente admin consulta membros.');
    const snapshot = await room.collection('members').get();
    const people = await this.people(snapshot.docs.map(doc => doc.id));
    return snapshot.docs.map(doc => ({ uid: doc.id, role: doc.data().role, name: people.get(doc.id)?.name ?? null, email: people.get(doc.id)?.email ?? null }));
  }
  @Get(':roomId/audit')
  async audit(@Req() request: AuthenticatedRequest, @Param('roomId') roomId: string, @Query('from') from: string, @Query('to') to: string) {
    const room = this.room(roomId); const member = await room.collection('members').doc(this.uid(request)).get();
    if (member.data()?.role !== 'admin') throw new ForbiddenException('Somente admin consulta auditoria.');
    const range = parseAuditRange(from, to);
    const result = await room.collection('audit').where('at', '>=', range.start).where('at', '<', range.exclusiveEnd).orderBy('at', 'desc').limit(auditLimit).get();
    const items = result.docs.map(doc => ({ id: doc.id, ...doc.data() }) as { id: string; actorId?: string; targetId?: string });
    const people = await this.people(items.flatMap(item => [item.actorId, item.targetId].filter((uid): uid is string => typeof uid === 'string')));
    return { items: withActors(items, people), truncated: result.size === auditLimit, from: range.start, to: range.end };
  }
}
