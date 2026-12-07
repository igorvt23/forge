# Forge 0.2 — validação operacional

## Entregue

- Firebase Authentication e conta admin; salas, convites e permissões no backend.
- Projetos com checklist, progresso derivado, prioridades, cor, planejamento, execução, pausa, conclusão e arquivamento.
- Calendário mensal/semanal/diário com criação por clique, vínculo de existente e consulta dos períodos.
- Cronômetro individual explícito, trava entre salas, revisão de sessão recuperada, fechamento por pausa/conclusão e total por usuário.
- Colunas personalizadas, renomeação, ordem e remoção com migração atômica e controle de versão.
- Perfil, tema na nuvem, troca de senha por e-mail, saída de sala com proteção do último admin.
- Auditoria de ações e erros internos, filtros, busca e tokens do Muse com listagem/expiração/revogação.
- Contrato OpenAPI público em `/api/v1/openapi.json`.

## Validação

78 testes automatizados (27 web e 51 API) passaram. Eles cobrem regras, permissões, períodos, prioridades, calendário, convites, autenticação de integrações, recuperação de timer, saída de sala e sanitização de erros. Builds web/API e checagem TypeScript fazem parte da validação.

`scripts/validate-cloud.mjs` usa somente salas identificadas de validação no Firebase. Confere concorrência de execução, cronômetro do mesmo usuário entre salas, início repetido sem duplicar sessão, pausa encerrando timer, datas, prioridades, coluna personalizada e migração, conflito de versão, conclusão, arquivamento, convites, auditoria e escopo/revogação do token. Não envia e-mails de teste a terceiros nem apaga projetos.

Também foi testado pela interface: iniciar cronômetro, recarregar, encontrar sessão aberta em outra sala, voltar ao projeto, revisar/encerrar, refletir tempo na Home e adicionar coluna no quadro.

## Publicação e limites

Nenhum deploy foi feito. Na Vercel, configurar web/API e variáveis protegidas; depois homologar os domínios, o envio de e-mail e a conexão externa do Muse. A identidade do novo commit deve ser `igorvt23`, com seu endereço GitHub noreply.

Convites de contas novas usam o e-mail de definição de senha do Firebase. Contas existentes são vinculadas sem redefinir senha; notificação adicional por e-mail exige um provedor de entrega configurado. Logs são limitados aos 500 registros mais recentes do intervalo; filtrar um período menor para detalhar. Horários de auditoria estão em UTC e datas de planejamento são civis no navegador.

A especificação inicial também prevê módulos progressivos de ideias, dossiê técnico, colaboradores, ferramentas, prompts e qualidade. Esses módulos e atribuições individuais não devem ser anunciados como implementados por esta release. O escopo operacional acima é o que foi desenvolvido e validado.

Identidade de autenticação GitHub confirmada como igorvt23 pela API /user, sem exibir credenciais. Autor local configurado como igorvt23 <80927699+igorvt23@users.noreply.github.com>. Graphify atualizado localmente: 469 nós e 1008 conexões; segredos e variáveis de ambiente excluídos do índice.
