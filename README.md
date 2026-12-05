# BioFlux — controle de estoque bioquímico

Protótipo de front-end (HTML/CSS/JS puro, sem build). Dados de demonstração ficam no `localStorage` do navegador.

## Rodar

```bash
cd bioflux && python3 -m http.server 4173
```

Abra http://localhost:4173 e entre com uma das contas de teste (senha não é verificada).

## Estrutura

| Arquivo | Papel |
|---|---|
| `js/data.js` | Modelo de dados, seed de demonstração e `DB` (troque por chamadas à API depois) |
| `js/auth.js` | Papéis, permissões e sessão |
| `js/views.js` | Telas: Visão geral, Estoque, Eu, Configuração, Plataforma, Login |
| `js/app.js` | Rotas, eventos, gavetas (formulários), toasts e tooltips |
| `css/styles.css` | Design system (tokens de cor, tipografia, componentes) |

## Níveis de permissão

Uma ação só é liberada quando **o papel do usuário** e **o módulo da empresa** permitem.

- **Administrador geral** — tudo, inclusive o painel *Plataforma* (empresas, módulos, acessos, auditoria) e o modo suporte para ver qualquer empresa.
- **Gestor** — estoque, dados da empresa, equipe, financeiro e backup.
- **Técnico** — consulta, movimenta e cadastra itens.
- **Leitor** — somente consulta.

Módulos por empresa (controlados pelo admin geral): movimentação, cadastro, financeiro, backup, exportação. Empresa suspensa tem o login bloqueado com o motivo informado.

## Atalhos

`1`–`4` navegam entre as seções · `E` registra entrada · `S` registra saída · `Esc` fecha a gaveta.
