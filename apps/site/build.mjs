// Builds the public website into dist/: one folder per page (clean URLs), English at /,
// Finnish under /fi/. No dependencies — plain Node. `--check` builds and validates only.
//   node build.mjs           → dist/
//   node build.mjs --check   → build, then fail if a link points to a page that does not exist
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { company, mapsUrl, pages, t } from './content.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'dist');
const prices = JSON.parse(fs.readFileSync(path.join(here, 'prices.json'), 'utf8'));
const today = new Date().toISOString().slice(0, 10);

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const href = (lang, slug) => `${lang === 'fi' ? '/fi/' : '/'}${slug ? `${slug}/` : ''}`;
const waLink = (text) => `https://wa.me/${company.whatsapp}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
const address = `${company.street}, ${company.postalCode} ${company.city}`;

const missingPrices = [];
function price(lang, key) {
  const [group, name] = key.split('.');
  const v = prices[group]?.[name];
  if (v === null || v === undefined) {
    missingPrices.push(key);
    return `<span class="price price--ask">${esc(t[lang].askUs)}</span>`;
  }
  const n = Number(v);
  const formatted = n.toLocaleString(lang === 'fi' ? 'fi-FI' : 'en-IE', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `<span class="price">${formatted} €</span>`;
}

// ---- icons (inline SVG, stroke-based, inherit currentColor) ----
const icon = (name, cls = 'icon') => {
  const p = {
    bike: '<circle cx="5.5" cy="17" r="3.5"/><circle cx="18.5" cy="17" r="3.5"/><path d="M15 6h2l1.5 11M5.5 17l4-8h6l-6.5 8M9.5 9 8 6H6"/>',
    wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    whatsapp: '<path d="M3.5 20.5 5 16A8.5 8.5 0 1 1 8 19z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 .8a5 5 0 0 1-2.8-2.8l.8-1-1-2z"/>',
    phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
  }[name];
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
};

const logo = `<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="10" fill="#122E54"/><path d="M22.5 7 12 22h7l-2 11 11-15.5h-7.2z" fill="#17A589"/></svg>`;

// hero illustration: a stylised e-scooter and e-bike on a road
const heroArt = `<svg class="hero-art" viewBox="0 0 520 380" role="img" aria-label="">
  <defs><linearGradient id="g1" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#17A589" stop-opacity=".18"/><stop offset="1" stop-color="#122E54" stop-opacity=".06"/></linearGradient></defs>
  <circle cx="300" cy="170" r="165" fill="url(#g1)"/>
  <path d="M40 318h440" stroke="#122E54" stroke-opacity=".15" stroke-width="4" stroke-linecap="round"/>
  <g fill="none" stroke="#122E54" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="140" cy="275" r="42"/><circle cx="300" cy="275" r="42"/>
    <path d="M140 275 190 190h70l40 85M190 190l-18-34h-26M248 140h28l24 135M190 190l60 85"/>
  </g>
  <g fill="none" stroke="#17A589" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">
    <circle cx="385" cy="290" r="26"/><circle cx="470" cy="290" r="26"/>
    <path d="M385 290h85M440 290l18-150h-22"/>
  </g>
  <rect x="196" y="176" width="50" height="22" rx="6" fill="#17A589"/>
  <path d="M215 178 208 190h8l-3 8 10-12h-7z" fill="#fff"/>
</svg>`;

function layout(lang, slug, { title, description, body }) {
  const L = t[lang];
  const other = lang === 'en' ? 'fi' : 'en';
  const nav = Object.entries(L.nav)
    .map(
      ([s, label]) =>
        `<li><a href="${href(lang, s)}"${s === slug ? ' aria-current="page"' : ''}>${esc(label)}</a></li>`,
    )
    .join('');
  const canonical = `${company.siteUrl}${href(lang, slug)}`;
  const fullTitle = slug === '' ? `${company.brand} · ${title}` : `${title} · ${company.brand}`;
  const ld =
    slug === ''
      ? `<script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'LocalBusiness',
          name: company.name,
          url: company.siteUrl,
          email: company.email,
          telephone: company.phoneIntl,
          address: {
            '@type': 'PostalAddress',
            streetAddress: company.street,
            postalCode: company.postalCode,
            addressLocality: company.city,
            addressCountry: 'FI',
          },
          areaServed: 'Turku',
        })}</script>`
      : '';
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${canonical}">
<link rel="alternate" hreflang="en" href="${company.siteUrl}${href('en', slug)}">
<link rel="alternate" hreflang="fi" href="${company.siteUrl}${href('fi', slug)}">
<link rel="alternate" hreflang="x-default" href="${company.siteUrl}${href('en', slug)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${L.locale}">
<meta name="theme-color" content="#122E54">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css?v=${BUILD}">
${ld}
</head>
<body>
<a class="skip" href="#main">${esc(L.skip)}</a>
<header class="site-header">
  <div class="wrap header-row">
    <a class="brand" href="${href(lang, '')}">${logo}<span>${esc(company.brand)}</span></a>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav">${icon('menu')}<span class="sr">Menu</span></button>
    <nav id="site-nav" class="site-nav" aria-label="Main">
      <ul>${nav}</ul>
      <div class="nav-extra">
        <a class="lang" href="${href(other, slug)}" hreflang="${other}" lang="${other}">${esc(L.otherLang)}</a>
        <a class="staff" href="${company.erpUrl}" rel="nofollow">${esc(L.staffLogin)}</a>
      </div>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-grid">
    <div>
      <a class="brand brand--light" href="${href(lang, '')}">${logo}<span>${esc(company.brand)}</span></a>
      <p class="muted-light">${esc(L.footer.tagline)}</p>
    </div>
    <div>
      <h2>${esc(L.footer.visit)}</h2>
      <p><a href="${mapsUrl}" rel="noopener" target="_blank">${esc(company.street)}<br>${esc(company.postalCode)} ${esc(company.city)}</a></p>
    </div>
    <div>
      <h2>${esc(L.footer.reach)}</h2>
      <p><a href="${waLink()}" rel="noopener" target="_blank">WhatsApp</a><br>
      <a href="tel:${company.phoneIntl}">${esc(company.phoneDisplay)}</a><br>
      <a href="mailto:${company.email}">${esc(company.email)}</a></p>
    </div>
    <div>
      <h2>${esc(L.footer.links)}</h2>
      <ul class="plain">${Object.entries(L.nav)
        .filter(([s]) => s)
        .map(([s, label]) => `<li><a href="${href(lang, s)}">${esc(label)}</a></li>`)
        .join('')}<li><a href="${href(lang, 'privacy')}">${esc(L.footer.privacy)}</a></li></ul>
    </div>
  </div>
  <div class="wrap footer-base">
    <span>© ${new Date().getFullYear()} ${esc(company.name)}${company.businessId ? ` · ${esc(L.footer.businessId)} ${esc(company.businessId)}` : ''}</span>
    <span><a href="${href(lang, 'privacy')}">${esc(L.footer.privacy)}</a> · <a href="${company.erpUrl}" rel="nofollow">${esc(L.staffLogin)}</a></span>
  </div>
</footer>
<a class="wa-float" href="${waLink()}" rel="noopener" target="_blank" aria-label="${esc(L.cta.whatsapp)}">${icon('whatsapp')}</a>
<script src="/assets/site.js?v=${BUILD}" defer></script>
</body>
</html>
`;
}

const BUILD = Date.now().toString(36);

const pageHead = (kicker, h1, lead) => `<section class="page-head"><div class="wrap">
  ${kicker ? `<p class="kicker">${esc(kicker)}</p>` : ''}<h1>${esc(h1)}</h1><p class="lead">${esc(lead)}</p></div></section>`;

const ctaBand = (lang, title, text) => {
  const L = t[lang];
  return `<section class="cta-band"><div class="wrap cta-inner">
  <div><h2>${esc(title)}</h2><p>${esc(text)}</p></div>
  <div class="btn-row">
    <a class="btn btn--accent" href="${waLink()}" rel="noopener" target="_blank">${icon('whatsapp')}${esc(L.cta.whatsapp)}</a>
    <a class="btn btn--ghost-light" href="tel:${company.phoneIntl}">${icon('phone')}${esc(L.cta.call)} ${esc(company.phoneDisplay)}</a>
  </div></div></section>`;
};

const checkList = (items) =>
  `<ul class="checks">${items.map((i) => `<li>${icon('check')}<span>${esc(i)}</span></li>`).join('')}</ul>`;

const priceTable = (lang, title, rows, note) => `<div class="card price-card">
  <h2>${esc(title)}</h2>
  <table class="prices"><tbody>${rows
    .map(([label, key]) => `<tr><th scope="row">${esc(label)}</th><td>${price(lang, key)}</td></tr>`)
    .join('')}</tbody></table>
  <p class="small">${esc(note ? `${note} ${t[lang].vatIncl}` : t[lang].vatIncl)}</p>
</div>`;

const steps = (items) =>
  `<ol class="steps">${items
    .map((s, i) => `<li><span class="step-n">${i + 1}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`)
    .join('')}</ol>`;

const renderers = {
  '': (lang) => {
    const L = t[lang];
    const H = L.home;
    const whyIcons = ['bolt', 'wrench', 'shield', 'chat'];
    return {
      title: H.title,
      description: H.description,
      body: `<section class="hero"><div class="wrap hero-grid">
  <div>
    <p class="kicker">${esc(H.kicker)}</p>
    <h1>${esc(H.h1)}</h1>
    <p class="lead">${esc(H.lead)}</p>
    <div class="btn-row">
      <a class="btn btn--accent" href="${waLink()}" rel="noopener" target="_blank">${icon('whatsapp')}${esc(L.cta.whatsapp)}</a>
      <a class="btn btn--ghost" href="${href(lang, 'rentals')}">${esc(L.cta.rentals)}${icon('arrow')}</a>
    </div>
    <p class="hero-meta">${icon('pin', 'icon icon--sm')}${esc(address)} · ${icon('phone', 'icon icon--sm')}<a href="tel:${company.phoneIntl}">${esc(company.phoneDisplay)}</a></p>
  </div>
  ${heroArt}
</div></section>
<section class="section"><div class="wrap">
  <h2 class="section-title">${esc(H.servicesTitle)}</h2>
  <div class="grid grid-4">${H.services
    .map(
      (s) => `<a class="card card--link" href="${href(lang, s.slug)}"><span class="badge">${icon(s.icon)}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p><span class="more">${icon('arrow', 'icon icon--sm')}</span></a>`,
    )
    .join('')}</div>
</div></section>
<section class="section section--tint"><div class="wrap">
  <h2 class="section-title">${esc(H.whyTitle)}</h2>
  <div class="grid grid-4">${H.why
    .map((w, i) => `<div class="feature"><span class="badge badge--soft">${icon(whyIcons[i])}</span><h3>${esc(w.title)}</h3><p>${esc(w.text)}</p></div>`)
    .join('')}</div>
</div></section>
<section class="section"><div class="wrap two-col">
  <div><h2 class="section-title">${esc(H.stepsTitle)}</h2>${steps(H.steps)}</div>
  <div class="card"><h2>${esc(H.brandsTitle)}</h2><ul class="tags">${H.brands.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></div>
</div></section>
${ctaBand(lang, H.ctaTitle, H.ctaText)}`,
    };
  },

  rentals: (lang) => {
    const L = t[lang];
    const R = L.rentals;
    return {
      title: R.title,
      description: R.description,
      body: `${pageHead('', R.h1, R.lead)}
<section class="section"><div class="wrap two-col">
  ${priceTable(lang, R.priceTitle, R.rows)}
  <div class="stack">
    <div class="card"><h2>${esc(R.includedTitle)}</h2>${checkList(R.included)}</div>
    <div class="card"><h2>${esc(R.needTitle)}</h2>${checkList(R.need)}</div>
  </div>
</div></section>
<section class="section section--tint"><div class="wrap narrow"><h2 class="section-title">${esc(R.fleetTitle)}</h2><p class="lead">${esc(R.fleet)}</p></div></section>
${ctaBand(lang, L.home.ctaTitle, L.home.ctaText)}`,
    };
  },

  repairs: (lang) => {
    const L = t[lang];
    const R = L.repairs;
    return {
      title: R.title,
      description: R.description,
      body: `${pageHead('', R.h1, R.lead)}
<section class="section"><div class="wrap two-col">
  <div class="card"><h2>${esc(R.listTitle)}</h2>${checkList(R.list)}</div>
  ${priceTable(lang, R.priceTitle, R.rows, R.partsNote)}
</div></section>
<section class="section section--tint"><div class="wrap"><h2 class="section-title">${esc(R.howTitle)}</h2>${steps(R.how)}</div></section>
${ctaBand(lang, L.home.ctaTitle, L.home.ctaText)}`,
    };
  },

  shop: (lang) => {
    const L = t[lang];
    const S = L.shop;
    return {
      title: S.title,
      description: S.description,
      body: `${pageHead('', S.h1, S.lead)}
<section class="section"><div class="wrap two-col">
  <div class="card"><h2>${esc(S.partsTitle)}</h2>${checkList(S.parts)}<p class="small">${esc(S.partsNote)}</p></div>
  <div class="stack">
    <div class="card"><h2>${esc(S.salesTitle)}</h2><p>${esc(S.sales)}</p></div>
    <div class="card"><h2>${esc(S.fitTitle)}</h2><p>${esc(S.fit)}</p></div>
  </div>
</div></section>
${ctaBand(lang, L.home.ctaTitle, L.home.ctaText)}`,
    };
  },

  business: (lang) => {
    const L = t[lang];
    const B = L.business;
    const icons = ['bike', 'wrench', 'building', 'chat'];
    return {
      title: B.title,
      description: B.description,
      body: `${pageHead('', B.h1, B.lead)}
<section class="section"><div class="wrap">
  <h2 class="section-title">${esc(B.offerTitle)}</h2>
  <div class="grid grid-4">${B.offer
    .map((o, i) => `<div class="card"><span class="badge">${icon(icons[i])}</span><h3>${esc(o.title)}</h3><p>${esc(o.text)}</p></div>`)
    .join('')}</div>
</div></section>
<section class="cta-band"><div class="wrap cta-inner">
  <div><h2>${esc(L.cta.contact)}</h2><p>${esc(B.ctaText)}</p></div>
  <div class="btn-row">
    <a class="btn btn--accent" href="mailto:${company.email}">${icon('mail')}${esc(company.email)}</a>
    <a class="btn btn--ghost-light" href="${waLink()}" rel="noopener" target="_blank">${icon('whatsapp')}WhatsApp</a>
  </div></div></section>`,
    };
  },

  contact: (lang) => {
    const L = t[lang];
    const C = L.contact;
    return {
      title: C.title,
      description: C.description,
      body: `${pageHead('', C.h1, C.lead)}
<section class="section"><div class="wrap grid grid-2">
  <a class="card card--link contact-card" href="${waLink()}" rel="noopener" target="_blank"><span class="badge">${icon('whatsapp')}</span><div><h2>${esc(C.whatsappTitle)}</h2><p>${esc(C.whatsappText)}</p><p class="strong">${esc(company.phoneDisplay)}</p></div></a>
  <a class="card card--link contact-card" href="tel:${company.phoneIntl}"><span class="badge">${icon('phone')}</span><div><h2>${esc(C.phoneTitle)}</h2><p class="strong">${esc(company.phoneDisplay)}</p></div></a>
  <a class="card card--link contact-card" href="mailto:${company.email}"><span class="badge">${icon('mail')}</span><div><h2>${esc(C.emailTitle)}</h2><p class="strong">${esc(company.email)}</p></div></a>
  <a class="card card--link contact-card" href="${mapsUrl}" rel="noopener" target="_blank"><span class="badge">${icon('pin')}</span><div><h2>${esc(C.addressTitle)}</h2><p class="strong">${esc(company.street)}, ${esc(company.postalCode)} ${esc(company.city)}</p><p>${esc(L.cta.directions)} →</p></div></a>
  <div class="card contact-card"><span class="badge badge--soft">${icon('clock')}</span><div><h2>${esc(C.hoursTitle)}</h2><p>${esc(C.hours)}</p></div></div>
  <div class="card contact-card"><span class="badge badge--soft">${icon('building')}</span><div><h2>${esc(C.companyTitle)}</h2><p>${esc(company.name)}<br>${esc(company.street)}<br>${esc(company.postalCode)} ${esc(company.city)}, ${esc(company.country[lang])}${company.businessId ? `<br>${esc(L.footer.businessId)}: ${esc(company.businessId)}` : ''}</p></div></div>
</div></section>`,
    };
  },

  privacy: (lang) => {
    const P = t[lang].privacy;
    const fill = (s) =>
      esc(s)
        .replace('{company}', esc(company.name))
        .replace('{address}', esc(address))
        .replace('{email}', `<a href="mailto:${company.email}">${esc(company.email)}</a>`)
        .replace('{phone}', `<a href="tel:${company.phoneIntl}">${esc(company.phoneDisplay)}</a>`);
    return {
      title: P.title,
      description: P.description,
      body: `${pageHead('', P.h1, `${P.updated}: ${today}`)}
<section class="section"><div class="wrap narrow prose">${P.sections
        .map((s) => `<h2>${esc(s.h)}</h2>${s.p.map((p) => `<p>${fill(p)}</p>`).join('')}`)
        .join('')}</div></section>`,
    };
  },
};

function notFoundPage() {
  // one bilingual 404 (Apache serves it for any missing path)
  const body = ['en', 'fi']
    .map((lang) => {
      const N = t[lang].notFound;
      const erp = `<a href="${company.erpUrl}">${esc(company.erpUrl.replace('https://', ''))}</a>`;
      return `<div lang="${lang}" class="nf-block"><h1>${esc(N.h1)}</h1><p class="lead">${esc(N.lead).replace('{erp}', erp)}</p><p><a class="btn btn--accent" href="${href(lang, '')}">${esc(N.home)}</a></p></div>`;
    })
    .join('');
  return layout('en', null, {
    title: t.en.notFound.title,
    description: t.en.notFound.title,
    body: `<section class="section"><div class="wrap narrow">${body}</div></section>`,
  }).replace('<meta name="description"', '<meta name="robots" content="noindex">\n<meta name="description"');
}

// ---- write ----
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(here, 'static'), out, { recursive: true });
const written = [];
for (const lang of ['en', 'fi']) {
  for (const slug of pages) {
    const page = renderers[slug](lang);
    const file = path.join(out, href(lang, slug), 'index.html');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, layout(lang, slug, page));
    written.push(href(lang, slug));
  }
}
fs.writeFileSync(path.join(out, '404.html'), notFoundPage());
fs.writeFileSync(
  path.join(out, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${written.map((u) => `  <url><loc>${company.siteUrl}${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}
</urlset>
`,
);

const missing = [...new Set(missingPrices)];
if (missing.length) console.warn(`site: prices not set yet (shown as "Ask us"): ${missing.join(', ')}`);

if (process.argv.includes('--check')) {
  // every internal link must point at a page or file we built
  const files = new Set();
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else files.add('/' + path.relative(out, p).split(path.sep).join('/'));
    }
  };
  walk(out);
  const broken = [];
  for (const f of [...files].filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(out, f), 'utf8');
    for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      const target = link.endsWith('/') ? `${link}index.html` : link;
      if (!files.has(target)) broken.push(`${f} → ${link}`);
    }
  }
  if (broken.length) {
    console.error(`site: broken internal links:\n  ${broken.join('\n  ')}`);
    process.exit(1);
  }
  console.log(`site: ${files.size} files, internal links OK`);
} else {
  console.log(`site: built ${written.length} pages into ${path.relative(process.cwd(), out) || 'dist'}`);
}
