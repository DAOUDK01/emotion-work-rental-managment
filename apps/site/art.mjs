// Line drawings of the parts we work on (controller, battery, brakes, tyres). Class "draw"
// strokes them in on scroll (see style.css); colour comes from currentColor.

export const partArt = {
  controller: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="22" y="34" width="76" height="52" rx="6"/><path d="M30 34V24M42 34V24M54 34V24M66 34V24M78 34V24M90 34V24M30 86v10M90 86v10M60 86v14M40 52h40M40 62h28M40 72h34"/></g></svg>`,
  battery: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="18" y="40" width="78" height="42" rx="8"/><path d="M96 54h8v14h-8M34 50v22M48 50v22M62 50v22M76 50v22M58 24l-8 12h10l-6 10"/></g></svg>`,
  brakes: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="60" cy="60" r="38"/><circle cx="60" cy="60" r="12"/><circle cx="60" cy="34" r="3"/><circle cx="86" cy="60" r="3"/><circle cx="60" cy="86" r="3"/><circle cx="34" cy="60" r="3"/><path d="M84 26c10 6 16 14 18 24l-12 4c-2-7-6-12-12-16z"/></g></svg>`,
  tyres: `<svg class="part" viewBox="0 0 120 120" aria-hidden="true"><g class="draw" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="60" cy="60" r="42"/><circle cx="60" cy="60" r="30"/><circle cx="60" cy="60" r="6"/><path d="M60 18v6M60 96v6M18 60h6M96 60h6M30 30l4 4M86 86l4 4M90 30l-4 4M34 86l-4 4"/></g></svg>`,
};
