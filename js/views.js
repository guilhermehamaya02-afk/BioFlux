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
const initials = (name) => name.split(' ').filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;

function stockLevel(item) {
  if (item.qty === 0) return 'crit';
  if (item.qty <= item.min) return 'warn';
  return 'ok';
}
function expiryLevel(item, alertDays) {
  const d = daysUntil(item.expiry);
  if (d === null) return 'none';
  if (d < 0) return 'crit';
  if (d <= alertDays) return 'warn';
  return 'ok';
}

function permButton(perm, { label, ico, action, cls = '', attrs = '' }) {
  const chk = Auth.check(perm);
  if (chk.ok) return `<button class="btn ${cls}" data-action="${action}" ${attrs}>${ico ? icon(ico) : ''}${label}</button>`;
  return `<button class="btn locked" data-action="denied" data-tip="${esc(chk.reason)}" aria-disabled="true">${icon('lock')}${label}</button>`;
}

function roleBadge(role) { return `<span class="badge ${ROLES[role].badge}">${ROLES[role].short}</span>`; }
function catTag(cat) { return `<span class="cat-dot ${CATEGORIES[cat].cls}">${CATEGORIES[cat].label}</span>`; }

function expiryBadge(item, alertDays) {
  const lvl = expiryLevel(item, alertDays);
  const d = daysUntil(item.expiry);
  if (lvl === 'none') return '<span class="muted">Sem validade</span>';
  const txt = lvl === 'crit' ? 'vencido' : `${d} d`;
  return `<span class="num">${fmtDate(item.expiry)}</span> ${lvl !== 'ok' ? `<span class="badge ${lvl}">${txt}</span>` : ''}`;
}

function levelBar(item) {
  const cap = Math.max(item.min * 3, item.qty, 1);
  const pct = Math.min(100, (item.qty / cap) * 100);
  const lvl = stockLevel(item);
  return `<div class="level"><div class="level-bar"><span class="${lvl === 'ok' ? '' : lvl}" style="width:${Math.max(pct, item.qty ? 3 : 0)}%"></span></div>${lvl === 'crit' ? '<span class="badge crit">zerado</span>' : lvl === 'warn' ? '<span class="badge warn">baixo</span>' : ''}</div>`;
}

/* ---------- métricas ---------- */
function metrics(cid) {
  const items = DB.itemsOf(cid);
  const moves = DB.movesOf(cid);
  const now = Date.now();
  const inRange = (m, from, to) => { const t = new Date(m.date).getTime(); return t > now - from * DAY && t <= now - to * DAY; };
  const sum = (arr) => arr.reduce((a, m) => a + m.qty, 0);
  const last30 = moves.filter((m) => inRange(m, 30, 0));
  const prev30 = moves.filter((m) => inRange(m, 60, 30));
  const alertDays = DB.company(cid).prefs.expiryAlertDays;
  const byCat = Object.fromEntries(Object.keys(CATEGORIES).map((k) => [k, items.filter((i) => i.category === k)]));
  return {
    items, moves, byCat, alertDays,
    totalUnits: items.reduce((a, i) => a + i.qty, 0),
    reagentUnits: byCat.reagente.reduce((a, i) => a + i.qty, 0),
    in30: sum(last30.filter((m) => m.type === 'entrada')),
    out30: sum(last30.filter((m) => m.type === 'saida')),
    inPrev: sum(prev30.filter((m) => m.type === 'entrada')),
    outPrev: sum(prev30.filter((m) => m.type === 'saida')),
    low: items.filter((i) => stockLevel(i) !== 'ok'),
    expiring: items.filter((i) => ['warn', 'crit'].includes(expiryLevel(i, alertDays))),
  };
}

function weekly(cid, weeks) {
  const moves = DB.movesOf(cid);
  const end = new Date(); end.setHours(23, 59, 59, 999);
  const buckets = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const to = end.getTime() - w * 7 * DAY;
    const from = to - 7 * DAY;
    const inW = moves.filter((m) => { const t = new Date(m.date).getTime(); return t > from && t <= to; });
    buckets.push({
      from: new Date(from + 1), to: new Date(to),
      in: inW.filter((m) => m.type === 'entrada').reduce((a, m) => a + m.qty, 0),
      out: inW.filter((m) => m.type === 'saida').reduce((a, m) => a + m.qty, 0),
    });
  }
  return buckets;
}

function deltaTag(cur, prev) {
  if (!prev) return '';
  const p = Math.round(((cur - prev) / prev) * 100);
  return `<span class="delta ${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '+' : '−'}${Math.abs(p)}%</span>`;
}

/* ---------- gráfico de barras agrupadas (SVG) ---------- */
function niceMax(v) {
  if (v <= 5) return 5;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}
function barPath(x, y, w, h, r = 4) {
  if (h <= 0) return '';
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function chartSVG(data) {
  const W = 720, H = 250, pl = 34, pr = 8, pt = 10, pb = 26;
  const iw = W - pl - pr, ih = H - pt - pb;
  const max = niceMax(Math.max(...data.flatMap((d) => [d.in, d.out]), 1));
  const ticks = 4;
  const slot = iw / data.length;
  const bw = Math.min(18, (slot - 14) / 2);
  const y = (v) => pt + ih - (v / max) * ih;
  let g = '';
  for (let t = 0; t <= ticks; t++) {
    const v = (max / ticks) * t;
    g += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" ${t === 0 ? 'style="stroke:var(--line-strong)"' : ''}/>`;
    g += `<text class="axis-label" x="${pl - 8}" y="${y(v) + 3.5}" text-anchor="end">${fmt(v)}</text>`;
  }
  data.forEach((d, i) => {
    const cx = pl + slot * i + slot / 2;
    const x1 = cx - bw - 1, x2 = cx + 1;
    g += `<path d="${barPath(x1, y(d.in), bw, pt + ih - y(d.in))}" fill="var(--s-in)"/>`;
    g += `<path d="${barPath(x2, y(d.out), bw, pt + ih - y(d.out))}" fill="var(--s-out)"/>`;
    const showLbl = data.length <= 8 || i % 2 === (data.length - 1) % 2;
    if (showLbl) g += `<text class="axis-label" x="${cx}" y="${H - 8}" text-anchor="middle">${d.from.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</text>`;
    g += `<rect class="hit" x="${pl + slot * i}" y="${pt}" width="${slot}" height="${ih}" data-week="${i}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas e saídas por semana">${g}</svg>`;
}

/* ==========================================================================
   Páginas
   ========================================================================== */

function viewOverview(state) {
  const c = Auth.company();
  const m = metrics(c.id);
  const weeks = weekly(c.id, state.chartWeeks);
  const catTotals = Object.entries(m.byCat).map(([k, arr]) => ({ k, units: arr.reduce((a, i) => a + i.qty, 0), n: arr.length }));
  const totalUnits = Math.max(m.totalUnits, 1);
  const alerts = [
    ...m.low.filter((i) => i.qty === 0).map((i) => ({ lvl: 'crit', ico: 'box', title: i.name, sub: `Estoque zerado · mínimo ${i.min} ${i.unit}`, id: i.id })),
    ...m.expiring.filter((i) => daysUntil(i.expiry) < 0).map((i) => ({ lvl: 'crit', ico: 'clock', title: i.name, sub: `Lote ${i.lot} vencido em ${fmtDate(i.expiry)}`, id: i.id })),
    ...m.expiring.filter((i) => daysUntil(i.expiry) >= 0).sort((a, b) => a.expiry.localeCompare(b.expiry)).map((i) => ({ lvl: 'warn', ico: 'clock', title: i.name, sub: `Lote ${i.lot} vence em ${daysUntil(i.expiry)} dias`, id: i.id })),
    ...m.low.filter((i) => i.qty > 0).map((i) => ({ lvl: 'warn', ico: 'box', title: i.name, sub: `${i.qty} de mínimo ${i.min} · ${i.unit}`, id: i.id })),
  ];
  const recent = m.moves.slice(0, 7);

  return `
  <div class="page-head">
    <div>
      <h1>Visão geral</h1>
      <p>${esc(c.name)} · situação do estoque em ${new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</p>
    </div>
    <div class="actions">
      ${permButton('estoque.movimentar', { label: 'Entrada', ico: 'in', action: 'open-move', attrs: 'data-type="entrada"' })}
      ${permButton('estoque.movimentar', { label: 'Saída', ico: 'out', action: 'open-move', attrs: 'data-type="saida"' })}
    </div>
  </div>

  <section class="grid g-4">
    <div class="card kpi">
      <div class="kpi-label">${icon('box')}Estoque total</div>
      <div class="kpi-value">${fmt(m.totalUnits)}<small>unid.</small></div>
      <div class="kpi-foot">${plural(m.items.length, 'item cadastrado', 'itens cadastrados')}</div>
    </div>
    <div class="card kpi">
      <div class="kpi-label">${icon('flask')}Reagentes</div>
      <div class="kpi-value">${fmt(m.reagentUnits)}<small>unid.</small></div>
      <div class="kpi-foot">${plural(m.byCat.reagente.length, 'reagente', 'reagentes')} · ${m.byCat.reagente.filter((i) => stockLevel(i) !== 'ok').length} abaixo do mínimo</div>
    </div>
    <div class="card kpi">
      <div class="kpi-label">${icon('in')}Entradas · 30 dias</div>
      <div class="kpi-value">${fmt(m.in30)}<small>unid.</small></div>
      <div class="kpi-foot">${deltaTag(m.in30, m.inPrev)} vs. 30 dias anteriores</div>
    </div>
    <div class="card kpi">
      <div class="kpi-label">${icon('out')}Saídas · 30 dias</div>
      <div class="kpi-value">${fmt(m.out30)}<small>unid.</small></div>
      <div class="kpi-foot">${deltaTag(m.out30, m.outPrev)} vs. 30 dias anteriores</div>
    </div>
  </section>

  <section class="grid g-main mt">
    <div class="card">
      <div class="card-head">
        <h2>Entradas e saídas por semana</h2>
        <div class="right">
          <div class="seg" role="group" aria-label="Período">
            ${[4, 8, 12].map((w) => `<button class="${state.chartWeeks === w ? 'on' : ''}" data-action="chart-weeks" data-weeks="${w}">${w} sem.</button>`).join('')}
          </div>
          <button class="btn ghost sm" data-action="chart-table">${state.chartTable ? 'Ver gráfico' : 'Ver tabela'}</button>
        </div>
      </div>
      <div class="card-body">
        <div class="legend" style="margin-bottom:12px">
          <span><i class="sw" style="background:var(--s-in)"></i>Entradas</span>
          <span><i class="sw" style="background:var(--s-out)"></i>Saídas</span>
          <span class="muted" style="margin-left:auto">unidades movimentadas</span>
        </div>
        ${state.chartTable ? `
          <div class="table-wrap"><table class="t"><thead><tr><th>Semana</th><th class="r">Entradas</th><th class="r">Saídas</th><th class="r">Saldo</th></tr></thead><tbody>
          ${weeks.map((w) => `<tr><td class="num">${w.from.toLocaleDateString('pt-BR')} – ${w.to.toLocaleDateString('pt-BR')}</td><td class="r num">${w.in}</td><td class="r num">${w.out}</td><td class="r num">${w.in - w.out > 0 ? '+' : ''}${w.in - w.out}</td></tr>`).join('')}
          </tbody></table></div>` : `<div class="chart" id="chart">${chartSVG(weeks)}</div>`}
      </div>
    </div>

    <div class="card">
      <div class="card-head"><h2>Resumo</h2><span class="sub">${alerts.length ? plural(alerts.length, 'alerta', 'alertas') : 'tudo em ordem'}</span></div>
      <div class="card-body">
        <div class="stack" aria-hidden="true">
          ${catTotals.map((t) => `<span style="flex:${t.units || 0.001};background:${CATEGORIES[t.k].color}"></span>`).join('')}
        </div>
        <table class="t" style="margin-bottom:6px">
          <tbody>
          ${catTotals.map((t) => `<tr><td style="padding-left:0">${catTag(t.k)}</td><td class="r num muted">${t.n} itens</td><td class="r num" style="padding-right:0">${fmt(t.units)} <span class="muted">· ${Math.round((t.units / totalUnits) * 100)}%</span></td></tr>`).join('')}
          </tbody>
        </table>
        <div class="nav-label" style="padding-left:0">Precisa de atenção</div>
        ${alerts.length ? `<ul class="alert-list">${alerts.slice(0, 5).map((a) => `
          <li><span class="alert-ico ${a.lvl}">${icon(a.ico)}</span><div class="alert-txt"><b>${esc(a.title)}</b><div>${esc(a.sub)}</div></div>
          <button class="icon-btn" data-action="open-item" data-id="${a.id}" aria-label="Ver item">${icon('chevron')}</button></li>`).join('')}</ul>
          ${alerts.length > 5 ? `<button class="btn ghost sm" data-action="goto-alerts" style="margin-top:6px">Ver os ${alerts.length} alertas</button>` : ''}`
          : `<div class="empty" style="padding:20px">${icon('check')}<div>Nenhum item abaixo do mínimo ou vencendo.</div></div>`}
      </div>
    </div>
  </section>

  <section class="card mt">
    <div class="card-head"><h2>Últimas movimentações</h2><div class="right"><button class="btn ghost sm" data-action="goto-moves">Ver histórico</button></div></div>
    <div class="card-body" style="padding:12px 0 4px">${movesTable(recent)}</div>
  </section>`;
}

function movesTable(moves) {
  if (!moves.length) return `<div class="empty">${icon('pulse')}<div>Nenhuma movimentação encontrada.</div></div>`;
  return `<div class="table-wrap"><table class="t"><thead><tr><th>Data</th><th>Item</th><th>Tipo</th><th class="r">Quantidade</th><th>Responsável</th><th>Observação</th></tr></thead><tbody>
  ${moves.map((m) => {
    const it = DB.item(m.itemId); const u = DB.user(m.userId);
    const isIn = m.type === 'entrada';
    return `<tr>
      <td class="num muted">${fmtDateTime(m.date)}</td>
      <td><div class="item-name">${esc(it?.name || 'Item removido')}</div><div class="item-meta">${esc(it?.code || '')}</div></td>
      <td><div class="mov-row"><span class="mov-dir ${isIn ? 'in' : 'out'}">${icon(isIn ? 'in' : 'out')}</span>${isIn ? 'Entrada' : 'Saída'}</div></td>
      <td class="r num ${isIn ? 'qty-in' : 'qty-out'}">${isIn ? '+' : '−'}${m.qty}</td>
      <td>${esc(u?.name || '—')}</td>
      <td class="muted">${esc(m.note) || '—'}</td>
    </tr>`;
  }).join('')}</tbody></table></div>`;
}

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

  return `
  <div class="page-head">
    <div>
      <h1>Estoque</h1>
      <p>Reagentes, testes rápidos e insumos. Registre movimentações e mantenha lotes e validades em dia.</p>
    </div>
    <div class="actions">
      ${permButton('estoque.movimentar', { label: 'Registrar entrada', ico: 'in', action: 'open-move', attrs: 'data-type="entrada"' })}
      ${permButton('estoque.movimentar', { label: 'Registrar saída', ico: 'out', action: 'open-move', attrs: 'data-type="saida"' })}
      ${permButton('estoque.cadastrar', { label: 'Cadastrar item', ico: 'plus', action: 'open-item-form', cls: 'primary' })}
    </div>
  </div>

  <div class="tabs" role="tablist">
    <button class="${f.tab === 'itens' ? 'on' : ''}" data-action="stock-tab" data-tab="itens">Itens <span class="count">${m.items.length}</span></button>
    <button class="${f.tab === 'movs' ? 'on' : ''}" data-action="stock-tab" data-tab="movs">Movimentações <span class="count">${m.moves.length}</span></button>
  </div>

  <section class="card">
    <div class="toolbar">
      ${f.tab === 'itens' ? `
      <div class="seg" role="group" aria-label="Categoria">
        ${[['todos', 'Todos'], ['reagente', 'Reagentes'], ['teste', 'Testes rápidos'], ['insumo', 'Insumos']].map(([k, l]) => `<button class="${f.cat === k ? 'on' : ''}" data-action="stock-cat" data-cat="${k}">${l}<span class="count">${counts[k]}</span></button>`).join('')}
      </div>
      <label class="btn ghost sm" style="gap:8px"><span class="switch"><input type="checkbox" data-change="stock-alerts" ${f.alerts ? 'checked' : ''}/><span></span></span>Só alertas</label>` : `
      <div class="seg" role="group" aria-label="Tipo">
        ${[['todos', 'Todas'], ['entrada', 'Entradas'], ['saida', 'Saídas']].map(([k, l]) => `<button class="${f.moveType === k ? 'on' : ''}" data-action="move-type" data-type="${k}">${l}</button>`).join('')}
      </div>`}
      <div class="search" style="margin-left:auto">${icon('search')}<input type="search" placeholder="Buscar por nome, código, lote…" value="${esc(f.q)}" data-input="stock-q" aria-label="Buscar"/></div>
      ${Auth.can('estoque.exportar') ? `<button class="btn sm" data-action="export-csv">${icon('download')}CSV</button>` : ''}
    </div>
    ${f.tab === 'itens' ? (items.length ? `
    <div class="table-wrap"><table class="t">
      <thead><tr><th>Item</th><th>Categoria</th><th class="r">Saldo</th><th>Nível</th><th>Validade</th><th>Armazenamento</th><th></th></tr></thead>
      <tbody>
      ${items.map((i) => `<tr>
        <td><div class="item-name">${esc(i.name)}</div><div class="item-meta">${esc(i.code)} · lote ${esc(i.lot)} · ${esc(i.maker)}</div></td>
        <td>${catTag(i.category)}</td>
        <td class="r"><span class="num" style="font-size:14px">${fmt(i.qty)}</span><div class="item-meta">${esc(i.unit)}</div></td>
        <td>${levelBar(i)}</td>
        <td>${expiryBadge(i, m.alertDays)}</td>
        <td><div>${esc(i.location)}</div><div class="item-meta">${esc(i.temp)}</div></td>
        <td class="actions">
          ${Auth.can('estoque.movimentar') ? `
            <button class="icon-btn" data-action="open-move" data-type="entrada" data-id="${i.id}" data-tip="Entrada">${icon('in')}</button>
            <button class="icon-btn" data-action="open-move" data-type="saida" data-id="${i.id}" data-tip="Saída">${icon('out')}</button>` : ''}
          <button class="icon-btn" data-action="open-item" data-id="${i.id}" data-tip="Detalhes">${icon('chevron')}</button>
        </td>
      </tr>`).join('')}
      </tbody></table></div>` : `<div class="empty">${icon('search')}<div>Nenhum item corresponde aos filtros.</div></div>`)
    : movesTable(moves.slice(0, 200))}
  </section>`;
}

function viewMe(state) {
  const c = Auth.company();
  const u = Auth.user();
  const tab = state.meTab;
  const plan = PLANS[c.plan];
  const items = DB.itemsOf(c.id).length;
  const team = DB.usersOf(c.id);
  const invoices = DB.invoicesOf(c.id);
  const open = invoices.filter((f) => f.status === 'em aberto');

  const tabs = [['empresa', 'Empresa'], ['plano', 'Plano e pagamento'], ['equipe', 'Equipe'], ['perfil', 'Meu acesso']];

  let body = '';
  if (tab === 'empresa') {
    body = `<section class="grid g-main">
      <div class="card">
        <div class="card-head"><h2>Dados cadastrais</h2><div class="right">${permButton('empresa.editar', { label: 'Editar', ico: 'edit', action: 'open-company-form', cls: 'sm' })}</div></div>
        <div class="card-body"><dl class="dl">
          <dt>Nome fantasia</dt><dd>${esc(c.name)}</dd>
          <dt>Razão social</dt><dd>${esc(c.legal)}</dd>
          <dt>CNPJ</dt><dd class="num">${esc(c.cnpj)}</dd>
          <dt>Endereço</dt><dd>${esc(c.address)}<div class="muted">${esc(c.city)}</div></dd>
          <dt>Telefone</dt><dd class="num">${esc(c.phone)}</dd>
          <dt>E-mail</dt><dd>${esc(c.email)}</dd>
        </dl></div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Regulatório</h2></div>
        <div class="card-body"><dl class="dl" style="grid-template-columns:120px 1fr">
          <dt>Resp. técnico</dt><dd>${esc(c.rt)}</dd>
          <dt>Licença sanitária</dt><dd class="num">${esc(c.license)}</dd>
          <dt>Cliente desde</dt><dd>${fmtDate(c.since)}</dd>
          <dt>Situação</dt><dd>${c.status === 'ativa' ? '<span class="badge ok">Ativa</span>' : '<span class="badge crit">Suspensa</span>'}</dd>
        </dl></div>
      </div>
    </section>`;
  } else if (tab === 'plano') {
    const chk = Auth.check('financeiro.ver');
    body = !chk.ok ? lockedPanel(chk.reason) : `
    ${open.length ? `<div class="notice warn">${icon('alert')}<div><b>${plural(open.length, 'fatura em aberto', 'faturas em aberto')}</b> — total de ${brl(open.reduce((a, f) => a + f.amount, 0))}. Regularize para evitar a suspensão do acesso.</div></div>` : ''}
    <section class="grid g-main">
      <div>
        <div class="plan">
          <div style="flex:1">
            <div class="brand-sub" style="color:#8D9792">Plano atual</div>
            <div class="plan-name">${plan.name}</div>
            <div class="plan-meta">Renovação mensal · próxima cobrança em ${fmtDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 5).toISOString())}</div>
            <div class="usage">
              ${usageRow('Itens cadastrados', items, plan.items)}
              ${usageRow('Usuários', team.length, plan.users)}
            </div>
          </div>
          <div class="plan-price">${brl(plan.price)}<small>por mês</small></div>
        </div>
        <div class="card mt">
          <div class="card-head"><h2>Faturas</h2></div>
          <div class="card-body" style="padding:12px 0 4px"><table class="t">
            <thead><tr><th>Número</th><th>Emissão</th><th class="r">Valor</th><th>Situação</th><th></th></tr></thead>
            <tbody>${invoices.map((f) => `<tr>
              <td class="num">${f.number}</td><td>${fmtDate(f.date)}</td><td class="r num">${brl(f.amount)}</td>
              <td>${f.status === 'paga' ? '<span class="badge ok">Paga</span>' : '<span class="badge crit">Em aberto</span>'}</td>
              <td class="actions">${f.status === 'paga' ? `<button class="btn ghost sm" data-action="invoice-pdf" data-id="${f.id}">${icon('file')}PDF</button>` : `<button class="btn primary sm" data-action="pay-invoice" data-id="${f.id}">Pagar</button>`}</td>
            </tr>`).join('')}</tbody></table></div>
        </div>
      </div>
      <div>
        <div class="card">
          <div class="card-head"><h2>Forma de pagamento</h2></div>
          <div class="card-body">
            <div class="card-pay"><span class="brand-chip">${esc(c.card.brand)}</span><div><div class="num">•••• ${esc(c.card.last4)}</div><div class="muted" style="font-size:12px">validade ${esc(c.card.exp)}</div></div>
            <button class="btn sm" style="margin-left:auto" data-action="soon" data-msg="Troca de cartão">Alterar</button></div>
            <div class="setting"><div class="txt"><b>Boleto / Pix</b><span>Receber a cobrança por e-mail em ${esc(c.email)}</span></div><button class="btn sm" data-action="soon" data-msg="Cobrança por boleto/Pix">Ativar</button></div>
          </div>
        </div>
        <div class="card mt">
          <div class="card-head"><h2>Outros planos</h2></div>
          <div class="card-body">
            ${Object.entries(PLANS).filter(([k]) => k !== c.plan).map(([k, p]) => `
              <div class="setting"><div class="txt"><b>${p.name}</b><span>até ${fmt(p.items)} itens · ${p.users} usuários</span></div><span class="num">${brl(p.price)}</span>
              <button class="btn sm" data-action="request-plan" data-plan="${k}">Solicitar</button></div>`).join('')}
          </div>
        </div>
      </div>
    </section>`;
  } else if (tab === 'equipe') {
    const canManage = Auth.can('equipe.gerir');
    body = `<section class="card">
      <div class="card-head"><h2>Pessoas com acesso</h2><span class="sub">${plural(team.length, 'usuário', 'usuários')} de ${plan.users} no plano</span>
        <div class="right">${permButton('equipe.gerir', { label: 'Convidar', ico: 'plus', action: 'open-invite', cls: 'sm primary' })}</div></div>
      <div class="card-body" style="padding:12px 0 4px"><table class="t">
        <thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Status</th></tr></thead>
        <tbody>${team.map((m) => `<tr>
          <td><div class="mov-row"><span class="avatar" style="width:28px;height:28px;font-size:11px">${initials(m.name)}</span><span class="item-name">${esc(m.name)}</span>${m.id === u.id ? '<span class="badge outline">você</span>' : ''}</div></td>
          <td class="muted">${esc(m.email)}</td>
          <td>${canManage && m.id !== u.id ? roleSelect(m) : roleBadge(m.role)}</td>
          <td>${canManage && m.id !== u.id ? `<label class="mov-row"><span class="switch"><input type="checkbox" data-change="user-active" data-id="${m.id}" ${m.active ? 'checked' : ''}/><span></span></span>${m.active ? 'Ativo' : 'Inativo'}</label>` : (m.active ? 'Ativo' : 'Inativo')}</td>
        </tr>`).join('')}</tbody></table></div>
    </section>`;
  } else {
    body = `<section class="grid g-main">
      <div class="card">
        <div class="card-head"><h2>O que você pode fazer</h2><span class="sub">papel ${ROLES[u.role].label} em ${esc(c.name)}</span></div>
        <div class="card-body" style="padding-top:8px">
          ${Object.entries(PERMISSIONS).filter(([k]) => k !== 'plataforma.admin' || u.role === 'superadmin').map(([k, p]) => {
            const r = Auth.check(k);
            return `<div class="setting"><span class="${r.ok ? 'tick' : 'cross'}">${icon(r.ok ? 'check' : 'lock')}</span><div class="txt"><b style="${r.ok ? '' : 'color:var(--ink-3)'}">${p.label}</b>${r.ok ? '' : `<span>${esc(r.reason)}</span>`}</div></div>`;
          }).join('')}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Perfil</h2></div>
        <div class="card-body">
          <div class="mov-row" style="margin-bottom:14px"><span class="avatar" style="width:44px;height:44px;font-size:15px">${initials(u.name)}</span><div><div class="item-name" style="font-size:15px">${esc(u.name)}</div><div class="muted">${esc(u.email)}</div></div></div>
          <dl class="dl" style="grid-template-columns:90px 1fr"><dt>Papel</dt><dd>${roleBadge(u.role)}</dd><dt>Descrição</dt><dd style="font-size:13px">${ROLES[u.role].desc}</dd></dl>
        </div>
      </div>
    </section>`;
  }

  return `
  <div class="page-head"><div><h1>${esc(c.name)}</h1><p>Informações da empresa, assinatura e equipe.</p></div></div>
  <div class="tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-action="me-tab" data-tab="${k}">${l}</button>`).join('')}</div>
  ${body}`;
}

function usageRow(label, used, cap) {
  return `<div class="usage-row"><span>${label}</span><div class="level-bar"><span style="width:${Math.min(100, (used / cap) * 100)}%"></span></div><span class="num">${fmt(used)} / ${fmt(cap)}</span></div>`;
}
function roleSelect(m) {
  return `<select class="input" style="height:30px;width:auto;font-size:12.5px" data-change="user-role" data-id="${m.id}" aria-label="Papel de ${esc(m.name)}">
    ${['gestor', 'tecnico', 'leitor'].map((r) => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${ROLES[r].label}</option>`).join('')}</select>`;
}
function lockedPanel(reason) {
  return `<div class="card"><div class="empty">${icon('lock')}<div style="color:var(--ink-2);font-weight:500">Acesso restrito</div><div style="margin-top:4px">${esc(reason)}</div></div></div>`;
}

function viewSettings(state) {
  const c = Auth.company();
  const tab = state.cfgTab;
  const tabs = [['backup', 'Backup'], ['preferencias', 'Preferências'], ['permissoes', 'Níveis de acesso'], ['sistema', 'Sistema']];
  let body = '';

  if (tab === 'backup') {
    const chk = Auth.check('backup.gerir');
    const counts = { items: DB.itemsOf(c.id).length, moves: DB.movesOf(c.id).length };
    const ago = daysUntil(c.prefs.lastBackup) * -1;
    body = !chk.ok ? lockedPanel(chk.reason) : `
    <section class="grid g-main">
      <div class="card">
        <div class="card-head"><h2>Cópia de segurança</h2></div>
        <div class="card-body">
          <div class="preview" style="margin-bottom:18px">
            <span class="alert-ico ${ago > 7 ? 'warn' : 'info'}">${icon('database')}</span>
            <div style="flex:1"><div>Último backup: <b>${fmtDate(c.prefs.lastBackup)}</b> <span class="muted">(${ago === 0 ? 'hoje' : `há ${ago} dias`})</span></div>
            <div class="muted">${counts.items} itens · ${counts.moves} movimentações · formato JSON</div></div>
          </div>
          <div class="setting"><div class="txt"><b>Gerar backup agora</b><span>Baixa um arquivo com itens, lotes, movimentações e equipe desta empresa.</span></div><button class="btn primary" data-action="backup-now">${icon('download')}Baixar backup</button></div>
          <div class="setting"><div class="txt"><b>Restaurar de um arquivo</b><span>Substitui itens e movimentações pelos do arquivo. Gere um backup antes.</span></div>
            <label class="btn">${icon('upload')}Escolher arquivo<input type="file" accept="application/json,.json" data-change="backup-restore" hidden/></label></div>
          <div class="setting"><div class="txt"><b>Backup automático</b><span>Cópia guardada na nuvem BioFlux, retenção de 30 dias.</span></div>
            <select class="input" style="width:150px" data-change="auto-backup">${[['desligado', 'Desligado'], ['diario', 'Diário, 02:00'], ['semanal', 'Semanal, domingo']].map(([k, l]) => `<option value="${k}" ${c.prefs.autoBackup === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Boas práticas</h2></div>
        <div class="card-body" style="font-size:13px;color:var(--ink-2)">
          <p style="margin-top:0">A RDC 786/2023 exige rastreabilidade de lotes e validades dos insumos usados nos exames. Mantenha:</p>
          <ul style="padding-left:18px;margin:0;display:grid;gap:6px">
            <li>backup automático ligado;</li><li>uma cópia mensal guardada fora do laboratório;</li><li>restauração testada a cada trimestre.</li>
          </ul>
        </div>
      </div>
    </section>`;
  } else if (tab === 'preferencias') {
    const canEdit = Auth.can('empresa.editar');
    body = `<section class="card" style="max-width:760px"><div class="card-body">
      <div class="setting"><div class="txt"><b>Alerta de validade</b><span>Itens com vencimento dentro deste prazo aparecem no resumo.</span></div>
        <select class="input" style="width:130px" data-change="pref-expiry" ${canEdit ? '' : 'disabled'}>${[15, 30, 45, 60, 90].map((d) => `<option value="${d}" ${c.prefs.expiryAlertDays === d ? 'selected' : ''}>${d} dias</option>`).join('')}</select></div>
      <div class="setting"><div class="txt"><b>Bloquear saída de lote vencido</b><span>Impede registrar saída de itens com validade expirada.</span></div>
        <span class="switch"><input type="checkbox" data-change="pref-flag" data-key="blockExpired" ${c.prefs.blockExpired ? 'checked' : ''} ${canEdit ? '' : 'disabled'}/><span></span></span></div>
      <div class="setting"><div class="txt"><b>Exigir observação na saída</b><span>Ex.: setor, equipamento ou motivo do consumo.</span></div>
        <span class="switch"><input type="checkbox" data-change="pref-flag" data-key="requireNote" ${c.prefs.requireNote ? 'checked' : ''} ${canEdit ? '' : 'disabled'}/><span></span></span></div>
      ${canEdit ? '' : `<p class="muted" style="margin:12px 0 0;font-size:12.5px">${icon('lock', 'sw')} Somente o gestor altera preferências.</p>`}
    </div></section>`;
  } else if (tab === 'permissoes') {
    body = `${permMatrix()}<p class="muted" style="font-size:12.5px;margin-top:12px">Além do papel, cada empresa tem módulos liberados pelo administrador geral. Uma ação só é permitida quando o papel e o módulo permitem.</p>`;
  } else {
    body = `<section class="card" style="max-width:760px"><div class="card-body">
      <div class="setting"><div class="txt"><b>Versão</b><span>BioFlux 0.1 · protótipo de interface, dados salvos neste navegador</span></div></div>
      <div class="setting"><div class="txt"><b>Atalhos de teclado</b><span><span class="mono">1</span> Visão geral · <span class="mono">2</span> Estoque · <span class="mono">3</span> Eu · <span class="mono">4</span> Configuração · <span class="mono">E</span> entrada · <span class="mono">S</span> saída</span></div></div>
      <div class="setting"><div class="txt"><b>Restaurar dados de demonstração</b><span>Apaga tudo o que foi registrado neste navegador e recria as empresas de exemplo.</span></div>
        ${Auth.isSuper() ? '<button class="btn danger" data-action="reset-demo">Restaurar</button>' : '<span class="badge outline">somente admin geral</span>'}</div>
    </div></section>`;
  }

  return `
  <div class="page-head"><div><h1>Configuração</h1><p>Backup, preferências de alerta e níveis de acesso.</p></div></div>
  <div class="tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-action="cfg-tab" data-tab="${k}">${l}</button>`).join('')}</div>
  ${body}`;
}

function permMatrix() {
  const roles = ['superadmin', 'gestor', 'tecnico', 'leitor'];
  return `<section class="card"><div class="table-wrap"><table class="t matrix">
    <thead><tr><th>Permissão</th>${roles.map((r) => `<th>${ROLES[r].label}</th>`).join('')}<th>Módulo</th></tr></thead>
    <tbody>${Object.entries(PERMISSIONS).map(([k, p]) => `<tr><td>${p.label}</td>${roles.map((r) => `<td>${ROLE_PERMS[r].includes(k) ? `<span class="tick">${icon('check')}</span>` : '<span class="cross">—</span>'}</td>`).join('')}<td class="muted" style="font-size:12px">${p.module ? MODULES[p.module].label : '—'}</td></tr>`).join('')}</tbody>
  </table></div></section>`;
}

/* ---------- Plataforma (administrador geral) ---------- */
function viewPlatform(state) {
  const d = DB.data;
  const tab = state.adminTab;
  const active = d.companies.filter((c) => c.status === 'ativa');
  const mrr = active.reduce((a, c) => a + PLANS[c.plan].price, 0);
  const tabs = [['empresas', 'Empresas', d.companies.length], ['usuarios', 'Usuários', d.users.length - 1], ['matriz', 'Níveis de acesso'], ['auditoria', 'Auditoria', d.audit.length]];
  let body = '';

  if (tab === 'empresas') {
    body = `<section class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Empresa</th><th>Plano</th><th>Situação</th><th class="r">Usuários</th><th class="r">Itens</th><th>Módulos</th><th>Último backup</th><th></th></tr></thead>
      <tbody>${d.companies.map((c) => {
        const mods = Object.values(c.modules).filter(Boolean).length;
        return `<tr>
          <td><div class="item-name">${esc(c.name)}</div><div class="item-meta">${esc(c.cnpj)} · ${esc(c.city)}</div></td>
          <td>${PLANS[c.plan].name}</td>
          <td>${c.status === 'ativa' ? '<span class="badge ok">Ativa</span>' : `<span class="badge crit" data-tip="${esc(c.suspendReason || '')}">Suspensa</span>`}</td>
          <td class="r num">${DB.usersOf(c.id).length}</td>
          <td class="r num">${DB.itemsOf(c.id).length}</td>
          <td><span class="num">${mods}/${Object.keys(MODULES).length}</span></td>
          <td class="muted">${fmtDate(c.prefs.lastBackup)}</td>
          <td class="actions"><button class="btn ghost sm" data-action="enter-company" data-id="${c.id}">${icon('eye')}Abrir</button><button class="btn sm" data-action="open-company-admin" data-id="${c.id}">Gerenciar</button></td>
        </tr>`;
      }).join('')}</tbody></table></div></section>`;
  } else if (tab === 'usuarios') {
    body = `<section class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Nome</th><th>Empresa</th><th>Papel</th><th>Acesso</th></tr></thead>
      <tbody>${d.users.filter((u) => u.role !== 'superadmin').map((u) => `<tr>
        <td><div class="item-name">${esc(u.name)}</div><div class="item-meta">${esc(u.email)}</div></td>
        <td>${esc(DB.company(u.companyId).name)}</td>
        <td>${roleSelect(u)}</td>
        <td><label class="mov-row"><span class="switch"><input type="checkbox" data-change="user-active" data-id="${u.id}" ${u.active ? 'checked' : ''}/><span></span></span>${u.active ? 'Liberado' : 'Bloqueado'}</label></td>
      </tr>`).join('')}</tbody></table></div></section>`;
  } else if (tab === 'matriz') {
    body = permMatrix();
  } else {
    body = `<section class="card"><div class="table-wrap"><table class="t">
      <thead><tr><th>Quando</th><th>Quem</th><th>Empresa</th><th>Ação</th><th>Detalhe</th></tr></thead>
      <tbody>${d.audit.slice(0, 100).map((a) => `<tr><td class="num muted">${fmtDateTime(a.date)}</td><td>${esc(DB.user(a.userId)?.name || '—')}</td><td>${esc(DB.company(a.companyId)?.name || '—')}</td><td class="item-name">${esc(a.action)}</td><td class="muted">${esc(a.detail)}</td></tr>`).join('')}</tbody>
    </table></div></section>`;
  }

  return `
  <div class="page-head">
    <div><h1>Plataforma</h1><p>Painel do administrador geral: libere acessos, ajuste módulos e acompanhe as empresas clientes.</p></div>
    <div class="actions"><button class="btn primary" data-action="open-new-company">${icon('plus')}Nova empresa</button></div>
  </div>
  <section class="grid g-4">
    <div class="card kpi"><div class="kpi-label">${icon('building')}Empresas ativas</div><div class="kpi-value">${active.length}<small>de ${d.companies.length}</small></div></div>
    <div class="card kpi"><div class="kpi-label">${icon('alert')}Suspensas</div><div class="kpi-value">${d.companies.length - active.length}</div><div class="kpi-foot">acesso bloqueado no login</div></div>
    <div class="card kpi"><div class="kpi-label">${icon('users')}Usuários</div><div class="kpi-value">${d.users.length - 1}</div><div class="kpi-foot">${d.users.filter((u) => !u.active).length} bloqueados</div></div>
    <div class="card kpi"><div class="kpi-label">${icon('card')}Receita mensal</div><div class="kpi-value" style="font-size:26px">${brl(mrr)}</div><div class="kpi-foot">empresas ativas</div></div>
  </section>
  <div class="tabs mt-l">${tabs.map(([k, l, n]) => `<button class="${tab === k ? 'on' : ''}" data-action="admin-tab" data-tab="${k}">${l}${n !== undefined ? ` <span class="count">${n}</span>` : ''}</button>`).join('')}</div>
  ${body}`;
}

/* ---------- login ---------- */
function viewLogin(error) {
  const demo = DB.data.users.filter((u) => ['u_root', 'u_marina', 'u_rafael', 'u_ana', 'u_julia'].includes(u.id));
  return `
  <div class="login">
    <div class="login-art">
      <svg class="lattice" viewBox="0 0 200 200" fill="none" stroke="currentColor" stroke-width="1">
        ${Array.from({ length: 7 }, (_, r) => Array.from({ length: 7 }, (_, c) => `<polygon points="${c * 30 + (r % 2) * 15},${r * 26 + 10} ${c * 30 + 15 + (r % 2) * 15},${r * 26 + 2} ${c * 30 + 30 + (r % 2) * 15},${r * 26 + 10} ${c * 30 + 30 + (r % 2) * 15},${r * 26 + 26} ${c * 30 + 15 + (r % 2) * 15},${r * 26 + 34} ${c * 30 + (r % 2) * 15},${r * 26 + 26}"/>`).join('')).join('')}
      </svg>
      <div class="brand" style="padding:0"><span class="brand-mark">${icon('flask')}</span><div><div class="brand-name">Bio<b>Flux</b></div><div class="brand-sub">estoque bioquímico</div></div></div>
      <h1>Cada lote rastreado, do recebimento à bancada.</h1>
      <p>Controle de reagentes, testes rápidos e insumos com alertas de validade, histórico de movimentações e acesso por nível de permissão.</p>
      <div class="specs"><div><b>RDC 786</b>rastreabilidade</div><div><b>4 níveis</b>de acesso</div><div><b>Backup</b>diário</div></div>
    </div>
    <div class="login-form">
      <form class="login-box" data-form="login" novalidate>
        <h2>Entrar</h2>
        <p>Use o e-mail cadastrado pela sua empresa.</p>
        <div class="form">
          <div class="field"><label for="login-email">E-mail</label><input id="login-email" class="input" name="email" type="email" autocomplete="username" placeholder="nome@laboratorio.com.br" required/></div>
          <div class="field"><label for="login-pass">Senha</label><input id="login-pass" class="input" name="password" type="password" autocomplete="current-password" placeholder="••••••••"/><span class="hint">Ambiente de teste: a senha não é verificada.</span></div>
          <button class="btn primary" type="submit" style="height:40px;justify-content:center">Entrar</button>
        </div>
        ${error ? `<div class="notice warn login-error">${icon('alert')}<div>${esc(error)}</div></div>` : ''}
        <div class="divider">contas de teste</div>
        <div class="demo-list">
          ${demo.map((u) => `<button type="button" class="demo-acc" data-action="demo-login" data-email="${esc(u.email)}">
            <span class="avatar">${initials(u.name)}</span>
            <div><div class="who-name">${esc(u.name)}</div><div class="who-role">${u.companyId ? esc(DB.company(u.companyId).name) : 'Plataforma BioFlux'}</div></div>
            ${roleBadge(u.role)}</button>`).join('')}
        </div>
      </form>
    </div>
  </div>`;
}
