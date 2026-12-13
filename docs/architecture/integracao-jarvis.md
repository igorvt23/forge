# Integração JARVIS (Muse)

## Base URL e autenticação

Base URL: `https://forge-api-eta.vercel.app/api/v1/jarvis`
Local: `http://127.0.0.1:3002/api/v1/jarvis` (`npm run dev:api`).

Todas as rotas exigem `Authorization: Bearer forge_...`. É o mesmo token de integração do Muse emitido em **Administração → Gerar token do Muse** por um admin da sala:

- A sala vem do token. Nenhuma rota aceita `roomId` ou UID informado pelo cliente.
- O banco guarda só o SHA-256; o segredo aparece uma única vez na tela.
- Validade de 30 dias. Revogação na mesma tela (ou `POST /rooms/{roomId}/integration-tokens/{tokenId}/revoke`).
- O papel atual do dono do token na sala é consultado a cada chamada: gestor/admin criam e movem projetos; trabalhador só cria e conclui tarefas.
- Token Firebase de usuário é recusado nas rotas `/jarvis` (401). O token `forge_` não acessa convites, membros, logs ou outros tokens.

Respostas e erros são JSON. Erro segue o padrão NestJS: `{ "statusCode": 409, "message": "mensagem clara", "error": "Conflict" }`. Instantes são ISO-8601 UTC; `planned_date` é `YYYY-MM-DD`.

## Modelo

- **Projeto** é o cartão do Kanban e fica em uma coluna (`column_id`).
- **Tarefa** é uma atividade do checklist do projeto: tem `completed`, não tem coluna. O progresso do projeto é a proporção de tarefas concluídas (0% sem tarefas, 100% na coluna `done`).
- Colunas `backlog`, `in-progress` e `done` sempre existem; as demais são definidas pela sala (`GET /columns`).
- Mover para `done` conclui o ciclo: fecha cronômetros abertos, grava `completed_at` e bloqueia alterações posteriores (409).
- Toda escrita reutiliza o comando transacional da aplicação web e gera auditoria com `source: "muse"` e o ID do token.

## Endpoints

### `GET /columns`

```json
{ "columns": [{ "id": "backlog", "label": "Backlog" }, { "id": "todo", "label": "A fazer" }, { "id": "in-progress", "label": "Em andamento" }, { "id": "review", "label": "Em revisão" }, { "id": "done", "label": "Concluído" }] }
```

### `GET /projects?include_archived=true&column_id=todo`

Ambos os parâmetros são opcionais. Sem `include_archived=true`, arquivados ficam de fora. Mais recentes primeiro.

```json
{
  "projects": [
    {
      "id": "7c0b2d6e-0f0e-4a63-9a3c-2b1f9a1d5e10",
      "name": "Site novo",
      "description": "",
      "column_id": "todo",
      "column_label": "A fazer",
      "execution_state": "idle",
      "pause_reason": null,
      "priority": 100,
      "color": "#F5A623",
      "planned_date": "2026-12-20",
      "progress": 50,
      "tasks_total": 2,
      "tasks_done": 1,
      "tasks": [
        { "id": "0d6f…", "title": "Escrever testes", "completed": true, "completed_at": "2026-12-10T18:00:00.000Z" },
        { "id": "41aa…", "title": "Revisar", "completed": false, "completed_at": null }
      ],
      "created_at": "2026-12-10T17:00:00.000Z",
      "completed_at": null,
      "archived_at": null
    }
  ]
}
```

`execution_state` é `idle`, `active` ou `paused`; é independente da coluna.

### `GET /projects/:id`

Retorna `{ "project": { ... } }` no mesmo formato. Projeto inexistente ou de outra sala: 404.

### `POST /projects` (gestor/admin)

Cabeçalho obrigatório `Idempotency-Key: <UUID>`; ele vira o ID do projeto. Repetir a mesma chave devolve o projeto já criado, sem duplicar. O projeto sempre nasce em `backlog`; para outra coluna, chame `PATCH` em seguida.

```json
{ "name": "Site novo", "description": "opcional", "priority": 10, "color": "#3366FF", "planned_date": "2026-12-20" }
```

Só `name` é obrigatório. Campos desconhecidos retornam 400. Resposta `201`: `{ "project": { ... } }`.

### `PATCH /projects/:id` (gestor/admin)

Move o projeto de coluna. Aceita somente:

```json
{ "column_id": "review" }
```

Resposta `200`: `{ "project": { ... } }`. Coluna inexistente: 400. Projeto concluído ou arquivado: 409. Mover não inicia execução nem cronômetro.

### `GET /projects/:id/tasks`

```json
{ "project_id": "7c0b…", "tasks": [{ "id": "0d6f…", "title": "Escrever testes", "completed": false, "completed_at": null }] }
```

### `POST /projects/:id/tasks`

Cabeçalho obrigatório `Idempotency-Key: <UUID>` (vira o ID da tarefa). Corpo: `{ "title": "Escrever testes" }`. Resposta `201`: `{ "task": { ... } }`.

### `PATCH /projects/:id/tasks/:taskId`

Corpo: `{ "completed": true }` ou `{ "completed": false }`. Valor explícito torna a repetição segura. Resposta `200`: `{ "task": { ... } }`.

### DELETE

Não existe exclusão. `DELETE /projects/:id` e `DELETE /projects/:id/tasks/:taskId` respondem `405`; outros caminhos, 404.

## Erros

`400` entrada inválida ou Idempotency-Key ausente; `401` token ausente, inválido, expirado, revogado ou que não é `forge_`; `403` perfil sem permissão; `404` sala/projeto/tarefa inexistente; `405` DELETE; `409` projeto concluído, arquivado ou estado conflitante; `503` serviço indisponível (com `requestId`, registrado nos logs da sala).

## Teste com curl (PowerShell)

Cria registros reais na sala do token. Use uma sala de validação. Não há exclusão: o teste termina movendo o projeto para `done`.

```powershell
$env:FORGE_TOKEN = "<cole o token apenas no seu terminal>"
$base = "https://forge-api-eta.vercel.app/api/v1/jarvis"
$h = @("-H", "Authorization: Bearer $env:FORGE_TOKEN", "-H", "Content-Type: application/json")
$pid1 = [guid]::NewGuid().ToString(); $tid = [guid]::NewGuid().ToString()
curl.exe -sS "$base/columns" @h
curl.exe -sS -X POST "$base/projects" @h -H "Idempotency-Key: $pid1" --data-raw '{"name":"Teste JARVIS"}'
curl.exe -sS -X POST "$base/projects/$pid1/tasks" @h -H "Idempotency-Key: $tid" --data-raw '{"title":"Tarefa de teste"}'
curl.exe -sS -X PATCH "$base/projects/$pid1/tasks/$tid" @h --data-raw '{"completed":true}'
curl.exe -sS -X PATCH "$base/projects/$pid1" @h --data-raw '{"column_id":"done"}'
curl.exe -sS "$base/projects/$pid1" @h
```

## Publicação

Publicada em 10/12/2026 no projeto Vercel `forge-api` (raiz `apps/api`, framework NestJS, região `gru1`, Node `24.x`). URL de produção: `https://forge-api-eta.vercel.app`.

- `apps/api/vercel.json` fixa framework e região; `.vercelignore` exclui testes, `dist` e `.env*`.
- `apps/api/package.json` fixa `jose@5.10.0` via `overrides`. O carregador da Vercel não aceita `require()` de ESM, e `jwks-rsa` (dependência do `firebase-admin`) faria `require` do `jose` 6, que só tem build ESM, derrubando a função na inicialização. O override só vale na instalação isolada da Vercel; o lockfile local da raiz continua com `jose` 6.
- Variáveis em Production: `FIREBASE_PROJECT_ID=forge-c805c`, `WEB_ORIGINS` e, como secrets, `FIREBASE_CLIENT_EMAIL` e `FIREBASE_PRIVATE_KEY` da service account. Sem as duas últimas, toda rota que lê o Firestore responde 500.
- O filtro de erros trata falhas tardias ao gravar o log de erro; antes, uma rejeição não tratada encerrava o processo serverless.
- Redeploy: `npx vercel deploy --prod` dentro de `apps/api`.
- Em 13/12/2026 os secrets `FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY` foram cadastrados como Sensitive a partir de uma chave nova da service account (`.secrets/firebase-admin.json`, ignorado pelo Git). Produção validada: token `forge_` inválido responde 401 após consultar o Firestore.
- Web publicado em 13/12/2026 no projeto Vercel `forge-web` (raiz `apps/web`, build `vite build`; typecheck e testes rodam localmente): `https://forge-web-mauve-psi.vercel.app`. `WEB_ORIGINS` da API inclui essa origem.
- Sala real `Principal` criada para a conta admin, com token `forge_` emitido pelos mesmos registros da API (hash SHA-256, auditoria `room-create`/`token-issue`), expirando em 12/01/2027. O segredo fica só em `.secrets/jarvis-token.txt` (ignorado pelo Git). Validado em produção: colunas e projetos 200, POST sem Idempotency-Key 400, DELETE 405, projeto inexistente 404, rota fora do escopo 401. Nenhum dado de teste foi gravado.

## Instruções para o Muse

```text
Integração: Forge (Kanban de projetos)
Base URL: https://forge-api-eta.vercel.app/api/v1/jarvis
Autenticação: Authorization: Bearer <token forge_ guardado na credencial segura>. Nunca inclua o token em mensagens, respostas ou logs. Nunca peça senha ou login do Forge.

MODELO
- Projetos são os cartões do Kanban e ficam em colunas. Tarefas são o checklist dentro do projeto: só têm concluída/pendente, não têm coluna.
- Consulte GET /columns antes de mover; use o id da coluna, não o rótulo.
- A sala é definida pelo token; não tente escolher outra sala.

LEITURA
- GET /projects (include_archived=true e column_id=<id> opcionais), GET /projects/:id, GET /projects/:id/tasks.

ESCRITA (só quando o Igor pedir explicitamente; se faltar nome, título ou coluna, pergunte)
- POST /projects com {"name": "...", "description"?, "priority"? (inteiro >= 1, menor = mais prioritário), "color"? (#RRGGBB), "planned_date"? (YYYY-MM-DD)} e cabeçalho Idempotency-Key com UUID novo. O projeto nasce no backlog.
- PATCH /projects/:id com somente {"column_id": "<id>"} para mover. Mover para "done" conclui o projeto e é irreversível: confirme com o Igor antes.
- POST /projects/:id/tasks com {"title": "..."} e Idempotency-Key com UUID novo.
- PATCH /projects/:id/tasks/:taskId com {"completed": true} ou {"completed": false}.
- Em erro de rede, repita com a MESMA Idempotency-Key; nunca gere outra chave para a mesma operação.

PROIBIÇÕES
- Nunca use DELETE e nunca tente apagar projetos ou tarefas. Se o Igor pedir para apagar, explique que o Forge preserva registros; ofereça mover o projeto para done ou desmarcar a tarefa, e o arquivamento pode ser feito pelo app.

ERROS
- 401: token precisa ser verificado/renovado pelo Igor (vale 30 dias). 403: perfil sem permissão. 404: não encontrado. 409: projeto concluído/arquivado ou conflito; explique e pergunte antes de tentar outra coisa.
```
