// Brand marks, redrawn from the client's two logos (E Motion Works Oy, and the earlier
// E MotionFix Oy) in the house colours: orange, black, white.
//  - emblem: an italic "E" with speed lines (pure vector paths: favicon, header, print)
//  - wordmarks: Barlow Black Italic. On the website they are HTML text in the self-hosted
//    font; the standalone SVG files embed the font so they render anywhere.
import fs from 'node:fs';
import path from 'node:path';

export const ORANGE = '#ff7900';

const SKEW = 0.22; // the logos lean forward; x' = x + (baseline - y) * SKEW
const skew = (pts, base = 52) => pts.map(([x, y]) => [x + (base - y) * SKEW, y]);
const poly = (pts) => `M${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}z`;

// "E" with chamfered arm ends, on a 64-unit grid
const E = poly(
  skew([
    [24, 12], [52, 12], [49, 20], [33, 20], [33, 28], [46, 28], [43, 36], [33, 36], [33, 44], [52, 44], [49, 52], [24, 52],
  ]),
);
// speed lines trailing the E (as in the E Motion Works logo)
const streaks = [
  [6, 15, 20, 1],
  [2, 23, 22, 0.75],
  [8, 31, 21, 0.9],
  [4, 39, 19, 0.6],
  [10, 47, 18, 0.8],
]
  .map(([x, y, len, o]) => {
    const p = skew([[x, y], [x + len, y], [x + len - 1, y + 3.2], [x - 1, y + 3.2]]);
    return `<path d="${poly(p)}" fill="${ORANGE}" opacity="${o}"/>`;
  })
  .join('');

/** The emblem on its own (transparent background). */
export const emblemMark = (cls = 'emblem') =>
  `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g class="emblem-streaks">${streaks}</g><path d="${E}" fill="${ORANGE}"/><path d="${poly(skew([[33, 20], [49, 20], [49, 20.8], [33, 20.8]]))}" fill="#fff" opacity=".35"/></svg>`;

/** App-icon style: emblem on a black rounded square (favicon). */
export const emblemIcon = () =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0a0a0a"/><g transform="translate(2 0)">${streaks}<path d="${E}" fill="${ORANGE}"/></g></svg>`;

/** Header / footer wordmark (HTML, uses the page's Barlow). */
export const wordmark = (extra = '') =>
  `<span class="wordmark ${extra}">${emblemMark('wm-emblem')}<span class="wm-text"><span class="wm-motion">Motion</span> <span class="wm-works">Works</span><span class="wm-oy">Oy</span></span></span>`;

// ---- standalone logo files (dist/brand) with the font embedded ----
function fontFace(here) {
  const b64 = fs.readFileSync(path.join(here, 'static/fonts/barlow-900i.woff2')).toString('base64');
  return `<style>@font-face{font-family:BarlowLogo;font-style:italic;font-weight:900;src:url(data:font/woff2;base64,${b64}) format('woff2')}.t{font-family:BarlowLogo,'Arial Black',sans-serif;font-style:italic;font-weight:900}.s{font-family:BarlowLogo,Arial,sans-serif;font-style:italic;font-weight:900;letter-spacing:.32em}</style>`;
}

export function writeBrandFiles(here, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const ff = fontFace(here);
  const emblemAt = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})">${streaks}<path d="${E}" fill="${ORANGE}"/></g>`;
  const works = (bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1840 520">${ff}${bg ? `<rect width="1840" height="520" fill="${bg}"/>` : ''}
  ${emblemAt(60, 100, 4.6)}
  <text class="t" x="380" y="310" font-size="190"><tspan fill="${bg === '#ffffff' ? '#0a0a0a' : '#ffffff'}">MOTION </tspan><tspan fill="${ORANGE}">WORKS</tspan><tspan font-size="64" dx="18" dy="-86" fill="${bg === '#ffffff' ? '#0a0a0a' : '#ffffff'}" opacity=".7">OY</tspan></text>
  <rect x="440" y="352" width="1280" height="6" fill="${ORANGE}" transform="skewX(-12)"/>
  <text class="s" x="388" y="432" font-size="38" fill="${bg === '#ffffff' ? '#0a0a0a' : '#ffffff'}">SERVICE · REPAIR · MAINTENANCE · RENTAL · SALES</text>
</svg>
`;
  const fix = (bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200">${ff}${bg ? `<rect width="1200" height="1200" fill="${bg}"/>` : ''}
  <circle cx="600" cy="420" r="300" fill="none" stroke="${ORANGE}" stroke-width="14" stroke-dasharray="1500 400" transform="rotate(-30 600 420)"/>
  ${emblemAt(360, 190, 7.4)}
  <text class="t" x="600" y="890" font-size="150" text-anchor="middle" fill="${bg === '#ffffff' ? '#0a0a0a' : '#ffffff'}"><tspan fill="${ORANGE}">E</tspan> MOTION<tspan fill="${ORANGE}">FIX</tspan></text>
  <text class="s" x="600" y="980" font-size="40" text-anchor="middle" fill="${bg === '#ffffff' ? '#0a0a0a' : '#ffffff'}">REPAIR · MAINTENANCE · RENTAL</text>
  <text class="s" x="600" y="1070" font-size="44" text-anchor="middle" fill="${ORANGE}">KEEPING YOU MOVING</text>
</svg>
`;
  const files = {
    'e-motion-works-logo-dark.svg': works('#0a0a0a'),
    'e-motion-works-logo-light.svg': works('#ffffff'),
    'e-motion-works-logo-transparent.svg': works(''),
    'e-motionfix-logo-dark.svg': fix('#0a0a0a'),
    'e-motionfix-logo-light.svg': fix('#ffffff'),
    'emblem.svg': emblemIcon(),
    'emblem-transparent.svg': `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${streaks}<path d="${E}" fill="${ORANGE}"/></svg>`,
  };
  for (const [name, svg] of Object.entries(files)) fs.writeFileSync(path.join(outDir, name), svg);
  // these files embed their font in an inline <style>, which the site-wide CSP would block
  fs.writeFileSync(
    path.join(outDir, '.htaccess'),
    "<IfModule mod_headers.c>\n  Header always set Content-Security-Policy \"default-src 'none'; style-src 'unsafe-inline'; font-src data:\"\n</IfModule>\n",
  );
  return Object.keys(files);
}
