# BioFlux — controle de estoque bioquímico

Protótipo de front-end (HTML/CSS/JS puro, sem build). Os dados ficam no `localStorage` do navegador e começam vazios.

## Rodar

```bash
cd bioflux && python3 -m http.server 4173
```

Abra http://localhost:4173. No primeiro acesso, crie a conta do proprietário (nome, e-mail e senha). Laboratórios entram pelo cadastro; usuários convidados definem a senha no primeiro login.

## Estrutura

| Arquivo | Papel |
|---|---|
| `js/data.js` | Modelo de dados, base inicial vazia e `DB` (troque por chamadas à API depois) |
| `js/auth.js` | Papéis, permissões e sessão |
| `js/legal.js` | Termos de Serviço e Política de Privacidade (minutas) |
| `js/views.js` | Telas: Visão geral, Estoque, Eu, Configuração, Plataforma, Login |
| `js/app.js` | Rotas, eventos, gavetas (formulários), toasts e tooltips |
| `css/styles.css` | Design system (tokens de cor, tipografia, componentes) |

## Níveis de permissão

**Plataforma (empresa BioFlux)**
- **Proprietário**: dono do sistema. Tudo do administrador geral, mais: gerir a equipe BioFlux (adicionar/desativar administradores), ligar ou desligar a cobrança online e apagar todos os dados (mantendo a conta do proprietário).
- **Administrador geral**: equipe BioFlux. Libera, bloqueia ou deixa empresas *aguardando pagamento*, ajusta módulos e planos, dá suporte e confirma pagamentos recebidos por fora.

**Empresa cliente**
- **Gestor**: estoque, dados da empresa, equipe, plano, pagamento e backup.
- **Técnico**: consulta, movimenta e cadastra itens.
- **Leitor**: somente consulta.

Para clientes, a ação precisa ser permitida pelo papel **e** pelo módulo liberado para a empresa. A equipe da plataforma (inclusive o proprietário) **não vê nem altera dados de cartão** do cliente.

## Cobrança

Começa **desligada** (`platform.paymentsEnabled = false`). O proprietário ativa em *Plataforma → Cobrança*.

- **Desligada:** o cliente paga por fora; a equipe confere e clica em *Confirmar pagamento e liberar*.
- **Ligada:** o gestor de uma empresa bloqueada ou aguardando pagamento entra só na área de pagamento; ao quitar as faturas, o acesso é liberado automaticamente.

O pagamento em si é simulado: falta integrar um intermediador (cartão, boleto, Pix).

## Criar conta e LGPD

`#/criar-conta`: cadastro em 3 etapas (empresa com CNPJ validado, responsável com senha, termos). Aceites obrigatórios de Termos de Serviço, Política de Privacidade e poderes de representação; e-mail de marketing é opcional e separado. O aceite fica registrado com data, hora e versão. A conta nasce *aguardando pagamento*.

Documentos em `#/termos` e `#/privacidade` (`js/legal.js`). **São minutas**: precisam de revisão jurídica e dos dados reais da empresa (campos entre colchetes).

Em *Eu → Meu acesso* o usuário baixa os próprios dados e pede a exclusão da conta; os pedidos aparecem em *Plataforma → Solicitações LGPD*.

## Atalhos

`1`–`4` navegam entre as seções · `E` registra entrada · `S` registra saída · `Esc` fecha a gaveta.

## Estoque: lotes, correções e backup

- **Saldo por lote, calculado do histórico.** Cada movimentação guarda o lote; o saldo do item é a soma das movimentações. A saída sugere o lote que vence primeiro.
- **Nada é apagado.** "Desfazer" (no aviso logo após registrar) e "Estornar" (no histórico) criam um lançamento oposto; o original fica marcado como estornado. "Ajustar pela contagem" lança a diferença entre o saldo e o que foi contado, com motivo obrigatório.
- **Backup automático.** Diário ou semanal: o arquivo JSON é salvo na pasta Downloads no primeiro login ou registro do período. A visão geral avisa quando o backup está atrasado.

