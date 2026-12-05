/* ==========================================================================
   Views — funções puras que devolvem HTML a partir do estado.
   ========================================================================== */

/* ---------- utilitários ---------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('pt-BR');
const fmt = (n) => nf.format(n);
const brl = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('pt-BR') : '—';
const fmtDateTime = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const daysUntil = (iso) => iso ? Math.round((new Date(iso).setHours(12) - new Date().setHours(12, 0, 0, 0)) / DAY) : null;
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

function stockLevel(item) { return item.qty === 0 ? 'crit' : item.qty <= item.min ? 'warn' : 'ok'; }
function expiryLevel(item, alertDays) {
  const d = daysUntil(item.expiry);
  if (d === null) return 'none';
  return d < 0 ? 'crit' : d <= alertDays ? 'warn' : 'ok';
}

function permButton(perm, { label, ico, action, cls = '', attrs = '' }) {
  const chk = Auth.check(perm);
  if (chk.ok) return `<button class="btn ${cls}" data-action="${action}" ${attrs}>${ico ? icon(ico) : ''}${label}</button>`;
  return `<button class="btn locked" data-action="denied" data-tip="${esc(chk.reason)}" aria-disabled="true">${icon('lock')}${label}</button>`;
}
const roleTag = (role) => `<span class="tag ${ROLES[role].tag}">${ROLES[role].label}</span>`;
const statusTag = (c) => `<span class="tag ${COMPANY_STATUS[c.status].tag}" ${c.suspendReason && c.status !== 'ativa' ? `data-tip="${esc(c.suspendReason)}"` : ''}>${COMPANY_STATUS[c.status].label}</span>`;
const catTag = (cat) => `<span class="cat ${CATEGORIES[cat].cls}">${CATEGORIES[cat].label}</span>`;

function pageHead(num, title, desc, actions = '') {
  return `<header class="page-head"><div><h1>${title}</h1>${desc ? `<p>${desc}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</header>`;
}
const tabsBar = (list, current, action) => `<div class="tabs" role="tablist">${list.map(([k, l, n]) => `<button role="tab" aria-selected="${current === k}" class="${current === k ? 'on' : ''}" data-action="${action}" data-tab="${k}">${l}${n !== undefined ? `<span class="n">${n}</span>` : ''}</button>`).join('')}</div>`;
const panel = (title, body, { label = '', right = '', flush = false } = {}) => `
  <section class="panel"><div class="panel-head">${label ? `<span class="label">${label}</span>` : ''}<h2>${title}</h2>${right ? `<div class="right">${right}</div>` : ''}</div>
  <div class="panel-body ${flush ? 'flush' : ''}">${body}</div></section>`;
const lockedPanel = (reason) => `<section class="panel"><div class="empty">${icon('lock')}<b>Acesso restrito</b>${esc(reason)}</div></section>`;

function expiryCell(item, alertDays) {
  const lvl = expiryLevel(item, alertDays);
  if (lvl === 'none') return '<span class="muted">—</span>';
  const d = daysUntil(item.expiry);
  return `<span class="mono">${fmtDate(item.expiry)}</span>${lvl === 'crit' ? ' <span class="tag crit">vencido</span>' : lvl === 'warn' ? ` <span class="tag warn">${d} d</span>` : ''}`;
}
function meter(item) {
  const cap = Math.max(item.min * 3, item.qty, 1);
  const lvl = stockLevel(item);
  return `<div class="meter"><div class="bar"><span class="${lvl === 'ok' ? '' : lvl}" style="width:calc(${Math.min(100, (item.qty / cap) * 100)}% + 1px)"></span></div>${lvl === 'crit' ? '<span class="tag crit">zerado</span>' : lvl === 'warn' ? '<span class="tag warn">baixo</span>' : ''}</div>`;
}

/* ---------- métricas ---------- */
function metrics(cid) {
  const items = DB.itemsOf(cid);
  const moves = DB.movesOf(cid);
  const now = Date.now();
  const inRange = (m, from, to) => { const t = new Date(m.date).getTime(); return t > now - from * DAY && t <= now - to * DAY; };
  const last30 = moves.filter((m) => inRange(m, 30, 0));
  const prev30 = moves.filter((m) => inRange(m, 60, 30));
  const count = (arr, type) => arr.filter((m) => m.type === type).length;
  const alertDays = DB.company(cid).prefs.expiryAlertDays;
  const byCat = Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, items.filter((i) => i.category === k)]));
  const low = items.filter((i) => stockLevel(i) !== 'ok');
  const expiring = items.filter((i) => ['warn', 'crit'].includes(expiryLevel(i, alertDays)));
  const flagged = new Set([...low, ...expiring].map((i) => i.id));
  return {
    items, moves, byCat, alertDays, low, expiring, flagged,
    // contagens: unidades de itens diferentes (frasco, kit, caixa) não podem ser somadas
    in30: count(last30, 'entrada'), out30: count(last30, 'saida'),
    inPrev: count(prev30, 'entrada'), outPrev: count(prev30, 'saida'),
  };
}
function weekly(cid, weeks) {
  const moves = DB.movesOf(cid);
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const to = end.getTime() - w * 7 * DAY, from = to - 7 * DAY;
    const inW = moves.filter((m) => { const t = new Date(m.date).getTime(); return t > from && t <= to; });
    out.push({ from: new Date(from + 1), to: new Date(to), in: inW.filter((m) => m.type === 'entrada').length, out: inW.filter((m) => m.type === 'saida').length });
  }
  return out;
}
function alertsOf(m) {
  return [
    ...m.low.filter((i) => i.qty === 0).map((i) => ({ lvl: 'crit', what: i.name, why: `Estoque zerado · mínimo ${i.min} ${i.unit}`, id: i.id })),
    ...m.expiring.filter((i) => daysUntil(i.expiry) < 0).map((i) => ({ lvl: 'crit', what: i.name, why: `Lote ${i.lot} vencido em ${fmtDate(i.expiry)}`, id: i.id })),
    ...m.expiring.filter((i) => daysUntil(i.expiry) >= 0).sort((a, b) => a.expiry.localeCompare(b.expiry)).map((i) => ({ lvl: 'warn', what: i.name, why: `Lote ${i.lot} vence em ${plural(daysUntil(i.expiry), 'dia', 'dias')}`, id: i.id })),
    ...m.low.filter((i) => i.qty > 0).map((i) => ({ lvl: 'warn', what: i.name, why: `Saldo ${i.qty} ${i.unit} · mínimo ${i.min}`, id: i.id })),
  ];
}
function deltaTag(cur, prev) {
  if (!prev) return '';
  const p = Math.round(((cur - prev) / prev) * 100);
  return `<span class="delta">${p >= 0 ? '+' : '−'}${Math.abs(p)}%</span>`;
}

/* ---------- gráfico de barras agrupadas ---------- */
function niceMax(v) {
  if (v <= 5) return 5;
  const pow = 10 ** Math.floor(Math.log10(v)); const n = v / pow;
  return (n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}
function barPath(x, y, w, h, r = 3) {
  if (h <= 0) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function chartSVG(data) {
  const W = 760, H = 260, pl = 36, pr = 4, pt = 8, pb = 26, iw = W - pl - pr, ih = H - pt - pb;
  const max = niceMax(Math.max(...data.flatMap((d) => [d.in, d.out]), 1));
  const slot = iw / data.length, bw = Math.min(20, (slot - 16) / 2);
  const y = (v) => pt + ih - (v / max) * ih;
  let g = '';
  for (let t = 0; t <= 4; t++) {
    const v = (max / 4) * t;
    g += `<line class="${t === 0 ? 'base' : 'grid-line'}" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}"/><text class="axis" x="${pl - 8}" y="${y(v) + 3.5}" text-anchor="end">${fmt(v)}</text>`;
  }
  data.forEach((d, i) => {
    const cx = pl + slot * i + slot / 2;
    g += `<path d="${barPath(cx - bw - 1, y(d.in), bw, pt + ih - y(d.in))}" fill="var(--s-in)"/>`;
    g += `<path d="${barPath(cx + 1, y(d.out), bw, pt + ih - y(d.out))}" fill="var(--s-out)"/>`;
    if (data.length <= 8 || i % 2 === (data.length - 1) % 2) g += `<text class="axis" x="${cx}" y="${H - 7}" text-anchor="middle">${d.from.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</text>`;
    g += `<rect class="hit" x="${pl + slot * i}" y="${pt}" width="${slot}" height="${ih}" data-week="${i}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas e saídas por semana">${g}</svg>`;
}

/* ==========================================================================
   01 · Visão geral
   ========================================================================== */
/* aviso de backup atrasado: os dados só existem neste navegador */
function backupNotice(c) {
  if (!c.modules.backup || !DB.itemsOf(c.id).length) return '';
  const every = { diario: 1, semanal: 7 }[c.prefs.autoBackup] || 7;
  const ago = c.prefs.lastBackup ? Math.floor((Date.now() - new Date(c.prefs.lastBackup)) / 86400000) : null;
  if (ago !== null && ago < every) return '';
  return `<div class="notice warn">${icon('alert')}<div><b>${ago === null ? 'Nenhum backup feito ainda.' : `Último backup há ${plural(ago, 'dia', 'dias')}.`}</b> Os dados ficam só neste computador; sem backup, limpar o navegador apaga tudo.</div><button class="btn sm" data-action="backup-now">${icon('download')}Baixar backup</button></div>`;
}

function viewOverview(state) {
  const c = Auth.company();
  const m = metrics(c.id);
  const weeks = weekly(c.id, state.chartWeeks);
  const alerts = alertsOf(m);
  const crit = alerts.filter((a) => a.lvl === 'crit').length;
  const catRows = Object.entries(m.byCat).map(([k, arr]) => ({ k, n: arr.length, bad: arr.filter((i) => m.flagged.has(i.id)).length }));
  const total = Math.max(m.items.length, 1);
  const reag = m.byCat.reagente;
  const reagBad = reag.filter((i) => m.flagged.has(i.id)).length;
  const today = new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });
  const SHOW = 6;

  return `
  ${pageHead('01 / Visão geral', 'Visão geral', `Situação do estoque de ${esc(c.name)} em ${today}.`,
    `${permButton('estoque.movimentar', { label: 'Entrada', ico: 'in', action: 'open-move', attrs: 'data-type="entrada"' })}
     ${permButton('estoque.movimentar', { label: 'Saída', ico: 'out', action: 'open-move', attrs: 'data-type="saida"' })}`)}
  ${backupNotice(c)}

  <section class="attention ${alerts.length ? (crit ? 'crit' : 'warn') : 'ok'}" aria-labelledby="att-title">
    <header>
      <div class="att-count"><span class="fig">${alerts.length}</span></div>
      <div>
        <h2 id="att-title">${alerts.length ? 'Precisa de atenção' : 'Tudo em ordem'}</h2>
        <p>${alerts.length ? `${plural(crit, 'item crítico', 'itens críticos')} (zerado ou vencido) · ${plural(alerts.length - crit, 'aviso', 'avisos')} (abaixo do mínimo ou vencendo em até ${m.alertDays} dias)` : 'Nenhum item abaixo do mínimo, zerado ou próximo do vencimento.'}</p>
      </div>
      ${alerts.length > SHOW ? `<button class="btn sm" data-action="goto-alerts">Ver os ${alerts.length} →</button>` : ''}
    </header>
    ${alerts.length ? `<ul class="alerts att-grid">${alerts.slice(0, SHOW).map((a) => `<li><span class="mark ${a.lvl}"></span><div><div class="what">${esc(a.what)}</div><div class="why">${esc(a.why)}</div></div><button class="icon-btn" data-action="open-item" data-id="${a.id}" aria-label="Ver ${esc(a.what)}">${icon('chevron')}</button></li>`).join('')}</ul>` : ''}
  </section>

  <section class="readout" aria-label="Indicadores" style="margin-top:20px">
    <div class="cell"><div class="label">Itens em estoque</div><div class="fig">${fmt(m.items.length)}</div><div class="foot">${m.byCat.reagente.length} reagentes · ${m.byCat.teste.length} testes · ${m.byCat.insumo.length} insumos</div></div>
    <div class="cell"><div class="label">Reagentes</div><div class="fig">${fmt(reag.length)}<small>itens</small></div><div class="foot">${reag.length - reagBad} em ordem · ${reagBad} com alerta</div></div>
    <div class="cell"><div class="label">Entradas · 30 dias</div><div class="fig">${fmt(m.in30)}<small>registros</small></div><div class="foot">${deltaTag(m.in30, m.inPrev)} vs. 30 dias anteriores</div></div>
    <div class="cell"><div class="label">Saídas · 30 dias</div><div class="fig">${fmt(m.out30)}<small>registros</small></div><div class="foot">${deltaTag(m.out30, m.outPrev)} vs. 30 dias anteriores</div></div>
  </section>

  <div class="grid cols-main" style="margin-top:20px">
    ${panel('Entradas e saídas por semana', `
      <div class="legend" style="margin-bottom:14px"><span><i class="sw" style="background:var(--s-in)"></i>Entradas</span><span><i class="sw" style="background:var(--s-out)"></i>Saídas</span><span class="muted" style="margin-left:auto">registros por semana</span></div>
      ${state.chartTable ? `<div class="table-wrap"><table class="t"><thead><tr><th>Semana</th><th class="r">Entradas</th><th class="r">Saídas</th></tr></thead><tbody>
        ${weeks.map((w) => `<tr><td class="mono">${w.from.toLocaleDateString('pt-BR')} – ${w.to.toLocaleDateString('pt-BR')}</td><td class="r">${w.in}</td><td class="r">${w.out}</td></tr>`).join('')}
        </tbody></table></div>` : `<div class="chart">${chartSVG(weeks)}</div>`}`,
      { label: 'Fig. 1', right: `<div class="seg" role="group" aria-label="Período">${[4, 8, 12].map((w) => `<button class="${state.chartWeeks === w ? 'on' : ''}" data-action="chart-weeks" data-weeks="${w}" aria-pressed="${state.chartWeeks === w}">${w} sem.</button>`).join('')}</div><button class="btn ghost sm" data-action="chart-table">${state.chartTable ? 'Gráfico' : 'Tabela'}</button>` })}

    ${panel('Resumo por categoria', `
      ${catRows.some((t) => t.n) ? `<div class="strip" aria-hidden="true">${catRows.map((t) => `<span style="flex:${t.n || 0.001};background:${CATEGORIES[t.k].color}"></span>`).join('')}</div>` : ''}
      <table class="t compact"><thead><tr><th>Categoria</th><th class="r">Itens</th><th class="r">Com alerta</th></tr></thead><tbody>${catRows.map((t) => `<tr><td>${catTag(t.k)}</td><td class="r"><b>${t.n}</b> <span class="muted">· ${Math.round((t.n / total) * 100)}%</span></td><td class="r">${t.bad ? `<span class="tag warn">${t.bad}</span>` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table>
      <p class="muted" style="font-size:12.5px;margin:14px 0 0">Saldos são contados por item porque cada um usa uma unidade própria (frasco, kit, caixa). Veja as quantidades em Estoque.</p>`,
      { label: 'Tab. 1' })}
  </div>

  <div style="margin-top:20px">${panel('Últimas movimentações', movesTable(m.moves.slice(0, 7)), { label: 'Tab. 2', right: '<button class="btn ghost sm" data-action="goto-moves">Histórico completo →</button>', flush: true })}</div>`;
}

const MOVE_KIND = {
  entrada: { label: 'Entrada', ico: 'in' },
  saida: { label: 'Saída', ico: 'out' },
  ajuste: { label: 'Ajuste', ico: 'sliders' },
  estorno: { label: 'Estorno', ico: 'refresh' },
};
function movesTable(moves) {
  if (!moves.length) return `<div class="empty">${icon('pulse')}<b>Sem movimentações</b>Nenhum registro para os filtros atuais.</div>`;
  const canFix = Auth.can('estoque.movimentar');
  return `<div class="table-wrap"><table class="t"><thead><tr><th>Data</th><th>Item</th><th>Tipo</th><th class="r">Qtd.</th><th>Responsável</th><th>Observação</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>
  ${moves.map((m) => {
    const it = DB.item(m.itemId), u = DB.user(m.userId);
    const d = DB.delta(m), plus = d > 0;
    const k = MOVE_KIND[m.type];
    const ref = m.reverses ? DB.data.movements.find((x) => x.id === m.reverses) : null;
    const note = [ref ? `Estorno de ${MOVE_KIND[ref.type].label.toLowerCase()} de ${fmtDateTime(ref.date)}` : '', m.note].filter(Boolean).join(' · ');
    return `<tr class="${m.reversedBy ? 'reversed' : ''}"><td class="mono muted nowrap">${fmtDateTime(m.date)}</td>
      <td><div class="strong">${esc(it?.name || 'Item removido')}</div><div class="sub">${esc(it?.code || '')}${m.lot ? ` · lote ${esc(m.lot)}` : ''}</div></td>
      <td><span class="dir ${plus ? 'in' : 'out'}">${icon(k.ico)}${k.label}</span>${m.reversedBy ? ' <span class="tag neutral">estornado</span>' : ''}</td>
      <td class="r mono ${plus ? 'qty-in' : 'qty-out'}">${plus ? '+' : '−'}${m.qty}</td>
      <td>${esc(u?.name || '—')}</td><td class="muted">${esc(note) || '—'}</td>
      <td class="actions">${canFix && !m.reversedBy && m.type !== 'estorno' ? `<button class="btn ghost sm" data-action="reverse-move" data-id="${m.id}">Estornar</button>` : ''}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}

/* ==========================================================================
   02 · Estoque
   ========================================================================== */
function viewStock(state) {
  const c = Auth.company();
  const m = metrics(c.id);
  const f = state.stock;
  const q = f.q.trim().toLowerCase();
  let items = m.items.filter((i) => f.cat === 'todos' || i.category === f.cat);
  if (f.alerts) items = items.filter((i) => stockLevel(i) !== 'ok' || ['warn', 'crit'].includes(expiryLevel(i, m.alertDays)));
  if (q) items = items.filter((i) => [i.name, i.code, i.lot, i.maker, i.location].join(' ').toLowerCase().includes(q));
  items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const counts = { todos: m.items.length, ...Object.fromEntries(Object.entries(m.byCat).map(([k, v]) => [k, v.length])) };
  let moves = m.moves;
  if (f.moveType !== 'todos') moves = moves.filter((x) => x.type === f.moveType);
  if (q) moves = moves.filter((x) => (DB.item(x.itemId)?.name || '').toLowerCase().includes(q));

  const toolbar = `<div class="toolbar">
    ${f.tab === 'itens'
      ? `<div class="seg" role="group" aria-label="Categoria">${[['todos', 'Todos'], ['reagente', 'Reagentes'], ['teste', 'Testes rápidos'], ['insumo', 'Insumos']].map(([k, l]) => `<button class="${f.cat === k ? 'on' : ''}" data-action="stock-cat" data-cat="${k}">${l}<span class="n">${counts[k]}</span></button>`).join('')}</div>
         <label class="check-inline"><span class="switch"><input type="checkbox" data-change="stock-alerts" ${f.alerts ? 'checked' : ''}/><span></span></span>Só alertas</label>`
      : `<div class="seg" role="group" aria-label="Tipo">${[['todos', 'Todas'], ['entrada', 'Entradas'], ['saida', 'Saídas']].map(([k, l]) => `<button class="${f.moveType === k ? 'on' : ''}" data-action="move-type" data-type="${k}">${l}</button>`).join('')}</div>`}
    <div class="search" style="margin-left:auto">${icon('search')}<input type="search" placeholder="Nome, código, lote ou fabricante" value="${esc(f.q)}" data-input="stock-q" aria-label="Buscar"/></div>
    ${Auth.can('estoque.exportar') ? `<button class="btn sm" data-action="export-csv">${icon('download')}CSV</button>` : ''}
  </div>`;

  const table = items.length ? `<div class="table-wrap"><table class="t">
    <thead><tr><th>Item</th><th>Categoria</th><th class="r">Saldo</th><th>Nível</th><th>Validade</th><th>Armazenamento</th><th><span class="sr-only">Ações</span></th></tr></thead>
    <tbody>${items.map((i) => `<tr>
      <td><div class="strong">${esc(i.name)}</div><div class="sub">${esc(i.code)} · lote ${esc(i.lot)} · ${esc(i.maker)}</div></td>
      <td>${catTag(i.category)}</td>
      <td class="r"><span style="font-size:16px;font-weight:600">${fmt(i.qty)}</span><div class="sub">${esc(i.unit)}</div></td>
      <td>${meter(i)}</td>
      <td class="nowrap">${expiryCell(i, m.alertDays)}</td>
      <td>${esc(i.location)}<div class="sub">${esc(i.temp)}</div></td>
      <td class="actions">${Auth.can('estoque.movimentar') ? `<button class="icon-btn" data-action="open-move" data-type="entrada" data-id="${i.id}" data-tip="Registrar entrada" aria-label="Entrada">${icon('in')}</button><button class="icon-btn" data-action="open-move" data-type="saida" data-id="${i.id}" data-tip="Registrar saída" aria-label="Saída">${icon('out')}</button>` : ''}<button class="icon-btn" data-action="open-item" data-id="${i.id}" data-tip="Ficha do item" aria-label="Detalhes">${icon('chevron')}</button></td>
    </tr>`).join('')}</tbody></table></div>` : `<div class="empty">${icon('search')}<b>Nada encontrado</b>Nenhum item corresponde aos filtros.</div>`;

  return `
  ${pageHead('02 / Estoque', 'Estoque', 'Reagentes, testes rápidos e insumos. Registre movimentações e mantenha lotes e validades em dia.',
    `${permButton('estoque.movimentar', { label: 'Registrar entrada', ico: 'in', action: 'open-move', attrs: 'data-type="entrada"' })}
     ${permButton('estoque.movimentar', { label: 'Registrar saída', ico: 'out', action: 'open-move', attrs: 'data-type="saida"' })}
     ${permButton('estoque.cadastrar', { label: 'Cadastrar item', ico: 'plus', action: 'open-item-form', cls: 'primary' })}`)}
  ${tabsBar([['itens', 'Itens', m.items.length], ['movs', 'Movimentações', m.moves.length]], f.tab, 'stock-tab')}
  <section class="panel">${toolbar}${f.tab === 'itens' ? table : movesTable(moves.slice(0, 200))}</section>`;
}

/* ==========================================================================
   03 · Eu (empresa, plano, equipe, meu acesso)
   ========================================================================== */
function viewMe(state) {
  const c = Auth.company();
  const u = Auth.user();
  const tab = Auth.restricted() ? 'plano' : state.meTab;
  const tabs = Auth.restricted() ? [['plano', 'Plano e pagamento']] : [['empresa', 'Empresa'], ['plano', 'Plano e pagamento'], ['equipe', 'Equipe'], ['perfil', 'Meu acesso']];
  const body = { empresa: meCompany, plano: mePlan, equipe: meTeam, perfil: meProfile }[tab](c, u);
  return `${pageHead('03 / Eu', esc(c.name), 'Informações da empresa, assinatura, equipe e privacidade.')}${tabsBar(tabs, tab, 'me-tab')}${body}`;
}

function meCompany(c) {
  return `<div class="grid cols-main">
    ${panel('Dados cadastrais', `<dl class="dl">
      <dt>Nome fantasia</dt><dd>${esc(c.name)}</dd><dt>Razão social</dt><dd>${esc(c.legal)}</dd>
      <dt>CNPJ</dt><dd class="mono">${esc(c.cnpj)}</dd><dt>Endereço</dt><dd>${esc(c.address)}<div class="muted">${esc(c.city)}</div></dd>
      <dt>Telefone</dt><dd class="mono">${esc(c.phone)}</dd><dt>E-mail</dt><dd>${esc(c.email)}</dd></dl>`,
      { right: permButton('empresa.editar', { label: 'Editar', ico: 'edit', action: 'open-company-form', cls: 'sm' }) })}
    ${panel('Regulatório e conta', `<dl class="dl" style="grid-template-columns:130px 1fr">
      <dt>Resp. técnico</dt><dd>${esc(c.rt)}</dd><dt>Licença sanitária</dt><dd class="mono">${esc(c.license)}</dd>
      <dt>Cliente desde</dt><dd>${fmtDate(c.since)}</dd><dt>Situação</dt><dd>${statusTag(c)}</dd></dl>`)}
  </div>`;
}

function mePlan(c, u) {
  const read = Auth.check('financeiro.ver');
  if (!read.ok) return lockedPanel(read.reason);
  const plan = PLANS[c.plan];
  const payments = DB.data.platform.paymentsEnabled;
  const staff = Auth.isPlatform();
  const open = DB.openInvoices(c.id);
  const invoices = DB.invoicesOf(c.id);
  const canPay = Auth.can('financeiro.pagar');
  const nextDue = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 5).toISOString();

  const banner = Auth.restricted()
    ? `<div class="notice warn">${icon('lock')}<div class="grow"><b>Acesso em espera.</b> ${c.status === 'pendente' ? 'Sua conta foi criada e' : 'O acesso da sua empresa está bloqueado e'} será liberado automaticamente assim que o pagamento for confirmado.</div></div>`
    : !payments ? `<div class="notice info">${icon('info')}<div class="grow"><b>Cobrança online ainda não ativada.</b> Por enquanto, faturas e pagamentos são tratados diretamente com a equipe BioFlux pelo e-mail ${esc(COMPANY_LEGAL.supportEmail)}.</div></div>`
    : open.length && !staff ? `<div class="notice warn">${icon('alert')}<div class="grow"><b>${plural(open.length, 'fatura em aberto', 'faturas em aberto')}</b> — ${brl(open.reduce((a, f) => a + f.amount, 0))}. Regularize para evitar o bloqueio do acesso.</div></div>` : '';

  const planCard = `<div class="plan">
    <div><div class="label">Plano atual</div><div class="name">${plan.name}</div></div>
    <div class="price">${brl(plan.price)}<small>por mês${payments ? ` · próxima cobrança ${fmtDate(nextDue)}` : ''}</small></div>
    <div class="usage">${usageRow('Itens cadastrados', DB.itemsOf(c.id).length, plan.items)}${usageRow('Usuários', DB.usersOf(c.id).length, plan.users)}</div>
  </div>`;

  const invoiceTable = `<table class="t"><thead><tr><th>Número</th><th>Emissão</th><th class="r">Valor</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>
    ${invoices.map((f) => `<tr><td class="mono">${f.number}</td><td>${fmtDate(f.date)}</td><td class="r mono">${brl(f.amount)}</td>
      <td>${f.status === 'paga' ? '<span class="tag ok">Paga</span>' : '<span class="tag crit">Em aberto</span>'}</td>
      <td class="actions">${f.status === 'paga' ? `<button class="btn ghost sm" data-action="invoice-pdf">${icon('file')}PDF</button>` : canPay ? `<button class="btn accent sm" data-action="pay-invoice" data-id="${f.id}">Pagar</button>` : ''}</td></tr>`).join('')}
  </tbody></table>`;

  const payMethod = staff
    ? `<div class="lockbox">${icon('lock')}<div><b>Visível apenas para o cliente.</b><br/>A equipe BioFlux não acessa nem altera dados de cartão. Para liberar ou bloquear o acesso, use o painel Plataforma.</div></div>`
    : !payments ? `<div class="lockbox">${icon('card')}<div>A forma de pagamento poderá ser cadastrada quando a cobrança online for ativada.</div></div>`
    : `<div class="setting"><div class="txt"><b class="mono">${c.card ? `${esc(c.card.brand)} •••• ${esc(c.card.last4)}` : 'Nenhum cartão'}</b><span>${c.card ? `validade ${esc(c.card.exp)}` : 'Cadastre um cartão para pagamento automático'}</span></div>${permButton('financeiro.pagar', { label: c.card ? 'Alterar' : 'Cadastrar', action: 'soon', cls: 'sm', attrs: 'data-msg="Cadastro de cartão"' })}</div>
       <div class="setting"><div class="txt"><b>Boleto ou Pix</b><span>Cobrança enviada para ${esc(c.email)}</span></div>${permButton('financeiro.pagar', { label: 'Usar', action: 'soon', cls: 'sm', attrs: 'data-msg="Boleto/Pix"' })}</div>`;

  return `${banner}<div class="grid cols-main">
    <div class="stack-y">${planCard}${payments ? panel('Faturas', invoiceTable, { flush: true }) : ''}</div>
    <div class="stack-y">${panel('Forma de pagamento', payMethod)}
      ${Auth.restricted() ? '' : panel('Outros planos', Object.entries(PLANS).filter(([k]) => k !== c.plan).map(([k, p]) => `<div class="setting"><div class="txt"><b>${p.name} · <span class="mono">${brl(p.price)}</span></b><span>até ${fmt(p.items)} itens · ${p.users} usuários</span></div>${staff ? '' : `<button class="btn sm" data-action="request-plan" data-plan="${k}">Solicitar</button>`}</div>`).join(''))}
    </div></div>`;
}
function usageRow(label, used, cap) {
  return `<div class="usage-row"><span>${label}</span><div class="bar"><span style="width:${Math.min(100, (used / cap) * 100)}%"></span></div><span class="mono">${fmt(used)} / ${fmt(cap)}</span></div>`;
}

function roleSelect(m, roles = ['gestor', 'tecnico', 'leitor']) {
  return `<select class="input" style="height:30px;width:auto;font-size:13px" data-change="user-role" data-id="${m.id}" aria-label="Papel de ${esc(m.name)}">${roles.map((r) => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${ROLES[r].label}</option>`).join('')}</select>`;
}
function activeSwitch(m, on = 'Ativo', off = 'Inativo') {
  return `<label class="check-inline"><span class="switch"><input type="checkbox" data-change="user-active" data-id="${m.id}" ${m.active ? 'checked' : ''}/><span></span></span>${m.active ? on : off}</label>`;
}

function meTeam(c, u) {
  const team = DB.usersOf(c.id);
  const canManage = Auth.can('equipe.gerir');
  return panel('Pessoas com acesso', `<div class="table-wrap"><table class="t">
    <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Status</th></tr></thead>
    <tbody>${team.map((m) => `<tr><td class="strong">${esc(m.name)} ${m.id === u.id ? '<span class="tag plain neutral">você</span>' : ''}</td><td class="muted">${esc(m.email)}</td>
      <td>${canManage && m.id !== u.id ? roleSelect(m) : roleTag(m.role)}</td><td>${canManage && m.id !== u.id ? activeSwitch(m) : (m.active ? 'Ativo' : 'Inativo')}</td></tr>`).join('')}</tbody></table></div>`,
    { right: `<span class="muted">${team.length} de ${PLANS[c.plan].users} no plano</span>${permButton('equipe.gerir', { label: 'Convidar', ico: 'plus', action: 'open-invite', cls: 'sm primary' })}`, flush: true });
}

function meProfile(c, u) {
  const visible = Object.entries(PERMISSIONS).filter(([k]) => !k.startsWith('plataforma.') || Auth.isPlatform());
  const myRequests = DB.data.privacyRequests.filter((r) => r.userId === u.id);
  return `<div class="grid cols-main">
    ${panel('O que você pode fazer', visible.map(([k, p]) => {
      const r = Auth.check(k);
      return `<div class="setting"><span class="${r.ok ? 'yes' : 'no'}"></span><div class="txt"><b style="${r.ok ? '' : 'color:var(--ink-3);font-weight:500'}">${p.label}</b>${r.ok ? '' : `<span>${esc(r.reason)}</span>`}</div></div>`;
    }).join(''), { right: roleTag(u.role) })}
    <div class="stack-y">
      ${panel('Perfil', `<dl class="dl" style="grid-template-columns:80px 1fr"><dt>Nome</dt><dd class="strong">${esc(u.name)}</dd><dt>E-mail</dt><dd>${esc(u.email)}</dd><dt>Papel</dt><dd>${ROLES[u.role].desc}</dd></dl>`)}
      ${panel('Privacidade e dados (LGPD)', `
        <p class="muted" style="margin:0 0 14px;font-size:13px">Direitos do titular previstos no art. 18 da LGPD. Leia a <a href="#/privacidade">Política de Privacidade</a>.</p>
        <div class="setting"><div class="txt"><b>Baixar meus dados</b><span>Cadastro, papéis e registros de consentimento</span></div><button class="btn sm" data-action="lgpd-export">${icon('download')}JSON</button></div>
        <div class="setting"><div class="txt"><b>Solicitar exclusão da conta</b><span>Analisado pelo encarregado em até 15 dias</span></div><button class="btn sm danger" data-action="lgpd-delete" ${myRequests.some((r) => r.type === 'exclusao' && r.status === 'aberta') ? 'disabled' : ''}>${myRequests.some((r) => r.type === 'exclusao' && r.status === 'aberta') ? 'Solicitado' : 'Solicitar'}</button></div>
        ${c.signup ? `<div class="setting"><div class="txt"><b>Consentimentos registrados</b><span>Termos v${esc(c.signup.terms)} e Privacidade v${esc(c.signup.privacy)} em ${fmtDate(c.signup.at)} · e-mails de novidades: ${c.signup.marketing ? 'sim' : 'não'}</span></div></div>` : ''}`)}
    </div></div>`;
}

/* ==========================================================================
   04 · Configuração
   ========================================================================== */
function viewSettings(state) {
  const c = Auth.company();
  const tab = state.cfgTab;
  let body = '';
  if (tab === 'backup') {
    const chk = Auth.check('backup.gerir');
    const ago = c.prefs.lastBackup ? -daysUntil(c.prefs.lastBackup) : null;
    body = !chk.ok ? lockedPanel(chk.reason) : `<div class="grid cols-main">
      ${panel('Cópia de segurança', `
        <div class="readback" style="grid-template-columns:auto 1fr;margin-bottom:18px"><span class="label">Último backup</span><div><b>${c.prefs.lastBackup ? `${fmtDate(c.prefs.lastBackup)} · ${ago === 0 ? 'hoje' : `há ${ago} dias`}` : 'nunca'}</b><div class="muted" style="font-size:12.5px">${DB.itemsOf(c.id).length} itens · ${DB.movesOf(c.id).length} movimentações · JSON</div></div></div>
        <div class="setting"><div class="txt"><b>Gerar backup agora</b><span>Itens, lotes, movimentações e equipe desta empresa.</span></div><button class="btn primary" data-action="backup-now">${icon('download')}Baixar</button></div>
        <div class="setting"><div class="txt"><b>Restaurar de um arquivo</b><span>Substitui itens e movimentações pelos do arquivo.</span></div><label class="btn">${icon('upload')}Escolher arquivo<input type="file" accept="application/json,.json" data-change="backup-restore" hidden/></label></div>
        <div class="setting"><div class="txt"><b>Backup automático</b><span>Salva o arquivo na pasta Downloads do computador no primeiro login ou registro do dia (ou da semana).</span></div>
          <select class="input" style="width:170px" data-change="auto-backup" aria-label="Frequência do backup automático">${[['desligado', 'Desligado'], ['diario', 'Diário'], ['semanal', 'Semanal']].map(([k, l]) => `<option value="${k}" ${c.prefs.autoBackup === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`)}
      ${panel('Boas práticas', `<p style="margin-top:0;color:var(--ink-2)">Enquanto os dados ficam neste computador, o backup é a única proteção contra perda. Recomendamos:</p>
        <ol style="padding-left:18px;margin:0;display:grid;gap:6px;color:var(--ink-2)"><li>backup automático diário ligado;</li><li>copiar o arquivo da semana para um pendrive ou e-mail;</li><li>testar a restauração uma vez por mês.</li></ol>`)}
    </div>`;
  } else if (tab === 'preferencias') {
    const canEdit = Auth.can('empresa.editar');
    body = `<div style="max-width:760px">${panel('Alertas e regras', `
      <div class="setting"><div class="txt"><b>Alerta de validade</b><span>Itens que vencem dentro deste prazo aparecem no resumo.</span></div>
        <select class="input" style="width:130px" data-change="pref-expiry" aria-label="Antecedência do alerta de validade" ${canEdit ? '' : 'disabled'}>${[15, 30, 45, 60, 90].map((d) => `<option value="${d}" ${c.prefs.expiryAlertDays === d ? 'selected' : ''}>${d} dias</option>`).join('')}</select></div>
      <div class="setting"><div class="txt"><b>Bloquear saída de lote vencido</b><span>Impede registrar saída de itens com validade expirada.</span></div><span class="switch"><input type="checkbox" data-change="pref-flag" data-key="blockExpired" ${c.prefs.blockExpired ? 'checked' : ''} ${canEdit ? '' : 'disabled'}/><span></span></span></div>
      <div class="setting"><div class="txt"><b>Exigir observação na saída</b><span>Setor, equipamento ou motivo do consumo.</span></div><span class="switch"><input type="checkbox" data-change="pref-flag" data-key="requireNote" ${c.prefs.requireNote ? 'checked' : ''} ${canEdit ? '' : 'disabled'}/><span></span></span></div>
      ${canEdit ? '' : '<p class="muted" style="margin:14px 0 0;font-size:12.5px">Somente o gestor altera preferências.</p>'}`)}</div>`;
  } else if (tab === 'permissoes') {
    body = `${permMatrix()}<p class="muted" style="font-size:12.5px;margin-top:12px">Para usuários de empresas, a ação também depende dos módulos que a equipe BioFlux liberou para a empresa.</p>`;
  } else {
    body = `<div style="max-width:760px">${panel('Sistema', `
      <div class="setting"><div class="txt"><b>Versão</b><span>BioFlux 0.2 · protótipo, dados salvos neste navegador</span></div></div>
      <div class="setting"><div class="txt"><b>Atalhos de teclado</b><span><span class="mono">1–4</span> seções · <span class="mono">E</span> entrada · <span class="mono">S</span> saída · <span class="mono">Esc</span> fecha</span></div></div>
      <div class="setting"><div class="txt"><b>Documentos</b><span><a href="#/termos">Termos de Serviço</a> · <a href="#/privacidade">Política de Privacidade</a> · versão ${TERMS_VERSION}</span></div></div>
      <div class="setting"><div class="txt"><b>Apagar todos os dados</b><span>Remove empresas, itens e movimentações. Sua conta de proprietário é mantida.</span></div>${Auth.isOwner() ? '<button class="btn danger" data-action="reset-demo">Apagar</button>' : '<span class="tag owner">só proprietário</span>'}</div>`)}</div>`;
  }
  return `${pageHead('04 / Configuração', 'Configuração', 'Backup, preferências de alerta e níveis de acesso.')}
    ${tabsBar([['backup', 'Backup'], ['preferencias', 'Preferências'], ['permissoes', 'Níveis de acesso'], ['sistema', 'Sistema']], tab, 'cfg-tab')}${body}`;
}

function permMatrix() {
  const roles = Object.keys(ROLES);
  return panel('Matriz de permissões', `<div class="table-wrap"><table class="t matrix">
    <thead><tr><th>Permissão</th>${roles.map((r) => `<th class="${ROLES[r].scope === 'plataforma' ? 'platform' : ''}">${ROLES[r].label}</th>`).join('')}<th>Módulo</th></tr></thead>
    <tbody>${Object.entries(PERMISSIONS).map(([k, p]) => `<tr><td>${p.label}${p.clientOnly ? ' <span class="tag plain neutral">só cliente</span>' : ''}</td>${roles.map((r) => `<td><span class="${ROLE_PERMS[r].includes(k) ? 'yes' : 'no'}"></span></td>`).join('')}<td class="muted" style="font-size:12.5px">${p.module ? MODULES[p.module].label : '—'}</td></tr>`).join('')}</tbody>
  </table></div>`, { label: 'Ref.', flush: true, right: '<span class="muted" style="font-size:12.5px">Colunas em lilás: equipe da plataforma</span>' });
}

/* ==========================================================================
   Plataforma (proprietário e administradores gerais)
   ========================================================================== */
function viewPlatform(state) {
  const d = DB.data;
  const clients = d.companies;
  const by = (s) => clients.filter((c) => c.status === s);
  const payments = d.platform.paymentsEnabled;
  const owner = Auth.isOwner();
  const tab = state.adminTab;
  const staff = DB.platformStaff();
  const clientUsers = d.users.filter((u) => u.companyId);
  const tabs = [['empresas', 'Empresas', clients.length], ['usuarios', 'Usuários', clientUsers.length], ['equipe', 'Equipe BioFlux', staff.length], ['cobranca', 'Cobrança'], ['matriz', 'Níveis de acesso'], ['auditoria', 'Auditoria', d.audit.length]];
  if (d.privacyRequests.length) tabs.splice(5, 0, ['lgpd', 'Solicitações LGPD', d.privacyRequests.filter((r) => r.status === 'aberta').length]);

  let body = '';
  if (tab === 'empresas') {
    const order = { pendente: 0, suspensa: 1, ativa: 2 };
    body = panel('Empresas clientes', `<div class="table-wrap"><table class="t">
      <thead><tr><th>Empresa</th><th>Plano</th><th>Situação</th><th class="r">Usuários</th><th class="r">Itens</th><th class="r">Módulos</th><th class="r">Em aberto</th><th><span class="sr-only">Ações</span></th></tr></thead>
      <tbody>${[...clients].sort((a, b) => order[a.status] - order[b.status]).map((c) => {
        const open = DB.openInvoices(c.id);
        return `<tr><td><div class="strong">${esc(c.name)}</div><div class="sub">${esc(c.cnpj)} · ${esc(c.city)}</div></td>
          <td>${PLANS[c.plan].name}</td><td>${statusTag(c)}</td><td class="r mono">${DB.usersOf(c.id).length}</td><td class="r mono">${DB.itemsOf(c.id).length}</td>
          <td class="r mono">${Object.values(c.modules).filter(Boolean).length}/${Object.keys(MODULES).length}</td>
          <td class="r mono">${open.length ? brl(open.reduce((a, f) => a + f.amount, 0)) : '—'}</td>
          <td class="actions">${c.status !== 'ativa' ? `<button class="btn accent sm" data-action="release-company" data-id="${c.id}">Confirmar pagamento e liberar</button>` : `<button class="btn ghost sm" data-action="enter-company" data-id="${c.id}">${icon('eye')}Abrir</button>`}<button class="btn sm" data-action="open-company-admin" data-id="${c.id}">Gerenciar</button></td></tr>`;
      }).join('')}</tbody></table></div>`, { flush: true, right: '<button class="btn primary sm" data-action="open-new-company">' + icon('plus') + 'Nova empresa</button>' });
  } else if (tab === 'usuarios') {
    body = panel('Usuários das empresas', `<div class="table-wrap"><table class="t">
      <thead><tr><th>Nome</th><th>Empresa</th><th>Papel</th><th>Acesso</th></tr></thead>
      <tbody>${clientUsers.map((u) => `<tr><td><div class="strong">${esc(u.name)}</div><div class="sub">${esc(u.email)}</div></td><td>${esc(DB.company(u.companyId).name)}</td><td>${roleSelect(u)}</td><td>${activeSwitch(u, 'Liberado', 'Bloqueado')}</td></tr>`).join('')}</tbody></table></div>`, { flush: true });
  } else if (tab === 'equipe') {
    body = `${owner ? '' : `<div class="notice owner">${icon('shield')}<div>Somente o proprietário adiciona ou remove administradores gerais.</div></div>`}
      ${panel('Equipe BioFlux', `<div class="table-wrap"><table class="t">
      <thead><tr><th>Nome</th><th>E-mail</th><th>Nível</th><th>Acesso</th></tr></thead>
      <tbody>${staff.map((u) => `<tr><td class="strong">${esc(u.name)} ${u.id === Auth.user().id ? '<span class="tag plain neutral">você</span>' : ''}</td><td class="muted">${esc(u.email)}</td><td>${roleTag(u.role)}</td>
        <td>${owner && u.role !== 'proprietario' ? activeSwitch(u, 'Ativo', 'Desativado') : (u.active ? 'Ativo' : 'Desativado')}</td></tr>`).join('')}</tbody></table></div>`,
      { flush: true, right: permButton('plataforma.equipe', { label: 'Adicionar administrador', ico: 'plus', action: 'open-new-admin', cls: 'sm primary' }) })}`;
  } else if (tab === 'cobranca') {
    const can = Auth.check('plataforma.pagamentos');
    const pending = by('pendente').length + by('suspensa').length;
    body = `<div class="master-switch">
        <div><div class="label" style="color:var(--owner)">Chave do proprietário</div><h2>Cobrança online</h2>
          <p>Quando ligada, os clientes veem faturas, cadastram o cartão e pagam pelo sistema. Empresas aguardando pagamento passam a entrar só na área de pagamento e são liberadas automaticamente ao pagar.</p>
          <div class="state">${payments ? `LIGADA desde ${fmtDateTime(d.platform.paymentsChangedAt)}` : 'DESLIGADA — liberação manual pela equipe'}</div></div>
        ${can.ok ? `<label class="switch lg"><input type="checkbox" data-change="payments-master" ${payments ? 'checked' : ''} aria-label="Cobrança online"/><span></span></label>` : `<span class="tag owner" data-tip="${esc(can.reason)}">${icon('lock')}só proprietário</span>`}
      </div>
      <div class="grid cols-2" style="margin-top:20px">
        ${panel('Como funciona hoje', payments
          ? '<ol style="margin:0;padding-left:18px;display:grid;gap:8px;color:var(--ink-2)"><li>Cliente paga a fatura no sistema.</li><li>O acesso é liberado automaticamente.</li><li>A equipe pode liberar manualmente pagamentos recebidos fora do sistema.</li></ol>'
          : `<ol style="margin:0;padding-left:18px;display:grid;gap:8px;color:var(--ink-2)"><li>Cliente paga por fora (Pix, boleto ou transferência).</li><li>A equipe confere o recebimento.</li><li>Na aba Empresas, clica em <b>Confirmar pagamento e liberar</b>.</li></ol><p class="muted" style="margin:12px 0 0">${pending} empresa(s) aguardando liberação agora.</p>`)}
        ${panel('Gateway de pagamento', `<div class="setting"><div class="txt"><b>Intermediador</b><span>Necessário para cobrar cartão, boleto e Pix automaticamente.</span></div><span class="tag warn">não configurado</span></div>
          <div class="setting"><div class="txt"><b>Dados de cartão</b><span>Ficam somente no intermediador. Nem o proprietário nem a equipe BioFlux têm acesso.</span></div><span class="tag ok">protegido</span></div>`)}
      </div>`;
  } else if (tab === 'lgpd') {
    body = panel('Solicitações de titulares', `<div class="table-wrap"><table class="t"><thead><tr><th>Data</th><th>Titular</th><th>Empresa</th><th>Pedido</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>
      ${d.privacyRequests.map((r) => { const u = DB.user(r.userId); return `<tr><td class="mono muted">${fmtDateTime(r.date)}</td><td>${esc(u?.name || '—')}<div class="sub">${esc(u?.email || '')}</div></td><td>${esc(DB.company(u?.companyId)?.name || 'BioFlux')}</td><td>${r.type === 'exclusao' ? 'Exclusão da conta' : esc(r.type)}</td><td>${r.status === 'aberta' ? '<span class="tag warn">Aberta</span>' : '<span class="tag ok">Concluída</span>'}</td><td class="actions">${r.status === 'aberta' ? `<button class="btn sm" data-action="lgpd-close" data-id="${r.id}">Marcar como atendida</button>` : ''}</td></tr>`; }).join('')}
    </tbody></table></div>`, { flush: true });
  } else if (tab === 'matriz') {
    body = permMatrix();
  } else {
    body = panel('Registro de auditoria', `<div class="table-wrap"><table class="t"><thead><tr><th>Quando</th><th>Quem</th><th>Empresa</th><th>Ação</th><th>Detalhe</th></tr></thead>
      <tbody>${d.audit.slice(0, 150).map((a) => { const u = DB.user(a.userId); return `<tr><td class="mono muted nowrap">${fmtDateTime(a.date)}</td><td>${esc(u?.name || '—')}${u ? `<div class="sub">${ROLES[u.role].label}</div>` : ''}</td><td>${esc(DB.company(a.companyId)?.name || '—')}</td><td class="strong">${esc(a.action)}</td><td class="muted">${esc(a.detail)}</td></tr>`; }).join('')}</tbody></table></div>`, { flush: true });
  }

  const mrr = by('ativa').reduce((a, c) => a + PLANS[c.plan].price, 0);
  return `
  ${pageHead(owner ? 'Plataforma / Proprietário' : 'Plataforma / Administração', 'Plataforma', owner ? 'Visão do proprietário: empresas clientes, equipe BioFlux, cobrança e auditoria.' : 'Libere, bloqueie e acompanhe as empresas clientes.')}
  <section class="readout" aria-label="Indicadores da plataforma">
    <div class="cell"><div class="label">Empresas ativas</div><div class="fig">${by('ativa').length}<small>de ${clients.length}</small></div><div class="foot">${clientUsers.filter((u) => u.active).length} usuários com acesso</div></div>
    <div class="cell"><div class="label">Aguardando pagamento</div><div class="fig">${by('pendente').length}</div><div class="foot">${by('pendente').length ? '<a href="#" data-action="admin-tab" data-tab="empresas">liberar na aba Empresas</a>' : 'nenhuma na fila'}</div></div>
    <div class="cell"><div class="label">Bloqueadas</div><div class="fig">${by('suspensa').length}</div><div class="foot">login bloqueado</div></div>
    <div class="cell"><div class="label">Receita mensal prevista</div><div class="fig money">${brl(mrr)}</div><div class="foot">${payments ? '<span class="tag ok">cobrança online ligada</span>' : '<span class="tag neutral">cobrança online desligada</span>'}</div></div>
  </section>
  <div style="margin-top:28px">${tabsBar(tabs, tab, 'admin-tab')}</div>${body}`;
}

/* ==========================================================================
   Telas públicas: entrar, criar conta, documentos
   ========================================================================== */
function publicArt() {
  return `<aside class="public-art">
    <div class="top">${brandMark()}<span class="wordmark">BioFlux</span></div>
    <div class="hero">
      <h1>Cada lote rastreado, do recebimento à bancada.</h1>
      <p class="lead">Estoque de reagentes, testes rápidos e insumos com alertas de validade, histórico de movimentações e acesso por nível de permissão.</p>
      <ul class="spec">
        <li><span class="tag warn">Vence em 9 dias</span><span class="mono">HMG-24117</span><span>Reagente Hemograma</span></li>
        <li><span class="tag crit">Ruptura</span><span class="mono">LN-90215</span><span>Luva Nitrílica M</span></li>
        <li><span class="tag ok">Lote regular</span><span class="mono">GL-77310</span><span>Glicose GOD-PAP</span></li>
      </ul>
    </div>
    <p class="foot">Validade por lote (FEFO), cinco níveis de acesso e dados tratados conforme a LGPD.</p>
  </aside>`;
}

function viewLogin(error) {
  const foot = '<p class="muted" style="font-size:12px;margin-top:22px"><a href="#/termos">Termos de Serviço</a> · <a href="#/privacidade">Política de Privacidade</a></p>';
  const notice = error ? `<div class="notice warn" style="margin:16px 0 0">${icon('alert')}<div>${esc(error)}</div></div>` : '';
  if (!DB.ownerReady()) {
    // primeiro acesso: a base está vazia e a conta principal ainda não tem e-mail e senha
    return `<div class="public">${publicArt()}
    <main class="public-form"><form class="public-box" data-form="owner-setup" novalidate>
      <h1>Criar conta do proprietário</h1>
      <p>Primeiro acesso ao BioFlux. Esta será a conta principal da plataforma, acima dos administradores gerais.</p>
      <div class="form">
        <div class="field"><label for="ow-name">Nome completo</label><input id="ow-name" class="input" name="name" autocomplete="name" required/></div>
        <div class="field"><label for="ow-email">E-mail</label><input id="ow-email" class="input" name="email" type="email" autocomplete="username" required/></div>
        <div class="field"><label for="ow-pass">Senha</label><input id="ow-pass" class="input" name="password" type="password" autocomplete="new-password" aria-describedby="ow-pass-h"/><span class="hint" id="ow-pass-h">Mínimo de 8 caracteres, com letras e números.</span></div>
        <div class="field"><label for="ow-pass2">Confirmar senha</label><input id="ow-pass2" class="input" name="password2" type="password" autocomplete="new-password"/></div>
        <button class="btn primary lg block" type="submit">Criar conta e entrar</button>
      </div>
      ${notice}${foot}
    </form></main></div>`;
  }
  return `<div class="public">${publicArt()}
    <main class="public-form"><form class="public-box" data-form="login" novalidate>
      <h1>Entrar no BioFlux</h1>
      <p>Use o e-mail cadastrado pela sua empresa.</p>
      <div class="form">
        <div class="field"><label for="login-email">E-mail</label><input id="login-email" class="input" name="email" type="email" autocomplete="username" placeholder="nome@laboratorio.com.br" required/></div>
        <div class="field"><label for="login-pass">Senha</label><input id="login-pass" class="input" name="password" type="password" autocomplete="current-password"/></div>
        <button class="btn primary lg block" type="submit">Entrar</button>
      </div>
      ${notice}
      <p class="alt-line">Laboratório novo? <a href="#/criar-conta"><b>Criar conta</b></a></p>
      ${foot}
    </form></main></div>`;
}

/* ---------- criar conta ---------- */
const SIGNUP_STEPS = [['Empresa', 'Dados do laboratório'], ['Responsável', 'Quem administra a conta'], ['Termos e privacidade', 'Aceite e consentimentos']];
function passwordScore(p) {
  if (!p) return 0;
  let s = 0;
  if (p.length >= 8) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 14) s++;
  return Math.max(1, s);
}

function viewSignup(st) {
  const d = st.data;
  const e = st.errors;
  const err = (k) => e[k] ? `<span class="err">${esc(e[k])}</span>` : '';
  const f = (k, label, attrs = '', hint = '') => `<div class="field ${e[k] ? 'error' : ''}"><label for="su-${k}">${label}</label><input id="su-${k}" class="input" data-su="${k}" value="${esc(d[k] || '')}" ${attrs}/>${hint ? `<span class="hint">${hint}</span>` : ''}${err(k)}</div>`;

  let body = '';
  if (st.step === 4) {
    body = `<div class="signup-card"><div class="done-mark">${icon('check')}</div>
      <h1>Cadastro recebido.</h1>
      <p>A conta de <b>${esc(d.company)}</b> foi criada e está <b>aguardando pagamento</b>. Assim que a equipe BioFlux confirmar o pagamento do plano ${PLANS[d.plan].name}, o acesso de <b>${esc(d.email)}</b> é liberado.</p>
      <div class="summary-box"><span class="label">Registro de consentimento</span><span>Termos de Serviço v${TERMS_VERSION} · Política de Privacidade v${TERMS_VERSION}</span><span class="mono muted">${fmtDateTime(st.doneAt)}</span></div>
      <div class="signup-nav"><span></span><a class="btn primary" href="#/entrar">Ir para o login</a></div></div>`;
  } else if (st.step === 1) {
    body = `<div class="signup-card"><div class="label">Etapa 1 de 3</div><h1>Dados do laboratório</h1><p>Usados para faturamento e para identificar sua empresa na plataforma.</p>
      <div class="form">
        <div class="row">${f('company', 'Nome fantasia', 'autocomplete="organization" autofocus')}${f('legal', 'Razão social')}</div>
        <div class="row">${f('cnpj', 'CNPJ', 'inputmode="numeric" placeholder="00.000.000/0000-00"')}${f('phone', 'Telefone', 'inputmode="tel" placeholder="(00) 0000-0000"')}</div>
        <div class="row r-21">${f('address', 'Endereço')}${f('city', 'Cidade — UF', 'placeholder="Campinas — SP"')}</div>
        <div class="field"><span class="flabel">Plano</span><div class="choice">${Object.entries(PLANS).map(([k, p]) => `<label><input type="radio" name="su-plan" data-su="plan" value="${k}" ${d.plan === k ? 'checked' : ''}/>${p.name}<span>até ${fmt(p.items)} itens · ${p.users} usuários</span><b>${brl(p.price)}/mês</b></label>`).join('')}</div></div>
      </div></div>`;
  } else if (st.step === 2) {
    const score = passwordScore(d.password);
    body = `<div class="signup-card"><div class="label">Etapa 2 de 3</div><h1>Responsável pela conta</h1><p>Esta pessoa será o <b>Gestor</b>: convida a equipe, define níveis de acesso e cuida do plano.</p>
      <div class="form">
        <div class="row">${f('name', 'Nome completo', 'autocomplete="name" autofocus')}${f('role', 'Cargo', 'placeholder="Responsável técnico"')}</div>
        ${f('email', 'E-mail profissional', 'type="email" autocomplete="email"', 'Será o seu login.')}
        <div class="row">
          <div class="field ${e.password ? 'error' : ''}"><label for="su-password">Senha</label><input id="su-password" class="input" type="password" data-su="password" value="${esc(d.password || '')}" autocomplete="new-password"/>
            <div class="strength s${score}" aria-hidden="true"><i></i><i></i><i></i><i></i></div><span class="hint">Mínimo de 8 caracteres, com letras e números.</span>${err('password')}</div>
          ${f('password2', 'Confirmar senha', 'type="password" autocomplete="new-password"')}
        </div>
      </div></div>`;
  } else {
    const box = (doc, href) => `<div class="legal-excerpt" tabindex="0" aria-label="${doc.title}">${doc.sections.map(([, t, h]) => `<h4>${t}</h4>${h}`).join('')}</div><p style="margin:8px 0 18px;font-size:12.5px"><a href="${href}" target="_blank" rel="noopener">Abrir ${doc.title} completa em nova aba ↗</a></p>`;
    const chk = (k, html, req) => `<label class="checkbox ${e[k] ? 'error' : ''}"><input type="checkbox" data-su="${k}" ${d[k] ? 'checked' : ''}/><span>${html}${req ? ' <span class="req">*</span>' : ' <span class="muted">(opcional)</span>'}${e[k] ? `<br/><span class="err" style="color:var(--crit);font-size:12px">${esc(e[k])}</span>` : ''}</span></label>`;
    body = `<div class="signup-card"><div class="label">Etapa 3 de 3</div><h1>Termos e privacidade</h1><p>Leia os pontos principais. Cada aceite fica registrado com data, hora e versão do documento, como exige a LGPD.</p>
      <div class="label" style="margin-bottom:8px">Termos de Serviço · v${TERMS_VERSION}</div>${box(TERMS, '#/termos')}
      <div class="label" style="margin-bottom:8px">Política de Privacidade · v${TERMS_VERSION}</div>${box(PRIVACY, '#/privacidade')}
      <div class="consents">
        ${chk('acceptTerms', `Li e aceito os <a href="#/termos" target="_blank" rel="noopener">Termos de Serviço</a>.`, true)}
        ${chk('acceptPrivacy', `Li a <a href="#/privacidade" target="_blank" rel="noopener">Política de Privacidade</a> e estou ciente de como meus dados são tratados.`, true)}
        ${chk('representative', `Declaro ter poderes para representar ${esc(d.company || 'a empresa')} e contratar o serviço em nome dela.`, true)}
        ${chk('marketing', 'Quero receber novidades e conteúdos da BioFlux por e-mail. Posso cancelar quando quiser.', false)}
      </div></div>`;
  }

  return `<div class="signup">
    <header class="signup-top">${brandMark()}<span class="wordmark">BioFlux</span><span class="label" style="margin-left:8px">Criar conta</span><span class="right">Já tem conta? <a href="#/entrar"><b>Entrar</b></a></span></header>
    <main class="signup-main">
      <ol class="steps">${SIGNUP_STEPS.map(([t, s], i) => `<li class="${st.step === i + 1 ? 'on' : ''} ${st.step > i + 1 ? 'done' : ''}"><span class="num">0${i + 1}</span><div><b>${t}</b><span>${s}</span></div></li>`).join('')}</ol>
      <form data-form="signup" novalidate>${body}
        ${st.step <= 3 ? `<div class="signup-nav">${st.step > 1 ? '<button type="button" class="btn" data-action="signup-back">← Voltar</button>' : '<a class="btn ghost" href="#/entrar">Cancelar</a>'}<button type="submit" class="btn primary lg">${st.step === 3 ? 'Criar conta' : 'Continuar →'}</button></div>` : ''}
      </form>
    </main></div>`;
}

function viewDoc(doc, otherHref, otherLabel) {
  return `<div class="signup">
    <header class="signup-top"><a href="#/entrar" style="display:flex;align-items:center;gap:12px;color:inherit;text-decoration:none">${brandMark()}<span class="wordmark">BioFlux</span></a><span class="label" style="margin-left:8px">${doc.title}</span>
      <span class="right"><a href="${otherHref}">${otherLabel}</a> · <a href="${Auth.session ? '#/visao-geral' : '#/entrar'}">${Auth.session ? 'Voltar ao sistema' : 'Entrar'}</a></span></header>
    <main class="doc">
      <nav aria-label="Seções">${doc.sections.map(([id, t], i) => `<a href="#" data-action="doc-jump" data-id="${id}"><span class="mono muted">${String(i + 1).padStart(2, '0')}</span> ${t}</a>`).join('')}</nav>
      <article>
        <div class="notice warn draft">${icon('alert')}<div><b>Minuta.</b> Texto-modelo para o protótipo: precisa de revisão jurídica e dos dados reais da empresa (campos entre colchetes) antes do lançamento.</div></div>
        <h1>${doc.title}</h1>
        <div class="meta">Versão ${doc.version} · vigente desde ${new Date(doc.date + 'T12:00:00').toLocaleDateString('pt-BR')}</div>
        ${doc.sections.map(([id, t, h], i) => `<h2 id="sec-${id}"><span class="mono">${String(i + 1).padStart(2, '0')}</span>${t}</h2>${h}`).join('')}
      </article>
    </main></div>`;
}
