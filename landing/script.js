/* BioFlux landing — menu, filtro do painel, abas e alternância de preço. Sem dependências. */
(() => {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- navegação ---------- */
  const nav = $('[data-nav]');
  const toggle = $('[data-nav-toggle]');
  const menu = $('#menu');
  const setMenu = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? 'Fechar menu' : 'Abrir menu';
    menu.classList.toggle('open', open);
  };
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setMenu(false); toggle.focus(); }
  });
  const onScroll = () => nav.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- painel: barras de validade + filtro ---------- */
  const panel = $('.panel');
  if (!reduced && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { panel.classList.add('reveal'); io.disconnect(); }
    }, { threshold: .35 });
    io.observe(panel);
  }

  const rows = $$('.stock tbody tr');
  const count = $('[data-count]');
  const chips = $$('[data-filter]');
  chips.forEach((chip) => chip.addEventListener('click', () => {
    const f = chip.dataset.filter;
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c === chip)));
    let shown = 0;
    rows.forEach((r) => {
      const match = f === 'todos' || r.dataset.tags.split(' ').includes(f);
      r.hidden = !match;
      if (match) shown++;
    });
    const label = { todos: 'insumos', vencendo: 'insumos vencendo em 30 dias', baixo: 'insumos com estoque baixo' }[f];
    count.textContent = f === 'todos' ? `Mostrando ${shown} de ${rows.length} insumos` : `${shown} de ${rows.length} ${label}`;
  }));

  /* ---------- abas (padrão WAI-ARIA, ativação automática) ---------- */
  $$('[role="tablist"]').forEach((list) => {
    const tabs = $$('[role="tab"]', list);
    const select = (tab, focus = true) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        const map = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
        if (!(e.key in map)) return;
        e.preventDefault();
        select(tabs[(map[e.key] + tabs.length) % tabs.length]);
      });
    });
  });

  /* ---------- preço mensal / anual ---------- */
  const billing = $$('[data-billing]');
  const brl = (n) => n.toLocaleString('pt-BR');
  billing.forEach((btn) => btn.addEventListener('click', () => {
    const annual = btn.dataset.billing === 'anual';
    billing.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    $$('.plan').forEach((plan) => {
      const val = $('.val', plan);
      const monthly = +val.dataset.monthly, yearly = +val.dataset.annual;
      val.textContent = brl(annual ? yearly : monthly);
      $('[data-billed]', plan).textContent = annual ? `R$ ${brl(yearly * 12)} cobrados uma vez por ano` : 'Cobrado mensalmente';
      if (!reduced) { val.classList.remove('tick'); void val.offsetWidth; val.classList.add('tick'); }
    });
  }));
})();
