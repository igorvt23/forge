> Atualização: hospedagem escolhida é Vercel; o plano anterior de Cloud Run abaixo é histórico. Estado atual e configuração: [Firebase, Vercel e Muse](firebase-vercel-muse.md).

# Arquitetura inicial

**Estado:** base em andamento. Projeto Firebase, região e matriz de papéis ainda faltam.

## Componentes

- `apps/web`: React + TypeScript + Vite. Firebase Hosting serve a interface responsiva.
- `apps/api`: API REST NestJS + TypeScript no Cloud Run. Responsável por identidade, autorização, validações e regras de negócio.
- Firebase Authentication: identidade de múltiplas contas; token segue por HTTPS e é validado no servidor.
- Cloud Firestore: persistência das contas e salas reais. API usa Firebase Admin SDK; web não acessa os dados diretamente.
- Demo pública de portfólio é exceção isolada: usa `sessionStorage`, sem limite, nunca chama API e limpa os dados ao fechar a aba.
- Tema começa em Dark. Preferência de contas reais deve vir do perfil Firestore.

Ambiente publicado depende de Firebase/Google Cloud. Desenvolvimento local serve para desenvolver; não vira armazenamento das contas reais.

## Princípios

- Monólito modular, sem microserviços nesta fase.
- API versionada em `/api/v1`, com contrato OpenAPI.
- Transições e histórico são gravados juntos em transação Firestore.
- Instantes são persistidos em UTC e apresentados no fuso do usuário.
- A coluna Kanban é independente da pausa. Pausa exige justificativa e preserva a coluna.
- Usuário pode entrar e sair de várias salas; projetos, membros, papéis e auditoria pertencem à sala.
- No máximo um projeto fica em execução por vez na sala ativa.
- Progresso é atividades concluídas / total; zero atividades significa 0%; concluir projeto força 100%.
- Atividades e projetos concluídos continuam armazenados. A janela de 168 horas não apaga registros.
- Integrações com Muse, Jarvis e GitHub ficam como metadados até existir contrato e aprovação.
- Graphify auxilia a navegação do código, sem ser dependência de runtime.

## Módulos planejados

`Auth`, `Rooms`, `Invitations`, `Projects`, `Lifecycle`, `Activities`, `Kanban`, `Ideas`, `Calendar`, `Quality`, `Settings`, `Audit` e `Admin`.

## Fluxo de pausa

API valida token e associação à sala → exige justificativa → em transação encerra sessão aberta, registra pausa e auditoria, e preserva a coluna Kanban → retorna projeto atualizado. Retomada encerra a pausa e inicia novo período de execução.

## Firebase Admin

`FirebaseAdminService` inicializa Admin SDK sob demanda com Application Default Credentials e expõe Firestore. Cloud Run usa a identidade da instância; IDs de projeto vêm de `FIREBASE_PROJECT_ID` ou `GOOGLE_CLOUD_PROJECT`. Nenhuma chave de serviço fica no repositório.

`FirebaseAuthGuard` valida ID tokens e protege rotas por padrão. Health check é público. `GET /api/v1/auth/me` retorna identidade verificada. Só admin define perfil e sala no convite. Os papéis `admin` e `dev` são o mesmo perfil.

As regras Firestore negam acesso direto de clientes. Operações administrativas entram apenas pela API NestJS.

## Hospedagem planejada

Firebase Hosting serve a web e encaminha `/api/**` para NestJS no Cloud Run. Região e projeto Firebase/Google Cloud ainda precisam ser definidos. Nenhum recurso foi criado ou publicado.

`Dockerfile` prepara o container da API. Em Cloud Run, o serviço escuta `PORT` em `0.0.0.0`; fora dele, mantém `127.0.0.1` por padrão.

## Modelo inicial Firestore

- `users/{uid}`: nome, e-mail e preferências pessoais.
- `rooms/{roomId}`: sala e estado de execução atual.
- `rooms/{roomId}/members/{uid}`: papel e estado da associação à sala.
- `rooms/{roomId}/invitations/{inviteId}`: convite por e-mail e expiração.
- `rooms/{roomId}/projects/{projectId}`: dados gerais, coluna, execução, prioridade e datas.
- `rooms/{roomId}/projects/{projectId}/activities/{activityId}`: atividade, responsável, conclusão e timestamps.
- `rooms/{roomId}/projects/{projectId}/events/{eventId}`: pausas, retomadas e transições do ciclo.
- `rooms/{roomId}/auditLogs/{logId}`: ações e erros estruturados, sem segredos.

Firestore precisa de índices explícitos para consultas compostas que não sejam atendidas por índice simples. API valida identidade, associação e papel na sala. Admin escolhe perfil e sala no convite. Gestor herda ações do trabalhador e gerencia projetos e pausas; admin/dev tem acesso total, logs e papéis. Ações finas do trabalhador nas atividades ainda precisam de definição.
