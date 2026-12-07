# Decisões de produto pendentes

Não implementar regras dependentes destes pontos sem resposta do usuário.

## Aprovado

| Tema | Decisão |
|---|---|
| Kanban | Cartões representam projetos. Atividades ficam nos detalhes do projeto. Mover para “Concluído” encerra o ciclo. |
| Execução | Só um projeto em execução por vez. Projeto pausado continua na coluna atual e exige motivo. |
| Contas | Múltiplas contas entram e saem de várias salas. |
| Infraestrutura | Hospedagem em nuvem; Firebase/Firestore como banco. Interface responsiva para web e celular. |
| Convites | Admin escolhe perfil e sala no convite por e-mail. |
| Salas | Usuário pode sair de uma sala e entrar em outra. |
| Papéis | Trabalhador atua nas atividades; gestor herda essas ações e gerencia projetos; admin/dev tem acesso total, logs e gestão de contas. |
| Cotas | Sem limite diário de cadastro nas contas reais nem na demo. |
| Demo | Demo pública usa `sessionStorage`, não chama API e apaga os dados ao fechar a aba. |
| Horário | Sem deslocamento artificial de +3 horas; persistir UTC. |
| Progresso | Concluídas / total de atividades; sem atividades = 0%; projeto concluído = 100%. |
| Cronômetro | Início/fim explícitos; uma sessão aberta por usuário; pausar encerra sessão. |
| Retenção | Manter registros concluídos. A regra de 168 horas não pode apagar dados. |
| Logs dev | Visão padrão do dia, ordem decrescente, filtro por dia e intervalo maior. |

## Ainda precisa de decisão

| Tema | Pergunta |
|---|---|
| Permissões | Definir ações exatas de trabalhador nas atividades. |
| Autenticação | Base atual usa Firebase Authentication com e-mail/senha e cadastro por convite. Confirmar se quer outro provedor de login. |
| Cloud | Firebase forge-c805c em southamerica-east1 configurado. Hospedagem escolhida: Vercel; publicação continua pendente. |
| Fuso | Qual fuso usar para exibição? |
| Atividades concluídas | A regra de 168 horas foi especificada para Kanban de atividades. Agora precisa de adaptação ao Kanban de projetos: conclusão continua visível na lista interna de atividades? |

## Cronômetro: regra aprovada

Cada sessão registra início e fim explícitos. O tempo efetivo soma apenas sessões encerradas; status ativo do projeto não cria horas trabalhadas. Haverá no máximo uma sessão aberta por usuário. Pausar o projeto encerra a sessão junto com o evento de pausa. Sessão aberta após fechar o navegador pede revisão ao retornar.

## Calendário confirmado

Clique num dia oferece criar projeto ou vincular um existente. A data representa planejamento e não inicia execução nem cronômetro. Replanejar substitui a data anterior. Cor identifica o projeto; rótulos indicam planejamento, execução ou pausa. Histórico começa nas novas ações, sem reconstruir períodos antigos.
