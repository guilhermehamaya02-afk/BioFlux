/* ==========================================================================
   App — roteamento, eventos, gavetas e notificações
   ========================================================================== */

const NAV = [
  { id: 'visao-geral', label: 'Visão geral', n: '01', key: '1', ico: 'overview', view: viewOverview },
  { id: 'estoque', label: 'Estoque', n: '02', key: '2', ico: 'flask', view: viewStock },
  { id: 'eu', label: 'Eu', n: '03', key: '3', ico: 'building', view: viewMe },
  { id: 'configuracao', label: 'Configuração', short: 'Ajustes', n: '04', key: '4', ico: 'sliders', view: viewSettings },
];
const PLATFORM_NAV = { id: 'plataforma', label: 'Plataforma', view: viewPlatform };
const PUBLIC_ROUTES = ['entrar', 'criar-conta', 'termos', 'privacidade'];

const blankSignup = () => ({ step: 1, data: { plan: 'profissional' }, errors: {}, doneAt: null });

const state = {
  route: 'visao-geral',
  chartWeeks: 8,
  chartTable: false,
  stock: { tab: 'itens', cat: 'todos', q: '', alerts: false, moveType: 'todos' },
  meTab: 'empresa',
  cfgTab: 'backup',
  adminTab: 'empresas',
  loginError: '',
  signup: blankSignup(),
  drawer: null,
};

const $app = document.getElementById('app');
const $drawer = document.getElementById('drawer-root');
const $tip = document.getElementById('tooltip');

/* ---------- render ---------- */
function render() {
  const r = state.route;
  if (r === 'termos') { $app.innerHTML = viewDoc(TERMS, '#/privacidade', 'Política de Privacidade'); return; }
  if (r === 'privacidade') { $app.innerHTML = viewDoc(PRIVACY, '#/termos', 'Termos de Serviço'); return; }
  if (!Auth.session) {
    $app.innerHTML = r === 'criar-conta' ? viewSignup(state.signup) : viewLogin(state.loginError);
    return;
  }

  const u = Auth.user();
  const c = Auth.company();
  const platform = Auth.isPlatform();
  const nav = c ? NAV : [];
  const routes = platform ? [...nav, PLATFORM_NAV] : nav;
  if (Auth.restricted()) { state.route = 'eu'; state.meTab = 'plano'; }
  const current = routes.find((x) => x.id === state.route) || (platform ? PLATFORM_NAV : NAV[0]);
  state.route = current.id;
  const onPlatform = current.id === 'plataforma';
  const lock = Auth.restricted();

  const navLink = (n, extra = '') => `<a href="#/${n.id}" class="${n.id === state.route ? 'on' : ''} ${extra}" ${n.id === state.route ? 'aria-current="page"' : ''} ${n.short ? `aria-label="${n.label}"` : ''}>${icon(n.ico)}<span ${n.short ? `data-short="${n.short}"` : ''}>${n.label}</span>${n.key ? `<kbd aria-hidden="true">${n.key}</kbd>` : ''}</a>`;
  $app.innerHTML = `
  <div class="shell">
    <aside class="side">
      <a class="brand" href="#/${platform ? 'plataforma' : 'visao-geral'}" aria-label="BioFlux, início">${brandMark()}<span class="wordmark">BioFlux</span></a>
      ${onPlatform ? '<div class="side-co"><span class="co-kind">Equipe BioFlux</span><b class="co-name">Administração da plataforma</b></div>' : `<div class="side-co">
        <span class="co-kind">${platform ? 'Empresa em suporte' : 'Empresa'}</span>
        ${platform ? `<select data-change="context" aria-label="Empresa em visualização">${DB.data.companies.map((x) => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}${x.status !== 'ativa' ? ` (${COMPANY_STATUS[x.status].label.toLowerCase()})` : ''}</option>`).join('')}</select>` : `<b class="co-name">${esc(c.name)}</b>`}
        ${statusTag(c)}
      </div>`}
      <nav class="side-nav" aria-label="Principal">
        ${nav.map((n) => navLink(n, lock && n.id !== 'eu' ? 'disabled' : '')).join('')}
        ${platform ? `<span class="nav-group" aria-hidden="true">Administração</span>${navLink({ ...PLATFORM_NAV, ico: 'shield' }, 'platform')}` : ''}
      </nav>
      <div class="side-me">
        <span class="avatar" aria-hidden="true">${u.name.split(' ').filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
        <div class="who"><b>${esc(u.name)}</b><span>${ROLES[u.role].label}</span></div>
        <button class="icon-btn" data-action="logout" data-tip="Sair" aria-label="Sair">${icon('logout')}</button>
      </div>
    </aside>
    <main class="page">
      ${platform && !onPlatform ? `<div class="notice owner">${icon('eye')}<div>Você está vendo <b>${esc(c.name)}</b> como ${ROLES[u.role].label.toLowerCase()}. Ações aqui ficam na auditoria. Dados de pagamento do cliente não são exibidos.</div></div>` : ''}
      ${current.view(state)}
    </main>
  </div>`;
}

/* lote da saída: sugere o que vence primeiro (FEFO) */
function lotPicker(itemId, selected) {
  if (!itemId) return '';
  const lots = DB.lotsOf(itemId);
  if (!lots.length) return '<input type="hidden" name="lot" value=""/>';
  if (lots.length === 1 && !lots[0].lot) return '<input type="hidden" name="lot" value=""/>';
  const pick = selected ?? lots[0].lot;
  return field('Lote', `<select name="lot">${lots.map((l, i) => `<option value="${esc(l.lot)}" ${l.lot === pick ? 'selected' : ''}>${esc(l.lot || 'sem lote')} — saldo ${l.qty}${l.expiry ? ` — vence ${fmtDate(l.expiry)}` : ''}${i === 0 && lots.length > 1 ? ' (usar primeiro)' : ''}</option>`).join('')}</select>`, lots.length > 1 ? 'Sugerimos o lote que vence primeiro.' : '');
}

function reverseMove(id, note, quiet) {
  if (!Auth.can('estoque.movimentar')) return toast(Auth.check('estoque.movimentar').reason, 'err');
  try {
    const m = DB.reverse(id, Auth.user().id, note);
    const o = DB.data.movements.find((x) => x.id === id), it = DB.item(o.itemId);
    audit(quiet ? 'Lançamento desfeito' : 'Lançamento estornado', `${it.name} · ${o.type} de ${o.qty}${o.lot ? ` · lote ${o.lot}` : ''} · ${note}`);
    render(); toast(`${quiet ? 'Desfeito' : 'Estornado'}: ${it.name} · saldo ${it.qty}`);
    return m;
  } catch (e) { toast(e.message, 'err'); }
}

/* backup automático: baixa o arquivo na primeira ação do dia (ou da semana).
   Roda junto de um clique (login ou registro) para o navegador permitir o download. */
const BACKUP_EVERY = { diario: 1, semanal: 7 };
function backupDue(c) {
  if (!c || !c.modules.backup || c.prefs.autoBackup === 'desligado') return false;
  if (!c.prefs.lastBackup) return DB.itemsOf(c.id).length > 0;
  return (Date.now() - new Date(c.prefs.lastBackup)) / 86400000 >= (BACKUP_EVERY[c.prefs.autoBackup] || 1);
}
function runBackup(c, how) {
  download(`bioflux-backup-${slug(c.name)}-${todayISO()}.json`, JSON.stringify(DB.exportCompany(c.id), null, 2), 'application/json');
  c.prefs.lastBackup = new Date().toISOString();
  DB.log(Auth.user()?.id, c.id, 'Backup gerado', how); DB.save();
}
function maybeAutoBackup() {
  const c = Auth.company();
  if (Auth.isPlatform() || !backupDue(c)) return;
  runBackup(c, 'Automático');
  setTimeout(() => toast('Backup automático salvo na pasta Downloads'), 3600);
}

function renderDrawer() {
  const d = state.drawer;
  if (!d) { $drawer.innerHTML = ''; return; }
  const def = DRAWERS[d.kind](d);
  $drawer.innerHTML = `
    <div class="scrim" data-action="close-drawer" aria-hidden="true"></div>
    <div class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <form data-form="${d.kind}" novalidate style="display:contents">
        <div class="drawer-head"><div>${def.eyebrow ? `<div class="eyebrow">${def.eyebrow}</div>` : ''}<h2 id="drawer-title">${def.title}</h2>${def.sub ? `<p>${def.sub}</p>` : ''}</div>
          <button type="button" class="icon-btn" data-action="close-drawer" aria-label="Fechar">${icon('close')}</button></div>
        <div class="drawer-body" tabindex="0" role="group" aria-label="Conteúdo">${def.body}</div>
        ${def.foot !== false ? `<div class="drawer-foot">${def.foot || `<button type="button" class="btn" data-action="close-drawer">Cancelar</button><button type="submit" class="btn primary">${def.submit || 'Salvar'}</button>`}</div>` : ''}
      </form>
    </div>`;
  ($drawer.querySelector('[autofocus]') || $drawer.querySelector('input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select'))?.focus();
  def.after?.();
}
let drawerReturnFocus = null;
function openDrawer(kind, data = {}) {
  if (!state.drawer) drawerReturnFocus = document.activeElement;
  state.drawer = { kind, ...data }; renderDrawer();
}
function closeDrawer() {
  state.drawer = null; renderDrawer();
  // devolve o foco ao botão que abriu a gaveta (ou ao equivalente após re-render)
  const back = drawerReturnFocus; drawerReturnFocus = null;
  if (back && document.contains(back)) back.focus();
  else {
    const h1 = document.querySelector('main h1');
    if (h1) { h1.tabIndex = -1; h1.focus(); }
  }
}
function trapFocus(e) {
  const box = document.querySelector('#drawer-root .drawer');
  if (!box) return;
  const f = [...box.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')].filter((el) => el.offsetParent !== null);
  if (!f.length) return;
  const first = f[0], last = f[f.length - 1];
  if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

function toast(msg, kind = 'ok', act = null) {
  const root = document.getElementById('toast-root');
  while (root.children.length >= 2) root.firstElementChild.remove();
  // "Desfazer" vale só para o último registro
  if (act) root.querySelectorAll('.toast-act').forEach((b) => b.closest('.toast').remove());
  const el = document.createElement('div');
  el.className = `toast ${kind === 'err' ? 'err' : ''}`;
  el.innerHTML = `${icon(kind === 'err' ? 'alert' : 'check')}<span>${esc(msg)}</span>${act ? `<button type="button" class="toast-act" data-action="${act.action}" data-id="${act.id}">${act.label}</button>` : ''}`;
  root.appendChild(el);
  // com "Desfazer", o aviso fica mais tempo e não some com o mouse em cima
  let t = setTimeout(() => el.remove(), act ? 10000 : 3400);
  if (act) { el.addEventListener('mouseenter', () => clearTimeout(t)); el.addEventListener('mouseleave', () => { t = setTimeout(() => el.remove(), 4000); }); }
}
function audit(action, detail, companyId = Auth.company()?.id) { DB.log(Auth.user()?.id, companyId, action, detail); DB.save(); }
function go(route) {
  if (location.hash === `#/${route}`) { state.route = route; closeDrawer(); render(); window.scrollTo(0, 0); }
  else location.hash = `#/${route}`;
}

/* ---------- gavetas ---------- */
let fieldSeq = 0;
/* liga o rótulo ao primeiro campo (input/select/textarea) e a dica via aria-describedby */
const field = (label, input, hint = '') => {
  const id = `f${++fieldSeq}`;
  const linked = input.replace(/<(input|select|textarea)\b(?![^>]*\bid=)/, `<$1 id="${id}"${hint ? ` aria-describedby="${id}-h"` : ''}`);
  return `<div class="field"><label for="${id}">${label}</label>${linked}${hint ? `<span class="hint" id="${id}-h">${hint}</span>` : ''}</div>`;
};

const DRAWERS = {
  move(d) {
    const c = Auth.company();
    const items = DB.itemsOf(c.id).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const isIn = d.type === 'entrada';
    const groups = Object.entries(CATEGORIES).map(([k, cat]) => `<optgroup label="${cat.plural}">${items.filter((i) => i.category === k).map((i) => `<option value="${i.id}" ${i.id === d.itemId ? 'selected' : ''}>${esc(i.name)} — saldo ${i.qty}</option>`).join('')}</optgroup>`).join('');
    return {
      eyebrow: 'Movimentação', title: isIn ? 'Registrar entrada' : 'Registrar saída',
      sub: isIn ? 'Recebimento de nota fiscal, doação ou ajuste positivo.' : 'Consumo em bancada, descarte ou ajuste negativo.',
      submit: isIn ? 'Confirmar entrada' : 'Confirmar saída',
      body: `<div class="form">
        <div class="choice c2"><label><input type="radio" name="type" value="entrada" ${isIn ? 'checked' : ''}/>Entrada<span>soma ao saldo</span></label><label><input type="radio" name="type" value="saida" ${!isIn ? 'checked' : ''}/>Saída<span>subtrai do saldo</span></label></div>
        ${field('Item', `<select name="itemId" required ${d.itemId ? '' : 'autofocus'}><option value="">Selecione…</option>${groups}</select>`)}
        ${!isIn ? `<div id="lot-pick">${lotPicker(d.itemId, d.lot)}</div>` : ''}
        <div class="row">${field('Quantidade', `<input class="input mono" name="qty" type="number" min="1" step="1" required inputmode="numeric" ${d.itemId ? 'autofocus' : ''}/>`)}
          ${isIn ? field('Nota fiscal / origem', '<input class="input" name="note" placeholder="NF 31450"/>') : field(c.prefs.requireNote ? 'Destino / motivo *' : 'Destino / motivo', '<input class="input" name="note" placeholder="Bancada bioquímica"/>')}</div>
        ${isIn ? `<datalist id="lot-list">${d.itemId ? DB.lotsOf(d.itemId, { all: true }).filter((l) => l.lot).map((l) => `<option value="${esc(l.lot)}"></option>`).join('') : ''}</datalist><div class="row">${field('Lote', '<input class="input mono" name="lot" placeholder="opcional" list="lot-list"/>', 'Lote novo fica separado; lote já existente soma ao saldo dele')}${field('Validade', '<input class="input" name="expiry" type="date"/>')}</div>` : ''}
        <div class="readback" id="move-preview"></div>
      </div>`,
      after: updateMovePreview,
    };
  },

  adjust(d) {
    const i = DB.item(d.itemId);
    const lots = DB.lotsOf(i.id, { all: true });
    const opts = (lots.length ? lots : [{ lot: '', qty: 0, expiry: null }]).map((l) => `<option value="${esc(l.lot)}" ${l.lot === (d.lot ?? lots.find((x) => x.qty > 0)?.lot) ? 'selected' : ''}>${esc(l.lot || 'sem lote')} — saldo ${l.qty}${l.expiry ? ` — vence ${fmtDate(l.expiry)}` : ''}</option>`).join('');
    return {
      eyebrow: 'Inventário', title: 'Ajustar pela contagem', sub: `${esc(i.name)}. Informe quanto há na prateleira; o sistema lança a diferença e guarda o motivo.`, submit: 'Registrar ajuste',
      body: `<div class="form">
        ${field('Lote', `<select name="lot">${opts}</select>`)}
        <div class="row">${field('Quantidade contada', '<input class="input mono" name="counted" type="number" min="0" step="1" required inputmode="numeric" autofocus/>')}
          ${field('Motivo *', '<input class="input" name="note" required placeholder="Contagem semanal, quebra, vencido descartado…"/>')}</div>
        <p class="muted" style="margin:0;font-size:12.5px">O lançamento original não é apagado. O ajuste aparece no histórico com o motivo e quem fez.</p>
      </div>`,
    };
  },

  'item-form'() {
    return {
      eyebrow: 'Cadastro', title: 'Novo item', sub: 'O código é gerado pela categoria.', submit: 'Cadastrar',
      body: `<div class="form">
        <div class="choice"><label><input type="radio" name="category" value="reagente" checked/>Reagente<span>bioquímica, kits</span></label><label><input type="radio" name="category" value="teste"/>Teste rápido<span>imunocromatográficos</span></label><label><input type="radio" name="category" value="insumo"/>Insumo<span>consumíveis</span></label></div>
        ${field('Nome', '<input class="input" name="name" required placeholder="Ex.: Glicose GOD-PAP" autofocus/>')}
        <div class="row">${field('Fabricante', '<input class="input" name="maker" required placeholder="Labtest"/>')}${field('Apresentação', '<input class="input" name="unit" required placeholder="frasco 500 mL"/>')}</div>
        <div class="row r3">${field('Estoque mínimo', '<input class="input mono" name="min" type="number" min="0" value="2" required/>')}${field('Armazenamento', `<select name="temp">${STORAGE_TEMPS.map((t) => `<option>${t}</option>`).join('')}</select>`)}${field('Local', '<input class="input" name="location" placeholder="Geladeira 1"/>')}</div>
        <div class="label">Primeiro lote (opcional)</div>
        <div class="row r3">${field('Lote', '<input class="input mono" name="lot" placeholder="LT2401-A"/>')}${field('Validade', '<input class="input" name="expiry" type="date"/>')}${field('Qtd. inicial', '<input class="input mono" name="qty" type="number" min="0" value="0"/>')}</div>
      </div>`,
    };
  },

  item(d) {
    const i = DB.item(d.itemId);
    const c = Auth.company();
    const moves = DB.movesOf(c.id).filter((m) => m.itemId === i.id).slice(0, 12);
    const lots = DB.lotsOf(i.id);
    const lvl = expiryLevel(i, c.prefs.expiryAlertDays), dd = daysUntil(i.expiry);
    return {
      eyebrow: `${i.code} · ${CATEGORIES[i.category].label}`, title: esc(i.name),
      body: `<section class="readout" style="grid-template-columns:1fr 1fr;margin-bottom:20px">
          <div class="cell"><div class="label">Saldo</div><div class="fig" style="font-size:36px">${fmt(i.qty)}<small>${esc(i.unit)}</small></div><div class="foot">mínimo ${i.min}</div></div>
          <div class="cell"><div class="label">Próximo a vencer</div><div class="fig" style="font-size:24px">${i.expiry ? fmtDate(i.expiry) : '—'}</div><div class="foot">${lvl === 'none' ? 'sem validade' : lvl === 'crit' ? `<span class="tag crit">vencido há ${-dd} dias</span>` : lvl === 'warn' ? `<span class="tag warn">vence em ${dd} dias</span>` : `${dd} dias restantes`}</div></div>
        </section>
        <div class="label" style="margin-bottom:6px">Lotes em estoque</div>
        <div class="panel" style="margin-bottom:20px">${lots.length ? `<table class="t"><thead><tr><th>Lote</th><th>Validade</th><th class="r">Saldo</th></tr></thead><tbody>${lots.map((l, n) => `<tr><td class="mono">${esc(l.lot || 'sem lote')}${n === 0 && lots.length > 1 ? ' <span class="tag info">usar primeiro</span>' : ''}</td><td>${l.expiry ? `<span class="mono">${fmtDate(l.expiry)}</span>${daysUntil(l.expiry) < 0 ? ' <span class="tag crit">vencido</span>' : daysUntil(l.expiry) <= c.prefs.expiryAlertDays ? ` <span class="tag warn">${daysUntil(l.expiry)} d</span>` : ''}` : '<span class="muted">—</span>'}</td><td class="r mono">${l.qty}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Sem saldo.</div>'}</div>
        <dl class="dl" style="grid-template-columns:130px 1fr;margin-bottom:20px"><dt>Fabricante</dt><dd>${esc(i.maker)}</dd><dt>Armazenamento</dt><dd>${esc(i.temp)} · ${esc(i.location)}</dd><dt>Cadastrado em</dt><dd>${fmtDate(i.createdAt)}</dd></dl>
        <div class="label" style="margin-bottom:6px">Últimas movimentações</div>
        <div class="panel">${moves.length ? `<table class="t"><tbody>${moves.map((m) => { const d = DB.delta(m), k = MOVE_KIND[m.type]; return `<tr class="${m.reversedBy ? 'reversed' : ''}"><td><span class="dir ${d > 0 ? 'in' : 'out'}">${icon(k.ico)}${k.label}</span></td><td class="r mono ${d > 0 ? 'qty-in' : 'qty-out'}">${d > 0 ? '+' : '−'}${m.qty}</td><td class="mono muted">${esc(m.lot || '')}</td><td class="mono muted">${fmtDateTime(m.date)}</td><td>${esc(DB.user(m.userId)?.name || '')}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">Sem movimentações.</div>'}</div>`,
      foot: Auth.can('estoque.movimentar') ? `<button type="button" class="btn ghost" data-action="open-adjust" data-id="${i.id}" style="margin-right:auto">${icon('sliders')}Ajustar pela contagem</button><button type="button" class="btn" data-action="open-move" data-type="saida" data-id="${i.id}">${icon('out')}Saída</button><button type="button" class="btn primary" data-action="open-move" data-type="entrada" data-id="${i.id}">${icon('in')}Entrada</button>` : '<button type="button" class="btn" data-action="close-drawer">Fechar</button>',
    };
  },

  company() {
    const c = Auth.company();
    const f = (name, label) => field(label, `<input class="input" name="${name}" value="${esc(c[name])}" required/>`);
    return { eyebrow: 'Empresa', title: 'Dados cadastrais', sub: esc(c.name),
      body: `<div class="form">${f('name', 'Nome fantasia')}${f('legal', 'Razão social')}<div class="row">${f('cnpj', 'CNPJ')}${f('phone', 'Telefone')}</div>${f('address', 'Endereço')}<div class="row">${f('city', 'Cidade — UF')}${f('email', 'E-mail')}</div>${f('rt', 'Responsável técnico')}${f('license', 'Licença sanitária')}</div>` };
  },

  invite() {
    return { eyebrow: 'Equipe', title: 'Convidar pessoa', sub: 'Ela recebe um e-mail para criar a senha.', submit: 'Enviar convite',
      body: `<div class="form">${field('Nome', '<input class="input" name="name" required autofocus/>')}${field('E-mail', '<input class="input" name="email" type="email" required/>')}
        <div class="field"><span class="flabel">Papel</span><div class="choice">${['gestor', 'tecnico', 'leitor'].map((r, i) => `<label><input type="radio" name="role" value="${r}" ${i === 1 ? 'checked' : ''}/>${ROLES[r].label}<span>${ROLES[r].desc}</span></label>`).join('')}</div></div></div>` };
  },

  'company-admin'(d) {
    const c = DB.company(d.companyId);
    const open = DB.openInvoices(c.id);
    return {
      eyebrow: 'Plataforma · empresa cliente', title: esc(c.name), sub: `${esc(c.cnpj)} · cliente desde ${fmtDate(c.since)}`, submit: 'Salvar alterações',
      body: `<div class="form">
        <div class="field"><span class="flabel">Situação do acesso</span><div class="choice">${Object.entries(COMPANY_STATUS).map(([k, s]) => `<label><input type="radio" name="status" value="${k}" ${c.status === k ? 'checked' : ''}/>${s.label}<span>${s.desc}</span></label>`).join('')}</div></div>
        ${field('Motivo exibido no login', `<input class="input" name="suspendReason" value="${esc(c.suspendReason || '')}" placeholder="Ex.: fatura de novembro em aberto"/>`, 'Aparece para os usuários quando o acesso não está ativo.')}
        <div class="panel"><div class="panel-head"><h3>Pagamento</h3><div class="right">${open.length ? `<span class="tag crit">${open.length} em aberto · ${brl(open.reduce((a, f) => a + f.amount, 0))}</span>` : '<span class="tag ok">em dia</span>'}</div></div>
          <div class="panel-body">${c.status !== 'ativa' ? `<p style="margin:0 0 12px;color:var(--ink-2)">Recebeu o pagamento por fora do sistema? Confirme para dar baixa ${open.length ? 'nas faturas em aberto' : ''} e liberar o acesso na hora.</p><button type="button" class="btn accent" data-action="release-company" data-id="${c.id}">${icon('check')}Confirmar pagamento e liberar acesso</button>` : '<p class="muted" style="margin:0">Acesso ativo.</p>'}
          <p class="muted" style="margin:12px 0 0;font-size:12.5px">${icon('lock', 'sw')} Dados de cartão não ficam visíveis para a equipe BioFlux.</p></div></div>
        ${field('Plano', `<select name="plan">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}" ${c.plan === k ? 'selected' : ''}>${p.name} — ${brl(p.price)}/mês</option>`).join('')}</select>`)}
        <div><div class="label" style="margin-bottom:4px">Módulos liberados</div>${Object.entries(MODULES).map(([k, m]) => `<div class="setting"><div class="txt"><b>${m.label}</b><span>${m.desc}</span></div><span class="switch"><input type="checkbox" name="mod_${k}" aria-label="${m.label}" ${c.modules[k] ? 'checked' : ''}/><span></span></span></div>`).join('')}</div>
      </div>`,
    };
  },

  'new-company'() {
    return { eyebrow: 'Plataforma', title: 'Nova empresa', sub: 'Cria a empresa e o acesso do gestor. Começa aguardando pagamento.', submit: 'Criar empresa',
      body: `<div class="form">${field('Nome fantasia', '<input class="input" name="name" required autofocus/>')}
        <div class="row">${field('CNPJ', '<input class="input mono" name="cnpj" required placeholder="00.000.000/0000-00"/>')}${field('Cidade — UF', '<input class="input" name="city" required/>')}</div>
        ${field('Plano', `<select name="plan">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}">${p.name} — ${brl(p.price)}/mês</option>`).join('')}</select>`)}
        <label class="check-inline"><span class="switch"><input type="checkbox" name="activeNow"/><span></span></span>Liberar acesso agora (pagamento já recebido)</label>
        <div class="label">Gestor responsável</div><div class="row">${field('Nome', '<input class="input" name="gName" required/>')}${field('E-mail', '<input class="input" name="gEmail" type="email" required/>')}</div></div>` };
  },

  'new-admin'() {
    return { eyebrow: 'Equipe BioFlux', title: 'Adicionar administrador geral', sub: 'Poderá liberar e bloquear empresas, mas não gerir a equipe nem a cobrança.', submit: 'Adicionar',
      body: `<div class="form">${field('Nome', '<input class="input" name="name" required autofocus/>')}${field('E-mail', '<input class="input" name="email" type="email" required placeholder="nome@bioflux.app"/>')}</div>` };
  },
};

function updateMovePreview() {
  const form = $drawer.querySelector('form');
  const box = document.getElementById('move-preview');
  if (!form || !box) return;
  const item = DB.item(form.itemId.value);
  if (!item) { box.style.gridTemplateColumns = '1fr'; box.innerHTML = '<span class="muted">Selecione um item para ver o saldo.</span>'; return; }
  box.style.gridTemplateColumns = '';
  const qty = parseInt(form.qty.value, 10) || 0;
  const isIn = form.type.value === 'entrada';
  const lot = (form.lot?.value || '').trim();
  const lotQty = DB.lotsOf(item.id, { all: true }).find((l) => l.lot === lot)?.qty || 0;
  const next = isIn ? item.qty + qty : item.qty - qty;
  const short = !isIn && qty > lotQty;
  const lvl = next < 0 || short ? 'crit' : next <= item.min ? 'warn' : 'ok';
  box.innerHTML = `<div><div class="label">Saldo atual</div><div class="v">${item.qty}</div></div><span class="muted">→</span>
    <div><div class="label">Após registro</div><div class="v" style="color:${lvl === 'crit' ? 'var(--crit)' : 'inherit'}">${next}</div></div>
    <div style="text-align:right">${lvl === 'crit' ? '<span class="tag crit">saldo insuficiente</span>' : lvl === 'warn' ? '<span class="tag warn">abaixo do mínimo</span>' : '<span class="tag ok">ok</span>'}<div class="mono muted" style="font-size:11.5px;margin-top:4px">${isIn ? (lot ? `lote ${esc(lot)}${lotQty ? ` · já tem ${lotQty}` : ' · novo'}` : 'sem lote') : `lote ${esc(lot || 'sem lote')} · ${lotQty} disp.`}</div></div>`;
}

/* ---------- validação ---------- */
function fail(form, name, msg) {
  const el = form.elements[name];
  const node = el?.closest ? el : el?.[0];
  const f = node?.closest('.field');
  if (f) {
    f.classList.add('error');
    f.querySelector('.err')?.remove();
    f.insertAdjacentHTML('beforeend', `<span class="err">${esc(msg)}</span>`);
    node.focus?.();
  } else toast(msg, 'err');
  return false;
}
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e).trim());
function validCNPJ(v) {
  const n = String(v).replace(/\D/g, '');
  if (n.length !== 14 || /^(\d)\1+$/.test(n)) return false;
  const calc = (len) => { let s = 0, p = len - 7; for (let i = 0; i < len; i++) { s += +n[i] * p--; if (p < 2) p = 9; } const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === +n[12] && calc(13) === +n[13];
}
function maskCNPJ(v) {
  const n = v.replace(/\D/g, '').slice(0, 14);
  return n.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2');
}
function maskPhone(v) {
  const n = v.replace(/\D/g, '').slice(0, 11);
  if (n.length <= 10) return n.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2');
  return n.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2');
}
const emailTaken = (e) => DB.data.users.some((u) => u.email.toLowerCase() === String(e).trim().toLowerCase());

/* ---------- envio de formulários ---------- */
const SUBMIT = {
  async login(form) {
    try { await Auth.login(form.email.value, form.password.value); state.loginError = ''; if (!Auth.restricted()) maybeAutoBackup(); go(Auth.restricted() ? 'eu' : Auth.isPlatform() ? 'plataforma' : 'visao-geral'); }
    catch (e) { state.loginError = e.message; render(); }
  },

  async 'owner-setup'(form) {
    if (DB.ownerReady()) return;
    const name = form.name.value.trim(), email = form.email.value.trim(), p1 = form.password.value, p2 = form.password2.value;
    let err = '';
    if (name.split(/\s+/).length < 2) err = 'Informe nome e sobrenome.';
    else if (!validEmail(email)) err = 'E-mail inválido.';
    else if (!validPassword(p1)) err = 'A senha precisa de 8+ caracteres, com letras e números.';
    else if (p1 !== p2) err = 'As senhas não coincidem.';
    if (err) { state.loginError = err; render(); return; }
    const o = DB.user('u_owner');
    o.name = name; o.email = email; o.passHash = await sha256(p1 + o.id);
    DB.log(o.id, null, 'Conta do proprietário criada', email); DB.save();
    await Auth.login(email, p1); state.loginError = ''; go('plataforma');
  },

  async signup() {
    const st = state.signup, d = st.data, e = {};
    if (st.step === 1) {
      if (!d.company?.trim()) e.company = 'Informe o nome fantasia';
      if (!d.legal?.trim()) e.legal = 'Informe a razão social';
      if (!validCNPJ(d.cnpj || '')) e.cnpj = 'CNPJ inválido';
      else if (DB.data.companies.some((c) => c.cnpj.replace(/\D/g, '') === d.cnpj.replace(/\D/g, ''))) e.cnpj = 'Já existe uma conta com este CNPJ';
      if ((d.phone || '').replace(/\D/g, '').length < 10) e.phone = 'Telefone com DDD';
      if (!d.address?.trim()) e.address = 'Informe o endereço';
      if (!d.city?.trim()) e.city = 'Informe cidade e UF';
    } else if (st.step === 2) {
      if (!d.name?.trim() || d.name.trim().split(/\s+/).length < 2) e.name = 'Informe nome e sobrenome';
      if (!validEmail(d.email || '')) e.email = 'E-mail inválido';
      else if (emailTaken(d.email)) e.email = 'Este e-mail já tem conta';
      if (!d.password || d.password.length < 8 || !/[A-Za-z]/.test(d.password) || !/\d/.test(d.password)) e.password = 'Use 8+ caracteres com letras e números';
      if (d.password2 !== d.password) e.password2 = 'As senhas não coincidem';
    } else if (st.step === 3) {
      if (!d.acceptTerms) e.acceptTerms = 'Obrigatório para criar a conta';
      if (!d.acceptPrivacy) e.acceptPrivacy = 'Obrigatório para criar a conta';
      if (!d.representative) e.representative = 'Obrigatório para criar a conta';
    }
    st.errors = e;
    if (Object.keys(e).length) { render(); document.querySelector('.field.error input, .checkbox.error input')?.focus(); return; }
    if (st.step < 3) { st.step++; render(); window.scrollTo(0, 0); return; }

    // cria empresa (aguardando pagamento) + gestor com senha em hash + registro de consentimento
    const now = new Date().toISOString();
    const cid = 'c_' + Math.random().toString(36).slice(2, 8);
    const uid2 = 'u_' + Math.random().toString(36).slice(2, 8);
    const consent = { at: now, terms: TERMS_VERSION, privacy: TERMS_VERSION, marketing: !!d.marketing, representative: true };
    DB.data.companies.push({
      id: cid, name: d.company.trim(), legal: d.legal.trim(), cnpj: maskCNPJ(d.cnpj), city: d.city.trim(), address: d.address.trim(), phone: d.phone, email: d.email.trim(),
      rt: `${d.name.trim()}${d.role ? ' — ' + d.role.trim() : ''}`, license: '—', plan: d.plan, status: 'pendente', since: now,
      modules: Object.fromEntries(Object.keys(MODULES).map((k) => [k, true])), card: null,
      prefs: { expiryAlertDays: 30, autoBackup: 'diario', lastBackup: null },
      suspendReason: 'Cadastro novo — aguardando o primeiro pagamento', signup: consent,
    });
    DB.data.users.push({ id: uid2, name: d.name.trim(), email: d.email.trim(), role: 'gestor', companyId: cid, active: true, passHash: await sha256(d.password + uid2), consent });
    DB.data.invoices.push({ id: 'f_' + Math.random().toString(36).slice(2, 8), companyId: cid, number: `BF-${now.slice(0, 7).replace('-', '')}-${cid.slice(2, 5).toUpperCase()}`, date: now, amount: PLANS[d.plan].price, status: 'em aberto' });
    DB.log(uid2, cid, 'Conta criada', `Aceite dos Termos v${TERMS_VERSION} e da Privacidade v${TERMS_VERSION}${d.marketing ? ' · aceitou e-mails' : ''}`);
    DB.save();
    st.step = 4; st.doneAt = now; st.data = { company: d.company, email: d.email, plan: d.plan };
    render(); window.scrollTo(0, 0);
  },

  move(form) {
    const c = Auth.company();
    const qty = parseInt(form.qty.value, 10);
    const type = form.type.value;
    const item = DB.item(form.itemId.value);
    if (!item) return fail(form, 'itemId', 'Escolha o item');
    if (!qty || qty < 1) return fail(form, 'qty', 'Informe uma quantidade inteira maior que zero');
    const lot = (form.lot?.value || '').trim();
    if (type === 'saida') {
      const l = DB.lotsOf(item.id).find((x) => x.lot === lot);
      if (!l) return fail(form, 'itemId', 'Este item não tem saldo para dar saída');
      if (qty > l.qty) return fail(form, 'qty', `Saldo insuficiente no lote — disponível: ${l.qty}`);
      if (c.prefs.blockExpired && l.expiry && daysUntil(l.expiry) < 0) return fail(form, 'lot', 'Lote vencido: saída bloqueada nas preferências');
      if (c.prefs.requireNote && !form.note.value.trim()) return fail(form, 'note', 'Informe o destino ou motivo');
    }
    if (type === 'entrada' && form.expiry?.value && daysUntil(form.expiry.value + 'T12:00:00') < 0 && !confirm('A validade informada já passou. Registrar mesmo assim?')) return;
    let m;
    try { m = DB.move(c.id, { itemId: item.id, type, qty, note: form.note.value.trim(), lot, expiry: form.expiry?.value }, Auth.user().id); }
    catch (e) { return fail(form, 'qty', e.message); }
    closeDrawer(); render();
    maybeAutoBackup();
    toast(`${type === 'entrada' ? 'Entrada' : 'Saída'} de ${qty} · ${item.name}${lot ? ` · lote ${lot}` : ''} · saldo ${item.qty}`, 'ok', { label: 'Desfazer', action: 'undo-move', id: m.id });
  },

  adjust(form) {
    const c = Auth.company();
    const counted = parseInt(form.counted.value, 10);
    if (!(counted >= 0)) return fail(form, 'counted', 'Informe a quantidade contada (0 ou mais)');
    if (!form.note.value.trim()) return fail(form, 'note', 'Informe o motivo do ajuste');
    const item = DB.item(state.drawer.itemId);
    let m;
    try { m = DB.adjust(c.id, item.id, form.lot.value, counted, form.note.value.trim(), Auth.user().id); }
    catch (e) { return fail(form, 'counted', e.message); }
    audit('Ajuste de inventário', `${item.name} · lote ${m.lot || 'sem lote'} · ${m.sign > 0 ? '+' : '−'}${m.qty} · ${m.note}`);
    closeDrawer(); render();
    toast(`Ajuste de ${m.sign > 0 ? '+' : '−'}${m.qty} · ${item.name} · saldo ${item.qty}`, 'ok', { label: 'Desfazer', action: 'undo-move', id: m.id });
  },

  'item-form'(form) {
    const c = Auth.company();
    const v = Object.fromEntries(new FormData(form));
    if (!v.name.trim()) return fail(form, 'name', 'Informe o nome');
    if (DB.itemsOf(c.id).some((i) => i.name.toLowerCase() === v.name.trim().toLowerCase())) return fail(form, 'name', 'Já existe um item com este nome');
    if (!v.maker.trim()) return fail(form, 'maker', 'Informe o fabricante');
    if (!v.unit.trim()) return fail(form, 'unit', 'Informe a apresentação');
    const plan = PLANS[c.plan];
    if (DB.itemsOf(c.id).length >= plan.items) return toast(`Limite de ${plan.items} itens do plano ${plan.name}`, 'err');
    const item = DB.addItem(c.id, {
      name: v.name.trim(), category: v.category, maker: v.maker.trim(), unit: v.unit.trim(),
      min: Math.max(0, parseInt(v.min, 10) || 0), temp: v.temp, location: v.location.trim() || '—',
      lot: v.lot.trim() || '—', expiry: v.expiry ? new Date(v.expiry + 'T12:00:00').toISOString() : null,
    });
    const q = parseInt(v.qty, 10) || 0;
    if (q > 0) DB.move(c.id, { itemId: item.id, type: 'entrada', qty: q, note: 'Saldo inicial', lot: v.lot.trim(), expiry: v.expiry }, Auth.user().id);
    state.stock.tab = 'itens'; closeDrawer(); go('estoque');
    toast(`${item.code} · ${item.name} cadastrado`);
  },

  company(form) {
    const c = Auth.company();
    const v = Object.fromEntries(new FormData(form));
    for (const [k, val] of Object.entries(v)) if (!val.trim()) return fail(form, k, 'Campo obrigatório');
    Object.assign(c, Object.fromEntries(Object.entries(v).map(([k, val]) => [k, val.trim()])));
    audit('Dados da empresa atualizados', c.name);
    closeDrawer(); render(); toast('Dados da empresa salvos');
  },

  invite(form) {
    const c = Auth.company();
    const v = Object.fromEntries(new FormData(form));
    if (!v.name.trim()) return fail(form, 'name', 'Informe o nome');
    if (!validEmail(v.email)) return fail(form, 'email', 'E-mail inválido');
    if (emailTaken(v.email)) return fail(form, 'email', 'Este e-mail já tem acesso');
    if (DB.usersOf(c.id).length >= PLANS[c.plan].users) return toast(`Limite de usuários do plano ${PLANS[c.plan].name}`, 'err');
    DB.data.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 8), name: v.name.trim(), email: v.email.trim(), role: v.role, companyId: c.id, active: true });
    audit('Usuário convidado', `${v.email} como ${ROLES[v.role].label}`);
    closeDrawer(); render(); toast(`Convite enviado para ${v.email}`);
  },

  'company-admin'(form) {
    const c = DB.company(state.drawer.companyId);
    const v = Object.fromEntries(new FormData(form));
    const changes = [];
    if (v.status !== c.status) changes.push(`Situação: ${COMPANY_STATUS[c.status].label} → ${COMPANY_STATUS[v.status].label}`);
    if (v.plan !== c.plan) changes.push(`Plano: ${PLANS[c.plan].name} → ${PLANS[v.plan].name}`);
    Object.keys(MODULES).forEach((k) => {
      const on = form.elements['mod_' + k].checked;
      if (on !== c.modules[k]) changes.push(`${MODULES[k].label}: ${on ? 'liberado' : 'bloqueado'}`);
      c.modules[k] = on;
    });
    const statusChanged = v.status !== c.status;
    c.status = v.status; c.plan = v.plan; c.suspendReason = v.status === 'ativa' ? '' : v.suspendReason.trim();
    if (changes.length) audit(statusChanged ? (v.status === 'ativa' ? 'Acesso liberado' : v.status === 'pendente' ? 'Aguardando pagamento' : 'Acesso bloqueado') : 'Configuração alterada', changes.join(' · '), c.id);
    DB.save(); closeDrawer(); render();
    toast(changes.length ? `${c.name}: ${changes.length} alteração(ões)` : 'Nada alterado');
  },

  'new-company'(form) {
    const v = Object.fromEntries(new FormData(form));
    for (const k of ['name', 'city', 'gName']) if (!v[k].trim()) return fail(form, k, 'Campo obrigatório');
    if (!validCNPJ(v.cnpj)) return fail(form, 'cnpj', 'CNPJ inválido');
    if (!validEmail(v.gEmail)) return fail(form, 'gEmail', 'E-mail inválido');
    if (emailTaken(v.gEmail)) return fail(form, 'gEmail', 'Este e-mail já tem acesso');
    const id = 'c_' + Math.random().toString(36).slice(2, 8);
    const active = form.elements.activeNow.checked;
    DB.data.companies.push({
      id, name: v.name.trim(), legal: v.name.trim(), cnpj: maskCNPJ(v.cnpj), city: v.city.trim(), address: '—', phone: '—', email: v.gEmail.trim(),
      rt: v.gName.trim(), license: '—', plan: v.plan, status: active ? 'ativa' : 'pendente', since: new Date().toISOString(),
      modules: Object.fromEntries(Object.keys(MODULES).map((k) => [k, true])), card: null,
      prefs: { expiryAlertDays: 30, autoBackup: 'diario', lastBackup: null }, suspendReason: active ? '' : 'Aguardando o primeiro pagamento',
    });
    if (!active) DB.data.invoices.push({ id: 'f_' + Math.random().toString(36).slice(2, 8), companyId: id, number: `BF-${new Date().toISOString().slice(0, 7).replace('-', '')}-${id.slice(2, 5).toUpperCase()}`, date: new Date().toISOString(), amount: PLANS[v.plan].price, status: 'em aberto' });
    DB.data.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 8), name: v.gName.trim(), email: v.gEmail.trim(), role: 'gestor', companyId: id, active: true });
    audit('Empresa criada', `${v.name} · gestor ${v.gEmail} · ${active ? 'ativa' : 'aguardando pagamento'}`, id);
    closeDrawer(); render(); toast(`${v.name} criada`);
  },

  'new-admin'(form) {
    if (!Auth.can('plataforma.equipe')) return toast('Somente o proprietário', 'err');
    const v = Object.fromEntries(new FormData(form));
    if (!v.name.trim()) return fail(form, 'name', 'Informe o nome');
    if (!validEmail(v.email)) return fail(form, 'email', 'E-mail inválido');
    if (emailTaken(v.email)) return fail(form, 'email', 'Este e-mail já tem acesso');
    DB.data.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 8), name: v.name.trim(), email: v.email.trim(), role: 'superadmin', companyId: null, active: true });
    audit('Administrador adicionado', `${v.name} (${v.email})`, null);
    closeDrawer(); render(); toast(`${v.name} agora é administrador geral`);
  },
};

/* ---------- ações ---------- */
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const todayISO = () => new Date().toISOString().slice(0, 10);

const ACTIONS = {
  'demo-login'(el) { const f = document.querySelector('[data-form=login]'); f.email.value = el.dataset.email; SUBMIT.login(f); },
  logout() { document.getElementById('toast-root').innerHTML = ''; Auth.logout(); state.loginError = ''; closeDrawer(); go('entrar'); },
  denied(el) { toast(el.dataset.tip, 'err'); },
  soon(el) { toast(`${el.dataset.msg}: depende da integração com o intermediador de pagamento`); },
  'close-drawer': closeDrawer,
  'doc-jump'(el) { document.getElementById('sec-' + el.dataset.id)?.scrollIntoView({ behavior: 'smooth' }); },

  'signup-back'() { state.signup.step--; state.signup.errors = {}; render(); },

  'chart-weeks'(el) { state.chartWeeks = +el.dataset.weeks; render(); },
  'chart-table'() { state.chartTable = !state.chartTable; render(); },
  'goto-alerts'() { Object.assign(state.stock, { tab: 'itens', alerts: true, cat: 'todos', q: '' }); go('estoque'); },
  'goto-moves'() { state.stock.tab = 'movs'; go('estoque'); },

  'stock-tab'(el) { state.stock.tab = el.dataset.tab; render(); },
  'stock-cat'(el) { state.stock.cat = el.dataset.cat; render(); },
  'move-type'(el) { state.stock.moveType = el.dataset.type; render(); },
  'me-tab'(el) { state.meTab = el.dataset.tab; render(); },
  'cfg-tab'(el) { state.cfgTab = el.dataset.tab; render(); },
  'admin-tab'(el) { state.adminTab = el.dataset.tab; go('plataforma'); },

  'open-move'(el) { if (Auth.can('estoque.movimentar')) openDrawer('move', { type: el.dataset.type, itemId: el.dataset.id }); },
  'open-item-form'() { openDrawer('item-form'); },
  'open-adjust'(el) { if (Auth.can('estoque.movimentar')) openDrawer('adjust', { itemId: el.dataset.id }); },
  'undo-move'(el) { reverseMove(el.dataset.id, 'Desfeito logo após o registro', true); el.closest('.toast')?.remove(); },
  'reverse-move'(el) {
    const m = DB.data.movements.find((x) => x.id === el.dataset.id);
    const it = DB.item(m.itemId);
    const why = prompt(`Estornar ${m.type === 'entrada' ? 'entrada' : 'saída'} de ${m.qty} · ${it.name}${m.lot ? ` (lote ${m.lot})` : ''}?\nO lançamento original continua no histórico. Motivo:`, 'Lançamento errado');
    if (why === null) return;
    reverseMove(m.id, why.trim() || 'Estorno', false);
  },
  'open-item'(el) { openDrawer('item', { itemId: el.dataset.id }); },
  'open-company-form'() { openDrawer('company'); },
  'open-invite'() { openDrawer('invite'); },
  'open-company-admin'(el) { openDrawer('company-admin', { companyId: el.dataset.id }); },
  'open-new-company'() { openDrawer('new-company'); },
  'open-new-admin'() { openDrawer('new-admin'); },
  'enter-company'(el) { Auth.setContext(el.dataset.id); go('visao-geral'); toast(`Visualizando ${DB.company(el.dataset.id).name}`); },

  'release-company'(el) {
    const c = DB.company(el.dataset.id);
    const open = DB.openInvoices(c.id);
    const total = open.reduce((a, f) => a + f.amount, 0);
    if (!confirm(`Confirmar o recebimento${open.length ? ` de ${brl(total)}` : ''} e liberar o acesso de ${c.name}?`)) return;
    DB.settleAndRelease(c.id, `manual:${Auth.user().id}`);
    audit('Pagamento confirmado e acesso liberado', `${open.length ? `${open.length} fatura(s) · ${brl(total)} · ` : ''}baixa manual`, c.id);
    closeDrawer(); render(); toast(`${c.name} liberada`);
  },

  'export-csv'() {
    const c = Auth.company();
    const rows = [['codigo', 'nome', 'categoria', 'fabricante', 'apresentacao', 'lote', 'validade', 'saldo', 'minimo', 'local', 'armazenamento']];
    DB.itemsOf(c.id).forEach((i) => rows.push([i.code, i.name, CATEGORIES[i.category].label, i.maker, i.unit, i.lot, i.expiry ? i.expiry.slice(0, 10) : '', i.qty, i.min, i.location, i.temp]));
    download(`bioflux-estoque-${slug(c.name)}-${todayISO()}.csv`, '﻿' + rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
    toast('Planilha exportada');
  },
  'backup-now'() {
    runBackup(Auth.company(), 'Download manual');
    render(); toast('Backup salvo na pasta Downloads');
  },
  'pay-invoice'(el) {
    if (!Auth.can('financeiro.pagar')) return toast(Auth.check('financeiro.pagar').reason, 'err');
    const f = DB.data.invoices.find((x) => x.id === el.dataset.id);
    const c = DB.company(f.companyId);
    f.status = 'paga'; f.paidAt = new Date().toISOString(); f.settledBy = 'online';
    audit('Fatura paga', `${f.number} · ${brl(f.amount)} · online`, c.id);
    if (c.status !== 'ativa' && !DB.openInvoices(c.id).length) {
      c.status = 'ativa'; c.suspendReason = ''; Auth.lift();
      audit('Acesso liberado automaticamente', 'Pagamento confirmado', c.id);
      DB.save(); go('visao-geral'); toast('Pagamento confirmado. Acesso liberado!');
      return;
    }
    DB.save(); render(); toast(`Fatura ${f.number} paga (simulação)`);
  },
  'invoice-pdf'() { toast('PDF da fatura: depende da integração com o intermediador'); },
  'request-plan'(el) { audit('Mudança de plano solicitada', PLANS[el.dataset.plan].name); toast(`Pedido de mudança para ${PLANS[el.dataset.plan].name} enviado`); },

  'lgpd-export'() {
    const u = Auth.user();
    const data = { titular: { nome: u.name, email: u.email, papel: ROLES[u.role].label, empresa: DB.company(u.companyId)?.name || 'BioFlux' }, consentimentos: u.consent || DB.company(u.companyId)?.signup || null, registrosDeAuditoria: DB.data.audit.filter((a) => a.userId === u.id), geradoEm: new Date().toISOString() };
    download(`bioflux-meus-dados-${todayISO()}.json`, JSON.stringify(data, null, 2), 'application/json');
    audit('Exportação de dados pessoais (LGPD)', u.email);
    toast('Arquivo com seus dados baixado');
  },
  'lgpd-delete'() {
    if (!confirm('Solicitar a exclusão da sua conta? O encarregado de dados responde em até 15 dias.')) return;
    const u = Auth.user();
    DB.data.privacyRequests.unshift({ id: 'p_' + Math.random().toString(36).slice(2, 8), userId: u.id, type: 'exclusao', status: 'aberta', date: new Date().toISOString() });
    audit('Solicitação de exclusão (LGPD)', u.email);
    render(); toast('Solicitação registrada');
  },
  'lgpd-close'(el) {
    const r = DB.data.privacyRequests.find((x) => x.id === el.dataset.id);
    r.status = 'concluida';
    audit('Solicitação LGPD atendida', DB.user(r.userId)?.email || '', DB.user(r.userId)?.companyId);
    render(); toast('Solicitação marcada como atendida');
  },

  'reset-demo'() {
    if (!Auth.isOwner() || !confirm('Apagar todas as empresas, itens e movimentações? Sua conta de proprietário é mantida.')) return;
    DB.reset(); Auth.session.userId = 'u_owner'; Auth.session.companyId = null; Auth.persist();
    state.route = 'plataforma'; render(); toast('Dados apagados');
  },
};

const CHANGES = {
  context(el) { Auth.setContext(el.value); render(); },
  'stock-alerts'(el) { state.stock.alerts = el.checked; render(); },
  'user-role'(el) {
    const u = DB.user(el.dataset.id); const old = u.role; u.role = el.value;
    audit('Papel alterado', `${u.name}: ${ROLES[old].label} → ${ROLES[u.role].label}`, u.companyId);
    render(); toast(`${u.name} agora é ${ROLES[u.role].label}`);
  },
  'user-active'(el) {
    const u = DB.user(el.dataset.id);
    if (u.role === 'superadmin' && !Auth.isOwner()) { el.checked = !el.checked; return toast('Somente o proprietário', 'err'); }
    u.active = el.checked;
    audit(u.active ? 'Acesso liberado' : 'Acesso bloqueado', u.name, u.companyId);
    render(); toast(`${u.name}: acesso ${u.active ? 'liberado' : 'bloqueado'}`);
  },
  'payments-master'(el) {
    if (!Auth.can('plataforma.pagamentos')) { el.checked = !el.checked; return toast('Somente o proprietário', 'err'); }
    const on = el.checked;
    if (!confirm(on ? 'Ativar a cobrança online? Os clientes passarão a ver faturas e poderão pagar pelo sistema.' : 'Desativar a cobrança online? Pagamentos voltam a ser confirmados manualmente.')) { el.checked = !on; return; }
    DB.data.platform.paymentsEnabled = on; DB.data.platform.paymentsChangedAt = new Date().toISOString();
    audit(on ? 'Cobrança online ativada' : 'Cobrança online desativada', 'Chave do proprietário', null);
    render(); toast(on ? 'Cobrança online ativada' : 'Cobrança online desativada');
  },
  'auto-backup'(el) { Auth.company().prefs.autoBackup = el.value; audit('Backup automático', el.options[el.selectedIndex].text); render(); toast('Backup automático atualizado'); },
  'pref-expiry'(el) { Auth.company().prefs.expiryAlertDays = +el.value; DB.save(); toast(`Alerta de validade: ${el.value} dias`); },
  'pref-flag'(el) { Auth.company().prefs[el.dataset.key] = el.checked; DB.save(); toast('Preferência salva'); },
  'backup-restore'(el) {
    const file = el.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!confirm(`Restaurar ${data.items?.length ?? 0} itens e ${data.movements?.length ?? 0} movimentações? Os dados atuais serão substituídos.`)) return;
        DB.importCompany(Auth.company().id, data);
        audit('Backup restaurado', file.name); render(); toast('Backup restaurado');
      } catch (e) { toast(e.message || 'Arquivo inválido', 'err'); }
    };
    reader.readAsText(file);
  },
};

/* ---------- eventos ---------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = ACTIONS[el.dataset.action];
  if (fn) { e.preventDefault(); hideTip(); fn(el); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el);
  if (e.target.dataset.su) onSignupField(e.target, true);
  if (e.target.closest('[data-form=move]')) {
    if (e.target.name === 'type') { openDrawer('move', { type: e.target.value, itemId: e.target.form.itemId.value }); return; }
    if (e.target.name === 'itemId') {
      const box = document.getElementById('lot-pick');
      if (box) box.innerHTML = lotPicker(e.target.value);
      const dl = document.getElementById('lot-list');
      if (dl) dl.innerHTML = DB.lotsOf(e.target.value, { all: true }).filter((l) => l.lot).map((l) => `<option value="${esc(l.lot)}"></option>`).join('');
      e.target.form.qty.focus();
    }
    updateMovePreview();
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  el.closest('.field')?.classList.remove('error');
  el.closest('.field')?.querySelector('.err')?.remove();
  if (el.dataset.su) onSignupField(el, false);
  if (el.dataset.input === 'stock-q') {
    state.stock.q = el.value;
    const pos = el.selectionStart; render();
    const again = document.querySelector('[data-input=stock-q]'); again.focus(); again.setSelectionRange(pos, pos);
  }
  if (el.closest('[data-form=move]')) {
    if (el.name === 'lot' && el.form.expiry && !el.form.expiry.value) {
      const known = DB.lotsOf(el.form.itemId.value, { all: true }).find((l) => l.lot && l.lot === el.value.trim());
      if (known?.expiry) el.form.expiry.value = known.expiry.slice(0, 10);
    }
    updateMovePreview();
  }
});

function onSignupField(el, committed) {
  const k = el.dataset.su;
  const d = state.signup.data;
  if (el.type === 'checkbox') {
    d[k] = el.checked; delete state.signup.errors[k];
    const box = el.closest('.checkbox');
    box?.classList.remove('error'); box?.querySelector('.err')?.previousElementSibling?.remove(); box?.querySelector('.err')?.remove();
    return;
  }
  if (el.type === 'radio') { if (el.checked) d[k] = el.value; return; }
  if (k === 'cnpj') { el.value = maskCNPJ(el.value); }
  if (k === 'phone') { el.value = maskPhone(el.value); }
  d[k] = el.value;
  delete state.signup.errors[k];
  if (k === 'password') {
    const bar = document.querySelector('.strength');
    if (bar) bar.className = `strength s${passwordScore(el.value)}`;
  }
}

document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  SUBMIT[form.dataset.form]?.(form);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.drawer) return closeDrawer();
  if (e.key === 'Tab' && state.drawer) return trapFocus(e);
  if (!Auth.session || state.drawer || Auth.restricted() || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  if (PUBLIC_ROUTES.includes(state.route)) return;
  const nav = NAV.find((n) => n.key === e.key);
  if (nav) go(nav.id);
  if ((e.key === 'e' || e.key === 's') && Auth.can('estoque.movimentar') && state.route !== 'plataforma') openDrawer('move', { type: e.key === 'e' ? 'entrada' : 'saida' });
});

/* tooltips */
function showTip(html, x, y) {
  $tip.innerHTML = html; $tip.hidden = false;
  const r = $tip.getBoundingClientRect();
  $tip.style.left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x - r.width / 2)) + 'px';
  $tip.style.top = (y - r.height - 12 < 8 ? y + 18 : y - r.height - 12) + 'px';
}
function hideTip() { $tip.hidden = true; }
document.addEventListener('mousemove', (e) => {
  const bar = e.target.closest('.hit');
  if (bar && Auth.session) {
    const w = weekly(Auth.company().id, state.chartWeeks)[+bar.dataset.week];
    const f = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    return showTip(`<div class="tt-title">${f(w.from)} – ${f(w.to)}</div><div class="tt-row"><i class="sw" style="background:var(--s-in)"></i>Entradas<b>${w.in}</b></div><div class="tt-row"><i class="sw" style="background:var(--s-out)"></i>Saídas<b>${w.out}</b></div>`, e.clientX, e.clientY);
  }
  const t = e.target.closest('[data-tip]');
  if (t) { const r = t.getBoundingClientRect(); return showTip(esc(t.dataset.tip), r.left + r.width / 2, r.top); }
  hideTip();
});

/* rotas */
function syncRoute() {
  const id = location.hash.replace(/^#\/?/, '') || (Auth.session ? 'visao-geral' : 'entrar');
  if (id === 'criar-conta' && state.route !== 'criar-conta' && state.signup.step === 4) state.signup = blankSignup();
  if (Auth.session && (id === 'entrar' || id === 'criar-conta')) { location.replace('#/' + (Auth.isPlatform() ? 'plataforma' : 'visao-geral')); return; }
  state.route = id;
  if (state.drawer) closeDrawer();
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', syncRoute);

DB.load();
Auth.restore();
syncRoute();
