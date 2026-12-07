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
for (const leftover of await api(`${root}/projects`)) {
  if (leftover.description?.startsWith('Projeto criado pelo teste') && !leftover.completedAt) await api(`${root}/projects/${leftover.id}`, { action: 'move', columnId: 'done' }, 201);
}
const projectIds = [randomUUID(), randomUUID()];
try {
  for (const [index, id] of projectIds.entries()) await api(`${root}/projects/${id}`, { action: 'create', name: `Validação concorrência ${index + 1}`, description: 'Projeto criado pelo teste explícito de integração.' }, 201);
  const planned = await api(`${root}/projects/${projectIds[0]}`, { action: 'update', plannedDate: '2026-12-15', color: '#2196F3' }, 201);
  assert.equal(planned.plannedDate, '2026-12-15'); assert.equal(planned.executionState, 'idle'); assert.deepEqual(planned.timeline, []);
  await api(`${root}/projects/${projectIds[0]}`, { action: 'update', plannedDate: '2026-02-30' }, 400);
  const starts = await Promise.all(projectIds.map(id => fetch(`http://127.0.0.1:3002/api/v1/rooms${root}/projects/${id}`, { method: 'POST', headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'start' }) })));
  assert.deepEqual(starts.map(response => response.status).sort(), [201, 409], 'Somente um projeto pode iniciar, mesmo com requisições simultâneas');
  const activeId = projectIds[starts.findIndex(response => response.status === 201)];
  await api(`${root}/projects/${activeId}`, { action: 'pause', reason: ' ' }, 400);
  const paused = await api(`${root}/projects/${activeId}`, { action: 'pause', reason: 'Validação de pausa concorrente' }, 201);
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
  const projects = await api(`${root}/projects`);
  assert.ok(projects.find(project => project.id === activeId)?.completedAt);
  const audit = await api(`${root}/audit`);
  assert.ok(audit.items.some(item => item.projectId === activeId && item.action === 'move'));
  console.log('PASS: persistência, concorrência, pausa, checklist, conclusão, convites e auditoria no Firebase. Nenhum e-mail de teste enviado.');
} finally {
  // Keep an auditable record; never delete real cloud documents during validation.
  for (const id of projectIds) {
    const projects = await api(`${root}/projects`);
    if (projects.some(project => project.id === id && !project.completedAt)) await api(`${root}/projects/${id}`, { action: 'move', columnId: 'done' }, 201);
  }
}
