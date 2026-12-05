/* ==========================================================================
   App — roteamento, eventos, gavetas e notificações
   ========================================================================== */

const NAV = [
  { id: 'visao-geral', label: 'Visão geral', ico: 'overview', key: '1', view: viewOverview },
  { id: 'estoque', label: 'Estoque', ico: 'flask', key: '2', view: viewStock },
  { id: 'eu', label: 'Eu', ico: 'building', key: '3', view: viewMe },
  { id: 'configuracao', label: 'Configuração', ico: 'sliders', key: '4', view: viewSettings },
];
const ADMIN_NAV = { id: 'plataforma', label: 'Plataforma', ico: 'shield', view: viewPlatform };

const state = {
  route: 'visao-geral',
  chartWeeks: 8,
  chartTable: false,
  stock: { tab: 'itens', cat: 'todos', q: '', alerts: false, moveType: 'todos' },
  meTab: 'empresa',
  cfgTab: 'backup',
  adminTab: 'empresas',
  loginError: '',
  drawer: null,
};

const $app = document.getElementById('app');
const $drawer = document.getElementById('drawer-root');
const $tip = document.getElementById('tooltip');

/* ---------- render ---------- */
function render() {
  if (!Auth.session) { $app.innerHTML = viewLogin(state.loginError); return; }
  const u = Auth.user();
  const c = Auth.company();
  const routes = Auth.isSuper() ? [...NAV, ADMIN_NAV] : NAV;
  const current = routes.find((r) => r.id === state.route) || NAV[0];
  state.route = current.id;

  const navItem = (r) => `<a class="nav-item ${r.id === state.route ? 'active' : ''}" href="#/${r.id}" ${r.id === state.route ? 'aria-current="page"' : ''}>${icon(r.ico)}<span>${r.label}</span>${r.key ? `<span class="kbd">${r.key}</span>` : ''}</a>`;

  $app.innerHTML = `
  <div class="shell">
    <aside class="sidebar">
      <div class="brand"><span class="brand-mark">${icon('flask')}</span><div><div class="brand-name">Bio<b>Flux</b></div><div class="brand-sub">estoque bioquímico</div></div></div>
      <nav class="nav" aria-label="Principal">
        <div class="nav-label">Laboratório</div>
        ${NAV.map(navItem).join('')}
        ${Auth.isSuper() ? `<div class="nav-label">Administração</div>${navItem(ADMIN_NAV)}` : ''}
      </nav>
      <div class="sidebar-foot">
        <div class="who">
          <span class="avatar">${initials(u.name)}</span>
          <div style="min-width:0"><div class="who-name">${esc(u.name)}</div><div class="who-role">${ROLES[u.role].label}</div></div>
          <button class="icon-btn" data-action="logout" data-tip="Sair" aria-label="Sair">${icon('logout')}</button>
        </div>
      </div>
    </aside>
    <main class="main">
      <header class="topbar">
        <div class="crumbs">${state.route === 'plataforma' ? 'BioFlux' : esc(c.name)} <span>/</span> <b>${current.label}</b></div>
        <div class="topbar-right">
          ${Auth.isSuper() && state.route !== 'plataforma' ? `
          <label class="context-switch"><span class="tag">Suporte</span>
            <select data-change="context" aria-label="Empresa em visualização">${DB.data.companies.map((x) => `<option value="${x.id}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}${x.status !== 'ativa' ? ' (suspensa)' : ''}</option>`).join('')}</select>
          </label>` : `<span class="badge ${ROLES[u.role].badge}">${ROLES[u.role].label}</span>`}
        </div>
      </header>
      <div class="page">
        ${Auth.isSuper() && state.route !== 'plataforma' ? `<div class="notice">${icon('eye')}<div>Você está vendo <b>${esc(c.name)}</b> como administrador geral. Ações aqui ficam registradas na auditoria.</div></div>` : ''}
        ${current.view(state)}
      </div>
    </main>
  </div>`;
}

function renderDrawer() {
  const d = state.drawer;
  if (!d) { $drawer.innerHTML = ''; return; }
  const def = DRAWERS[d.kind](d);
  $drawer.innerHTML = `
    <div class="scrim" data-action="close-drawer"></div>
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <form data-form="${d.kind}" novalidate style="display:contents">
        <div class="drawer-head"><div><h2 id="drawer-title">${def.title}</h2>${def.sub ? `<p>${def.sub}</p>` : ''}</div>
          <button type="button" class="icon-btn" data-action="close-drawer" aria-label="Fechar">${icon('close')}</button></div>
        <div class="drawer-body">${def.body}</div>
        ${def.foot !== false ? `<div class="drawer-foot">${def.foot || `<button type="button" class="btn" data-action="close-drawer">Cancelar</button><button type="submit" class="btn primary">${def.submit || 'Salvar'}</button>`}</div>` : ''}
      </form>
    </aside>`;
  const first = $drawer.querySelector('[autofocus]') || $drawer.querySelector('input:not([type=hidden]):not([type=radio]), select');
  first?.focus();
  def.after?.();
}

function openDrawer(kind, data = {}) { state.drawer = { kind, ...data }; renderDrawer(); }
function closeDrawer() { state.drawer = null; renderDrawer(); }

function toast(msg, kind = 'ok') {
  const el = document.createElement('div');
  el.className = `toast ${kind === 'err' ? 'err' : ''}`;
  el.innerHTML = `${icon(kind === 'err' ? 'alert' : 'check')}<span>${esc(msg)}</span>`;
  const root = document.getElementById('toast-root');
  while (root.children.length >= 2) root.firstElementChild.remove();
  root.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function audit(action, detail, companyId = Auth.company()?.id) { DB.log(Auth.user().id, companyId, action, detail); DB.save(); }

/* ---------- gavetas ---------- */
const field = (label, input, hint = '') => `<div class="field"><label>${label}</label>${input}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;

const DRAWERS = {
  move(d) {
    const c = Auth.company();
    const items = DB.itemsOf(c.id).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const isIn = d.type === 'entrada';
    const groups = Object.entries(CATEGORIES).map(([k, cat]) => `<optgroup label="${cat.plural}">${items.filter((i) => i.category === k).map((i) => `<option value="${i.id}" ${i.id === d.itemId ? 'selected' : ''}>${esc(i.name)} — ${i.qty} ${esc(i.unit)}</option>`).join('')}</optgroup>`).join('');
    return {
      title: isIn ? 'Registrar entrada' : 'Registrar saída',
      sub: isIn ? 'Recebimento de nota fiscal, doação ou ajuste positivo.' : 'Consumo em bancada, descarte ou ajuste negativo.',
      submit: isIn ? 'Confirmar entrada' : 'Confirmar saída',
      body: `<div class="form">
        <div class="choice two">
          <label><input type="radio" name="type" value="entrada" ${isIn ? 'checked' : ''}/>Entrada<span>soma ao saldo</span></label>
          <label><input type="radio" name="type" value="saida" ${!isIn ? 'checked' : ''}/>Saída<span>subtrai do saldo</span></label>
        </div>
        ${field('Item', `<select name="itemId" required><option value="">Selecione…</option>${groups}</select>`)}
        <div class="form-row">
          ${field('Quantidade', '<input class="input mono" name="qty" type="number" min="1" step="1" required inputmode="numeric" autofocus/>')}
          ${isIn ? field('Nota fiscal / origem', '<input class="input" name="note" placeholder="NF 31450"/>') : field(c.prefs.requireNote ? 'Destino / motivo *' : 'Destino / motivo', '<input class="input" name="note" placeholder="Bancada bioquímica"/>')}
        </div>
        ${isIn ? `<div class="form-row">${field('Lote', '<input class="input mono" name="lot" placeholder="opcional"/>', 'Atualiza o lote vigente')}${field('Validade', '<input class="input" name="expiry" type="date"/>')}</div>` : ''}
        <div class="preview" id="move-preview"></div>
      </div>`,
      after: updateMovePreview,
    };
  },

  'item-form'() {
    return {
      title: 'Cadastrar item', sub: 'O código é gerado automaticamente pela categoria.', submit: 'Cadastrar',
      body: `<div class="form">
        <div class="choice">
          <label><input type="radio" name="category" value="reagente" checked/>Reagente<span>bioquímica, kits</span></label>
          <label><input type="radio" name="category" value="teste"/>Teste rápido<span>imunocromatográficos</span></label>
          <label><input type="radio" name="category" value="insumo"/>Insumo<span>consumíveis em geral</span></label>
        </div>
        ${field('Nome', '<input class="input" name="name" required placeholder="Ex.: Glicose GOD-PAP" autofocus/>')}
        <div class="form-row">${field('Fabricante', '<input class="input" name="maker" required placeholder="Labtest"/>')}${field('Apresentação', '<input class="input" name="unit" required placeholder="frasco 500 mL"/>')}</div>
        <div class="form-row three">
          ${field('Estoque mínimo', '<input class="input mono" name="min" type="number" min="0" value="2" required/>')}
          ${field('Armazenamento', `<select name="temp">${STORAGE_TEMPS.map((t) => `<option>${t}</option>`).join('')}</select>`)}
          ${field('Local', '<input class="input" name="location" placeholder="Geladeira 1"/>')}
        </div>
        <div class="nav-label" style="padding-left:0">Primeiro lote (opcional)</div>
        <div class="form-row three">
          ${field('Lote', '<input class="input mono" name="lot" placeholder="LT2401-A"/>')}
          ${field('Validade', '<input class="input" name="expiry" type="date"/>')}
          ${field('Qtd. inicial', '<input class="input mono" name="qty" type="number" min="0" value="0"/>')}
        </div>
      </div>`,
    };
  },

  item(d) {
    const i = DB.item(d.itemId);
    const c = Auth.company();
    const moves = DB.movesOf(c.id).filter((m) => m.itemId === i.id).slice(0, 12);
    return {
      title: esc(i.name), sub: `${esc(i.code)} · ${CATEGORIES[i.category].label}`,
      body: `
        <div class="grid g-2" style="margin-bottom:18px">
          <div class="card kpi" style="box-shadow:none"><div class="kpi-label">Saldo</div><div class="kpi-value">${fmt(i.qty)}<small>${esc(i.unit)}</small></div><div class="kpi-foot">mínimo ${i.min}</div></div>
          <div class="card kpi" style="box-shadow:none"><div class="kpi-label">Validade do lote</div><div class="kpi-value" style="font-size:18px">${i.expiry ? fmtDate(i.expiry) : '—'}</div><div class="kpi-foot">${expiryNote(i, c.prefs.expiryAlertDays)}</div></div>
        </div>
        <dl class="dl" style="grid-template-columns:130px 1fr;margin-bottom:20px">
          <dt>Lote vigente</dt><dd class="num">${esc(i.lot)}</dd>
          <dt>Fabricante</dt><dd>${esc(i.maker)}</dd>
          <dt>Armazenamento</dt><dd>${esc(i.temp)} · ${esc(i.location)}</dd>
          <dt>Cadastrado em</dt><dd>${fmtDate(i.createdAt)}</dd>
        </dl>
        <div class="nav-label" style="padding-left:0">Últimas movimentações</div>
        <ul class="alert-list">${moves.map((m) => `<li><span class="mov-dir ${m.type === 'entrada' ? 'in' : 'out'}">${icon(m.type === 'entrada' ? 'in' : 'out')}</span><div class="alert-txt"><b>${m.type === 'entrada' ? 'Entrada' : 'Saída'} de ${m.qty}</b><div>${fmtDateTime(m.date)} · ${esc(DB.user(m.userId)?.name || '')}${m.note ? ' · ' + esc(m.note) : ''}</div></div></li>`).join('') || '<li class="muted">Sem movimentações.</li>'}</ul>`,
      foot: Auth.can('estoque.movimentar') ? `<button type="button" class="btn" data-action="open-move" data-type="saida" data-id="${i.id}">${icon('out')}Saída</button><button type="button" class="btn primary" data-action="open-move" data-type="entrada" data-id="${i.id}">${icon('in')}Entrada</button>` : `<button type="button" class="btn" data-action="close-drawer">Fechar</button>`,
    };
  },

  company() {
    const c = Auth.company();
    const f = (name, label) => field(label, `<input class="input" name="${name}" value="${esc(c[name])}" required/>`);
    return {
      title: 'Dados da empresa', sub: esc(c.name),
      body: `<div class="form">${f('name', 'Nome fantasia')}${f('legal', 'Razão social')}<div class="form-row">${f('cnpj', 'CNPJ')}${f('phone', 'Telefone')}</div>${f('address', 'Endereço')}<div class="form-row">${f('city', 'Cidade — UF')}${f('email', 'E-mail')}</div>${f('rt', 'Responsável técnico')}${f('license', 'Licença sanitária')}</div>`,
    };
  },

  invite() {
    return {
      title: 'Convidar pessoa', sub: 'Ela receberá um e-mail para criar a senha.', submit: 'Enviar convite',
      body: `<div class="form">${field('Nome', '<input class="input" name="name" required autofocus/>')}${field('E-mail', '<input class="input" name="email" type="email" required/>')}
        <div class="field"><label>Papel</label><div class="choice">${['gestor', 'tecnico', 'leitor'].map((r, i) => `<label><input type="radio" name="role" value="${r}" ${i === 1 ? 'checked' : ''}/>${ROLES[r].label}<span>${ROLES[r].desc}</span></label>`).join('')}</div></div></div>`,
    };
  },

  'company-admin'(d) {
    const c = DB.company(d.companyId);
    return {
      title: esc(c.name), sub: `${esc(c.cnpj)} · cliente desde ${fmtDate(c.since)}`,
      body: `<div class="form">
        <div class="field"><label>Situação do acesso</label><div class="choice two">
          <label><input type="radio" name="status" value="ativa" ${c.status === 'ativa' ? 'checked' : ''}/>Ativa<span>usuários entram normalmente</span></label>
          <label><input type="radio" name="status" value="suspensa" ${c.status !== 'ativa' ? 'checked' : ''}/>Suspensa<span>login bloqueado</span></label></div></div>
        ${field('Motivo da suspensão', `<input class="input" name="suspendReason" value="${esc(c.suspendReason || '')}" placeholder="Ex.: inadimplência"/>`, 'Mostrado para os usuários na tela de login')}
        ${field('Plano', `<select name="plan">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}" ${c.plan === k ? 'selected' : ''}>${p.name} — ${brl(p.price)}/mês</option>`).join('')}</select>`)}
        <div class="nav-label" style="padding-left:0">Módulos liberados</div>
        <div>${Object.entries(MODULES).map(([k, m]) => `<div class="setting"><div class="txt"><b>${m.label}</b><span>${m.desc}</span></div><span class="switch"><input type="checkbox" name="mod_${k}" ${c.modules[k] ? 'checked' : ''}/><span></span></span></div>`).join('')}</div>
      </div>`,
      submit: 'Salvar alterações',
    };
  },

  'new-company'() {
    return {
      title: 'Nova empresa', sub: 'Cria a empresa e o acesso do gestor responsável.', submit: 'Criar e liberar acesso',
      body: `<div class="form">
        ${field('Nome fantasia', '<input class="input" name="name" required autofocus/>')}
        <div class="form-row">${field('CNPJ', '<input class="input mono" name="cnpj" required placeholder="00.000.000/0000-00"/>')}${field('Cidade — UF', '<input class="input" name="city" required/>')}</div>
        ${field('Plano', `<select name="plan">${Object.entries(PLANS).map(([k, p]) => `<option value="${k}">${p.name} — ${brl(p.price)}/mês</option>`).join('')}</select>`)}
        <div class="nav-label" style="padding-left:0">Gestor responsável</div>
        <div class="form-row">${field('Nome', '<input class="input" name="gName" required/>')}${field('E-mail', '<input class="input" name="gEmail" type="email" required/>')}</div>
      </div>`,
    };
  },
};

function expiryNote(i, alertDays) {
  const lvl = expiryLevel(i, alertDays), d = daysUntil(i.expiry);
  if (lvl === 'none') return 'sem validade';
  if (lvl === 'crit') return `<span class="badge crit">vencido há ${-d} dias</span>`;
  if (lvl === 'warn') return `<span class="badge warn">vence em ${d} dias</span>`;
  return `${d} dias restantes`;
}

function go(route) {
  if (location.hash === `#/${route}`) { state.route = route; closeDrawer(); render(); window.scrollTo(0, 0); }
  else location.hash = `#/${route}`;
}

function updateMovePreview() {
  const form = $drawer.querySelector('form');
  const box = document.getElementById('move-preview');
  if (!form || !box) return;
  const item = DB.item(form.itemId.value);
  const qty = parseInt(form.qty.value, 10) || 0;
  const type = form.type.value;
  if (!item) { box.innerHTML = '<span class="muted">Selecione um item para ver o saldo.</span>'; return; }
  const next = type === 'entrada' ? item.qty + qty : item.qty - qty;
  const lvl = next < 0 ? 'crit' : next <= item.min ? 'warn' : 'ok';
  box.innerHTML = `<div><div class="muted">Saldo atual</div><div class="num">${item.qty}</div></div>
    <div class="muted">→</div>
    <div><div class="muted">Após registro</div><div class="num" style="color:${lvl === 'crit' ? 'var(--brick)' : 'inherit'}">${next}</div></div>
    <div style="margin-left:auto;text-align:right">${lvl === 'crit' ? '<span class="badge crit">saldo insuficiente</span>' : lvl === 'warn' ? '<span class="badge warn">abaixo do mínimo</span>' : '<span class="badge ok">ok</span>'}<div class="item-meta" style="margin-top:4px">lote ${esc(item.lot)}</div></div>`;
}

/* ---------- validação ---------- */
function fail(form, name, msg) {
  const el = form.elements[name];
  const f = (el?.closest ? el : el?.[0])?.closest('.field');
  if (f) {
    f.classList.add('error');
    f.querySelector('.err')?.remove();
    f.insertAdjacentHTML('beforeend', `<span class="err">${esc(msg)}</span>`);
    (el.focus ? el : el[0]).focus?.();
  } else toast(msg, 'err');
  return false;
}

/* ---------- envio de formulários ---------- */
const SUBMIT = {
  login(form) {
    try { Auth.login(form.email.value); state.loginError = ''; go('visao-geral'); return; }
    catch (e) { state.loginError = e.message; }
    render();
  },

  move(form) {
    const c = Auth.company();
    const qty = parseInt(form.qty.value, 10);
    const type = form.type.value;
    const item = DB.item(form.itemId.value);
    if (!item) return fail(form, 'itemId', 'Escolha o item');
    if (!qty || qty < 1) return fail(form, 'qty', 'Informe uma quantidade inteira maior que zero');
    if (type === 'saida' && qty > item.qty) return fail(form, 'qty', `Saldo insuficiente — disponível: ${item.qty}`);
    if (type === 'saida' && c.prefs.blockExpired && daysUntil(item.expiry) < 0) return fail(form, 'itemId', 'Lote vencido: saída bloqueada nas preferências');
    if (type === 'saida' && c.prefs.requireNote && !form.note.value.trim()) return fail(form, 'note', 'Informe o destino ou motivo');
    DB.move(c.id, { itemId: item.id, type, qty, note: form.note.value.trim(), lot: form.lot?.value.trim(), expiry: form.expiry?.value }, Auth.user().id);
    closeDrawer(); render();
    toast(`${type === 'entrada' ? 'Entrada' : 'Saída'} de ${qty} · ${item.name}`);
  },

  'item-form'(form) {
    const c = Auth.company();
    const v = Object.fromEntries(new FormData(form));
    if (!v.name.trim()) return fail(form, 'name', 'Informe o nome');
    if (DB.itemsOf(c.id).some((i) => i.name.toLowerCase() === v.name.trim().toLowerCase())) return fail(form, 'name', 'Já existe um item com este nome');
    if (!v.maker.trim()) return fail(form, 'maker', 'Informe o fabricante');
    if (!v.unit.trim()) return fail(form, 'unit', 'Informe a apresentação');
    const plan = PLANS[c.plan];
    if (DB.itemsOf(c.id).length >= plan.items) return toast(`Limite de ${plan.items} itens do plano ${plan.name} atingido`, 'err');
    const item = DB.addItem(c.id, {
      name: v.name.trim(), category: v.category, maker: v.maker.trim(), unit: v.unit.trim(),
      min: Math.max(0, parseInt(v.min, 10) || 0), temp: v.temp, location: v.location.trim() || '—',
      lot: v.lot.trim() || '—', expiry: v.expiry ? new Date(v.expiry + 'T12:00:00').toISOString() : null,
    });
    const q = parseInt(v.qty, 10) || 0;
    if (q > 0) DB.move(c.id, { itemId: item.id, type: 'entrada', qty: q, note: 'Saldo inicial' }, Auth.user().id);
    state.stock.tab = 'itens'; go('estoque');
    toast(`${item.code} · ${item.name} cadastrado`);
  },

  company(form) {
    const c = Auth.company();
    const v = Object.fromEntries(new FormData(form));
    for (const [k, val] of Object.entries(v)) { if (!val.trim()) return fail(form, k, 'Campo obrigatório'); }
    Object.assign(c, Object.fromEntries(Object.entries(v).map(([k, val]) => [k, val.trim()])));
    audit('Dados da empresa atualizados', c.name);
    closeDrawer(); render(); toast('Dados da empresa salvos');
  },

  invite(form) {
    const c = Auth.company();
    const v = Object.fromEntries(new FormData(form));
    if (!v.name.trim()) return fail(form, 'name', 'Informe o nome');
    if (!/^\S+@\S+\.\S+$/.test(v.email)) return fail(form, 'email', 'E-mail inválido');
    if (DB.data.users.some((u) => u.email.toLowerCase() === v.email.toLowerCase())) return fail(form, 'email', 'Este e-mail já tem acesso');
    if (DB.usersOf(c.id).length >= PLANS[c.plan].users) return toast(`Limite de usuários do plano ${PLANS[c.plan].name}`, 'err');
    DB.data.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 8), name: v.name.trim(), email: v.email.trim(), role: v.role, companyId: c.id, active: true });
    audit('Usuário convidado', `${v.email} como ${ROLES[v.role].label}`);
    closeDrawer(); render(); toast(`Convite enviado para ${v.email}`);
  },

  'company-admin'(form) {
    const c = DB.company(state.drawer.companyId);
    const v = Object.fromEntries(new FormData(form));
    const changes = [];
    if (v.status !== c.status) changes.push(v.status === 'ativa' ? 'Acesso reativado' : 'Empresa suspensa');
    if (v.plan !== c.plan) changes.push(`Plano: ${PLANS[c.plan].name} → ${PLANS[v.plan].name}`);
    Object.keys(MODULES).forEach((k) => {
      const on = form.elements['mod_' + k].checked;
      if (on !== c.modules[k]) changes.push(`${MODULES[k].label}: ${on ? 'liberado' : 'bloqueado'}`);
      c.modules[k] = on;
    });
    c.status = v.status; c.plan = v.plan; c.suspendReason = v.suspendReason.trim();
    if (changes.length) {
      const statusMsg = changes.find((x) => x === 'Acesso reativado' || x === 'Empresa suspensa') || null;
      audit(statusMsg || 'Configuração alterada', changes.filter((x) => x !== statusMsg).join(' · ') || v.suspendReason.trim() || c.name, c.id);
    }
    DB.save(); closeDrawer(); render(); toast(changes.length ? `${c.name}: ${changes.length} alteração(ões)` : 'Nada alterado');
  },

  'new-company'(form) {
    const v = Object.fromEntries(new FormData(form));
    for (const k of ['name', 'cnpj', 'city', 'gName']) if (!v[k].trim()) return fail(form, k, 'Campo obrigatório');
    if (!/^\S+@\S+\.\S+$/.test(v.gEmail)) return fail(form, 'gEmail', 'E-mail inválido');
    if (DB.data.users.some((u) => u.email.toLowerCase() === v.gEmail.toLowerCase())) return fail(form, 'gEmail', 'Este e-mail já tem acesso');
    const id = 'c_' + Math.random().toString(36).slice(2, 8);
    DB.data.companies.push({
      id, name: v.name.trim(), legal: v.name.trim(), cnpj: v.cnpj.trim(), city: v.city.trim(), address: '—', phone: '—', email: v.gEmail.trim(),
      rt: v.gName.trim(), license: '—', plan: v.plan, status: 'ativa', since: new Date().toISOString(),
      modules: Object.fromEntries(Object.keys(MODULES).map((k) => [k, true])), card: { brand: '—', last4: '0000', exp: '—' },
      prefs: { expiryAlertDays: 30, autoBackup: 'diario', lastBackup: new Date().toISOString() },
    });
    DB.data.users.push({ id: 'u_' + Math.random().toString(36).slice(2, 8), name: v.gName.trim(), email: v.gEmail.trim(), role: 'gestor', companyId: id, active: true });
    audit('Empresa criada', `${v.name} · gestor ${v.gEmail}`, id);
    closeDrawer(); render(); toast(`${v.name} criada — acesso liberado para ${v.gEmail}`);
  },
};

/* ---------- ações de clique ---------- */
function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const today = () => new Date().toISOString().slice(0, 10);

const ACTIONS = {
  'demo-login'(el) { const f = document.querySelector('[data-form=login]'); f.email.value = el.dataset.email; SUBMIT.login(f); },
  logout() { document.getElementById('toast-root').innerHTML = ''; Auth.logout(); state.loginError = ''; closeDrawer(); render(); },
  denied(el) { toast(el.dataset.tip, 'err'); },
  soon(el) { toast(`${el.dataset.msg}: disponível na integração com o gateway de pagamento`); },
  'close-drawer': closeDrawer,

  'chart-weeks'(el) { state.chartWeeks = +el.dataset.weeks; render(); },
  'chart-table'() { state.chartTable = !state.chartTable; render(); },
  'goto-alerts'() { Object.assign(state.stock, { tab: 'itens', alerts: true, cat: 'todos', q: '' }); go('estoque'); },
  'goto-moves'() { state.stock.tab = 'movs'; go('estoque'); },

  'stock-tab'(el) { state.stock.tab = el.dataset.tab; render(); },
  'stock-cat'(el) { state.stock.cat = el.dataset.cat; render(); },
  'move-type'(el) { state.stock.moveType = el.dataset.type; render(); },
  'me-tab'(el) { state.meTab = el.dataset.tab; render(); },
  'cfg-tab'(el) { state.cfgTab = el.dataset.tab; render(); },
  'admin-tab'(el) { state.adminTab = el.dataset.tab; render(); },

  'open-move'(el) { if (Auth.can('estoque.movimentar')) openDrawer('move', { type: el.dataset.type, itemId: el.dataset.id }); },
  'open-item-form'() { openDrawer('item-form'); },
  'open-item'(el) { openDrawer('item', { itemId: el.dataset.id }); },
  'open-company-form'() { openDrawer('company'); },
  'open-invite'() { openDrawer('invite'); },
  'open-company-admin'(el) { openDrawer('company-admin', { companyId: el.dataset.id }); },
  'open-new-company'() { openDrawer('new-company'); },
  'enter-company'(el) { Auth.setContext(el.dataset.id); go('visao-geral'); toast(`Visualizando ${DB.company(el.dataset.id).name}`); },

  'export-csv'() {
    const c = Auth.company();
    const rows = [['codigo', 'nome', 'categoria', 'fabricante', 'apresentacao', 'lote', 'validade', 'saldo', 'minimo', 'local', 'armazenamento']];
    DB.itemsOf(c.id).forEach((i) => rows.push([i.code, i.name, CATEGORIES[i.category].label, i.maker, i.unit, i.lot, i.expiry ? i.expiry.slice(0, 10) : '', i.qty, i.min, i.location, i.temp]));
    download(`bioflux-estoque-${slug(c.name)}-${today()}.csv`, '﻿' + rows.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n'), 'text/csv');
    toast('Planilha exportada');
  },
  'backup-now'() {
    const c = Auth.company();
    download(`bioflux-backup-${slug(c.name)}-${today()}.json`, JSON.stringify(DB.exportCompany(c.id), null, 2), 'application/json');
    c.prefs.lastBackup = new Date().toISOString();
    audit('Backup gerado', 'Download manual');
    render(); toast('Backup gerado e baixado');
  },
  'pay-invoice'(el) {
    const f = DB.data.invoices.find((x) => x.id === el.dataset.id);
    f.status = 'paga';
    audit('Fatura paga', `${f.number} · ${brl(f.amount)}`, f.companyId);
    render(); toast(`Fatura ${f.number} quitada (simulação)`);
  },
  'invoice-pdf'() { toast('PDF da fatura: disponível na integração com o gateway'); },
  'request-plan'(el) { audit('Mudança de plano solicitada', PLANS[el.dataset.plan].name); toast(`Pedido de mudança para ${PLANS[el.dataset.plan].name} enviado ao suporte`); },
  'reset-demo'() {
    if (!confirm('Apagar todos os dados deste navegador e recriar a demonstração?')) return;
    const uidKeep = Auth.user().id; DB.reset(); Auth.session.userId = uidKeep; Auth.session.companyId = DB.data.companies[0].id;
    render(); toast('Dados de demonstração restaurados');
  },
};

const CHANGES = {
  context(el) { Auth.setContext(el.value); render(); },
  'stock-alerts'(el) { state.stock.alerts = el.checked; render(); },
  'user-role'(el) {
    const u = DB.user(el.dataset.id);
    const old = u.role; u.role = el.value;
    audit('Papel alterado', `${u.name}: ${ROLES[old].label} → ${ROLES[u.role].label}`, u.companyId);
    render(); toast(`${u.name} agora é ${ROLES[u.role].label}`);
  },
  'user-active'(el) {
    const u = DB.user(el.dataset.id);
    u.active = el.checked;
    audit(u.active ? 'Acesso liberado' : 'Acesso bloqueado', u.name, u.companyId);
    render(); toast(`${u.name}: acesso ${u.active ? 'liberado' : 'bloqueado'}`);
  },
  'auto-backup'(el) { Auth.company().prefs.autoBackup = el.value; audit('Backup automático', el.options[el.selectedIndex].text); toast('Backup automático atualizado'); },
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

/* ---------- ligações de eventos ---------- */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.action];
  if (fn) { e.preventDefault(); hideTip(); fn(el); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el && CHANGES[el.dataset.change]) CHANGES[el.dataset.change](el);
  if (e.target.closest('[data-form=move]')) {
    if (e.target.name === 'type') { const f = e.target.form; openDrawer('move', { type: e.target.value, itemId: f.itemId.value }); return; }
    updateMovePreview();
  }
});
document.addEventListener('input', (e) => {
  const el = e.target;
  el.closest('.field')?.classList.remove('error');
  el.closest('.field')?.querySelector('.err')?.remove();
  if (el.dataset.input === 'stock-q') {
    state.stock.q = el.value;
    const pos = el.selectionStart; render();
    const again = document.querySelector('[data-input=stock-q]'); again.focus(); again.setSelectionRange(pos, pos);
  }
  if (el.closest('[data-form=move]')) updateMovePreview();
});
document.addEventListener('submit', (e) => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  SUBMIT[form.dataset.form]?.(form);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && state.drawer) return closeDrawer();
  if (!Auth.session || state.drawer || e.metaKey || e.ctrlKey || e.altKey) return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
  const nav = NAV.find((n) => n.key === e.key);
  if (nav) location.hash = `#/${nav.id}`;
  if ((e.key === 'e' || e.key === 's') && Auth.can('estoque.movimentar')) openDrawer('move', { type: e.key === 'e' ? 'entrada' : 'saida' });
});

/* tooltips: data-tip simples e barras do gráfico */
function showTip(html, x, y) {
  $tip.innerHTML = html; $tip.hidden = false;
  const r = $tip.getBoundingClientRect();
  $tip.style.left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x - r.width / 2)) + 'px';
  $tip.style.top = (y - r.height - 12 < 8 ? y + 18 : y - r.height - 12) + 'px';
}
function hideTip() { $tip.hidden = true; }
document.addEventListener('mousemove', (e) => {
  const bar = e.target.closest('.hit');
  if (bar) {
    const w = weekly(Auth.company().id, state.chartWeeks)[+bar.dataset.week];
    const f = (d) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
    return showTip(`<div class="tt-title">${f(w.from)} – ${f(w.to)}</div>
      <div class="tt-row"><i class="sw" style="background:var(--s-in)"></i>Entradas<b>${w.in}</b></div>
      <div class="tt-row"><i class="sw" style="background:var(--s-out)"></i>Saídas<b>${w.out}</b></div>`, e.clientX, e.clientY);
  }
  const t = e.target.closest('[data-tip]');
  if (t) { const r = t.getBoundingClientRect(); return showTip(esc(t.dataset.tip), r.left + r.width / 2, r.top); }
  hideTip();
});

/* rotas */
function syncRoute() {
  const id = location.hash.replace(/^#\/?/, '') || 'visao-geral';
  state.route = id;
  if (Auth.session) closeDrawer();
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', syncRoute);

/* inicialização */
DB.load();
Auth.restore();
syncRoute();
