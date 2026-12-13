import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/public.decorator.js';
const response = { '200': { description: 'Consulta concluída' }, '201': { description: 'Operação concluída' }, '400': { description: 'Entrada inválida' }, '401': { description: 'Token inválido' }, '403': { description: 'Permissão negada' }, '409': { description: 'Estado ou versão conflitante' } };
const room = { name: 'roomId', in: 'path', required: true, schema: { type: 'string' } };
const project = { name: 'projectId', in: 'path', required: true, schema: { type: 'string' } };
const idempotency = { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', pattern: '^[a-zA-Z0-9_-]{1,100}$' } };
const jsonBody = (schema: unknown) => ({ required: true, content: { 'application/json': { schema } } });
const command = { type: 'object', required: ['action'], properties: {
  action: { type: 'string', enum: ['create', 'update', 'move', 'start', 'pause', 'resume', 'archive', 'restore', 'add-activity', 'set-activity', 'timer-start', 'timer-stop'] },
  name: { type: 'string', maxLength: 200 }, description: { type: 'string', maxLength: 4000 }, color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }, priority: { type: 'integer', minimum: 1, default: 100 },
  plannedDate: { type: ['string', 'null'], format: 'date' }, columnId: { type: 'string' }, reason: { type: 'string', maxLength: 1000 }, activityId: { type: 'string' }, title: { type: 'string' }, completed: { type: 'boolean' }, endedAt: { type: 'string', format: 'date-time' },
} };
export const apiContract = {
  openapi: '3.1.0', info: { title: 'Forge API', version: '0.2.0', description: 'Firebase ID token para contas. Tokens forge_ do Muse só acessam projetos da sala vinculada. Planejamento não inicia execução nem cronômetro. Timer-start é explícito, por usuário, com trava entre salas; pausa/conclusão fecha sessões. Menor prioridade vem primeiro. Colunas backlog, in-progress e done são estruturais e não podem ser removidas.' },
  servers: [{ url: '/api/v1' }], security: [{ bearerAuth: [] }],
  components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', description: 'Firebase ID token ou token dedicado forge_ com escopo restrito.' } }, schemas: { ProjectCommand: command } },
  paths: {
    '/health': { get: { security: [], summary: 'Saúde da API', responses: response } },
    '/openapi.json': { get: { security: [], summary: 'Contrato OpenAPI', responses: response } },
    '/auth/me': { get: { summary: 'Identidade autenticada', responses: response } },
    '/auth/preferences': { get: { summary: 'Preferências pessoais', responses: response }, post: { summary: 'Salvar nome e tema', requestBody: jsonBody({ type: 'object', required: ['name', 'theme'], properties: { name: { type: 'string', maxLength: 120 }, theme: { enum: ['dark', 'light'] } } }), responses: response } },
    '/rooms': { get: { summary: 'Salas da conta', responses: response }, post: { summary: 'Criar sala (admin global)', requestBody: jsonBody({ type: 'object', required: ['name'], properties: { name: { type: 'string' } } }), responses: response } },
    '/rooms/timer': { get: { summary: 'Sessão aberta do próprio usuário ou timer=null', responses: response } },
    '/rooms/{roomId}/state': { parameters: [room], get: { summary: 'Snapshot de projetos, colunas, papel e timer do usuário', responses: response } },
    '/rooms/{roomId}/projects': { parameters: [room], get: { summary: 'Projetos da sala, inclusive arquivados', responses: response } },
    '/rooms/{roomId}/leave': { parameters: [room], post: { summary: 'Sair da sala; bloqueia último admin e cronômetro aberto', responses: response } },
    '/rooms/{roomId}/projects/{projectId}': { parameters: [room, project], post: { summary: 'Comando de projeto', description: 'UUID estável para criação de projeto/atividade evita duplicação. Update só altera metadados permitidos. Workers executam atividades e seus próprios timers. Gestor/admin gerenciam projetos. Uma execução ativa por sala e um timer por usuário entre salas. Timer-stop aceita endedAt para revisão do período. Não é possível reabrir projeto concluído.', requestBody: jsonBody({ $ref: '#/components/schemas/ProjectCommand' }), responses: response } },
    '/rooms/{roomId}/board': { parameters: [room], get: { summary: 'Colunas e versão atual', responses: response }, post: { summary: 'Salvar colunas e migrar cartões (gestor/admin)', requestBody: jsonBody({ type: 'object', required: ['columns', 'version'], properties: { columns: { type: 'array', minItems: 3, items: { type: 'object', required: ['id', 'label'], properties: { id: { type: 'string' }, label: { type: 'string', maxLength: 80 } } } }, version: { type: 'integer' }, targetColumnId: { type: 'string', description: 'Obrigatório ao remover colunas; deve ser coluna preservada e diferente de done.' } } }), responses: response } },
    '/rooms/{roomId}/invitations': { parameters: [room], post: { summary: 'Criar/vincular conta à sala (admin)', description: 'Retorna requiresPasswordSetup. Para contas sem senha, o frontend solicita o e-mail via Firebase Auth; contas existentes mantêm a senha.', requestBody: jsonBody({ type: 'object', required: ['email', 'role'], properties: { email: { type: 'string', format: 'email' }, role: { enum: ['worker', 'manager', 'admin'] } } }), responses: response } },
    '/rooms/{roomId}/members': { parameters: [room], get: { summary: 'Membros da sala com papel, nome e e-mail (admin)', responses: response } },
    '/rooms/{roomId}/audit': { parameters: [room], get: { summary: 'Ações e erros internos, mais recentes primeiro (admin)', parameters: [{ name: 'from', in: 'query', schema: { type: 'string', format: 'date' } }, { name: 'to', in: 'query', schema: { type: 'string', format: 'date' } }], description: 'Dia atual por padrão, datas UTC. Até 500 registros com truncated=true quando necessário; intervalo máximo de 366 dias. Inclui actorName/actorEmail quando disponíveis.', responses: response } },
    '/rooms/{roomId}/integration-tokens': { parameters: [room], get: { summary: 'Listar próprios tokens da sala, sem segredos (admin)', responses: response }, post: { summary: 'Emitir token do Muse por 30 dias (admin)', responses: response } },
    '/jarvis/columns': { get: { summary: 'JARVIS: colunas do Kanban da sala do token forge_', responses: response } },
    '/jarvis/projects': { get: { summary: 'JARVIS: listar projetos (include_archived=true, column_id opcional)', parameters: [{ name: 'include_archived', in: 'query', schema: { type: 'boolean' } }, { name: 'column_id', in: 'query', schema: { type: 'string' } }], responses: response }, post: { summary: 'JARVIS: criar projeto no backlog (gestor/admin). Idempotency-Key obrigatório vira o ID.', parameters: [idempotency], requestBody: jsonBody({ type: 'object', required: ['name'], additionalProperties: false, properties: { name: { type: 'string', maxLength: 200 }, description: { type: 'string', maxLength: 4000 }, priority: { type: 'integer', minimum: 1 }, color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' }, planned_date: { type: ['string', 'null'], format: 'date' } } }), responses: response } },
    '/jarvis/projects/{projectId}': { parameters: [project], get: { summary: 'JARVIS: ler projeto com tarefas', responses: response }, patch: { summary: 'JARVIS: mover projeto de coluna (gestor/admin); done conclui o ciclo', requestBody: jsonBody({ type: 'object', required: ['column_id'], additionalProperties: false, properties: { column_id: { type: 'string' } } }), responses: response }, delete: { summary: 'Sempre 405: a integração não apaga registros', responses: { '405': { description: 'Método não permitido' } } } },
    '/jarvis/projects/{projectId}/tasks': { parameters: [project], get: { summary: 'JARVIS: listar tarefas (atividades) do projeto', responses: response }, post: { summary: 'JARVIS: criar tarefa. Idempotency-Key obrigatório vira o ID.', parameters: [idempotency], requestBody: jsonBody({ type: 'object', required: ['title'], additionalProperties: false, properties: { title: { type: 'string', maxLength: 200 } } }), responses: response } },
    '/jarvis/projects/{projectId}/tasks/{taskId}': { parameters: [project, { name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], patch: { summary: 'JARVIS: marcar tarefa como concluída ou pendente', requestBody: jsonBody({ type: 'object', required: ['completed'], additionalProperties: false, properties: { completed: { type: 'boolean' } } }), responses: response }, delete: { summary: 'Sempre 405: a integração não apaga registros', responses: { '405': { description: 'Método não permitido' } } } },
    '/rooms/{roomId}/integration-tokens/{tokenId}/revoke': { parameters: [room, { name: 'tokenId', in: 'path', required: true, schema: { type: 'string' } }], post: { summary: 'Revogar token (admin)', responses: response } },
  },
};
@Controller()
export class OpenApiController {
  @Public()
  @Get('openapi.json')
  contract() { return apiContract; }
}
