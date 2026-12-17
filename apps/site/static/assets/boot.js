// Runs before the page paints: marks that JavaScript is on, so the animated start states apply
// (without JS everything is simply visible). A safety timer reveals the page if site.js fails.
document.documentElement.classList.add('js');
setTimeout(() => {
  if (!document.body || document.body.classList.contains('ready')) return;
  document.body.classList.add('ready');
  document.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('in'));
}, 4000);
