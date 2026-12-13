import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, Inject, MethodNotAllowedException, NotFoundException, Param, Patch, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import { FirebaseAdminService } from '../firebase/firebase-admin.service.js';
import type { AuthenticatedRequest } from '../auth/authenticated-request.js';
import { RoomsController } from '../rooms/rooms.controller.js';
import { authorize, objectBody, text, type Project } from '../rooms/project-rules.js';
import { defaultColumns, type BoardColumn } from '../rooms/board-rules.js';

const idPattern = /^[a-zA-Z0-9_-]{1,100}$/;
const deleteRefused = 'A integração JARVIS não apaga registros. Use PATCH para mover o projeto ou concluir a tarefa.';

/** Progress follows the confirmed rule: done column = 100%; otherwise completed activities / total; no activities = 0%. */
export function projectProgress(project: Pick<Project, 'columnId' | 'activities'>) {
  if (project.columnId === 'done') return 100;
  if (!project.activities.length) return 0;
  return Math.round(project.activities.filter(activity => activity.completedAt).length / project.activities.length * 100);
}
export function toJarvisTask(activity: Project['activities'][number]) {
  return { id: activity.id, title: activity.title, completed: Boolean(activity.completedAt), completed_at: activity.completedAt };
}
export function toJarvisProject(project: Project, columns: BoardColumn[]) {
  return {
    id: project.id, name: project.name, description: project.description,
    column_id: project.columnId, column_label: columns.find(column => column.id === project.columnId)?.label ?? null,
    execution_state: project.executionState, pause_reason: project.pauseReason,
    priority: project.priority ?? 100, color: project.color ?? null, planned_date: project.plannedDate ?? null,
    progress: projectProgress(project),
    tasks_total: project.activities.length, tasks_done: project.activities.filter(activity => activity.completedAt).length,
    tasks: project.activities.map(toJarvisTask),
    created_at: project.createdAt, completed_at: project.completedAt, archived_at: project.archivedAt ?? null,
  };
}
export function idempotencyKey(value: unknown) {
  if (typeof value !== 'string' || !idPattern.test(value)) throw new BadRequestException('Envie o cabeçalho Idempotency-Key com um UUID (letras, números, - ou _; até 100 caracteres).');
  return value;
}
/** Accepts only known project fields; unknown keys are rejected so typos never pass silently. */
export function projectInput(body: Record<string, unknown>) {
  const allowed = ['name', 'description', 'priority', 'color', 'planned_date'];
  const unknown = Object.keys(body).filter(key => !allowed.includes(key));
  if (unknown.length) throw new BadRequestException(`Campos não aceitos: ${unknown.join(', ')}.`);
  const command: Record<string, unknown> = { action: 'create', name: body.name };
  for (const key of ['description', 'priority', 'color'] as const) if (key in body) command[key] = body[key];
  if ('planned_date' in body) command.plannedDate = body.planned_date;
  return command;
}

/**
 * Server-to-server API for the JARVIS/Muse assistant. Requires a room-scoped `forge_` integration token:
 * the room comes from the token, and every write reuses the same transactional project command as the web app
 * (permissions, audit with source=muse, single active project, timer closing on completion). No route deletes data.
 */
@Controller('jarvis')
export class JarvisController {
  private readonly rooms: RoomsController;
  constructor(@Inject(FirebaseAdminService) private readonly firebase: FirebaseAdminService) {
    this.rooms = new RoomsController(firebase);
  }
  private roomId(request: AuthenticatedRequest) {
    if (!request.integration) throw new UnauthorizedException('Use o token de integração forge_ gerado na Administração da sala.');
    return request.integration.roomId;
  }
  private async context(request: AuthenticatedRequest) {
    const roomId = this.roomId(request);
    const room = this.firebase.firestore.collection('rooms').doc(roomId);
    const [roomSnapshot, member] = await Promise.all([room.get(), room.collection('members').doc(request.user!.uid).get()]);
    if (!roomSnapshot.exists) throw new NotFoundException('Sala não encontrada.');
    authorize(member.data()?.role);
    return { roomId, room, columns: (roomSnapshot.data()?.columns ?? defaultColumns) as BoardColumn[] };
  }
  private async project(request: AuthenticatedRequest, projectId: string) {
    if (!idPattern.test(projectId)) throw new NotFoundException('Projeto não encontrado.');
    const context = await this.context(request);
    const snapshot = await context.room.collection('projects').doc(projectId).get();
    if (!snapshot.exists) throw new NotFoundException('Projeto não encontrado.');
    return { ...context, project: snapshot.data() as Project };
  }
  private async columnsOf(request: AuthenticatedRequest) { return (await this.context(request)).columns; }

  @Get('columns')
  async columns(@Req() request: AuthenticatedRequest) {
    return { columns: await this.columnsOf(request) };
  }

  @Get('projects')
  async listProjects(@Req() request: AuthenticatedRequest, @Query('include_archived') includeArchived?: string, @Query('column_id') columnId?: string) {
    const { room, columns } = await this.context(request);
    const snapshot = await room.collection('projects').orderBy('createdAt', 'desc').get();
    const projects = snapshot.docs.map(doc => doc.data() as Project)
      .filter(project => includeArchived === 'true' || !project.archivedAt)
      .filter(project => !columnId || project.columnId === columnId);
    return { projects: projects.map(project => toJarvisProject(project, columns)) };
  }

  @Get('projects/:projectId')
  async getProject(@Req() request: AuthenticatedRequest, @Param('projectId') projectId: string) {
    const { project, columns } = await this.project(request, projectId);
    return { project: toJarvisProject(project, columns) };
  }

  @Post('projects')
  async createProject(@Req() request: AuthenticatedRequest, @Headers('idempotency-key') key: string | undefined, @Body() body: Record<string, unknown>) {
    const command = projectInput(objectBody(body));
    const projectId = idempotencyKey(key); const roomId = this.roomId(request);
    const project = await this.rooms.command(request, roomId, projectId, command) as Project;
    return { project: toJarvisProject(project, await this.columnsOf(request)) };
  }

  @Patch('projects/:projectId')
  async moveProject(@Req() request: AuthenticatedRequest, @Param('projectId') projectId: string, @Body() body: Record<string, unknown>) {
    body = objectBody(body);
    if (Object.keys(body).some(key => key !== 'column_id') || typeof body.column_id !== 'string') throw new BadRequestException('Envie somente { "column_id": "<id da coluna>" }.');
    const roomId = this.roomId(request);
    const project = await this.rooms.command(request, roomId, projectId, { action: 'move', columnId: body.column_id }) as Project;
    return { project: toJarvisProject(project, await this.columnsOf(request)) };
  }

  @Get('projects/:projectId/tasks')
  async listTasks(@Req() request: AuthenticatedRequest, @Param('projectId') projectId: string) {
    const { project } = await this.project(request, projectId);
    return { project_id: project.id, tasks: project.activities.map(toJarvisTask) };
  }

  @Post('projects/:projectId/tasks')
  async createTask(@Req() request: AuthenticatedRequest, @Param('projectId') projectId: string, @Headers('idempotency-key') key: string | undefined, @Body() body: Record<string, unknown>) {
    body = objectBody(body);
    if (Object.keys(body).some(key => key !== 'title')) throw new BadRequestException('Envie somente { "title": "..." }.');
    const taskId = idempotencyKey(key); const title = text(body.title);
    const project = await this.rooms.command(request, this.roomId(request), projectId, { action: 'add-activity', activityId: taskId, title }) as Project;
    return { task: toJarvisTask(project.activities.find(activity => activity.id === taskId)!) };
  }

  @Patch('projects/:projectId/tasks/:taskId')
  @HttpCode(200)
  async updateTask(@Req() request: AuthenticatedRequest, @Param('projectId') projectId: string, @Param('taskId') taskId: string, @Body() body: Record<string, unknown>) {
    body = objectBody(body);
    if (Object.keys(body).some(key => key !== 'completed') || typeof body.completed !== 'boolean') throw new BadRequestException('Envie somente { "completed": true } ou { "completed": false }.');
    const project = await this.rooms.command(request, this.roomId(request), projectId, { action: 'set-activity', activityId: taskId, completed: body.completed }) as Project;
    return { task: toJarvisTask(project.activities.find(activity => activity.id === taskId)!) };
  }

  @Delete('projects/:projectId')
  refuseProjectDelete() { throw new MethodNotAllowedException(deleteRefused); }

  @Delete('projects/:projectId/tasks/:taskId')
  refuseTaskDelete() { throw new MethodNotAllowedException(deleteRefused); }
}
