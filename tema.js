/* Preferência local de aparência — não usa Firebase, não altera contas nem dados. */
(() => {
  'use strict';
  const KEY = 'meusJogos.tema.v1';
  const root = document.documentElement;
  const page = (location.pathname.split('/').pop() || 'inicio.html').replace(/\.html$/i, '');
  root.dataset.mjPage = page;
  const valid = value => value === 'light' ? 'light' : 'dark';
  function read() {
    try { return valid(localStorage.getItem(KEY)); } catch { return 'dark'; }
  }
  let current = read();
  let button = null;
  function render() {
    root.dataset.mjTheme = current;
    if (!button) return;
    const light = current === 'light';
    button.setAttribute('aria-pressed', String(light));
    button.title = light ? 'Ativar tema escuro' : 'Ativar tema claro';
    button.querySelector('.mj-theme-icon').textContent = light ? '☀️' : '🌙';
    button.querySelector('.mj-theme-label').textContent = light ? 'Claro' : 'Escuro';
  }
  function set(value) {
    current = valid(value);
    render();
    try { localStorage.setItem(KEY, current); } catch { /* o seletor continua funcionando na página */ }
  }
  render();
  window.addEventListener('storage', e => {
    if (e.key === KEY || e.key === null) {
      current = read();
      render();
    }
  });
  window.addEventListener('pageshow', e => {
    if (e.persisted) { current = read(); render(); }
  });
  function mount() {
    if (document.getElementById('mj-theme-toggle')) return;
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'mj-theme-toggle';
    button.className = 'mj-theme-toggle';
    button.setAttribute('aria-label', 'Tema claro');
    button.innerHTML = '<span class="mj-theme-icon" aria-hidden="true"></span><span class="mj-theme-label" aria-hidden="true"></span>';
    button.addEventListener('click', () => set(current === 'light' ? 'dark' : 'light'));
    // Mantém o controle perto da navegação, sem cobrir as funções de chat/voz.
    let target;
    if (page === 'inicio') target = document.querySelector('header .profile');
    else if (page === 'todos' || page === 'comunidade') target = document.querySelector('header .header-right');
    else if (page === 'voz') target = document.querySelector('header .header-actions');
    else if (page === 'amigos') {
      const back = document.querySelector('header .back');
      if (back) {
        const group = document.createElement('div'); group.className = 'mj-theme-header-actions';
        back.before(group); group.append(button, back);
      }
    } else if (page === 'perfil' || page === 'admin') {
      const back = document.querySelector('header > a');
      if (back) {
        const group = document.createElement('div'); group.className = 'mj-theme-header-actions';
        back.before(group); group.append(button, back);
      }
    } else if (page === 'login') {
      const container = document.querySelector('.container');
      if (container) {
        const group = document.createElement('div'); group.className = 'mj-theme-login-actions';
        group.append(button); container.prepend(group);
      }
    }
    if (target) target.prepend(button);
    if (!button.isConnected) document.body.prepend(button);
    render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once:true});
  else mount();
})();
