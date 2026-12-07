/* Shows the page's game guide (how to play, controls, FAQ, similar games) from a small "Guide" button.
   The button is only visible while a menu / title screen is showing, never during play. */
(function () {
  'use strict';
  const guide = document.getElementById('nk-guide');
  if (!guide) return;
  const MENUS = ['#nk-menu', '#nk-over', '#title-screen', '#menu-overlay', '#uol-title', '#gameover-screen'];
  const always = /ascension/.test(location.pathname);
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'nk-guide-btn'; btn.textContent = '📖 Game guide';
  btn.setAttribute('aria-controls', 'nk-guide');
  document.body.appendChild(btn);
  const visible = (el) => { if (!el) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.offsetParent !== null || (cs.position === 'fixed' && cs.display !== 'none'); };
  function tick() {
    const open = guide.classList.contains('nk-guide-open');
    const onMenu = always || MENUS.some((s) => { const el = document.querySelector(s); return el && !el.classList.contains('nk-hidden') && !el.classList.contains('hidden') && !el.classList.contains('uol-hidden') && visible(el); });
    btn.hidden = open || !onMenu;
  }
  function open() { guide.classList.add('nk-guide-open'); guide.scrollTop = 0; tick(); const c = guide.querySelector('[data-nk-guide-close]'); if (c) c.focus(); }
  function close() { guide.classList.remove('nk-guide-open'); tick(); }
  btn.addEventListener('click', open);
  guide.addEventListener('click', (e) => { if (e.target.closest('[data-nk-guide-close]')) close(); });
  // keys pressed while reading the guide must not reach the game
  document.addEventListener('keydown', (e) => {
    if (!guide.classList.contains('nk-guide-open')) return;
    if (e.key === 'Escape') close();
    e.stopPropagation();
  }, true);
  window.NKGuide = { open, close };
  setInterval(tick, 400); tick();
})();
