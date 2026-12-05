/* ==========================================================================
   Níveis de permissão

   Plataforma (empresa BioFlux)
     Proprietário ........ dono do sistema; acima de todos
     Administrador geral . equipe BioFlux; libera e bloqueia empresas clientes
   Empresa cliente
     Gestor · Técnico · Leitor

   Para clientes, a ação precisa ser permitida pelo papel E pelo módulo
   liberado para a empresa. A equipe da plataforma nunca vê nem altera dados
   de pagamento do cliente (permissões marcadas como `clientOnly`).
   ========================================================================== */

const ROLES = {
  proprietario: { label: 'Proprietário', scope: 'plataforma', tag: 'owner', rank: 5, desc: 'Dono da plataforma. Controla a equipe BioFlux, a cobrança e todas as empresas.' },
  superadmin: { label: 'Administrador geral', scope: 'plataforma', tag: 'info', rank: 4, desc: 'Equipe BioFlux. Libera, bloqueia e dá suporte às empresas clientes.' },
  gestor: { label: 'Gestor', scope: 'empresa', tag: 'ok', rank: 3, desc: 'Responsável pela empresa: equipe, plano, pagamento e backup.' },
  tecnico: { label: 'Técnico', scope: 'empresa', tag: 'neutral', rank: 2, desc: 'Movimenta e cadastra itens do estoque.' },
  leitor: { label: 'Leitor', scope: 'empresa', tag: 'neutral', rank: 1, desc: 'Apenas consulta, sem alterações.' },
};

const PERMISSIONS = {
  'estoque.ver': { label: 'Consultar estoque e painéis', module: null },
  'estoque.movimentar': { label: 'Registrar entradas e saídas', module: 'movimentacao' },
  'estoque.cadastrar': { label: 'Cadastrar e editar itens', module: 'cadastro' },
  'estoque.exportar': { label: 'Exportar relatórios CSV', module: 'exportacao' },
  'empresa.editar': { label: 'Editar dados da empresa', module: null },
  'equipe.gerir': { label: 'Convidar e gerir usuários da empresa', module: null },
  'financeiro.ver': { label: 'Ver plano e situação da assinatura', module: 'financeiro' },
  'financeiro.pagar': { label: 'Pagar faturas e alterar cartão', module: 'financeiro', clientOnly: true, needsPayments: true },
  'backup.gerir': { label: 'Gerar e restaurar backups', module: 'backup' },
  'plataforma.empresas': { label: 'Liberar e bloquear empresas, ajustar módulos', module: null },
  'plataforma.equipe': { label: 'Gerir a equipe BioFlux (administradores)', module: null },
  'plataforma.pagamentos': { label: 'Ativar ou desativar a cobrança online', module: null },
};

const ALL = Object.keys(PERMISSIONS);
const ROLE_PERMS = {
  proprietario: ALL.filter((p) => p !== 'financeiro.pagar'),
  superadmin: ALL.filter((p) => !['financeiro.pagar', 'plataforma.equipe', 'plataforma.pagamentos'].includes(p)),
  gestor: ['estoque.ver', 'estoque.movimentar', 'estoque.cadastrar', 'estoque.exportar', 'empresa.editar', 'equipe.gerir', 'financeiro.ver', 'financeiro.pagar', 'backup.gerir'],
  tecnico: ['estoque.ver', 'estoque.movimentar', 'estoque.cadastrar', 'estoque.exportar'],
  leitor: ['estoque.ver'],
};

const validPassword = (p) => !!p && p.length >= 8 && /[A-Za-z]/.test(p) && /\d/.test(p);
const SESSION_KEY = 'bioflux:session:v3';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const Auth = {
  session: null, // { userId, companyId, restricted }

  persist() { sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session)); },
  restore() {
    try { this.session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { this.session = null; }
    if (this.session && !DB.user(this.session.userId)) this.session = null;
    return this.session;
  },

  async login(email, password) {
    const user = DB.data.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!user) throw new Error('Nenhuma conta encontrada com este e-mail.');
    if (!user.passHash) {
      // convidado sem senha ainda: o primeiro login define a senha
      if (!validPassword(password)) throw new Error('Primeiro acesso: crie uma senha com 8+ caracteres, letras e números.');
      user.passHash = await sha256(password + user.id); DB.save();
    } else if ((await sha256(password + user.id)) !== user.passHash) throw new Error('Senha incorreta.');
    if (!user.active) throw new Error('Esta conta está desativada. Fale com o gestor da sua empresa.');

    let restricted = false;
    if (user.companyId) {
      const c = DB.company(user.companyId);
      if (c.status !== 'ativa') {
        // com a cobrança online ligada, o gestor entra só na área de pagamento
        if (DB.data.platform.paymentsEnabled && user.role === 'gestor' && DB.openInvoices(c.id).length) restricted = true;
        else if (c.status === 'pendente') throw new Error(`O acesso de ${c.name} aguarda a confirmação do pagamento pela equipe BioFlux. ${c.suspendReason || ''}`.trim());
        else throw new Error(`O acesso de ${c.name} está bloqueado. Motivo: ${c.suspendReason || 'contate o suporte BioFlux'}.`);
      }
    }
    this.session = { userId: user.id, companyId: user.companyId || DB.data.companies[0]?.id || null, restricted };
    this.persist();
    return user;
  },

  logout() { this.session = null; sessionStorage.removeItem(SESSION_KEY); },

  setContext(companyId) {
    if (!this.isPlatform()) return;
    this.session.companyId = companyId;
    this.persist();
  },
  lift() { if (this.session) { this.session.restricted = false; this.persist(); } },

  user() { return this.session && DB.user(this.session.userId); },
  company() { return this.session && DB.company(this.session.companyId); },
  isPlatform() { return ROLES[this.user()?.role]?.scope === 'plataforma'; },
  isOwner() { return this.user()?.role === 'proprietario'; },
  restricted() { return !!this.session?.restricted; },

  /* retorna { ok, reason } para a interface explicar o bloqueio */
  check(perm, u = this.user()) {
    if (!u) return { ok: false, reason: 'Sessão expirada.' };
    const p = PERMISSIONS[perm];
    if (p.clientOnly && ROLES[u.role].scope === 'plataforma') return { ok: false, reason: 'A equipe BioFlux não tem acesso aos dados de pagamento do cliente.' };
    if (!ROLE_PERMS[u.role].includes(perm)) {
      return { ok: false, reason: perm.startsWith('plataforma.') ? 'Somente o proprietário da plataforma pode fazer isso.' : `Seu papel (${ROLES[u.role].label}) não permite esta ação. Fale com o gestor.` };
    }
    if (p.needsPayments && !DB.data.platform.paymentsEnabled) return { ok: false, reason: 'A cobrança online ainda não foi ativada pela BioFlux.' };
    if (ROLES[u.role].scope === 'empresa' && p.module && !DB.company(u.companyId).modules[p.module]) {
      return { ok: false, reason: `O módulo “${MODULES[p.module].label}” não está liberado para sua empresa.` };
    }
    return { ok: true };
  },
  can(perm) { return this.check(perm).ok; },
};
