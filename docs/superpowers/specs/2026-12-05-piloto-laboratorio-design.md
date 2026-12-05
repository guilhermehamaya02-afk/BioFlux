# Piloto do BioFlux no laboratório — rascunho de design

Status: rascunho (ainda não aprovado). Próximas etapas combinadas: revisão de design (design-critique) e planejamento do teste com usuários (user-research); depois, banco de dados.

## Por quê
O laboratório controla o estoque em uma planilha de Excel que ficou confusa e passou a dar erro: parou de somar as entradas e deixou de contar as saídas de alguns reagentes. O saldo deixou de ser confiável. O objetivo do BioFlux é que quem usa se sinta seguro e à vontade, sem preocupações durante a rotina. "Precisa funcionar" é o critério de sucesso.

## Contexto do piloto
- Laboratório do emprego atual, em modo de teste.
- Um único computador fixo na bancada. Uma pessoa usa no dia a dia; outro técnico usa às vezes.
- Cada entrada e saída é registrada no momento em que acontece.
- Algumas dezenas de itens, vindos da planilha atual.

## Metas
- Saldo sempre confiável: calculado do histórico (entradas − saídas), nunca digitado. Correção vira lançamento de "ajuste de inventário" com motivo.
- Registro rápido no teclado (busca → quantidade → Enter), com desfazer visível.
- Cada técnico com login próprio no mesmo computador; troca rápida de usuário e saída automática após inatividade.
- Importação da planilha com tela de conferência antes de gravar.
- Proteção contra perda: backup automático diário em arquivo, com alerta se atrasar.

## Fora do escopo agora
- Banco de dados na nuvem e acesso por vários aparelhos (próxima etapa, depois do front).
- Cobrança real, e-mails, domínio próprio.

## Anti-metas
- Repetir a planilha: saldo que diverge da prateleira sem ninguém saber por quê.
- Perder dados por limpeza do navegador sem backup.

## Abordagens consideradas
- A. Piloto local com proteções (escolhida, com nuvem depois do piloto). Rápido e sem custo de servidor; depende do computador, mitigado por backup.
- B. Já com banco de dados (Supabase). Mais robusto, mas mais trabalho antes do piloto; adiado por decisão do usuário.
- C. Local agora e nuvem logo depois. Na prática, A + próxima etapa definida.
