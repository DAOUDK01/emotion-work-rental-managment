// Motion for the public website. Everything degrades gracefully: without JavaScript, or with
// "reduce motion" switched on, the content is simply shown.
(() => {
  const root = document.documentElement;
  const body = document.body;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(pointer: fine)').matches;

  // ---- intro curtain, then the hero lines rise ----
  const start = () => body.classList.add('ready');
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
  setTimeout(start, 600); // never wait long for slow images/fonts

  // ---- reveal on scroll ----
  const revealables = document.querySelectorAll('[data-reveal]');
  if (reduce || !('IntersectionObserver' in window)) {
    revealables.forEach((el) => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 },
    );
    revealables.forEach((el) => io.observe(el));
  }

  // ---- scroll-driven: header, progress bar, statement words, parallax ----
  const header = document.querySelector('.site-header');
  const progress = document.querySelector('.progress');
  const statements = [...document.querySelectorAll('[data-words]')].map((el) => ({
    el,
    words: [...el.querySelectorAll('.w')],
  }));
  const parallax = [...document.querySelectorAll('.parallax')];
  let pointer = { x: 0, y: 0 };

  const onScroll = () => {
    const y = window.scrollY;
    const h = root.scrollHeight - window.innerHeight;
    header?.classList.toggle('scrolled', y > 30);
    if (progress) progress.style.transform = `scaleX(${h > 0 ? Math.min(1, y / h) : 0})`;
    const vh = window.innerHeight;
    for (const s of statements) {
      const r = s.el.getBoundingClientRect();
      // fully lit once the paragraph's top reaches 35% of the viewport
      const p = reduce ? 1 : Math.min(1, Math.max(0, (vh * 0.9 - r.top) / (vh * 0.55 + r.height * 0.5)));
      const lit = Math.round(p * s.words.length);
      s.words.forEach((w, i) => w.classList.toggle('lit', i < lit));
    }
    if (!reduce) {
      for (const el of parallax) {
        const r = el.getBoundingClientRect();
        const centre = (r.top + r.height / 2 - vh / 2) / vh; // -1 … 1 around the viewport centre
        el.style.transform = `translate3d(${pointer.x * 14}px, ${centre * -40 + pointer.y * 10}px, 0)`;
      }
    }
  };
  let ticking = false;
  const requestTick = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      onScroll();
    });
  };
  window.addEventListener('scroll', requestTick, { passive: true });
  window.addEventListener('resize', requestTick);
  onScroll();

  if (!reduce && fine) {
    window.addEventListener(
      'pointermove',
      (e) => {
        pointer = { x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 };
        requestTick();
      },
      { passive: true },
    );

    // magnetic buttons
    document.querySelectorAll('.magnetic').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${dx * 0.18}px, ${dy * 0.28}px)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transform = '';
      });
    });

    // cards: 3D tilt and a light that follows the pointer
    document.querySelectorAll('.tilt').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--mx', `${px * 100}%`);
        el.style.setProperty('--my', `${py * 100}%`);
        el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * 6}deg) rotateY(${(px - 0.5) * 8}deg) translateY(-4px)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transform = '';
      });
    });
  }

  // ---- mobile menu ----
  const btn = document.querySelector('.menu-btn');
  const nav = document.getElementById('site-nav');
  if (btn && nav) {
    const set = (open) => {
      nav.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
      body.style.overflow = open ? 'hidden' : '';
    };
    btn.addEventListener('click', () => set(!nav.classList.contains('open')));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') set(false);
    });
    nav.addEventListener('click', (e) => {
      if (e.target instanceof Element && e.target.closest('a')) set(false);
    });
  }
})();
