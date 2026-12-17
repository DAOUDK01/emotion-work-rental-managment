// Original vector artwork for the website, inlined into the pages so style.css can animate
// its parts (wheels spin, the battery glows, the headlight pulses, line drawings draw in).
// No inline style attributes: the site's Content-Security-Policy forbids them.

const spokes = (cx, cy, r, n, cls = '') => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    d += `M${cx} ${cy}L${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}`;
  }
  return `<path class="${cls}" d="${d}"/>`;
};

const ticks = (cx, cy, r1, r2, n, cls = '') => {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n;
    d += `M${(cx + Math.cos(a) * r1).toFixed(1)} ${(cy + Math.sin(a) * r1).toFixed(1)}L${(cx + Math.cos(a) * r2).toFixed(1)} ${(cy + Math.sin(a) * r2).toFixed(1)}`;
  }
  return `<path class="${cls}" d="${d}"/>`;
};

const wheel = (id, cx, cy, r, n) => `
  <g class="wheel">
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id}-tyre)"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 9}" fill="#07090d"/>
    <circle cx="${cx}" cy="${cy}" r="${r - 10}" fill="none" stroke="url(#${id}-rim)" stroke-width="3"/>
    <g class="spin" stroke="#8b97ad" stroke-opacity=".55" stroke-width="2">${spokes(cx, cy, r - 12, n)}</g>
    <circle cx="${cx}" cy="${cy}" r="11" fill="#141a26" stroke="#c9a96e" stroke-width="2"/>
    <circle cx="${cx}" cy="${cy}" r="3.5" fill="#c9a96e"/>
  </g>`;

const metalDefs = (id) => `
  <linearGradient id="${id}-metal" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3b4760"/><stop offset=".45" stop-color="#1a2131"/><stop offset="1" stop-color="#0b0f17"/>
  </linearGradient>
  <linearGradient id="${id}-gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f3dfb2"/><stop offset=".5" stop-color="#c9a96e"/><stop offset="1" stop-color="#8a6a36"/>
  </linearGradient>
  <radialGradient id="${id}-tyre" cx=".5" cy=".5" r=".5">
    <stop offset=".78" stop-color="#05070b"/><stop offset=".9" stop-color="#1c2230"/><stop offset="1" stop-color="#0a0d14"/>
  </radialGradient>
  <linearGradient id="${id}-rim" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f3dfb2"/><stop offset=".5" stop-color="#8a6a36"/><stop offset="1" stop-color="#f3dfb2"/>
  </linearGradient>
  <linearGradient id="${id}-glow" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#2bd4b4" stop-opacity="0"/><stop offset=".2" stop-color="#2bd4b4"/><stop offset=".8" stop-color="#7ff5df"/><stop offset="1" stop-color="#2bd4b4" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="${id}-beam" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#fff3d6" stop-opacity=".85"/><stop offset="1" stop-color="#fff3d6" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="${id}-shadow" cx=".5" cy=".5" r=".5">
    <stop offset="0" stop-color="#000" stop-opacity=".7"/><stop offset="1" stop-color="#000" stop-opacity="0"/>
  </radialGradient>
  <filter id="${id}-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>`;

/** Hero: an e-scooter at speed, headlight on, battery glowing. */
export const heroScooter = `<svg class="art art-scooter" viewBox="0 0 640 440" role="img" aria-hidden="true" focusable="false">
  <defs>${metalDefs('sc')}</defs>
  <g class="streaks" stroke="url(#sc-glow)" stroke-linecap="round">
    <path class="streak s1" d="M10 250H150" stroke-width="3"/>
    <path class="streak s2" d="M40 292H170" stroke-width="2"/>
    <path class="streak s3" d="M0 330H110" stroke-width="2.5"/>
    <path class="streak s4" d="M60 210H190" stroke-width="1.5"/>
  </g>
  <ellipse cx="330" cy="402" rx="260" ry="18" fill="url(#sc-shadow)"/>
  <path class="beam" d="M492 142 640 96v120z" fill="url(#sc-beam)"/>
  <!-- rear fender -->
  <path d="M96 312a76 76 0 0 1 132-46" fill="none" stroke="url(#sc-metal)" stroke-width="10" stroke-linecap="round"/>
  <!-- deck -->
  <path d="M150 318h270c14 0 22-6 30-14l12-12" fill="none" stroke="url(#sc-metal)" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M168 307h236" stroke="#3b4760" stroke-width="2" stroke-linecap="round"/>
  <path class="battery" d="M176 330h220" stroke="url(#sc-glow)" stroke-width="4" stroke-linecap="round"/>
  <path class="battery-blur" d="M176 330h220" stroke="#2bd4b4" stroke-width="10" stroke-linecap="round" filter="url(#sc-blur)" opacity=".5"/>
  <!-- stem + fork -->
  <path d="M510 352 468 96" stroke="url(#sc-metal)" stroke-width="20" stroke-linecap="round"/>
  <path d="M507 340 472 120" stroke="#53607a" stroke-width="3" stroke-linecap="round"/>
  <path d="M478 150h10" stroke="url(#sc-gold)" stroke-width="20" stroke-linecap="round"/>
  <!-- handlebar + display -->
  <path d="M420 88h96" stroke="url(#sc-metal)" stroke-width="12" stroke-linecap="round"/>
  <path d="M416 88h20M500 88h20" stroke="#0b0f17" stroke-width="16" stroke-linecap="round"/>
  <rect x="452" y="70" width="34" height="16" rx="5" fill="#0b0f17" stroke="url(#sc-gold)" stroke-width="1.5"/>
  <rect class="display" x="457" y="74" width="24" height="8" rx="2" fill="#2bd4b4"/>
  <circle cx="490" cy="142" r="9" fill="#fff3d6"/>
  <circle class="lamp" cx="490" cy="142" r="18" fill="#fff3d6" filter="url(#sc-blur)" opacity=".6"/>
  <!-- wheels -->
  ${wheel('sc', 150, 340, 62, 10)}
  ${wheel('sc', 510, 340, 62, 10)}
  <!-- gold signature line -->
  <path d="M190 297h200" stroke="url(#sc-gold)" stroke-width="2" stroke-linecap="round" opacity=".9"/>
</svg>`;

/** Rentals: an e-bike with a glowing frame battery. */
export const ebikeArt = `<svg class="art art-ebike" viewBox="0 0 640 420" role="img" aria-hidden="true" focusable="false">
  <defs>${metalDefs('eb')}</defs>
  <ellipse cx="320" cy="392" rx="270" ry="16" fill="url(#eb-shadow)"/>
  ${wheel('eb', 150, 300, 86, 16)}
  ${wheel('eb', 490, 300, 86, 16)}
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M150 300 260 170h190L490 300M260 170l60 130M320 300l130-130M450 170l-22-62M228 132h60M260 170l-20-38" stroke="url(#eb-metal)" stroke-width="13"/>
    <path d="M150 300h170" stroke="url(#eb-metal)" stroke-width="9"/>
    <path d="M410 104h50" stroke="#0b0f17" stroke-width="12"/>
  </g>
  <path d="M332 268 436 168" stroke="#0b0f17" stroke-width="26" stroke-linecap="round"/>
  <path class="battery" d="M340 258 428 174" stroke="url(#eb-glow)" stroke-width="4" stroke-linecap="round"/>
  <path class="battery-blur" d="M340 258 428 174" stroke="#2bd4b4" stroke-width="12" stroke-linecap="round" filter="url(#eb-blur)" opacity=".45"/>
  <circle cx="320" cy="300" r="20" fill="#141a26" stroke="url(#eb-gold)" stroke-width="3"/>
  <path d="M232 128h54" stroke="url(#eb-gold)" stroke-width="8" stroke-linecap="round"/>
</svg>`;

/** Line drawings of the parts we work on; class "draw" strokes them in on scroll. */
export const partArt = {
  controller: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="22" y="34" width="76" height="52" rx="6"/><path d="M30 34V24M42 34V24M54 34V24M66 34V24M78 34V24M90 34V24M30 86v10M90 86v10M60 86v14M40 52h40M40 62h28M40 72h34"/></g></svg>`,
  battery: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="18" y="40" width="78" height="42" rx="8"/><path d="M96 54h8v14h-8M34 50v22M48 50v22M62 50v22M76 50v22M58 24l-8 12h10l-6 10"/></g></svg>`,
  brakes: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="60" cy="60" r="38"/><circle cx="60" cy="60" r="12"/><circle cx="60" cy="34" r="3"/><circle cx="86" cy="60" r="3"/><circle cx="60" cy="86" r="3"/><circle cx="34" cy="60" r="3"/><path d="M84 26c10 6 16 14 18 24l-12 4c-2-7-6-12-12-16z"/></g></svg>`,
  tyres: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="60" cy="60" r="42"/><circle cx="60" cy="60" r="30"/><circle cx="60" cy="60" r="6"/><path d="M60 18v6M60 96v6M18 60h6M96 60h6M30 30l4 4M86 86l4 4M90 30l-4 4M34 86l-4 4"/></g></svg>`,
};

/** Small emblem for inner page headers. */
export const emblem = (kind) =>
  ({
    rentals: ebikeArt,
    repairs: `<svg class="art art-emblem" viewBox="0 0 320 320" aria-hidden="true"><defs>${metalDefs('rp')}</defs><circle class="ring" cx="160" cy="160" r="130" fill="none" stroke="url(#rp-gold)" stroke-width="1.5" stroke-dasharray="4 10"/><g class="spin-slow"><circle cx="160" cy="160" r="70" fill="none" stroke="url(#rp-metal)" stroke-width="22"/>${ticks(160, 160, 78, 98, 12, 'teeth')}</g><circle cx="160" cy="160" r="28" fill="#0b0f17" stroke="url(#rp-gold)" stroke-width="3"/><circle class="lamp" cx="160" cy="160" r="10" fill="#2bd4b4" filter="url(#rp-blur)"/></svg>`,
    shop: `<svg class="art art-emblem" viewBox="0 0 320 320" aria-hidden="true"><defs>${metalDefs('sh')}</defs><circle class="ring" cx="160" cy="160" r="130" fill="none" stroke="url(#sh-gold)" stroke-width="1.5" stroke-dasharray="4 10"/><g class="float"><rect x="90" y="110" width="140" height="100" rx="14" fill="url(#sh-metal)" stroke="url(#sh-gold)" stroke-width="2"/><path class="battery" d="M110 160h100" stroke="url(#sh-glow)" stroke-width="5" stroke-linecap="round"/><path d="M230 140h12v40h-12" fill="none" stroke="url(#sh-gold)" stroke-width="3"/></g></svg>`,
    business: `<svg class="art art-emblem" viewBox="0 0 320 320" aria-hidden="true"><defs>${metalDefs('bu')}</defs><circle class="ring" cx="160" cy="160" r="130" fill="none" stroke="url(#bu-gold)" stroke-width="1.5" stroke-dasharray="4 10"/><g class="float">${[0, 1, 2].map((i) => `<g transform="translate(${70 + i * 60} ${120 + (i % 2) * 30})"><circle cx="0" cy="70" r="20" fill="none" stroke="url(#bu-metal)" stroke-width="7"/><circle cx="60" cy="70" r="20" fill="none" stroke="url(#bu-metal)" stroke-width="7"/><path d="M0 70 24 34h26l10 36M24 34l6 36" fill="none" stroke="url(#bu-gold)" stroke-width="3" stroke-linecap="round"/></g>`).join('')}</g></svg>`,
    contact: `<svg class="art art-emblem" viewBox="0 0 320 320" aria-hidden="true"><defs>${metalDefs('ct')}</defs><circle class="pulse p1" cx="160" cy="170" r="40" fill="none" stroke="#2bd4b4" stroke-width="2"/><circle class="pulse p2" cx="160" cy="170" r="40" fill="none" stroke="#2bd4b4" stroke-width="2"/><path d="M160 260s-62-56-62-104a62 62 0 0 1 124 0c0 48-62 104-62 104z" fill="url(#ct-metal)" stroke="url(#ct-gold)" stroke-width="3"/><circle cx="160" cy="156" r="20" fill="#0b0f17" stroke="url(#ct-gold)" stroke-width="3"/><circle class="lamp" cx="160" cy="156" r="8" fill="#2bd4b4"/></svg>`,
    privacy: `<svg class="art art-emblem" viewBox="0 0 320 320" aria-hidden="true"><defs>${metalDefs('pv')}</defs><circle class="ring" cx="160" cy="160" r="130" fill="none" stroke="url(#pv-gold)" stroke-width="1.5" stroke-dasharray="4 10"/><path d="M160 70 90 98v56c0 46 30 76 70 92 40-16 70-46 70-92V98z" fill="url(#pv-metal)" stroke="url(#pv-gold)" stroke-width="3"/><path class="draw" d="m130 160 22 22 40-44" fill="none" stroke="#2bd4b4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  })[kind] ?? '';
