# Firebase, Vercel e Muse

## Estado real

Código disponível para salas, projetos, atividades, convites, auditoria de ações e tokens do Muse. Demo continua isolada em sessionStorage. Firebase configurado em 07/12/2026; conta admin provisionada e solicitação de e-mail aceita pelo Firebase. Não houve publicação da aplicação.

Validações locais cobrem regras e escopo de tokens; não substituem homologação com Firestore real, e-mail e Muse. Cronômetro, saída de sala, logs internos e colunas configuráveis foram implementados. Paginação completa, atribuições individuais de trabalhadores e testes transacionais com Firebase Emulator permanecem como ampliação de cobertura; testes de integração atuais usam a sala identificada de validação no Firebase. Atividades ficam embutidas no documento do projeto nesta versão; migrar para subcoleção antes de volumes próximos ao limite de documento Firestore.

## Configuração manual, antes de publicar

1. Criar projeto no Firebase Console, ativar Authentication com Email/Password e Firestore. Aplicar as regras existentes que negam acesso direto ao banco.
2. Registrar um app web e copiar a configuração pública para `apps/web/.env.local`, seguindo `.env.example` existente. Essa configuração identifica o projeto; não é senha.
3. Configurar credencial administrativa fora do repositório: ADC no desenvolvimento; na Vercel usar variáveis protegidas FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL e FIREBASE_PRIVATE_KEY. Nunca usar prefixo VITE para credenciais administrativas.
4. Configurar FIREBASE_WEB_API_KEY no ambiente de provisionamento. Executar `node scripts/setup-admin.mjs` com as variáveis carregadas. Esse comando cria/reutiliza `igorvianat@gmail.com`, preserva claims existentes, atribui admin e solicita ao Firebase e-mail para definir senha. Não foi executado sem credenciais.
5. No modelo de e-mail de redefinição do Firebase, configurar a URL de ação para o domínio web do Forge. O app trata `mode=resetPassword&oobCode=...`, valida o link e exige senha e confirmação. Sem URL personalizada, o Firebase usa sua própria tela hospedada.
6. Após login, admin cria a sala e envia convites pela administração da sala. A API cria/reutiliza a conta, vincula sala e perfil; o navegador solicita o e-mail ao Firebase. Falha de entrega não desfaz o vínculo: repetir o convite reenvia. Contas existentes também recebem redefinição de senha nesta versão.

## Hospedagem futura: Vercel

Usar dois projetos do monorepo: web com raiz apps/web, framework Vite e saída dist; API com raiz apps/api, framework NestJS e entrada src/main.ts. Habilitar acesso aos arquivos do monorepo fora da raiz se necessário. Configurar VITE_API_URL na web com a origem HTTPS da API e WEB_ORIGINS na API com as origens web permitidas. O entrypoint já segue o padrão documentado em https://vercel.com/docs/frameworks/backend/nestjs. A detecção/deploy da plataforma ainda precisa de homologação, especialmente o adaptador Node do NestJS 12. Não publicar nesta etapa.

Para desenvolvimento: web usa proxy /api para 127.0.0.1:3002. Iniciar API com PORT=3002; o processo não lê .env sozinho. Carregar variáveis no shell ou usar Node --env-file com o build.

## Contrato REST do Muse

A API dedicada do JARVIS (`/api/v1/jarvis`, sala derivada do token, sem DELETE) está em `integracao-jarvis.md`. As rotas abaixo continuam válidas.

Admin gera token na administração da sala. Copiar imediatamente para o cofre do Muse. O token dura 30 dias; banco armazena apenas SHA-256. A tela permite revogar o token recém-gerado; revogação por ID também está disponível na API. Não registrar Bearer tokens em logs.

Base: `https://DOMINIO-API/api/v1`. Enviar `Authorization: Bearer forge_...` e JSON. O token só alcança projetos da sala vinculada, e as permissões atuais do membro são consultadas a cada ação. Não permite convites, usuários ou outros tokens.

- GET /rooms/{roomId}/projects: lista projetos.
- POST /rooms/{roomId}/projects/{projectId}: executa comando. Usar UUID estável de projeto e atividade para repetir criação sem duplicar.
- `{ "action": "create", "name": "Projeto", "description": "" }`
- `{ "action": "move", "columnId": "done" }`
- `{ "action": "start" }`, `{ "action": "resume" }`
- `{ "action": "pause", "reason": "Mudou o foco" }`
- `{ "action": "add-activity", "activityId": "UUID", "title": "Atividade" }`
- `{ "action": "set-activity", "activityId": "UUID", "completed": true }`

Definir conclusão explicitamente evita inverter checklist quando uma requisição é repetida. Estados inválidos retornam 400/409, permissão negada 403, token inválido 401. Projeto, trava de execução da sala e auditoria são escritos na mesma transação. Pausa preserva coluna; conclusão bloqueia novas alterações. Auditoria identifica origem web/muse e ID do token, nunca seu segredo.

GET /rooms/{roomId}/audit?from=AAAA-MM-DD&to=AAAA-MM-DD exige admin, usa UTC e ordena do mais recente ao mais antigo; até 500 registros com aviso de truncamento e no máximo 366 dias por consulta (intervalo inválido: 400). Cada registro inclui actorName/actorEmail quando disponíveis. GET /rooms/{roomId}/members (admin) lista papel, nome e e-mail. Criação de sala e emissão/revogação de tokens também são auditadas. Interface começa no dia atual em UTC, na aba Administração. Confirmar fuso de exibição antes de publicação.

## Homologação pendente

Confirmar entrega do e-mail, senha/confirmar, login, criação da sala, convite para cada perfil, acesso cruzado negado, concorrência de dois inícios, rollback da auditoria e token expirado/revogado pelo Muse. Testar API na Vercel antes da publicação final. Não declarar integração operacional antes dessas verificações.

## Configuração em 07/12/2026

Projeto Firebase criado: `forge-c805c`, plano Spark. App `Forge Web` registrado. Authentication Email/Password habilitado. Configuração pública gravada apenas nos arquivos .env.local ignorados pelo Git. Firestore criado e confirmado em São Paulo (southamerica-east1), com regras de acesso direto negado. Credencial administrativa salva pelo usuário em .secrets/firebase-admin.json e validada para forge-c805c. Conta igorvianat@gmail.com provisionada com claim admin=true e disabled=false. Firebase aceitou a solicitação de envio do e-mail para definir senha. Leitura administrativa do Firestore validada sem gravar dados de teste. Entrega na caixa de entrada e login final ainda dependem do usuário.

Após salvar a chave em `.secrets/firebase-admin.json`, executar `npm run setup:admin` na raiz. Os .env.local existentes apontam para o caminho absoluto da chave. API local inicia com `npm run dev:api`, na porta 3002, e carrega automaticamente apps/api/.env.local. O script de admin usa `node --env-file=apps/api/.env.local`. A pasta .secrets está ignorada e não deve ser publicada.

## Validação de salas, projetos e convites em 07/12/2026

Corrigida a execução local da API com acesso à rede Firebase. Criado componente ProjectCreate compartilhado entre Projetos e Kanban; sala nova fica selecionada imediatamente e a primeira sala disponível é carregada após entrar/recarregar. Requisições de criação são bloqueadas enquanto outra operação está pendente. Trabalhador não recebe cadastro de projetos; backend continua validando permissões.

Convite para conta com provedor de senha existente vincula sala/perfil sem redefinir senha e sem enviar e-mail de recuperação. Conta sem senha recebe solicitação de e-mail Firebase pelo formulário. Falha de envio informa que o vínculo já existe e permite repetir. Rebaixamento do próprio admin por convite é bloqueado. A notificação de convite para conta que já tem senha ainda não possui provedor de e-mail dedicado.

Validação real: sala Validação Forge, criação pela interface, atividade e checklist, pausa com motivo preservando coluna, persistência após recarregar. Script scripts/validate-cloud.mjs valida via API duas execuções concorrentes (201/409), motivo vazio (400), conclusão e bloqueio de reabertura (409), conta existente sem redefinição, e-mail inválido (400), autorrebaixamento (409) e auditoria. Nenhum e-mail foi enviado a terceiros durante esses testes. Registros de validação permanecem identificados; os projetos de concorrência foram concluídos, sem exclusões.

Para repetir explicitamente com dados de validação: node --env-file=apps/api/.env.local scripts/validate-cloud.mjs. Esse comando gera tokens apenas em memória, usa a conta admin autorizada e escreve somente na sala Validação Forge. Não executar como verificação automática de produção.

## Calendário interativo e arquivamento

Home permite clicar em qualquer dia para criar projeto com data planejada ou selecionar e vincular um existente. Planejamento é uma data civil YYYY-MM-DD, sem fuso e sem iniciar execução ou horas trabalhadas. Vincular outra data substitui o planejamento anterior. Clicar no cartão do calendário abre o mesmo detalhe usado em Projetos e Kanban. Nome, descrição, cor #RRGGBB e planejamento são editáveis por gestor/admin. A API valida entradas e registra a atualização na auditoria.

Iniciar execução abre um segmento active; pausar fecha o segmento e abre paused com motivo; retomar fecha a pausa e abre outra execução; concluir fecha o segmento aberto. Instantes são UTC e a visualização usa o fuso do navegador. Registros antigos não recebem histórico inventado. Planejamentos e segmentos aparecem no mês, semana e dia, com cor de identificação e rótulos de estado. Esses períodos do projeto não representam sessões individuais de trabalho nem alimentam o cronômetro.

Arquivar preserva documentos e atividades, retira o projeto do Kanban e filtros normais e permite consulta no filtro Arquivados. Projeto ativo deve ser pausado/concluído antes. Restaurar não reabre ciclo concluído. Arquivamento encerra a pausa aberta; restauração de projeto pausado inicia novo segmento, preservando o intervalo arquivado sem tempo atribuído. Datas e histórico permanecem consultáveis no calendário.

Testes cobrem planejamento sem execução, datas inválidas, meia-noite sem ocupar o dia seguinte, pausas abertas, fluxo pela Home, cores, arquivamento/restauração e permissões. Integração real foi feita apenas na sala Validação Forge, com registros identificados. Horas individuais, prioridades e colunas personalizadas foram entregues na release 0.2, detalhada abaixo. Módulos técnicos progressivos da especificação inicial continuam separados do escopo operacional desta versão.

## Release 0.2: cronômetro, produção e quadro

Uma sessão aberta por usuário no conjunto de salas. Iniciar execução do projeto não inicia cronômetro; o usuário aciona Iniciar meu cronômetro. A trava fica em users/{uid}/runningTimer/current; início/fim e totais do projeto são gravados por transação. Pausar/concluir fecha todos os cronômetros abertos do projeto na mesma transação, preservando outros projetos. Sessões encerradas ficam em rooms/{roomId}/timeSessions. workedByUser acumula somente tempo confirmado por pessoa; workedMilliseconds acumula o esforço da equipe. Não usar esses campos como duração de calendário.

Ao recarregar, o app avisa sobre sessão aberta mesmo em outra sala e permite abrir o projeto, continuar a sessão, encerrar agora ou informar fim real. API rejeita fim anterior ao início ou posterior ao horário atual. Até encerrar, a sessão é apenas uma prévia e não entra no total confirmado. A UI sincroniza estado a cada 15 segundos enquanto visível e ao retornar à aba; respostas antigas são descartadas se uma operação local começou durante a consulta. Endpoint /rooms/{roomId}/state consolida projetos, papel, quadro e timer para reduzir requisições e consultas duplicadas.

Prioridade é inteiro positivo: menor valor vem primeiro, padrão 100. Projetos em execução têm precedência e são ordenados pela data de cadastro mais antiga. Depois entram prioridade e antiguidade, com ID como desempate. Mesma ordenação em Projetos e nas colunas do Kanban.

Gestor/admin pode criar, renomear e reordenar colunas. IDs backlog, in-progress e done são estruturais, podem ser renomeados/reordenados e não removidos. Remover outra coluna exige destino preservado diferente de done; cartões (inclusive arquivados) migram na mesma transação. Versão do quadro evita sobrescrever edição concorrente (409). Mover cartão para coluna personalizada não inicia cronômetro nem altera execução. Colunas e prioridades também funcionam na demo, sem API.

Perfil e tema são salvos em users/{uid}, sem aceitar UID do corpo da requisição. Senha é alterada pelo fluxo de e-mail Firebase. Logs registram erros internos com requestId, status, rota sem query, ator e origem; não armazenam headers, body ou stack do SDK para evitar credenciais. Registro de falha tem espera limitada e não impede resposta se o Firestore estiver indisponível. Erros 4xx comuns não geram escrita de auditoria por requisição. A consulta admin permite período, tipo e busca nos registros carregados, com aviso do limite de 500. Tokens de integração podem ser listados sem revelar segredos e revogados inclusive após recarregar.

Sair de sala remove somente vínculo e índice pessoal, preservando projetos e histórico. Último admin não pode sair; cronômetro aberto na sala também bloqueia a saída. Reentrada depende de convite do admin.

Contrato OpenAPI em /api/v1/openapi.json inclui timer-start, timer-stop, prioridades, quadro, preferências, saída de sala e escopo do Muse. Publicação na Vercel e conexão HTTPS externa do Muse continuam para a etapa de nuvem. Não há integração externa fictícia.
