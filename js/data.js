/* ==========================================================================
   Camada de dados (protótipo): persistência em localStorage.
   A interface fala só com `DB` — trocar por uma API REST depois é local.
   ========================================================================== */

const STORE_KEY = 'bioflux:v2';
const DATA_VERSION = 2;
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

/* gerador determinístico para dados de demonstração estáveis */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

const uid = (p) => p + '_' + Math.random().toString(36).slice(2, 9);

function seed() {
  const now = Date.now();
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const d = (offsetDays) => new Date(today.getTime() + offsetDays * DAY).toISOString();
  const allModules = Object.fromEntries(Object.keys(MODULES).map((k) => [k, true]));

  const companies = [
    {
      id: 'c_vitalis', name: 'Vitalis Análises Clínicas', legal: 'Vitalis Análises Clínicas Ltda.',
      cnpj: '12.345.678/0001-90', city: 'Campinas — SP', address: 'Rua Barão de Jaguara, 1120, Centro',
      phone: '(19) 3232-4410', email: 'contato@vitalis.lab', rt: 'Dra. Marina Lopes — CRBM 12.884',
      license: 'LF 3509.2024.118', plan: 'profissional', status: 'ativa', since: d(-410),
      modules: { ...allModules }, card: { brand: 'VISA', last4: '4821', exp: '08/28' },
      prefs: { expiryAlertDays: 45, autoBackup: 'diario', lastBackup: d(-1) },
    },
    {
      id: 'c_biocentro', name: 'BioCentro Diagnósticos', legal: 'BioCentro Diagnósticos S/S',
      cnpj: '98.765.432/0001-10', city: 'Belo Horizonte — MG', address: 'Av. Afonso Pena, 2300, Funcionários',
      phone: '(31) 3555-0192', email: 'adm@biocentro.med.br', rt: 'Dr. Carlos Mendes — CRF 22.310',
      license: 'LF 3106.2023.042', plan: 'essencial', status: 'ativa', since: d(-190),
      modules: { ...allModules, exportacao: false }, card: { brand: 'MC', last4: '1177', exp: '02/27' },
      prefs: { expiryAlertDays: 30, autoBackup: 'semanal', lastBackup: d(-5) },
    },
    {
      id: 'c_saolucas', name: 'Lab. Clínica São Lucas', legal: 'Clínica São Lucas Ltda.',
      cnpj: '45.120.880/0001-02', city: 'Curitiba — PR', address: 'Rua XV de Novembro, 870',
      phone: '(41) 3021-7788', email: 'lab@saolucas.com.br', rt: 'Dra. Júlia Reis — CRBM 9.402',
      license: 'LF 4106.2022.311', plan: 'essencial', status: 'suspensa', since: d(-520),
      modules: { ...allModules, financeiro: true, backup: false }, card: { brand: 'VISA', last4: '0093', exp: '11/25' },
      prefs: { expiryAlertDays: 30, autoBackup: 'desligado', lastBackup: d(-48) },
      suspendReason: 'Fatura de outubro em aberto há 35 dias',
    },
    {
      id: 'c_hemolab', name: 'HemoLab Análises', legal: 'HemoLab Análises Clínicas Ltda.',
      cnpj: '11.222.333/0001-81', city: 'Ribeirão Preto — SP', address: 'Av. Presidente Vargas, 1450',
      phone: '(16) 3610-2200', email: 'contato@hemolab.com.br', rt: 'Dr. Paulo Siqueira — CRBM 14.021',
      license: '—', plan: 'profissional', status: 'pendente', since: d(-1),
      modules: { ...allModules }, card: null,
      prefs: { expiryAlertDays: 30, autoBackup: 'diario', lastBackup: null },
      suspendReason: 'Cadastro novo — aguardando o primeiro pagamento',
      signup: { at: d(-1), terms: TERMS_VERSION, privacy: TERMS_VERSION, marketing: false, representative: true },
    },
  ];

  const users = [
    { id: 'u_owner', name: 'Proprietário BioFlux', email: 'dono@bioflux.app', role: 'proprietario', companyId: null, active: true },
    { id: 'u_root', name: 'Lucas Andrade', email: 'suporte@bioflux.app', role: 'superadmin', companyId: null, active: true },
    { id: 'u_marina', name: 'Marina Lopes', email: 'marina@vitalis.lab', role: 'gestor', companyId: 'c_vitalis', active: true },
    { id: 'u_rafael', name: 'Rafael Nunes', email: 'rafael@vitalis.lab', role: 'tecnico', companyId: 'c_vitalis', active: true },
    { id: 'u_ana', name: 'Ana Prado', email: 'ana@vitalis.lab', role: 'leitor', companyId: 'c_vitalis', active: true },
    { id: 'u_carlos', name: 'Carlos Mendes', email: 'carlos@biocentro.med.br', role: 'gestor', companyId: 'c_biocentro', active: true },
    { id: 'u_lia', name: 'Lia Fonseca', email: 'lia@biocentro.med.br', role: 'tecnico', companyId: 'c_biocentro', active: true },
    { id: 'u_julia', name: 'Júlia Reis', email: 'julia@saolucas.com.br', role: 'gestor', companyId: 'c_saolucas', active: true },
    { id: 'u_paulo', name: 'Paulo Siqueira', email: 'paulo@hemolab.com.br', role: 'gestor', companyId: 'c_hemolab', active: true },
  ];

  // [nome, categoria, unidade, fabricante, temp, mínimo, consumo diário médio, validade em dias]
  const catalog = [
    ['Glicose GOD-PAP', 'reagente', 'frasco 500 mL', 'Labtest', '2–8 °C', 4, 0.22, 140],
    ['Colesterol Total', 'reagente', 'frasco 250 mL', 'Labtest', '2–8 °C', 3, 0.15, 210],
    ['Triglicérides', 'reagente', 'frasco 250 mL', 'Labtest', '2–8 °C', 3, 0.13, 26],
    ['Ureia UV', 'reagente', 'kit 200 testes', 'Bioclin', '2–8 °C', 2, 0.08, 180],
    ['Creatinina Jaffé', 'reagente', 'kit 200 testes', 'Bioclin', '15–30 °C', 2, 0.09, 300],
    ['ALT/TGP cinética', 'reagente', 'kit 100 testes', 'Wiener', '2–8 °C', 3, 0.11, 18],
    ['AST/TGO cinética', 'reagente', 'kit 100 testes', 'Wiener', '2–8 °C', 3, 0.11, 95],
    ['Ácido Úrico', 'reagente', 'frasco 250 mL', 'Labtest', '2–8 °C', 2, 0.06, 240],
    ['PCR Látex', 'reagente', 'kit 50 testes', 'Bioclin', '2–8 °C', 2, 0.05, 160],
    ['HIV 1/2 — imunocromatográfico', 'teste', 'caixa 25 un.', 'Bio-Manguinhos', '2–30 °C', 4, 0.30, 220],
    ['Dengue NS1 Ag', 'teste', 'caixa 25 un.', 'Eco Diagnóstica', '2–30 °C', 4, 0.42, 12],
    ['Beta-hCG urinário', 'teste', 'caixa 50 un.', 'Wama', '2–30 °C', 2, 0.12, 330],
    ['Sífilis — anticorpos', 'teste', 'caixa 25 un.', 'Bio-Manguinhos', '2–30 °C', 3, 0.16, 190],
    ['COVID-19 Ag nasal', 'teste', 'caixa 20 un.', 'Eco Diagnóstica', '2–30 °C', 3, 0.10, 64],
    ['Ponteiras 200 µL', 'insumo', 'pacote 1000 un.', 'Kasvi', 'Ambiente', 6, 0.35, null],
    ['Tubo EDTA K2 4 mL', 'insumo', 'caixa 100 un.', 'Vacuette', '15–30 °C', 8, 0.70, 400],
    ['Cubetas descartáveis', 'insumo', 'pacote 500 un.', 'Kasvi', 'Ambiente', 4, 0.15, null],
    ['Luvas nitrílicas M', 'insumo', 'caixa 100 un.', 'Supermax', 'Ambiente', 10, 0.80, null],
    ['Água reagente tipo II', 'insumo', 'galão 5 L', 'Permution', 'Ambiente', 4, 0.25, null],
  ];

  const items = [];
  const movements = [];
  const r = rng(42);
  const techs = { c_vitalis: ['u_rafael', 'u_marina'], c_biocentro: ['u_lia', 'u_carlos'], c_saolucas: ['u_julia'] };

  companies.filter((c) => techs[c.id]).forEach((c, ci) => {
    const subset = ci === 0 ? catalog : catalog.filter((_, i) => i % (ci + 1) === 0);
    subset.forEach((row, i) => {
      const [name, category, unit, maker, temp, min, rate, validity] = row;
      const id = `${c.id}_i${i}`;
      const lot = `${maker.slice(0, 2).toUpperCase()}${(2400 + Math.floor(r() * 600))}-${String.fromCharCode(65 + (i % 6))}`;
      items.push({
        id, companyId: c.id, code: `${category === 'reagente' ? 'RG' : category === 'teste' ? 'TR' : 'IN'}-${String(101 + i).padStart(4, '0')}`,
        name, category, unit, maker, temp, min, lot,
        location: category === 'insumo' ? `Almox. ${1 + (i % 3)}` : category === 'teste' ? 'Armário B' : `Geladeira ${1 + (i % 2)}`,
        expiry: validity ? d(validity) : null, qty: 0, createdAt: d(-90),
      });

      // simula 84 dias de movimento — reposição quando o saldo cai
      let qty = min * 2 + Math.floor(r() * min * 2);
      movements.push({ id: uid('m'), companyId: c.id, itemId: id, type: 'entrada', qty, date: d(-86), userId: techs[c.id][0], note: 'Saldo inicial' });
      for (let day = -84; day <= 0; day++) {
        if (r() < rate) {
          const q = 1 + Math.floor(r() * 2);
          if (qty - q >= 0) {
            qty -= q;
            movements.push({ id: uid('m'), companyId: c.id, itemId: id, type: 'saida', qty: q, date: d(day), userId: techs[c.id][Math.floor(r() * techs[c.id].length)], note: r() < .2 ? 'Rotina de bioquímica' : '' });
          }
        }
        if (qty <= min && r() < 0.18 && !(ci === 0 && [2, 10, 17].includes(i) && day > -20)) {
          const q = min * 2 + Math.floor(r() * min);
          qty += q;
          movements.push({ id: uid('m'), companyId: c.id, itemId: id, type: 'entrada', qty: q, date: d(day), userId: techs[c.id][0], note: `NF ${30000 + Math.floor(r() * 9999)}` });
        }
      }
      items[items.length - 1].qty = qty;
    });
  });

  const invoices = [];
  companies.forEach((c) => {
    if (c.status === 'pendente') {
      invoices.push({ id: uid('f'), companyId: c.id, number: `BF-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}-${c.id.slice(2, 5).toUpperCase()}`, date: d(-1), amount: PLANS[c.plan].price, status: 'em aberto' });
      return;
    }
    for (let m = 0; m < 5; m++) {
      const dt = new Date(today); dt.setMonth(dt.getMonth() - m); dt.setDate(5);
      const open = c.status === 'suspensa' && m <= 1;
      invoices.push({ id: uid('f'), companyId: c.id, number: `BF-${dt.getFullYear()}${String(dt.getMonth() + 1).padStart(2, '0')}-${c.id.slice(2, 5).toUpperCase()}`, date: dt.toISOString(), amount: PLANS[c.plan].price, status: open ? 'em aberto' : 'paga' });
    }
  });

  return {
    version: DATA_VERSION, createdAt: new Date(now).toISOString(),
    platform: { paymentsEnabled: false, paymentsChangedAt: null, gateway: null },
    companies, users, items, movements, invoices, privacyRequests: [],
    audit: [
      { id: uid('a'), date: d(-1), userId: 'u_paulo', companyId: 'c_hemolab', action: 'Conta criada', detail: `Aceite dos Termos v${TERMS_VERSION} e da Política de Privacidade v${TERMS_VERSION}` },
      { id: uid('a'), date: d(-2), userId: 'u_root', companyId: 'c_saolucas', action: 'Empresa suspensa', detail: 'Inadimplência — fatura de outubro' },
      { id: uid('a'), date: d(-6), userId: 'u_root', companyId: 'c_biocentro', action: 'Módulo desativado', detail: 'Exportação de relatórios (plano Essencial)' },
      { id: uid('a'), date: d(-11), userId: 'u_marina', companyId: 'c_vitalis', action: 'Usuário convidado', detail: 'ana@vitalis.lab como Leitor' },
    ],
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
  reset() { this.data = seed(); this.save(); },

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
