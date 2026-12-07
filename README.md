# Forge

Central pessoal para acompanhar projetos do planejamento à conclusão.

O Forge tem frontend e API próprios. Não depende do sistema TVC nem do futuro NEXUS. Muse usa o contrato REST dedicado descrito em docs/architecture/firebase-vercel-muse.md; homologação externa ainda pendente.

## Estrutura

- `apps/web`: interface React + TypeScript.
- `apps/api`: API NestJS + TypeScript.
- `docs`: arquitetura, decisões e regras do produto.

## Nuvem

Produção planejada: Vercel (web e API) + Firebase Authentication + Cloud Firestore. Contas e salas reais usam a API como única camada de acesso ao Firestore. Demo pública usa `sessionStorage`, fica isolada por aba e não chama API.

Projeto Firebase, região, domínio e credenciais ainda não foram configurados. Não há deploy.

`Dockerfile` prepara a API para Cloud Run. Firebase Admin já usa Application Default Credentials; nenhuma chave fica no repositório.

O web usa Firebase Authentication com e-mail e senha. Para desenvolvimento com projeto configurado, copie `apps/web/.env.example` para `apps/web/.env.local` e preencha a configuração pública do app Firebase. A sessão do usuário dura a sessão da aba; dados reais continuam no Firestore.

O backend usa Application Default Credentials. Na Vercel, configure as credenciais administrativas protegidas conforme docs/architecture/firebase-vercel-muse.md. Não salve chave de serviço no repositório.

## Desenvolvimento

Ferramentas: Node.js 24 ou superior e npm 11 ou superior. O modo local serve apenas para desenvolvimento; dados de produto devem ser armazenados em Firebase.

## Execução

```powershell
npm install
npm run dev:web
npm run dev:api
```

Frontend: `http://localhost:5173`

Health da API: `http://127.0.0.1:3001/api/v1/health`

Health é público. Rotas de API exigem Bearer ID token do Firebase Authentication.

## Validação

```powershell
npm run build:web
npm run test:web
npm run test:api
npm run typecheck:web
```

Base inicial: login Firebase por e-mail/senha, validação de tokens na API, Firestore protegido e demo interativa por aba. Gestão inicial de convites e endpoints de salas/projetos foram implementados; homologação real depende da configuração Firebase.

## Skills

- Caveman: respostas curtas, sem remover fatos técnicos.
- Graphify: consultar o grafo antes de buscas amplas no código e atualizar o índice após mudanças estruturais.

## Evolução atual

Salas, projetos, atividades, convites, auditoria de ações e tokens dedicados ao Muse possuem código de API e interface. Consulte [configuração, contrato e pendências](docs/architecture/firebase-vercel-muse.md). Homologação real depende da configuração Firebase. Conta admin e envio inicial de senha já configurados e testados.

## Versão atual

Cronômetro individual com trava entre salas, revisão de sessão aberta, prioridades de produção, colunas configuráveis com migração transacional, calendário interativo, perfil/tema na nuvem e auditoria de ações/erros. Contrato OpenAPI público em `/api/v1/openapi.json`. Estado e validação: [release 0.2](docs/product/release-0.2.md).

Release 0.3: aba Administração com membros, convites, tokens e logs (filtros, busca, CSV), barra de sala no layout, novo visual de cadastro/detalhe e ícones do site e do app instalável (PWA). Detalhes: [release 0.3](docs/product/release-0.3.md).
