# Instruções do Forge

## Modo de trabalho

- Responder em português, de forma concisa. Preservar nomes técnicos, comandos, caminhos, números e erros.
- Investigar fluxo, dependências, documentação e efeitos colaterais antes de alterar regras.
- Antes de uma alteração, informar o que muda, por quê, impacto e riscos.
- Se uma decisão de produto alterar modelo ou comportamento, perguntar antes de implementar esse fluxo.
- Trabalhar apenas neste repositório. Não alterar `C:\TVC`, servidores ou produção.

## Arquitetura

- `apps/web`: interface React e TypeScript.
- `apps/api`: regras de negócio, autenticação e API NestJS.
- Firestore é a persistência em nuvem, acessada apenas pela API NestJS.
- Firebase Authentication identifica contas; autorização fica no backend.
- Integrações com Jarvis, Meta Muse ou GitHub não fazem chamadas externas sem contrato e autorização.
- Status do projeto, coluna Kanban, progresso e qualidade são conceitos separados.
- Não guardar dados fictícios como se fossem registros reais.

## Validação e documentação

- Criar testes para regras e fluxos novos.
- Atualizar `docs/` quando regras de negócio ou arquitetura mudarem.
- Não considerar etapa concluída só porque a tela renderiza.

## Graphify

- Usar a skill/CLI Graphify quando consultar arquitetura ou relações do código.
- Se `graphify-out/graph.json` existir, consultar o grafo antes de buscas textuais amplas.
- Executar atualização do grafo após mudanças estruturais; `graphify-out/` é artefato local.

## Decisões confirmadas

- Kanban contém projetos; atividades ficam dentro de cada projeto.
- Só um projeto pode estar em execução por vez. Pausa não move o cartão e exige justificativa.
- Concluir projeto encerra seu ciclo e define progresso em 100%.
- Progresso vem da proporção de atividades concluídas; sem atividades, é 0%.
- Há três perfis: trabalhador, gestor e admin/dev.
- O app terá múltiplas contas, acesso pela internet e interface web/mobile responsiva.
- Salas e contas reais usam Firebase/Firestore. Demo pública de portfólio pode persistir no navegador e nunca chamar a API.
- Uma conta pode entrar e sair de várias salas; membros e papéis ficam no escopo da sala.
- Só admin define os papéis e a sala no convite por e-mail.
- Trabalhador atua nas atividades; gestor herda essas ações e gerencia projetos; admin/dev tem acesso total e logs.
- Contas reais não têm cota diária de cadastro.
- Demo pública usa `sessionStorage`, permite cadastros sem limite, não chama API e apaga os dados ao fechar a aba.
- Não aplicar deslocamento artificial de +3 horas; persistir instantes UTC.
- Cronômetro usa sessões explícitas e pausa encerra a sessão aberta.
- Registros concluídos permanecem no banco por 168 horas ou mais; nenhuma exclusão definitiva automática.

## Decisões pendentes

- Provedor de autenticação e fluxo inicial de cadastro/convite.
- Definições finas sobre o que trabalhador pode alterar nas atividades.
- Projeto e região Google Cloud/Firebase; não fazer deploy sem autorização.
- Fuso horário de exibição.
- A regra antiga de ocultar atividades após sete dias precisa ser adaptada: Kanban agora mostra projetos.
