// Mobile menu toggle. Everything else on the site works without JavaScript.
(() => {
  const btn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');
  if (!btn || !nav) return;
  const set = (open) => {
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
  };
  btn.addEventListener('click', () => set(!nav.classList.contains('open')));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') set(false);
  });
  nav.addEventListener('click', (e) => {
    if (e.target instanceof HTMLAnchorElement) set(false);
  });
})();
