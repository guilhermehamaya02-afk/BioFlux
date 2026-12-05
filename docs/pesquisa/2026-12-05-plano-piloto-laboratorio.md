# Plano de pesquisa: piloto do BioFlux no laboratório

## 1. O que queremos descobrir

Pergunta central: **o BioFlux substitui a planilha com um saldo em que a equipe confia, sem atrapalhar a rotina da bancada?**

| Objetivo | Como saberemos | Meta para dizer "funcionou" |
|---|---|---|
| Saldo confiável | Contagem física semanal comparada ao saldo do sistema | 0 divergências sem explicação após a 2ª semana |
| Registro rápido | Tempo de uma saída, do clique até a confirmação | Menos de 15 segundos em média |
| Uso de verdade | Lançamentos no sistema comparados com o consumo real | Nenhum consumo "esquecido" na conferência semanal |
| Erros têm volta | Quantos lançamentos errados, e se foram corrigidos | Todo erro corrigido pela própria pessoa, sem ajuda |
| Sensação de segurança | Nota de 1 a 5 em "confio no saldo" e "é fácil de usar" | 4 ou mais nas duas, no fim do piloto |
| Validade sob controle | Itens vencidos descobertos na prateleira, mas não no sistema | Nenhum |

Fora do escopo: preço, cobrança, uso em vários aparelhos e outros laboratórios.

## 2. Participantes

- **P1: técnico principal.** Usa todos os dias.
- **P2: técnico eventual.** Ele é o melhor teste de facilidade, porque não terá o hábito.
- **Você**, como responsável pelo laboratório. Você observa, mas não conta como participante.

Com duas pessoas, não há estatística. O valor está em **observar a rotina de perto**. Cada problema que aparecer vale ser tratado, mesmo que aconteça uma vez só.

## 3. Etapas

| Etapa | Método | Quando | Duração |
|---|---|---|---|
| 0. Entender a rotina e a planilha | Entrevista na bancada (roteiro na seção 4) | Antes de qualquer mudança | 30 a 40 min por pessoa |
| 1. Teste de tarefas | Teste de usabilidade com o sistema atual (seção 5) | Logo depois da entrevista | 20 min por pessoa |
| — Correções | Corrigir os pontos críticos da revisão e o que o teste mostrar | Antes do piloto | — |
| 2. Piloto em paralelo | Uso real, **mantendo a planilha ao mesmo tempo** | 2 semanas | Rotina normal |
| 3. Piloto sozinho | Só o BioFlux; a planilha fica congelada como referência | 2 semanas | Rotina normal |
| 4. Fechamento | Conversa final e nota de confiança | Fim da 4ª semana | 20 min por pessoa |

Por que em paralelo nas 2 primeiras semanas: se o BioFlux errar, a planilha ainda existe. Comparar as duas também mostra onde cada uma diverge da prateleira.

**Recomendação:** corrigir antes da etapa 2 os três pontos críticos da revisão de design: lote por item, desfazer/estorno e backup real. Sem eles, o piloto vai encontrar problemas que já conhecemos.

## 4. Roteiro da entrevista (etapa 0)

Faça na bancada, com a planilha aberta. Peça para **mostrar**, não só contar.

**Abertura (5 min)**
- "Quero entender como vocês controlam o estoque hoje. Não existe resposta certa; o que der errado é culpa da ferramenta, não sua."

**Rotina atual (15 min)**
- "Me mostra a última vez que você pegou um reagente. O que fez na planilha?"
- "Em que momento do dia você atualiza a planilha? Sempre na hora?"
- "Quando chega um pedido novo, o que acontece até ele aparecer na planilha?"
- "Como você sabe que um lote está perto de vencer?"
- "Quando tem dois lotes do mesmo reagente, qual você usa primeiro? Como sabe?"

**Problemas (10 min)**
- "Me conta da última vez que a planilha mostrou um número diferente da prateleira. Como descobriu? O que fez?"
- "Já errou um lançamento? Como corrigiu?"
- "O que você não pode deixar acontecer de jeito nenhum?" (por exemplo, faltar reagente no meio de uma rotina)

**Fechamento (5 min)**
- "Se pudesse mudar uma coisa no controle do estoque amanhã, qual seria?"

Perguntas de aprofundamento: "Por quê?", "Me dá um exemplo?", "E o que aconteceu depois?"

## 5. Teste de tarefas (etapa 1)

Use o sistema com uns 10 itens reais da planilha. Peça para a pessoa **falar em voz alta** o que pensa. Não ajude: anote onde ela trava.

| # | Tarefa (diga assim) | O que observar | Sucesso |
|---|---|---|---|
| 1 | "Você acabou de usar 1 frasco de Glicose. Registre." | Caminho, cliques, tempo, onde procura | Registrou certo, sem ajuda, em menos de 30 s |
| 2 | "Chegaram 3 caixas de Dengue NS1, lote novo, com validade em março. Registre." | Entende o lote? Percebe que o lote antigo some? | Registrou com lote e validade |
| 3 | "Você registrou 10 em vez de 1. Corrija." | O que tenta fazer (hoje não existe como) | Anote o que a pessoa esperava encontrar |
| 4 | "Quais reagentes precisam de atenção esta semana?" | Encontra o bloco de alertas? | Encontra em menos de 20 s |
| 5 | "Quem tirou Glicose ontem, e quanto?" | Encontra o histórico e o filtro | Responde certo |
| 6 | "O outro técnico vai usar agora. Troque de usuário." | Acha o botão de sair? | Troca sem ajuda |

Ao final, pergunte: "De 1 a 5, quanto você confiaria nesse saldo?" e "O que deixaria você mais tranquilo?"

## 6. Durante o piloto (etapas 2 e 3)

**Diário rápido (P1, no fim do dia, 2 minutos)** num papel ao lado do computador:
- Algo deu errado ou foi chato hoje? O quê?
- Deixou de registrar alguma coisa? Por quê?

**Conferência semanal (você, 15 minutos):** conte fisicamente 10 itens, sempre incluindo os que mais saem, e preencha:

| Item | Prateleira | BioFlux | Planilha | Diferença explicada? |
|---|---|---|---|---|
| | | | | |

Toda diferença sem explicação é o achado mais importante do piloto: anote o item, a data e o que pode ter causado.

**Medido pelo próprio sistema:** número de lançamentos por dia, estornos e correções, e data do último backup.

## 7. Como juntar os resultados

Ao fim de cada etapa, junte as anotações e o diário e agrupe por tema: saldo, rapidez, erros e correções, lotes e validade, troca de usuário. Para cada tema, anote:
- **O que aconteceu** (fato observado, com data)
- **Quantas vezes**
- **Impacto**: atrapalhou a rotina ou o saldo?
- **O que fazer**: corrigir já, corrigir depois ou observar

Decida pela matriz impacto × esforço. Primeiro o que afeta o saldo; depois o que deixa o registro lento.

## 8. Critério para ir à próxima fase (banco de dados)

Passar para o banco de dados quando, nas 2 últimas semanas do piloto:
- não houver divergência sem explicação na conferência semanal;
- a equipe não tiver voltado para a planilha;
- os dois técnicos derem nota 4 ou mais para confiança e facilidade.

Se algum desses falhar, o próximo passo é corrigir o front, não o servidor.
