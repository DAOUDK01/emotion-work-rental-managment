// Builds the public website into dist/: one folder per page (clean URLs), English at /,
// Finnish under /fi/. No dependencies — plain Node. `--check` builds and validates only.
//   node build.mjs           → dist/
//   node build.mjs --check   → build, then fail if a link points to a page that does not exist
// The design is dark and editorial (serif display type, champagne gold, electric teal), with
// motion from assets/site.js: scroll reveals, word-by-word statement, parallax, line drawings.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { company, mapsUrl, pages, t } from './content.mjs';
import { ebikeArt, emblem, heroScooter, partArt } from './art.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'dist');
const prices = JSON.parse(fs.readFileSync(path.join(here, 'prices.json'), 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const BUILD = Date.now().toString(36);

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const href = (lang, slug) => `${lang === 'fi' ? '/fi/' : '/'}${slug ? `${slug}/` : ''}`;
const waLink = () => `https://wa.me/${company.whatsapp}`;
const address = `${company.street}, ${company.postalCode} ${company.city}`;
const pad = (n) => String(n).padStart(2, '0');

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
  return `<span class="price">${formatted}<small> €</small></span>`;
}

// ---- icons (stroke, currentColor) ----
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
    menu: '<path d="M4 8h16M4 16h16"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
    shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2"/>',
    star: '<path d="m12 3 2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/>',
  }[name];
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
};

const logo = `<svg class="logo-mark" viewBox="0 0 40 40" aria-hidden="true"><defs><linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dfb2"/><stop offset="1" stop-color="#a8844a"/></linearGradient></defs><rect x="1" y="1" width="38" height="38" rx="11" fill="#0b0f17" stroke="url(#lg-gold)" stroke-width="1.2"/><path d="M22.5 7 12 22h7l-2 11 11-15.5h-7.2z" fill="url(#lg-gold)"/></svg>`;

/** Headline lines that slide up from a mask, one after another. */
const splitLines = (lines) =>
  lines.map((l, i) => `<span class="line"><span class="line-in" data-i="${i}">${esc(l)}</span></span>`).join('');
/** Words that light up one by one as the section scrolls past. */
const splitWords = (text) =>
  text
    .split(' ')
    .map((w) => `<span class="w">${esc(w)}</span>`)
    .join(' ');

const btnWhatsApp = (L, cls = '') =>
  `<a class="btn btn--gold magnetic ${cls}" href="${waLink()}" rel="noopener" target="_blank"><span class="btn-shine"></span>${icon('whatsapp')}<span>${esc(L.cta.whatsapp)}</span></a>`;

function layout(lang, slug, { title, description, body }) {
  const L = t[lang];
  const other = lang === 'en' ? 'fi' : 'en';
  const nav = Object.entries(L.nav)
    .map(
      ([s, label]) =>
        `<li><a href="${href(lang, s)}"${s === slug ? ' aria-current="page"' : ''}><span>${esc(label)}</span></a></li>`,
    )
    .join('');
  const canonical = `${company.siteUrl}${href(lang, slug ?? '')}`;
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
<link rel="alternate" hreflang="en" href="${company.siteUrl}${href('en', slug ?? '')}">
<link rel="alternate" hreflang="fi" href="${company.siteUrl}${href('fi', slug ?? '')}">
<link rel="alternate" hreflang="x-default" href="${company.siteUrl}${href('en', slug ?? '')}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:locale" content="${L.locale}">
<meta name="theme-color" content="#07090d">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css?v=${BUILD}">
<script src="/assets/boot.js?v=${BUILD}"></script>
${ld}
</head>
<body class="${slug === '' ? 'is-home' : 'is-inner'}">
<div class="curtain" aria-hidden="true"><span>${logo}</span></div>
<div class="progress" aria-hidden="true"></div>
<div class="grain" aria-hidden="true"></div>
<a class="skip" href="#main">${esc(L.skip)}</a>
<header class="site-header">
  <div class="wrap header-row">
    <a class="brand" href="${href(lang, '')}">${logo}<span class="brand-name">E&nbsp;Motion <em>Works</em></span></a>
    <nav id="site-nav" class="site-nav" aria-label="Main">
      <ul>${nav}</ul>
      <div class="nav-extra">
        <a class="lang" href="${href(other, slug ?? '')}" hreflang="${other}" lang="${other}">${esc(L.otherLang)}</a>
        <a class="staff" href="${company.erpUrl}" rel="nofollow">${esc(L.staffLogin)}</a>
      </div>
    </nav>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav"><span></span><span></span><span class="sr">Menu</span></button>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap">
    <div class="footer-top">
      <p class="footer-word" data-reveal>E Motion <em>Works</em></p>
      ${btnWhatsApp(L)}
    </div>
    <div class="footer-grid">
      <div>
        <p class="footer-tag">${esc(L.footer.tagline)}</p>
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
          .join('')}</ul>
      </div>
    </div>
    <div class="footer-base">
      <span>© ${new Date().getFullYear()} ${esc(company.name)}${company.businessId ? ` · ${esc(L.footer.businessId)} ${esc(company.businessId)}` : ''}</span>
      <span><a href="${href(lang, 'privacy')}">${esc(L.footer.privacy)}</a><a href="${href(other, slug ?? '')}" hreflang="${other}">${esc(L.otherLang)}</a><a href="${company.erpUrl}" rel="nofollow">${esc(L.staffLogin)}</a></span>
    </div>
  </div>
</footer>
<a class="wa-float" href="${waLink()}" rel="noopener" target="_blank" aria-label="${esc(L.cta.whatsapp)}">${icon('whatsapp')}</a>
<script src="/assets/site.js?v=${BUILD}" defer></script>
</body>
</html>
`;
}

// ---- building blocks ----
const kicker = (text) => `<p class="kicker" data-reveal><span class="kicker-line"></span>${esc(text)}</p>`;

const pageHero = (lang, slug, h1, lead) => `<section class="page-hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="wrap page-hero-grid">
    <div>
      <p class="crumbs" data-reveal><a href="${href(lang, '')}">${esc(t[lang].nav[''])}</a><span>/</span>${esc(h1)}</p>
      <h1 class="display">${splitLines([h1])}</h1>
      <p class="lead" data-reveal data-delay="2">${esc(lead)}</p>
    </div>
    <div class="page-hero-art parallax" data-reveal="zoom">${emblem(slug)}</div>
  </div>
</section>`;

const ctaBand = (lang) => {
  const L = t[lang];
  const H = L.home;
  return `<section class="cta">
  <div class="cta-orb" aria-hidden="true"></div>
  <div class="wrap cta-inner">
    ${kicker(H.ctaKicker)}
    <h2 class="display" data-reveal>${esc(H.ctaTitle)}</h2>
    <p class="lead" data-reveal data-delay="1">${esc(H.ctaText)}</p>
    <div class="btn-row center" data-reveal data-delay="2">
      ${btnWhatsApp(L, 'btn--lg')}
      <a class="btn btn--ghost magnetic btn--lg" href="tel:${company.phoneIntl}">${icon('phone')}<span>${esc(company.phoneDisplay)}</span></a>
    </div>
  </div>
</section>`;
};

const checkList = (items) =>
  `<ul class="checks">${items.map((i, n) => `<li data-reveal data-delay="${n % 4}">${icon('check')}<span>${esc(i)}</span></li>`).join('')}</ul>`;

const priceTable = (lang, title, rows, note) => `<div class="glass price-card" data-reveal>
  <h2 class="h-serif">${esc(title)}</h2>
  <table class="prices"><tbody>${rows
    .map(([label, key]) => `<tr><th scope="row">${esc(label)}</th><td>${price(lang, key)}</td></tr>`)
    .join('')}</tbody></table>
  <p class="small">${esc(note ? `${note} ${t[lang].vatIncl}` : t[lang].vatIncl)}</p>
</div>`;

const timeline = (items) =>
  `<ol class="timeline" data-reveal="line">${items
    .map(
      (s, i) =>
        `<li data-reveal data-delay="${i + 1}"><span class="tl-n">${pad(i + 1)}</span><h3 class="h-serif">${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`,
    )
    .join('')}</ol>`;

const marquee = (items) => {
  const row = items.map((m) => `<span>${esc(m)}</span><i>✦</i>`).join('');
  return `<div class="marquee" aria-hidden="true"><div class="marquee-track">${row}${row}${row}${row}</div></div>`;
};

// ---- pages ----
const renderers = {
  '': (lang) => {
    const L = t[lang];
    const H = L.home;
    const whyIcons = ['bolt', 'wrench', 'shield', 'chat'];
    const partKeys = ['controller', 'battery', 'brakes', 'tyres'];
    return {
      title: H.title,
      description: H.description,
      body: `<section class="hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div>
  <div class="hero-grid-lines" aria-hidden="true"></div>
  <div class="wrap hero-grid">
    <div class="hero-copy">
      ${kicker(H.heroEyebrow)}
      <h1 class="display hero-title">${splitLines(H.heroLines)}</h1>
      <p class="lead" data-reveal data-delay="3">${esc(H.lead)}</p>
      <div class="btn-row" data-reveal data-delay="4">
        ${btnWhatsApp(L)}
        <a class="btn btn--ghost magnetic" href="${href(lang, 'rentals')}"><span>${esc(L.cta.rentals)}</span>${icon('arrow')}</a>
      </div>
      <p class="hero-meta" data-reveal data-delay="5">${icon('pin', 'icon icon--sm')}<span>${esc(address)}</span><span class="dot"></span>${icon('phone', 'icon icon--sm')}<a href="tel:${company.phoneIntl}">${esc(company.phoneDisplay)}</a></p>
    </div>
    <div class="hero-visual parallax" data-reveal="zoom">
      <div class="orbit" aria-hidden="true"><i></i><i></i></div>
      ${heroScooter}
    </div>
  </div>
  <a class="scroll-cue" href="#statement" aria-label="${esc(H.scroll)}"><span>${esc(H.scroll)}</span><i></i></a>
</section>
${marquee(H.marquee)}
<section class="statement" id="statement">
  <div class="wrap narrow">
    ${kicker(H.statementLabel)}
    <p class="statement-text" data-words>${splitWords(H.statement)}</p>
  </div>
</section>
<section class="section">
  <div class="wrap">
    <div class="section-head">
      ${kicker(H.servicesKicker)}
      <h2 class="display-2" data-reveal>${esc(H.servicesTitle)}</h2>
    </div>
    <div class="services">${H.services
      .map(
        (s, i) => `<a class="service tilt" href="${href(lang, s.slug)}" data-reveal data-delay="${i}">
        <span class="service-n">${pad(i + 1)}</span>
        <span class="service-icon">${icon(s.icon)}</span>
        <h3 class="h-serif">${esc(s.title)}</h3>
        <p>${esc(s.text)}</p>
        <span class="service-go">${icon('arrow')}</span>
        <span class="service-glow" aria-hidden="true"></span>
      </a>`,
      )
      .join('')}</div>
  </div>
</section>
<section class="section detail">
  <div class="wrap detail-grid">
    <div>
      ${kicker(L.nav.repairs)}
      <h2 class="display-2" data-reveal>${esc(H.detailTitle)}</h2>
      <p class="lead" data-reveal data-delay="1">${esc(H.detailText)}</p>
      <a class="link-arrow" href="${href(lang, 'repairs')}" data-reveal data-delay="2"><span>${esc(L.cta.repairs)}</span>${icon('arrow')}</a>
    </div>
    <div class="parts">${partKeys
      .map(
        (k, i) =>
          `<figure class="part-card" data-reveal="draw" data-delay="${i}">${partArt[k]}<figcaption>${esc(H.detailParts[i])}</figcaption></figure>`,
      )
      .join('')}</div>
  </div>
</section>
<section class="section">
  <div class="wrap">
    <div class="section-head">
      ${kicker(H.whyKicker)}
      <h2 class="display-2" data-reveal>${esc(H.whyTitle)}</h2>
    </div>
    <div class="features">${H.why
      .map(
        (w, i) =>
          `<div class="feature glass" data-reveal data-delay="${i}"><span class="feature-icon">${icon(whyIcons[i])}</span><h3 class="h-serif">${esc(w.title)}</h3><p>${esc(w.text)}</p></div>`,
      )
      .join('')}</div>
  </div>
</section>
<section class="section showcase">
  <div class="wrap showcase-grid">
    <div class="showcase-art parallax" data-reveal="zoom">${ebikeArt}</div>
    <div>
      ${kicker(H.stepsKicker)}
      <h2 class="display-2" data-reveal>${esc(H.stepsTitle)}</h2>
      ${timeline(H.steps)}
    </div>
  </div>
</section>
<section class="brands">
  <div class="wrap">
    <p class="brands-title" data-reveal>${esc(H.brandsTitle)}</p>
    <ul class="brand-list">${H.brands
      .map((b, i) => `<li data-reveal data-delay="${i}"${i === H.brands.length - 1 ? ' class="brand-more"' : ''}>${esc(b)}</li>`)
      .join('')}</ul>
  </div>
</section>
${ctaBand(lang)}`,
    };
  },

  rentals: (lang) => {
    const R = t[lang].rentals;
    return {
      title: R.title,
      description: R.description,
      body: `${pageHero(lang, 'rentals', R.h1, R.lead)}
<section class="section">
  <div class="wrap split">
    ${priceTable(lang, R.priceTitle, R.rows)}
    <div class="stack">
      <div class="glass" data-reveal><h2 class="h-serif">${esc(R.includedTitle)}</h2>${checkList(R.included)}</div>
      <div class="glass" data-reveal data-delay="1"><h2 class="h-serif">${esc(R.needTitle)}</h2>${checkList(R.need)}</div>
    </div>
  </div>
</section>
<section class="statement statement--small">
  <div class="wrap narrow">
    ${kicker(R.fleetTitle)}
    <p class="statement-text" data-words>${splitWords(R.fleet)}</p>
  </div>
</section>
${ctaBand(lang)}`,
    };
  },

  repairs: (lang) => {
    const R = t[lang].repairs;
    return {
      title: R.title,
      description: R.description,
      body: `${pageHero(lang, 'repairs', R.h1, R.lead)}
<section class="section">
  <div class="wrap split">
    <div class="glass" data-reveal><h2 class="h-serif">${esc(R.listTitle)}</h2>${checkList(R.list)}</div>
    ${priceTable(lang, R.priceTitle, R.rows, R.partsNote)}
  </div>
</section>
<section class="section">
  <div class="wrap">
    <div class="section-head">${kicker(R.howTitle)}</div>
    ${timeline(R.how)}
  </div>
</section>
${ctaBand(lang)}`,
    };
  },

  shop: (lang) => {
    const S = t[lang].shop;
    return {
      title: S.title,
      description: S.description,
      body: `${pageHero(lang, 'shop', S.h1, S.lead)}
<section class="section">
  <div class="wrap split">
    <div class="glass" data-reveal><h2 class="h-serif">${esc(S.partsTitle)}</h2>${checkList(S.parts)}<p class="small">${esc(S.partsNote)}</p></div>
    <div class="stack">
      <div class="glass" data-reveal data-delay="1"><h2 class="h-serif">${esc(S.salesTitle)}</h2><p>${esc(S.sales)}</p></div>
      <div class="glass" data-reveal data-delay="2"><h2 class="h-serif">${esc(S.fitTitle)}</h2><p>${esc(S.fit)}</p></div>
    </div>
  </div>
</section>
${ctaBand(lang)}`,
    };
  },

  business: (lang) => {
    const L = t[lang];
    const B = L.business;
    const icons = ['bike', 'wrench', 'building', 'chat'];
    return {
      title: B.title,
      description: B.description,
      body: `${pageHero(lang, 'business', B.h1, B.lead)}
<section class="section">
  <div class="wrap">
    <div class="section-head">${kicker(B.offerTitle)}</div>
    <div class="features">${B.offer
      .map(
        (o, i) =>
          `<div class="feature glass" data-reveal data-delay="${i}"><span class="feature-icon">${icon(icons[i])}</span><h3 class="h-serif">${esc(o.title)}</h3><p>${esc(o.text)}</p></div>`,
      )
      .join('')}</div>
  </div>
</section>
<section class="cta">
  <div class="cta-orb" aria-hidden="true"></div>
  <div class="wrap cta-inner">
    ${kicker(L.cta.contact)}
    <h2 class="display" data-reveal>${esc(B.ctaText)}</h2>
    <div class="btn-row center" data-reveal data-delay="1">
      <a class="btn btn--gold magnetic btn--lg" href="mailto:${company.email}"><span class="btn-shine"></span>${icon('mail')}<span>${esc(company.email)}</span></a>
      <a class="btn btn--ghost magnetic btn--lg" href="${waLink()}" rel="noopener" target="_blank">${icon('whatsapp')}<span>WhatsApp</span></a>
    </div>
  </div>
</section>`,
    };
  },

  contact: (lang) => {
    const L = t[lang];
    const C = L.contact;
    const card = (i, link, ic, title, body) =>
      `${link ? `<a class="contact-card glass tilt" ${link} data-reveal data-delay="${i}">` : `<div class="contact-card glass" data-reveal data-delay="${i}">`}<span class="feature-icon">${icon(ic)}</span><div><h2 class="h-serif">${esc(title)}</h2>${body}</div>${link ? '</a>' : '</div>'}`;
    return {
      title: C.title,
      description: C.description,
      body: `${pageHero(lang, 'contact', C.h1, C.lead)}
<section class="section">
  <div class="wrap contact-grid">
    ${card(0, `href="${waLink()}" rel="noopener" target="_blank"`, 'whatsapp', C.whatsappTitle, `<p>${esc(C.whatsappText)}</p><p class="strong">${esc(company.phoneDisplay)}</p>`)}
    ${card(1, `href="tel:${company.phoneIntl}"`, 'phone', C.phoneTitle, `<p class="strong">${esc(company.phoneDisplay)}</p>`)}
    ${card(2, `href="mailto:${company.email}"`, 'mail', C.emailTitle, `<p class="strong">${esc(company.email)}</p>`)}
    ${card(3, `href="${mapsUrl}" rel="noopener" target="_blank"`, 'pin', C.addressTitle, `<p class="strong">${esc(company.street)}, ${esc(company.postalCode)} ${esc(company.city)}</p><p>${esc(L.cta.directions)} →</p>`)}
    ${card(4, '', 'clock', C.hoursTitle, `<p>${esc(C.hours)}</p>`)}
    ${card(5, '', 'building', C.companyTitle, `<p>${esc(company.name)}<br>${esc(company.street)}<br>${esc(company.postalCode)} ${esc(company.city)}, ${esc(company.country[lang])}${company.businessId ? `<br>${esc(L.footer.businessId)}: ${esc(company.businessId)}` : ''}</p>`)}
  </div>
</section>`,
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
      body: `${pageHero(lang, 'privacy', P.h1, `${P.updated}: ${today}`)}
<section class="section">
  <div class="wrap narrow prose">${P.sections
    .map((s) => `<div data-reveal><h2 class="h-serif">${esc(s.h)}</h2>${s.p.map((p) => `<p>${fill(p)}</p>`).join('')}</div>`)
    .join('')}</div>
</section>`,
    };
  },
};

function notFoundPage() {
  const body = ['en', 'fi']
    .map((lang) => {
      const N = t[lang].notFound;
      const erp = `<a href="${company.erpUrl}">${esc(company.erpUrl.replace('https://', ''))}</a>`;
      return `<div lang="${lang}" class="nf-block"><p class="nf-code">404</p><h1 class="display-2">${esc(N.h1)}</h1><p class="lead">${esc(N.lead).replace('{erp}', erp)}</p><p><a class="btn btn--gold" href="${href(lang, '')}"><span>${esc(N.home)}</span></a></p></div>`;
    })
    .join('');
  return layout('en', null, {
    title: t.en.notFound.title,
    description: t.en.notFound.title,
    body: `<section class="page-hero page-hero--nf"><div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap narrow">${body}</div></section>`,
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
  const inlineStyle = [];
  for (const f of [...files].filter((f) => f.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(out, f), 'utf8');
    for (const [, link] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
      const target = link.endsWith('/') ? `${link}index.html` : link;
      if (!files.has(target)) broken.push(`${f} → ${link}`);
    }
    // the Content-Security-Policy (static/.htaccess) blocks inline style attributes
    if (/\sstyle="/.test(html)) inlineStyle.push(f);
  }
  if (broken.length || inlineStyle.length) {
    if (broken.length) console.error(`site: broken internal links:\n  ${broken.join('\n  ')}`);
    if (inlineStyle.length) console.error(`site: inline style attributes (blocked by CSP) in: ${inlineStyle.join(', ')}`);
    process.exit(1);
  }
  console.log(`site: ${files.size} files, internal links OK, no inline styles`);
} else {
  console.log(`site: built ${written.length} pages into ${path.relative(process.cwd(), out) || 'dist'}`);
}
