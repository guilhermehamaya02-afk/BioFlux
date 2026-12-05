/* ==========================================================================
   Níveis de permissão
   Duas camadas: (1) o papel do usuário define o que ele pode fazer;
   (2) os módulos que o administrador geral liberou para a empresa.
   A ação só é permitida quando as duas camadas concordam.
   ========================================================================== */

const ROLES = {
  superadmin: { label: 'Administrador geral', short: 'Admin geral', badge: 'info', desc: 'Opera a plataforma: empresas, acessos e módulos' },
  gestor: { label: 'Gestor', short: 'Gestor', badge: 'ok', desc: 'Responsável pela empresa: equipe, financeiro e backup' },
  tecnico: { label: 'Técnico', short: 'Técnico', badge: 'outline', desc: 'Movimenta e cadastra itens do estoque' },
  leitor: { label: 'Leitor', short: 'Leitor', badge: 'outline', desc: 'Apenas consulta, sem alterações' },
};

const PERMISSIONS = {
  'estoque.ver': { label: 'Consultar estoque e painéis', module: null },
  'estoque.movimentar': { label: 'Registrar entradas e saídas', module: 'movimentacao' },
  'estoque.cadastrar': { label: 'Cadastrar e editar itens', module: 'cadastro' },
  'estoque.exportar': { label: 'Exportar relatórios CSV', module: 'exportacao' },
  'empresa.editar': { label: 'Editar dados da empresa', module: null },
  'equipe.gerir': { label: 'Convidar e gerir usuários', module: null },
  'financeiro.ver': { label: 'Ver plano, faturas e pagamento', module: 'financeiro' },
  'backup.gerir': { label: 'Gerar e restaurar backups', module: 'backup' },
  'plataforma.admin': { label: 'Administrar empresas e módulos', module: null },
};

const ROLE_PERMS = {
  superadmin: Object.keys(PERMISSIONS),
  gestor: ['estoque.ver', 'estoque.movimentar', 'estoque.cadastrar', 'estoque.exportar', 'empresa.editar', 'equipe.gerir', 'financeiro.ver', 'backup.gerir'],
  tecnico: ['estoque.ver', 'estoque.movimentar', 'estoque.cadastrar', 'estoque.exportar'],
  leitor: ['estoque.ver'],
};

const SESSION_KEY = 'bioflux:session';

const Auth = {
  session: null, // { userId, companyId (contexto ativo) }

  restore() {
    try { this.session = JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch { this.session = null; }
    if (this.session && !DB.user(this.session.userId)) this.session = null;
    return this.session;
  },

  login(email) {
    const user = DB.data.users.find((u) => u.email.toLowerCase() === String(email).trim().toLowerCase());
    if (!user) throw new Error('Nenhuma conta encontrada com este e-mail.');
    if (!user.active) throw new Error('Esta conta está desativada. Fale com o gestor da sua empresa.');
    if (user.role !== 'superadmin') {
      const c = DB.company(user.companyId);
      if (c.status !== 'ativa') throw new Error(`O acesso de ${c.name} está suspenso. Motivo: ${c.suspendReason || 'contate o suporte BioFlux'}.`);
    }
    this.session = { userId: user.id, companyId: user.companyId || DB.data.companies[0].id };
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
    return user;
  },

  logout() { this.session = null; sessionStorage.removeItem(SESSION_KEY); },

  setContext(companyId) {
    if (!this.isSuper()) return;
    this.session.companyId = companyId;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(this.session));
  },

  user() { return this.session && DB.user(this.session.userId); },
  company() { return this.session && DB.company(this.session.companyId); },
  isSuper() { return this.user()?.role === 'superadmin'; },

  /* retorna { ok, reason } para a UI explicar o bloqueio */
  check(perm) {
    const u = this.user();
    if (!u) return { ok: false, reason: 'Sessão expirada' };
    if (u.role === 'superadmin') return { ok: true };
    if (!ROLE_PERMS[u.role].includes(perm)) return { ok: false, reason: `Seu papel (${ROLES[u.role].label}) não permite esta ação. Fale com o gestor.` };
    const mod = PERMISSIONS[perm].module;
    if (mod && !this.company().modules[mod]) return { ok: false, reason: `O módulo “${MODULES[mod].label}” não está liberado para sua empresa.` };
    return { ok: true };
  },
  can(perm) { return this.check(perm).ok; },
};
