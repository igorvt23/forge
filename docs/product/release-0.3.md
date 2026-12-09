# Forge 0.3 — logs, administração e identidade visual

## Entregue

- Aba **Administração** (visível só para admin/dev de sala real): membros com papel, convites, tokens do Muse e logs da sala.
- Logs com períodos rápidos (hoje, 7 e 30 dias) ou intervalo personalizado, filtro por tipo, busca, contagem de erros e exportação CSV local (`;`, UTF-8 com BOM, células de fórmula neutralizadas). No celular, cada registro vira um cartão.
- API de auditoria: intervalo inválido agora responde 400 (antes 403); limite de 366 dias por consulta; registros retornam `actorName`/`actorEmail` e, em convites, `targetName`/`targetEmail`. Falha ao consultar identidade não impede a listagem.
- Novos eventos auditados: `room-create`, `token-issue` e `token-revoke` (somente o ID SHA-256 do token, nunca o segredo). Comandos de projeto passam a gravar `projectName`.
- Novo endpoint `GET /rooms/{roomId}/members` (admin) com papel, nome e e-mail.
- Barra da sala dentro do layout (seletor, status de sincronização, atualizar, nova sala, sair com confirmação) e aviso de cronômetro aberto destacado.
- Cabeçalho mostra sala e papel reais (removidos os rótulos provisórios “NEXUS READY” e “INÍCIO DO PROJETO”).
- Cadastro de projeto em modal, campos em grade, detalhe do projeto com chips de prioridade/coluna/planejamento e ações compactas; editor de colunas alinhado; Kanban aceita qualquer quantidade de colunas.
- Ícone do site (`favicon.svg` + PNG 32) e do app instalável: `manifest.webmanifest`, ícones 192/512, maskable 512 e `apple-touch-icon` 180. Não há service worker: o app não guarda dados offline.
- Tela de entrada com ilustração do sistema (`hero.svg`) e imagem de compartilhamento 1200×630 (`og-image.png`) com metatags Open Graph/Twitter.
- API escuta em 0.0.0.0 quando roda na Vercel (`VERCEL`), preparando a publicação.
- Origem CORS padrão de desenvolvimento corrigida para a porta do Vite (5173).

## Validação

100 testes automatizados (36 web e 64 API) passaram, além de typecheck e builds web/API. Interface conferida no navegador em desktop e mobile no modo demonstração; a tela de administração foi conferida com dados simulados locais, sem chamar a API. Homologação com Firestore real continua pendente da etapa de nuvem.

## Limites

Horários dos logs seguem em UTC até a decisão de fuso de exibição. Logs continuam limitados a 500 registros por consulta. Registros antigos não ganham `projectName`; a interface mostra o ID abreviado.
