// Explicit integration check. Writes only labelled projects in the validation room.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
process.on('uncaughtException', error => { console.error('Falha de validação:', error.code ?? error.name, ['TypeError', 'AssertionError'].includes(error.name) ? error.message : ''); process.exit(1); });
initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID, credential: cert(JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'))) });
const account = await getAuth().getUserByEmail('igorvianat@gmail.com');
assert.equal(account.customClaims?.admin, true);
const customToken = await getAuth().createCustomToken(account.uid);
const exchange = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${encodeURIComponent(process.env.FIREBASE_WEB_API_KEY)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: customToken, returnSecureToken: true }) });
assert.equal(exchange.ok, true, 'Troca de token Firebase falhou');
const { idToken } = await exchange.json();
async function api(path, body, expected = 200) {
  const response = await fetch('http://127.0.0.1:3002/api/v1/rooms' + path, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const result = await response.json();
  assert.equal(response.status, expected, `${path}: status ${response.status}, esperado ${expected}`);
  return result;
}
const rooms = await api('');
const room = rooms.find(item => item.name === 'Validação Forge' && item.role === 'admin');
assert.ok(room, 'Crie a sala Validação Forge pela interface antes de rodar este teste.');
const root = `/${room.id}`;
await api(`${root}/leave`, {}, 409);
for (const leftover of await api(`${root}/projects`)) {
  if (leftover.description?.startsWith('Projeto criado pelo teste') && !leftover.completedAt) await api(`${root}/projects/${leftover.id}`, { action: 'move', columnId: 'done' }, 201);
}
const projectIds = [randomUUID(), randomUUID()];
try {
  for (const [index, id] of projectIds.entries()) await api(`${root}/projects/${id}`, { action: 'create', name: `Validação concorrência ${index + 1}`, description: 'Projeto criado pelo teste explícito de integração.' }, 201);
  const planned = await api(`${root}/projects/${projectIds[0]}`, { action: 'update', plannedDate: '2026-12-15', color: '#2196F3' }, 201);
  assert.equal(planned.plannedDate, '2026-12-15'); assert.equal(planned.executionState, 'idle'); assert.deepEqual(planned.timeline, []);
  await api(`${root}/projects/${projectIds[0]}`, { action: 'update', plannedDate: '2026-02-30' }, 400);
  let board = await api(`${root}/board`);
  const originalColumns = board.columns;
  const customId = randomUUID();
  const changed = await api(`${root}/board`, { columns: [...board.columns, { id: customId, label: 'Coluna de validacao' }], version: board.version, targetColumnId: 'backlog' }, 201);
  await api(`${root}/board`, { columns: originalColumns, version: board.version, targetColumnId: 'backlog' }, 409);
  await api(`${root}/projects/${projectIds[0]}`, { action: 'move', columnId: customId }, 201);
  await api(`${root}/projects/${projectIds[0]}`, { action: 'update', priority: 1 }, 201);
  await api(`${root}/board`, { columns: originalColumns, version: changed.version, targetColumnId: 'backlog' }, 201);
  assert.equal((await api(`${root}/projects`)).find(project => project.id === projectIds[0]).columnId, 'backlog');
  const starts = await Promise.all(projectIds.map(id => fetch(`http://127.0.0.1:3002/api/v1/rooms${root}/projects/${id}`, { method: 'POST', headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start' }) })));
  assert.deepEqual(starts.map(response => response.status).sort(), [201, 409], 'Somente um projeto pode iniciar, mesmo com requisições simultâneas');
  const activeId = projectIds[starts.findIndex(response => response.status === 201)];
  const timerStarted = await api(`${root}/projects/${activeId}`, { action: 'timer-start' }, 201);
  const repeated = await api(`${root}/projects/${activeId}`, { action: 'timer-start' }, 201);
  assert.equal(timerStarted.openTimers[account.uid], repeated.openTimers[account.uid]);
  assert.equal((await api('/timer')).timer.projectId, activeId);
  await api(`${root}/projects/${activeId}`, { action: 'timer-stop', endedAt: '2099-01-01T00:00:00Z' }, 400);
  const alternateRoom = rooms.find(item => item.name === 'Validacao de cronometro entre salas') ?? await api('', { name: 'Validacao de cronometro entre salas' }, 201);
  const alternateId = randomUUID(); const alternate = `/${alternateRoom.id}/projects/${alternateId}`;
  await api(alternate, { action: 'create', name: 'Validacao de cronometro entre salas', description: 'Projeto criado pelo teste de cronometro.' }, 201);
  try {
    await api(alternate, { action: 'start' }, 201);
    await api(alternate, { action: 'timer-start' }, 409);
    const stopped = await api(`${root}/projects/${activeId}`, { action: 'timer-stop' }, 201);
    assert.ok(stopped.workedByUser[account.uid] > 0); assert.deepEqual(stopped.openTimers, {});
    await api(alternate, { action: 'timer-start' }, 201);
    const pausedOther = await api(alternate, { action: 'pause', reason: 'Teste automatico' }, 201);
    assert.deepEqual(pausedOther.openTimers, {}); assert.equal((await api('/timer')).timer, null);
  } finally { await api(alternate, { action: 'move', columnId: 'done' }, 201); }
  await api(`${root}/projects/${activeId}`, { action: 'timer-start' }, 201);
  await api(`${root}/projects/${activeId}`, { action: 'pause', reason: ' ' }, 400);
  const paused = await api(`${root}/projects/${activeId}`, { action: 'pause', reason: 'Validação de pausa concorrente' }, 201);
  assert.deepEqual(paused.openTimers, {}); assert.equal((await api('/timer')).timer, null);
  assert.equal(paused.columnId, 'in-progress'); assert.equal(paused.executionState, 'paused');
  assert.deepEqual(paused.timeline.map(period => period.kind), ['active', 'paused']);
  assert.ok(paused.timeline[0].endedAt);
  const resumed = await api(`${root}/projects/${activeId}`, { action: 'resume' }, 201);
  assert.deepEqual(resumed.timeline.map(period => period.kind), ['active', 'paused', 'active']);
  const activityId = randomUUID();
  await api(`${root}/projects/${activeId}`, { action: 'add-activity', activityId, title: 'Atividade de validação' }, 201);
  const checked = await api(`${root}/projects/${activeId}`, { action: 'set-activity', activityId, completed: true }, 201);
  assert.ok(checked.activities[0].completedAt);
  const completed = await api(`${root}/projects/${activeId}`, { action: 'move', columnId: 'done' }, 201);
  assert.ok(completed.timeline.every(period => period.endedAt));
  await api(`${root}/projects/${activeId}`, { action: 'move', columnId: 'todo' }, 409);
  const archived = await api(`${root}/projects/${activeId}`, { action: 'archive' }, 201);
  assert.ok(archived.archivedAt);
  await api(`${root}/projects/${activeId}`, { action: 'update', plannedDate: '2026-12-20' }, 409);
  const restored = await api(`${root}/projects/${activeId}`, { action: 'restore' }, 201);
  assert.equal(restored.archivedAt, null); assert.ok(restored.completedAt);
  const invitation = await api(`${root}/invitations`, { email: account.email, role: 'admin' }, 201);
  assert.equal(invitation.requiresPasswordSetup, false, 'Conta existente não deve precisar redefinir senha');
  await api(`${root}/invitations`, { email: account.email, role: 'worker' }, 409);
  await api(`${root}/invitations`, { email: 'invalid', role: 'worker' }, 400);
  const issued = await api(`${root}/integration-tokens`, {}, 201);
  try {
    const access = await fetch(`http://127.0.0.1:3002/api/v1/rooms${root}/projects`, { headers: { Authorization: `Bearer ${issued.token}` } });
    assert.equal(access.status, 200);
    const denied = await fetch('http://127.0.0.1:3002/api/v1/rooms', { headers: { Authorization: `Bearer ${issued.token}` } });
    assert.equal(denied.status, 401);
    const list = await api(`${root}/integration-tokens`);
    assert.ok(list.some(item => item.tokenId === issued.tokenId)); assert.ok(list.every(item => !('token' in item)));
  } finally { await api(`${root}/integration-tokens/${issued.tokenId}/revoke`, {}, 201); }
  const revoked = await fetch(`http://127.0.0.1:3002/api/v1/rooms${root}/projects`, { headers: { Authorization: `Bearer ${issued.token}` } });
  assert.equal(revoked.status, 401);
  const projects = await api(`${root}/projects`);
  assert.ok(projects.find(project => project.id === activeId)?.completedAt);
  const audit = await api(`${root}/audit`);
  assert.ok(audit.items.some(item => item.projectId === activeId && item.action === 'move'));
  console.log('PASS: persistencia, concorrencia, cronometro individual entre salas, prioridades, colunas/migracao, pausa, checklist, conclusao, convites e auditoria no Firebase. Nenhum e-mail de teste enviado.');
} finally {
  // Keep an auditable record; never delete real cloud documents during validation.
  for (const id of projectIds) {
    const projects = await api(`${root}/projects`);
    if (projects.some(project => project.id === id && !project.completedAt)) await api(`${root}/projects/${id}`, { action: 'move', columnId: 'done' }, 201);
  }
}
