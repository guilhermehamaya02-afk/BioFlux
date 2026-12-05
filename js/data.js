/* ==========================================================================
   Camada de dados (protótipo): persistência em localStorage.
   A interface fala só com `DB` — trocar por uma API REST depois é local.
   ========================================================================== */

const STORE_KEY = 'bioflux:v3';
const DATA_VERSION = 3;
const TERMS_VERSION = '1.0';
const TERMS_DATE = '2026-12-05';
const DAY = 86400000;

const CATEGORIES = {
  reagente: { label: 'Reagente', plural: 'Reagentes', cls: 'cat-reagente', color: 'var(--c1)' },
  teste: { label: 'Teste rápido', plural: 'Testes rápidos', cls: 'cat-teste', color: 'var(--c2)' },
  insumo: { label: 'Insumo', plural: 'Insumos', cls: 'cat-insumo', color: 'var(--c3)' },
};

/* situação do acesso de uma empresa cliente */
const COMPANY_STATUS = {
  ativa: { label: 'Ativa', tag: 'ok', desc: 'Usuários entram normalmente' },
  pendente: { label: 'Aguardando pagamento', tag: 'warn', desc: 'Libera ao confirmar o pagamento' },
  suspensa: { label: 'Bloqueada', tag: 'crit', desc: 'Login bloqueado pela equipe BioFlux' },
};

const STORAGE_TEMPS = ['2–8 °C', '15–30 °C', '−20 °C', 'Ambiente'];

const PLANS = {
  essencial: { name: 'Essencial', price: 189, items: 150, users: 3 },
  profissional: { name: 'Profissional', price: 349, items: 600, users: 10 },
  rede: { name: 'Rede', price: 790, items: 3000, users: 40 },
};

/* módulos que o administrador geral liga/desliga por empresa */
const MODULES = {
  movimentacao: { label: 'Movimentação de estoque', desc: 'Registrar entradas e saídas' },
  cadastro: { label: 'Cadastro de itens', desc: 'Criar e editar reagentes, testes e insumos' },
  financeiro: { label: 'Financeiro', desc: 'Plano, faturas e forma de pagamento' },
  backup: { label: 'Backup e restauração', desc: 'Exportar e importar dados da empresa' },
  exportacao: { label: 'Exportação de relatórios', desc: 'Baixar planilhas CSV do estoque' },
};

const uid = (p) => p + '_' + Math.random().toString(36).slice(2, 9);

/* base limpa: nenhuma empresa, nenhum dado — só a conta do proprietário,
   cujo e-mail e senha são definidos no primeiro acesso */
function seed(owner) {
  return {
    version: DATA_VERSION, createdAt: new Date().toISOString(),
    platform: { paymentsEnabled: false, paymentsChangedAt: null, gateway: null },
    companies: [],
    users: [owner || { id: 'u_owner', name: 'Proprietário BioFlux', email: '', role: 'proprietario', companyId: null, active: true, passHash: null }],
    items: [], movements: [], invoices: [], privacyRequests: [], audit: [],
  };
}

const DB = {
  data: null,
  load() {
    try { this.data = JSON.parse(localStorage.getItem(STORE_KEY)); } catch { this.data = null; }
    if (!this.data || this.data.version !== DATA_VERSION) { this.data = seed(); this.save(); }
    return this.data;
  },
  save() { localStorage.setItem(STORE_KEY, JSON.stringify(this.data)); },
  // apaga tudo, mantendo a conta do proprietário
  reset() { this.data = seed(this.user('u_owner')); this.save(); },
  ownerReady() { const o = this.user('u_owner'); return !!(o && o.email && o.passHash); },

  company(id) { return this.data.companies.find((c) => c.id === id); },
  user(id) { return this.data.users.find((u) => u.id === id); },
  item(id) { return this.data.items.find((i) => i.id === id); },
  itemsOf(cid) { return this.data.items.filter((i) => i.companyId === cid); },
  movesOf(cid) { return this.data.movements.filter((m) => m.companyId === cid).sort((a, b) => b.date.localeCompare(a.date)); },
  usersOf(cid) { return this.data.users.filter((u) => u.companyId === cid); },
  invoicesOf(cid) { return this.data.invoices.filter((f) => f.companyId === cid).sort((a, b) => b.date.localeCompare(a.date)); },

  log(userId, companyId, action, detail) {
    this.data.audit.unshift({ id: uid('a'), date: new Date().toISOString(), userId, companyId, action, detail });
  },

  addItem(cid, fields) {
    const items = this.itemsOf(cid);
    const prefix = fields.category === 'reagente' ? 'RG' : fields.category === 'teste' ? 'TR' : 'IN';
    const n = items.filter((i) => i.code.startsWith(prefix)).length + 101;
    const item = { id: uid('i'), companyId: cid, code: `${prefix}-${String(n).padStart(4, '0')}`, qty: 0, createdAt: new Date().toISOString(), ...fields };
    this.data.items.push(item);
    this.save();
    return item;
  },

  move(cid, { itemId, type, qty, note, lot, expiry }, userId) {
    const item = this.item(itemId);
    if (!item || item.companyId !== cid) throw new Error('Item inválido');
    if (type === 'saida' && qty > item.qty) throw new Error(`Saldo insuficiente (disponível: ${item.qty})`);
    item.qty += type === 'entrada' ? qty : -qty;
    if (type === 'entrada' && lot) item.lot = lot;
    if (type === 'entrada' && expiry) item.expiry = new Date(expiry + 'T12:00:00').toISOString();
    const m = { id: uid('m'), companyId: cid, itemId, type, qty, date: new Date().toISOString(), userId, note: note || '' };
    this.data.movements.push(m);
    this.save();
    return m;
  },

  platformStaff() { return this.data.users.filter((u) => !u.companyId); },
  openInvoices(cid) { return this.data.invoices.filter((f) => f.companyId === cid && f.status === 'em aberto'); },

  /* baixa das faturas em aberto e liberação do acesso */
  settleAndRelease(cid, how) {
    const c = this.company(cid);
    this.openInvoices(cid).forEach((f) => { f.status = 'paga'; f.paidAt = new Date().toISOString(); f.settledBy = how; });
    c.status = 'ativa'; c.suspendReason = '';
    this.save();
  },

  exportCompany(cid) {
    return {
      bioflux: 'backup', version: 1, exportedAt: new Date().toISOString(),
      company: this.company(cid), users: this.usersOf(cid), items: this.itemsOf(cid),
      movements: this.data.movements.filter((m) => m.companyId === cid),
    };
  },

  importCompany(cid, payload) {
    if (payload?.bioflux !== 'backup' || !Array.isArray(payload.items) || !Array.isArray(payload.movements)) {
      throw new Error('Arquivo não reconhecido como backup BioFlux');
    }
    if (payload.company?.id !== cid) throw new Error('Este backup pertence a outra empresa');
    this.data.items = this.data.items.filter((i) => i.companyId !== cid).concat(payload.items);
    this.data.movements = this.data.movements.filter((m) => m.companyId !== cid).concat(payload.movements);
    this.save();
  },
};
