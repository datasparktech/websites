#!/usr/bin/env node
/*
 * DataSpark Tech LLC - client site builder (v2: four design styles)
 * Reads site.config.json and writes a complete static site to dist/.
 * No dependencies: run `node build.js` (Node 18+).
 *
 * Styles (site.style): "aurora" | "motion" | "luxe" | "fresh"
 *   aurora  dark night-navy, cursor-lit hero and service tiles      (tech, auto, fitness, HVAC)
 *   motion  concrete + bold condensed type, headline moves on scroll (contractors, roofing, landscaping)
 *   luxe    sage-white + serif, arched photo reveal, slow parallax   (salons, spas, restaurants)
 *   fresh   bright + rounded, spinning offer sticker, springy cards  (cleaning, pets, cafes, wellness)
 *   rapid   emergency-first: alert strip, giant phone number, numbered tiles (plumbing, electrical, locksmith)
 *   climate cool-to-warm gradients and a comfort dial                       (HVAC, insulation, solar)
 *   garage  charcoal + hazard yellow, full-bleed photo, service "bays"      (auto repair, tires, towing)
 *   pulse   black + neon, giant stacked headline, class-timetable list      (gyms, boxing, dance, martial arts)
 *   grove   cream + forest, centered serif, panoramic photo, zig-zag rows   (landscaping, tree care, farms)
 *   playful pastels, round photo, bubbly color cards                        (pet grooming, daycare, kids)
 *   artisan kraft paper, framed photo, menu board with dotted leaders       (bakeries, coffee, florists)
 *   bistro  dark wine + gold, full-bleed photo, two-column menu             (restaurants, bars, catering)
 *   clinic  clean white + mint, floating appointment card, trust bar        (dental, medical, therapy)
 *   ledger  navy on ruled paper, statement card, table-style services       (accounting, law, insurance)
 *   estate  editorial magazine layout, huge title, photo service cards      (real estate, architects)
 *   gallery black & white, photo mosaic hero, minimal numbered list         (photographers, artists, studios)
 *
 * Output: dist/index.html, dist/services/<slug>.html, dist/thanks.html, dist/404.html,
 *         dist/styles.css, dist/site.js, sitemap.xml, robots.txt, assets/*
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));

const b = cfg.business, s = cfg.site, t = s.theme || {};
// Sections the owner switched off in the portal editor (site.hide): about, gallery, reviews, areas, faq.
const HIDE = new Set(Array.isArray(s.hide) ? s.hide : []);
cfg.services = cfg.services || []; cfg.reviews = cfg.reviews || []; cfg.gallery = cfg.gallery || []; cfg.faq = cfg.faq || []; cfg.serviceAreas = cfg.serviceAreas || [];
b.hours = b.hours || []; b.badges = b.badges || []; b.social = b.social || {}; b.address = b.address || {};
cfg.about = cfg.about || { heading: `About ${b.name}`, text: b.description || '' };
cfg.contactForm = cfg.contactForm || {};
const seo = cfg.seo || {};
const STYLE_NAMES = ['aurora', 'motion', 'luxe', 'fresh', 'rapid', 'climate', 'garage', 'pulse', 'grove', 'playful', 'artisan', 'bistro', 'clinic', 'ledger', 'estate', 'gallery'];
const STYLE = STYLE_NAMES.includes(s.style) ? s.style : 'motion';
// Rich motion layer (scroll reveals, 3D tilt, 3D hero, progress bar). On for templates; set site.motion = 'rich' to enable, 'off' to disable.
const RICH = s.motion === 'rich' || (!!cfg.template && s.motion !== 'off');
// Custom layer (Preview Studio): extra CSS, extra home sections, a custom hero or a whole custom home, extra pages.
//   custom.css       string appended to styles.css
//   custom.hero      HTML that replaces the style's hero
//   custom.home      HTML that replaces everything on the home page above the contact section
//   custom.order     built-in home sections in a new order: hero, services, pro, about, gallery, reviews, areas, faq
//   custom.sections  [{ id, after: "top"|"hero"|"services"|"about"|"gallery"|"reviews"|"areas"|"faq"|"contact", html }]
//   custom.pages     [{ slug, title, description, html, nav }] -> dist/<slug>.html
//   custom.nav       [{ label, href }] header menu;  custom.servicePages { slug: html } service page bodies
// Tokens usable inside custom HTML: {{phone}}, {{phone_link}}, {{cta_link}}, {{cta_text}}, {{contact_form}}, {{name}}
const custom = cfg.custom && typeof cfg.custom === 'object' ? cfg.custom : {};
custom.sections = Array.isArray(custom.sections) ? custom.sections : [];
// custom.nav: [{ label, href }] replaces the header menu. href is relative to the site root ("about.html", "index.html#work").
custom.nav = (Array.isArray(custom.nav) ? custom.nav : []).filter((n) => n && typeof n.label === 'string' && typeof n.href === 'string' && !/^\s*javascript:/i.test(n.href));
// custom.servicePages: { "<service slug>": html } replaces the body of /services/<slug>.html (SEO tags and schema stay).
custom.servicePages = custom.servicePages && typeof custom.servicePages === 'object' ? custom.servicePages : {};
custom.pages = (Array.isArray(custom.pages) ? custom.pages : []).filter((p) => p && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug || '') && !['index', 'thanks', '404', 'services', 'styles', 'site'].includes(p.slug));
// Developer-only files (Preview Studio can't write files): assets/custom.css and assets/custom.js are linked on every
// page when present, and custom.fonts adds a Google Fonts query (e.g. "family=Archivo:wdth,wght@62..125,400..900").
const HAS_CUSTOM_CSS = fs.existsSync(path.join(__dirname, 'assets', 'custom.css'));
const HAS_CUSTOM_JS = fs.existsSync(path.join(__dirname, 'assets', 'custom.js'));
const EXTRA_FONTS = typeof custom.fonts === 'string' && /^[A-Za-z0-9+:;@,.&=_-]{1,400}$/.test(custom.fonts) ? custom.fonts : '';
// Belt and braces: the studio already sanitizes, but never let scripts or inline handlers through.
const clean = (h) => String(h || '')
  .replace(/<\s*(script|iframe|object|embed|noscript|template)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
  .replace(/<\/?\s*(script|iframe|object|embed|base|meta|link|noscript|template)\b[^>]*>/gi, '')
  .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
  .replace(/(href|src|action|formaction)\s*=\s*(["']?)\s*javascript:[^"'\s>]*\2/gi, '$1="#"');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// image paths: absolute URLs (imported from the client's current site) stay as they are; repo files get the page's relative prefix
const asrc = (u, rel) => /^(https?:)?\/\//i.test(String(u || '')) || /^data:/i.test(String(u || '')) ? String(u) : rel + String(u || '');
const tel = (p) => 'tel:+1' + String(p || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const domain = (s.domain || '').replace(/\/$/, '');
const cityState = [b.address.city, b.address.state].filter(Boolean).join(', ');
const city = b.address.city || '';
const year = new Date().getFullYear();
const BUILD = Date.now().toString(36);
const today = new Date().toISOString().slice(0, 10);
const pro = cfg.pro || {};
// Add-ons switched on by the portal: addons.ordering { key, label } adds order.html (online ordering widget) and an "Order online" link
const addons = cfg.addons && typeof cfg.addons === 'object' ? cfg.addons : {};
const ORDER = addons.ordering && /^[A-Za-z0-9_-]{8,64}$/.test(String(addons.ordering.key || '')) ? { key: String(addons.ordering.key), label: String(addons.ordering.label || 'Order online').slice(0, 30) } : null;
const STORE = addons.store && /^[A-Za-z0-9_-]{8,64}$/.test(String(addons.store.key || '')) ? { key: String(addons.store.key), label: String(addons.store.label || 'Shop').slice(0, 30) } : null;
custom.pages = custom.pages.filter((p) => !(ORDER && p.slug === 'order') && !(STORE && p.slug === 'shop'));
const abs = (u) => !u ? '' : /^https?:/.test(u) ? u : domain ? `${domain}/${u.replace(/^\//, '')}` : u;
const heroMobile = (u) => (u && /[?&]w=\d+/.test(u)) ? u.replace(/([?&])w=\d+/, '$1w=900').replace(/([?&])q=\d+/, '$1q=70') : '';
const stars = (n) => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));
const hasReviews = cfg.reviews.length > 0 && !JSON.stringify(cfg.reviews).includes('Sample review');
const reviews = hasReviews ? cfg.reviews : [];
const summary = cfg.reviewSummary && cfg.reviewSummary.count ? cfg.reviewSummary : null;
const yearsIn = b.yearFounded ? year - b.yearFounded : 0;

/* ---------- fonts per style ---------- */
const FONTS = {
  aurora: { url: 'family=Sora:wght@600;700&family=Manrope:wght@400;500;700', display: "'Sora'", body: "'Manrope'" },
  motion: { url: 'family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600', display: "'Barlow Condensed'", body: "'Barlow'" },
  luxe: { url: 'family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Jost:wght@400;500', display: "'Cormorant Garamond'", body: "'Jost'" },
  fresh: { url: 'family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,800&family=Figtree:wght@400;500;700', display: "'Bricolage Grotesque'", body: "'Figtree'" },
  rapid: { url: 'family=Archivo:wdth,wght@62..125,400;62..125,600;62..125,800;62..125,900', display: "'Archivo'", body: "'Archivo'" },
  climate: { url: 'family=Red+Hat+Display:wght@600;800;900&family=Red+Hat+Text:wght@400;500;600', display: "'Red Hat Display'", body: "'Red Hat Text'" },
  garage: { url: 'family=Chakra+Petch:wght@600;700&family=Barlow:wght@400;500;600', display: "'Chakra Petch'", body: "'Barlow'" },
  pulse: { url: 'family=Anton&family=Manrope:wght@400;500;700;800', display: "'Anton'", body: "'Manrope'" },
  grove: { url: 'family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,500&family=Work+Sans:wght@400;500;600', display: "'Fraunces'", body: "'Work Sans'" },
  playful: { url: 'family=Baloo+2:wght@600;700;800&family=Nunito:wght@400;600;700', display: "'Baloo 2'", body: "'Nunito'" },
  artisan: { url: 'family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Karla:wght@400;500;700', display: "'Playfair Display'", body: "'Karla'" },
  bistro: { url: 'family=DM+Serif+Display:ital@0;1&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,700', display: "'DM Serif Display'", body: "'DM Sans'" },
  clinic: { url: 'family=Plus+Jakarta+Sans:wght@400;500;600;700;800', display: "'Plus Jakarta Sans'", body: "'Plus Jakarta Sans'" },
  ledger: { url: 'family=IBM+Plex+Serif:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600', display: "'IBM Plex Serif'", body: "'IBM Plex Sans'" },
  estate: { url: 'family=Bodoni+Moda:opsz,wght@6..96,500;6..96,600&family=Manrope:wght@400;500;700', display: "'Bodoni Moda'", body: "'Manrope'" },
  gallery: { url: 'family=Syne:wght@600;700;800&family=Outfit:wght@300;400;500', display: "'Syne'", body: "'Outfit'" },
}[STYLE];

/* ---------- structured data (SEO) ---------- */
const bizType = seo.businessType || 'LocalBusiness';
const orgId = (domain || '') + '/#business';
const businessLd = () => ({
  '@type': bizType, '@id': orgId, name: b.name, description: b.description, telephone: b.phone, email: b.email || undefined,
  url: domain ? domain + '/' : undefined, logo: s.logo ? abs(s.logo) : undefined, image: s.heroImage ? abs(s.heroImage) : undefined,
  priceRange: seo.priceRange || undefined, foundingDate: b.yearFounded ? String(b.yearFounded) : undefined,
  address: { '@type': 'PostalAddress', streetAddress: b.showAddress ? b.address.street : undefined, addressLocality: b.address.city, addressRegion: b.address.state, postalCode: b.address.zip, addressCountry: 'US' },
  areaServed: cfg.serviceAreas.map((a) => ({ '@type': 'City', name: a })),
  aggregateRating: summary ? { '@type': 'AggregateRating', ratingValue: summary.rating, reviewCount: summary.count } : undefined,
  sameAs: Object.values(b.social).filter(Boolean),
  hasOfferCatalog: cfg.services.length ? { '@type': 'OfferCatalog', name: 'Services', itemListElement: cfg.services.map((x) => ({ '@type': 'Offer', itemOffered: { '@type': 'Service', name: x.name, url: domain ? `${domain}/services/${x.slug}.html` : undefined } })) } : undefined,
});
const ld = (graph) => `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`;
const crumbsLd = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: domain ? domain + it[1] : undefined })) });
const faqLd = () => cfg.faq.length ? { '@type': 'FAQPage', mainEntity: cfg.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) } : null;

const ctaHref = (rel) => {
  if (s.primaryCta === 'book' && pro.bookingLink) return pro.bookingLink;
  if (s.primaryCta === 'quote') return `${rel}index.html#contact`;
  return tel(b.phone);
};
const primaryLabel = () => s.primaryCta === 'call' ? `Call ${b.phone}` : s.ctaText;

/* ---------- head / header / footer ---------- */
const head = ({ title, description, canonical, rel, graph, robots }) => `<!DOCTYPE html>
<html lang="en" class="s-${STYLE}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(String(description || '').slice(0, 300))}">
${cfg.demo || cfg.noindex || robots === 'noindex' ? '<meta name="robots" content="noindex">' : '<meta name="robots" content="index, follow, max-image-preview:large">'}
${domain ? `<link rel="canonical" href="${esc(domain + canonical)}">` : ''}
${seo.googleVerification ? `<meta name="google-site-verification" content="${esc(seo.googleVerification)}">` : ''}
<meta name="theme-color" content="${esc(STYLE === 'aurora' ? '#0F1626' : t.primary || '#222')}">
<meta property="og:site_name" content="${esc(b.name)}">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(String(description || '').slice(0, 200))}">
<meta property="og:type" content="website">
${domain ? `<meta property="og:url" content="${esc(domain + canonical)}">` : ''}
${s.heroImage ? `<meta property="og:image" content="${esc(abs(s.heroImage))}"><meta name="twitter:card" content="summary_large_image">` : '<meta name="twitter:card" content="summary">'}
${s.logo ? `<link rel="icon" href="${esc(asrc(s.logo, rel))}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${FONTS.url}&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${rel}styles.css?v=${BUILD}">
${EXTRA_FONTS ? `<link href="https://fonts.googleapis.com/css2?${EXTRA_FONTS}&display=swap" rel="stylesheet">` : ''}
${HAS_CUSTOM_CSS ? `<link rel="stylesheet" href="${rel}assets/custom.css?v=${BUILD}">` : ''}
${canonical === '/' && s.heroImage && /^https:/.test(s.heroImage) ? (heroMobile(s.heroImage)
  ? `<link rel="preload" as="image" href="${esc(heroMobile(s.heroImage))}" media="(max-width:700px)" fetchpriority="high"><link rel="preload" as="image" href="${esc(s.heroImage)}" media="(min-width:701px)" fetchpriority="high">`
  : `<link rel="preload" as="image" href="${esc(s.heroImage)}" fetchpriority="high">`) : ''}
${ld(graph || [businessLd()])}
${cfg.analytics && cfg.analytics.googleAnalyticsId ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(cfg.analytics.googleAnalyticsId)}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(cfg.analytics.googleAnalyticsId)}');</script>` : ''}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
${cfg.template && cfg.templateTier === 'premium' ? `<div class="demo-bar">Premium template: <b>${esc(cfg.templateLabel || '')}</b>. Sample business, real design. <a href="https://websites.datasparktech.com/templates.html#buy-${esc(cfg.templateSlug || '')}">Get this template</a></div>` : cfg.template ? `<div class="demo-bar">Free template: <b>${esc(cfg.templateLabel || '')}</b>. Sample business, real design. <a href="https://websites.datasparktech.com/templates.html#use-${esc(cfg.templateSlug || '')}">Use this template free</a></div>` : cfg.demo ? `<div class="demo-bar">Demo website by <a href="https://websites.datasparktech.com">DataSpark Tech LLC</a>. The business is fictional. <a href="https://websites.datasparktech.com/preview.html">Get your own free preview</a></div>` : ''}`;

// main menu: up to 5 links in the bar, the rest under "More"; a full-screen menu on phones
const navLinks = (rel) => {
  const O = [...(ORDER ? [[`${rel}order.html`, ORDER.label]] : []), ...(STORE ? [[`${rel}shop.html`, STORE.label]] : [])];
  if (custom.nav.length) return [...O, ...custom.nav.filter((n) => !(ORDER && /^\/?order\.html/.test(n.href)) && !(STORE && /^\/?shop\.html/.test(n.href))).map((n) => [/^(https?:|tel:|mailto:|#)/.test(n.href) ? n.href : rel + n.href, n.label])];
  const L = [...O, [`${rel}index.html#services`, custom.servicesLabel || 'Services']];
  const pageSlugs = new Set(custom.pages.filter((p) => p.nav !== false).map((p) => p.slug));
  if (!HIDE.has('about') && ![...pageSlugs].some((x) => /^about/.test(x))) L.push([`${rel}index.html#about`, 'About']);
  if (reviews.length && !HIDE.has('reviews')) L.push([`${rel}index.html#reviews`, 'Reviews']);
  custom.pages.filter((p) => p.nav !== false).forEach((p) => L.push([`${rel}${p.slug}.html`, p.navLabel || p.title]));
  return L;
};
const header = (rel) => {
  const L = navLinks(rel), contact = custom.nav.length ? null : [`${rel}index.html#contact`, 'Contact'];
  const MAXN = 4, inline = L.length > MAXN + 1 ? L.slice(0, MAXN) : L, more = L.slice(inline.length);
  const a = (x) => `<a href="${esc(x[0])}">${esc(x[1])}</a>`;
  return `
<header class="top">
  <div class="wrap bar">
    <a class="brand" href="${rel}index.html">${s.logo ? `<img src="${esc(asrc(s.logo, rel))}" alt="${esc(b.name)} logo" height="44">` : ''}<span>${esc(b.name)}</span></a>
    <nav class="links" aria-label="Main">
      ${inline.map(a).join('')}${more.length ? `<div class="more"><button type="button" class="more-btn" aria-expanded="false">More</button><div class="more-menu">${more.map(a).join('')}</div></div>` : ''}${contact ? a(contact) : ''}
    </nav>
    <a class="btn btn-main call" href="${tel(b.phone)}">${esc(b.phone)}</a>
    <details class="mnav"><summary aria-label="Menu"><span></span></summary><nav class="mnav-panel" aria-label="Menu">${[...L, ...(contact ? [contact] : [])].map(a).join('')}<a class="btn btn-main" href="${tel(b.phone)}">Call ${esc(b.phone)}</a></nav></details>
  </div>
</header>`;
};

const footer = (rel) => `
<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <p class="foot-name">${esc(b.name)}</p>
      <p>${esc(b.tagline)}</p>
      <p><a href="${tel(b.phone)}">${esc(b.phone)}</a>${b.email ? `<br><a href="mailto:${esc(b.email)}">${esc(b.email)}</a>` : ''}</p>
      ${b.showAddress && b.address.street ? `<p>${esc(b.address.street)}<br>${esc(cityState)} ${esc(b.address.zip)}</p>` : cityState ? `<p>Serving ${esc(cityState)} and nearby</p>` : ''}
    </div>
    ${cfg.services.length ? `<div>
      <p class="foot-h">${esc(custom.servicesLabel || 'Services')}</p>
      <ul>${cfg.services.map((x) => `<li><a href="${rel}services/${esc(x.slug)}.html">${esc(x.name)}</a></li>`).join('')}</ul>
    </div>` : ''}
    ${custom.nav.length ? `<div><p class="foot-h">Explore</p><ul>${custom.nav.map((n) => `<li><a href="${/^(https?:|tel:|mailto:|#)/.test(n.href) ? esc(n.href) : rel + esc(n.href)}">${esc(n.label)}</a></li>`).join('')}</ul></div>` : ''}
    ${b.hours.length ? `<div><p class="foot-h">Hours</p><ul>${b.hours.map((h) => `<li>${esc(h.days)}${h.time ? ': ' + esc(h.time) : ''}</li>`).join('')}</ul></div>` : ''}
  </div>
  <div class="wrap fine">
    <span>&copy; ${year} ${esc(b.name.replace(/\.$/, ''))}</span>
    ${cfg.credit && cfg.credit.text ? `<a href="${esc(cfg.credit.url)}">${esc(cfg.credit.text)}</a>` : ''}
  </div>
</footer>
<div class="mobile-bar">
  <a class="btn btn-main" href="${tel(b.phone)}">Call now</a>
  ${ORDER ? `<a class="btn btn-alt" href="${rel}order.html">${esc(ORDER.label)}</a>` : STORE ? `<a class="btn btn-alt" href="${rel}shop.html">${esc(STORE.label)}</a>` : `<a class="btn btn-alt" href="${rel}index.html#contact">${esc(s.ctaText)}</a>`}
</div>
<script src="${rel}site.js?v=${BUILD}" defer></script>
${HAS_CUSTOM_JS ? `<script type="module" src="${rel}assets/custom.js?v=${BUILD}"></script>` : ''}
${formScript()}
${trackScript()}
${assistantScript()}
</body>
</html>`;

// AI chat assistant add-on ("Sparky for your business"). Set "assistant": { "id": "<assistant id from the admin portal>" }.
const assistantScript = () => {
  const id = cfg.assistant && cfg.assistant.id;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return '';
  return `<script src="https://websites.datasparktech.com/assets/js/assistant.js" data-assistant="${esc(id)}" defer></script>`;
};

// Built-in, cookie-free visitor counter (DataSpark portal). Off for demos, or set "analytics": { "visitorStats": false }.
const trackScript = () => {
  const key = cfg.contactForm.portalKey;
  if (!key || cfg.demo || (cfg.analytics && cfg.analytics.visitorStats === false)) return '';
  return `<script>(function(){try{if(navigator.webdriver)return;var u=new URLSearchParams(location.search).get('utm_source')||'';var d=JSON.stringify({k:${JSON.stringify(key)},p:location.pathname,r:document.referrer,u:u});var e='https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/track';if(navigator.sendBeacon){navigator.sendBeacon(e,new Blob([d],{type:'text/plain'}))}else{fetch(e,{method:'POST',body:d,keepalive:true,headers:{'Content-Type':'text/plain'}})}}catch(_){}})();</script>`;
};

const contactForm = (rel, preselect) => {
  const portalKey = cfg.contactForm.portalKey; // leads go to the client's DataSpark portal inbox
  const key = cfg.contactForm.web3formsKey;
  const action = key ? 'https://api.web3forms.com/submit' : `mailto:${b.email}`;
  const thanks = domain ? `${domain}/thanks.html` : '';
  const attrs = cfg.demo ? 'data-demo="1"' : portalKey ? `data-portal="${esc(portalKey)}" data-thanks="${rel}thanks.html"` : '';
  return `
  <form class="form" action="${esc(action)}" method="POST" ${key ? '' : 'enctype="text/plain"'} ${attrs}>
    <input type="text" name="_hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    ${key ? `<input type="hidden" name="access_key" value="${esc(key)}">
    <input type="hidden" name="subject" value="New website inquiry - ${esc(b.name)}">
    ${thanks ? `<input type="hidden" name="redirect" value="${esc(thanks)}">` : ''}
    <input type="checkbox" name="botcheck" class="hp" tabindex="-1" autocomplete="off">` : ''}
    <div class="two">
      <label>Name<input name="name" required autocomplete="name"></label>
      <label>Phone<input name="phone" type="tel" required autocomplete="tel"></label>
    </div>
    <label>Email<input name="email" type="email" autocomplete="email"></label>
    <label>What do you need?
      <select name="service">
        ${cfg.services.map((x) => `<option${preselect === x.slug ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}
        <option>Something else</option>
      </select>
    </label>
    <label>Details<textarea name="message" rows="4" placeholder="A few words about the job, timing, address area..."></textarea></label>
    <button class="btn btn-main wide" type="submit">${esc(s.ctaText)}</button>
    <p class="small">Rather talk? Call <a href="${tel(b.phone)}">${esc(b.phone)}</a>.</p>
    <p class="small form-note" role="status"></p>
  </form>`;
};
const formScript = () => `<script>
document.querySelectorAll('form[data-portal],form[data-demo]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();
var note=f.querySelector('.form-note'),btn=f.querySelector('button[type=submit]');
if(f.dataset.demo){note.textContent='This is a demo website, so the form is turned off. Your real site sends inquiries straight to you.';return;}
var v=function(n){var el=f.elements[n];return el?el.value.trim():''};
if(!v('phone')&&!v('email')){note.textContent='Add a phone number or email so we can reach you.';return;}
btn.disabled=true;note.textContent='Sending...';
fetch('https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/intake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'site',key:f.dataset.portal,_hp:v('_hp'),name:v('name'),phone:v('phone'),email:v('email'),service:v('service'),message:v('message'),page:location.pathname})})
.then(function(r){if(!r.ok)throw 0;location.href=f.dataset.thanks;}).catch(function(){btn.disabled=false;note.textContent='That did not send. Please call us instead.';});});});
</script>`;

const proBlock = () => (pro.paymentLink || pro.bookingLink) ? `
<section class="pro">
  <div class="wrap pro-row">
    <h2>Book or pay online</h2>
    <div class="pro-btns">
      ${pro.bookingLink ? `<a class="btn btn-main" href="${esc(pro.bookingLink)}" rel="noopener">${esc(pro.bookingLabel || 'Book an appointment')}</a>` : ''}
      ${pro.paymentLink ? `<a class="btn btn-alt" href="${esc(pro.paymentLink)}" rel="noopener">${esc(pro.paymentLabel || 'Make a payment')}</a>` : ''}
    </div>
  </div>
</section>` : '';

/* ---------- hero per style ---------- */
const heroImg = (cls, eager = true) => s.heroImage
  ? `<img class="${cls}" src="${esc(s.heroImage)}" ${heroMobile(s.heroImage) ? `srcset="${esc(heroMobile(s.heroImage))} 900w, ${esc(s.heroImage)} 1600w" sizes="(max-width:700px) 100vw, 60vw"` : ''} alt="${esc(seo.heroAlt || `${b.name} in ${cityState}`)}" width="1600" height="1067" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
  : `<div class="${cls} art" role="img" aria-label="${esc(b.name)}"></div>`;
const proof = () => {
  const items = [];
  if (summary) items.push(`<li><b>${esc(summary.rating)}</b><span>${esc(summary.count)}+ ${esc(summary.source || 'Google')} reviews</span></li>`);
  if (yearsIn > 1) items.push(`<li><b data-count="${yearsIn}">${yearsIn}</b><span>years in ${esc(city || 'business')}</span></li>`);
  if (cfg.serviceAreas.length > 2) items.push(`<li><b data-count="${cfg.serviceAreas.length}">${cfg.serviceAreas.length}</b><span>areas served</span></li>`);
  return items.length ? `<ul class="proof">${items.join('')}</ul>` : '';
};
const fill = (h, rel) => clean(h)
  .replace(/\{\{phone\}\}/g, esc(b.phone)).replace(/\{\{phone_link\}\}/g, tel(b.phone))
  .replace(/\{\{cta_link\}\}/g, esc(ctaHref(rel))).replace(/\{\{cta_text\}\}/g, esc(primaryLabel()))
  .replace(/\{\{name\}\}/g, esc(b.name)).replace(/\{\{contact_form\}\}/g, () => contactForm(rel))
  .replace(/\{\{rel\}\}/g, rel).replace(/\{\{portal_key\}\}/g, esc((cfg.contactForm && cfg.contactForm.portalKey) || ''));
const ctas = (rel) => `<div class="ctas"><a class="btn btn-main" href="${esc(ctaHref(rel))}">${esc(primaryLabel())}</a><a class="btn btn-alt" href="#contact">${s.primaryCta === 'call' ? esc(s.ctaText) : 'Ask a question'}</a></div>`;

const HERO = {
  aurora: (rel) => `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      ${summary ? `<p class="rating"><span class="stars" aria-hidden="true">${stars(summary.rating)}</span> Rated ${esc(summary.rating)} by ${esc(summary.count)}+ customers</p>` : ''}
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      ${ctas(rel)}
      ${proof()}
    </div>
    <div class="hero-media">${heroImg('hero-img')}<ul class="chips">${b.badges.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
  </div>
</section>`,
  motion: (rel) => `
<section class="hero">
  <div class="hero-photo">${heroImg('hero-img')}</div>
  <div class="hero-band">
    <p class="mega" aria-hidden="true"><span>${esc(b.tagline)}</span></p>
    <div class="wrap hero-grid">
      <h1>${esc(b.tagline)}</h1>
      <div><p class="lead">${esc(b.description)}</p>${ctas(rel)}</div>
    </div>
  </div>
</section>
${cfg.services.length ? `<div class="ticker" aria-hidden="true"><div>${[...cfg.services, ...cfg.services, ...cfg.services].map((x) => `<span>${esc(x.name)}</span>`).join('')}</div></div>` : ''}`,
  luxe: (rel) => `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      ${ctas(rel)}
      ${b.hours.length ? `<dl class="hero-hours">${b.hours.slice(0, 3).map((h) => `<div><dt>${esc(h.days)}</dt><dd>${esc(h.time)}</dd></div>`).join('')}</dl>` : ''}
    </div>
    <div class="arch">${heroImg('hero-img')}</div>
  </div>
</section>`,
  fresh: (rel) => `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      ${ctas(rel)}
      ${proof()}
    </div>
    <div class="hero-media">
      <div class="blob" aria-hidden="true"></div>
      ${heroImg('hero-img')}
      ${b.badges[0] ? `<p class="sticker" title="${esc(b.badges[0])}"><svg viewBox="0 0 120 120" aria-hidden="true"><defs><path id="c" d="M60 60m-44 0a44 44 0 1 1 88 0a44 44 0 1 1-88 0"/></defs><text><textPath href="#c" textLength="272" lengthAdjust="spacing">${esc((b.badges[0].slice(0, 22) + ' \u2022 ').repeat(2))}</textPath></text></svg><span aria-hidden="true">&#9733;</span></p>` : ''}
    </div>
  </div>
</section>`,
  rapid: (rel) => `
<div class="alert"><div class="wrap"><span class="dot" aria-hidden="true"></span><span>${esc(b.badges[0] || 'Fast, friendly service')}</span><a href="${tel(b.phone)}">Call ${esc(b.phone)}</a></div></div>
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      <a class="phone-xl" href="${tel(b.phone)}"><small>Talk to a real person now</small>${esc(b.phone)}</a>
      ${ctas(rel)}
    </div>
    <div class="hero-media">${heroImg('hero-img')}${b.badges[1] ? `<p class="eta"><b>${esc(b.badges[1])}</b>${b.badges[2] ? `<span>${esc(b.badges[2])}</span>` : ''}</p>` : ''}</div>
  </div>
</section>`,
  climate: (rel) => `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      ${ctas(rel)}
      ${proof()}
    </div>
    <div class="hero-media">${heroImg('hero-img')}<div class="dial" aria-hidden="true"><span>72<sup>&deg;</sup></span><small>Just right</small></div></div>
  </div>
</section>`,
  garage: (rel) => `
<section class="hero">
  <div class="hero-bg">${heroImg('hero-img')}</div>
  <div class="wrap hero-in">
    <h1>${esc(b.tagline)}</h1>
    <p class="lead">${esc(b.description)}</p>
    ${ctas(rel)}
  </div>
  ${b.badges.length ? `<div class="hazard"><ul class="wrap spec">${b.badges.slice(0, 4).map((x, i) => `<li><span>${String(i + 1).padStart(2, '0')}</span>${esc(x)}</li>`).join('')}</ul></div>` : ''}
</section>`,
  pulse: (rel) => `
<section class="hero">
  <div class="hero-bg">${heroImg('hero-img')}</div>
  <div class="wrap hero-in">
    <h1 class="stack">${esc(b.tagline).split(/\s+/).map((w, i) => `<span style="--i:${i}">${w}</span>`).join(' ')}</h1>
    <p class="lead">${esc(b.description)}</p>
    ${ctas(rel)}
    ${proof()}
  </div>
</section>`,
  grove: (rel) => `
<section class="hero">
  <div class="wrap hero-copy">
    <h1>${esc(b.tagline)}</h1>
    <p class="lead">${esc(b.description)}</p>
    ${ctas(rel)}
  </div>
  <div class="wrap"><div class="pano">${heroImg('hero-img')}${b.badges.length ? `<ul class="chips">${b.badges.slice(0, 3).map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div></div>
</section>`,
  playful: (rel) => `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      ${ctas(rel)}
    </div>
    <div class="hero-media"><div class="ring">${heroImg('hero-img')}</div>${b.badges.slice(0, 3).map((x, i) => `<span class="bubble b${i}">${esc(x)}</span>`).join('')}</div>
  </div>
</section>`,
  artisan: (rel) => `
<section class="hero">
  <div class="wrap hero-grid">
    <figure class="frame">${heroImg('hero-img')}${b.yearFounded ? `<figcaption>Since ${esc(b.yearFounded)}</figcaption>` : ''}</figure>
    <div class="hero-copy">
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      ${ctas(rel)}
      ${b.hours.length ? `<dl class="hero-hours">${b.hours.slice(0, 3).map((h) => `<div><dt>${esc(h.days)}</dt><dd>${esc(h.time)}</dd></div>`).join('')}</dl>` : ''}
    </div>
  </div>
</section>`,
  bistro: (rel) => `
<section class="hero">
  <div class="hero-bg">${heroImg('hero-img')}</div>
  <div class="wrap hero-in">
    <h1>${esc(b.tagline)}</h1>
    <p class="lead">${esc(b.description)}</p>
    ${ctas(rel)}
  </div>
  ${b.hours.length ? `<div class="hours-bar"><dl class="wrap">${b.hours.slice(0, 3).map((h) => `<div><dt>${esc(h.days)}</dt><dd>${esc(h.time)}</dd></div>`).join('')}</dl></div>` : ''}
</section>`,
  clinic: (rel) => `
<section class="hero">
  <div class="wrap">
    <div class="hero-card">
      <div class="hero-copy">
        <h1>${esc(b.tagline)}</h1>
        <p class="lead">${esc(b.description)}</p>
        ${ctas(rel)}
      </div>
      <div class="hero-media">${heroImg('hero-img')}${b.hours[0] ? `<div class="appt"><span>Open ${esc(b.hours[0].days)}</span><b>${esc(b.hours[0].time)}</b><a href="${esc(ctaHref(rel))}">${esc(s.ctaText)}</a></div>` : ''}</div>
    </div>
    ${b.badges.length ? `<ul class="trust">${b.badges.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
  </div>
</section>`,
  ledger: (rel) => `
<section class="hero">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      ${ctas(rel)}
    </div>
    <div class="statement">
      <div class="st-head"><span>${esc(b.name)}</span><span>${esc(city)}</span></div>
      ${heroImg('st-img')}
      <ul>${b.badges.slice(0, 4).map((x) => `<li><span>${esc(x)}</span><b>&#10003;</b></li>`).join('')}</ul>
    </div>
  </div>
</section>`,
  estate: (rel) => `
<section class="hero">
  <div class="wrap">
    <h1>${esc(b.tagline)}</h1>
    <div class="hero-row"><p class="lead">${esc(b.description)}</p>${ctas(rel)}</div>
  </div>
  <figure class="wide-shot">${heroImg('hero-img')}${cityState ? `<figcaption class="wrap">${esc(cityState)}</figcaption>` : ''}</figure>
</section>`,
  gallery: (rel) => `
<section class="hero">
  <div class="mosaic">
    ${heroImg('m m0')}
    ${cfg.gallery.slice(0, 3).map((g, i) => `<img class="m m${i + 1}" src="${esc(g.src)}" alt="${esc(g.alt)}" width="800" height="1000" decoding="async">`).join('')}
  </div>
  <div class="wrap hero-in">
    <h1>${esc(b.tagline)}</h1>
    <p class="lead">${esc(b.description)}</p>
    ${ctas(rel)}
  </div>
</section>`,
};

/* ---------- home page ---------- */
const home = () => {
  const rel = '';
  const title = seo.title || `${b.name} | ${cfg.services[0] ? cfg.services.slice(0, 2).map((x) => x.name).join(' & ') + (cityState ? ' in ' + cityState : '') : cityState}`;
  const graph = [businessLd(), { '@type': 'WebSite', '@id': domain + '/#website', url: domain ? domain + '/' : undefined, name: b.name, publisher: { '@id': orgId } }, faqLd()].filter(Boolean);
  const P = {
    hero: () => `${HERO[STYLE](rel)}`,
    services: () => `<section id="services" class="band services">
  <div class="wrap">
    <div class="sec-head"><h2>${esc(seo.servicesHeading || (city ? `What we do in ${city}` : 'What we do'))}</h2>${cfg.serviceAreas.length ? `<p>Serving ${esc(cfg.serviceAreas.slice(0, 4).join(', '))}${cfg.serviceAreas.length > 4 ? ' and nearby' : ''}.</p>` : ''}</div>
    <div class="svc">
      ${cfg.services.map((x) => `
      <a class="svc-item" href="services/${esc(x.slug)}.html">
        ${x.image ? `<img class="svc-img" src="${esc(x.image)}" alt="${esc(x.imageAlt || x.name)}" width="700" height="520" loading="lazy" decoding="async">` : ''}
        <span class="n" aria-hidden="true">${String(cfg.services.indexOf(x) + 1).padStart(2, '0')}</span>
        <h3>${esc(x.name)}</h3>
        <p>${esc(x.short)}</p>
        ${x.price ? `<span class="price">${esc(x.price)}</span>` : ''}
        <span class="go">Details</span>
      </a>`).join('')}
    </div>
  </div>
</section>`,
    pro: () => `${proBlock()}`,
    about: () => `${HIDE.has('about') ? '' : `<section id="about" class="band about">
  <div class="wrap split">
    <div>
      <h2>${esc(cfg.about.heading)}</h2>
      ${String(cfg.about.text || '').split(/\n\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}
      ${b.badges.length ? `<ul class="checks">${b.badges.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    </div>
    ${cfg.about.image ? `<img class="about-img" data-parallax src="${esc(cfg.about.image)}" alt="${esc(cfg.about.imageAlt || `The ${b.name} team`)}" width="900" height="1100" loading="lazy" decoding="async">` : `<div class="about-card">${yearsIn > 1 ? `<p class="about-num"><b>${yearsIn}</b> years</p><p>serving ${esc(city || 'our neighbors')}</p>` : `<p class="about-num"><b>${esc(city || 'Local')}</b></p><p>owned and operated</p>`}</div>`}
  </div>
</section>`}`,
    gallery: () => `${cfg.gallery.length && !HIDE.has('gallery') ? `<section class="band gallery-band"><div class="wrap"><h2>Recent work</h2><div class="gallery">${cfg.gallery.map((g, i) => `<figure class="${i === 0 ? 'wide' : ''}"><img src="${esc(g.src)}" alt="${esc(g.alt)}" width="800" height="600" loading="lazy" decoding="async"></figure>`).join('')}</div></div></section>` : ''}`,
    reviews: () => `${reviews.length && !HIDE.has('reviews') ? `<section id="reviews" class="band reviews">
  <div class="wrap">
    <h2>What customers say</h2>
    <div class="rev">
      ${reviews.map((r) => `
      <figure class="rev-item">
        <span class="stars" aria-label="${esc(r.rating)} out of 5">${stars(r.rating)}</span>
        <blockquote>${esc(r.text)}</blockquote>
        <figcaption>${esc(r.name)}</figcaption>
      </figure>`).join('')}
    </div>
    ${b.social.google ? `<p><a class="btn btn-alt" href="${esc(b.social.google)}" rel="noopener">Read more reviews on Google</a></p>` : ''}
  </div>
</section>` : ''}`,
    areas: () => `${cfg.serviceAreas.length && !HIDE.has('areas') ? `<section class="band areas-band">
  <div class="wrap split">
    <div>
      <h2>Where we work</h2>
      <ul class="areas">${cfg.serviceAreas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
    </div>
    <iframe class="map" title="Map of ${esc(cityState)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
      src="https://maps.google.com/maps?q=${encodeURIComponent(b.showAddress && b.address.street ? `${b.address.street}, ${cityState}` : cityState)}&z=10&output=embed"></iframe>
  </div>
</section>` : ''}`,
    faq: () => `${cfg.faq.length && !HIDE.has('faq') ? `<section class="band faq"><div class="wrap narrow"><h2>Questions people ask</h2>${cfg.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div></section>` : ''}`,
    contact: () => `<section id="contact" class="band contact">
  <div class="wrap split">
    <div>
      <h2>${esc(s.ctaText)}</h2>
      <p>Tell us what you need and we'll get back to you quickly. For anything urgent, call.</p>
      <p class="big"><a href="${tel(b.phone)}">${esc(b.phone)}</a></p>
      ${b.hours.length ? `<ul class="hours">${b.hours.map((h) => `<li><span>${esc(h.days)}</span><span>${esc(h.time)}</span></li>`).join('')}</ul>` : ''}
    </div>
    ${contactForm(rel)}
  </div>
</section>`
  };
    P.hero = custom.hero ? () => fill(custom.hero, rel) : P.hero;
  const ORDER = ['hero', 'services', 'pro', 'about', 'gallery', 'reviews', 'areas', 'faq'];
  const order = Array.isArray(custom.order) && custom.order.length ? custom.order.filter((k) => ORDER.includes(k)) : ORDER;
  const extra = (after) => custom.sections.filter((x) => (x.after || 'faq') === after).map((x) => `<section${x.id ? ` id="${esc(x.id)}"` : ''} class="band custom-band">${fill(x.html, rel)}</section>`).join('\n');
  const top = custom.home ? fill(custom.home, rel) : order.map((k) => P[k]() + '\n' + extra(k)).join('\n');
  return head({ title, description: seo.description || b.description, canonical: '/', rel, graph }) + header(rel) + `
<main id="main">
${extra('top')}
${top}
${P.contact()}
${extra('contact')}
</main>` + footer(rel);
};

/* ---------- service pages ---------- */
const servicePage = (x) => {
  const rel = '../';
  const title = `${x.name}${cityState ? ' in ' + cityState : ''} | ${b.name}`;
  const desc = `${x.short} ${cfg.serviceAreas.length ? 'Serving ' + cfg.serviceAreas.slice(0, 4).join(', ') + '.' : ''} Call ${b.phone}.`;
  const others = cfg.services.filter((o) => o.slug !== x.slug);
  const url = `/services/${x.slug}.html`;
  const graph = [businessLd(), { '@type': 'Service', name: x.name, serviceType: x.name, description: x.details || x.short, provider: { '@id': orgId }, areaServed: cfg.serviceAreas.map((a) => ({ '@type': 'City', name: a })), url: domain ? domain + url : undefined },
    crumbsLd([['Home', '/'], [x.name, url]])];
  if (typeof custom.servicePages[x.slug] === 'string') return head({ title, description: desc, canonical: url, rel, graph }) + header(rel) + `
<main id="main" class="custom-page">
${fill(custom.servicePages[x.slug], rel)}
</main>` + footer(rel);
  return head({ title, description: desc, canonical: url, rel, graph }) + header(rel) + `
<main id="main">
<section class="page-hero">
  <div class="wrap">
    <nav class="crumbs" aria-label="Breadcrumb"><a href="../index.html">Home</a> <span aria-hidden="true">/</span> ${esc(x.name)}</nav>
    <h1>${esc(x.name)}${city ? ` in ${esc(city)}` : ''}</h1>
    <p class="lead">${esc(x.short)}</p>
    <div class="ctas"><a class="btn btn-main" href="${tel(b.phone)}">Call ${esc(b.phone)}</a><a class="btn btn-alt" href="#quote">${esc(s.ctaText)}</a></div>
  </div>
</section>
<section class="band">
  <div class="wrap split">
    <div class="prose">
      <h2>How we handle ${esc(x.name.toLowerCase())}</h2>
      ${String(x.details || x.short).split(/\n\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}
      ${x.price ? `<p class="price big-price">${esc(x.price)}</p>` : ''}
      ${b.badges.length ? `<ul class="checks">${b.badges.map((y) => `<li>${esc(y)}</li>`).join('')}</ul>` : ''}
      ${cfg.serviceAreas.length ? `<h3>Areas we cover</h3><p>${cfg.serviceAreas.map(esc).join(', ')}</p>` : ''}
    </div>
    <div id="quote">${contactForm(rel, x.slug)}</div>
  </div>
</section>
${others.length ? `<section class="band services"><div class="wrap"><h2>Other services</h2><div class="svc">${others.map((o) => `<a class="svc-item" href="${esc(o.slug)}.html"><h3>${esc(o.name)}</h3><p>${esc(o.short)}</p><span class="go">Details</span></a>`).join('')}</div></div></section>` : ''}
</main>` + footer(rel);
};

const simplePage = (title, h1, body, canon, robots) => head({ title: `${title} | ${b.name}`, description: body.replace(/<[^>]+>/g, ''), canonical: canon, rel: '', robots }) + header('') + `
<main id="main"><section class="page-hero"><div class="wrap narrow">
  <h1>${h1}</h1>
  <p class="lead">${body}</p>
  <div class="ctas"><a class="btn btn-main" href="index.html">Back to home</a><a class="btn btn-alt" href="${tel(b.phone)}">Call ${esc(b.phone)}</a></div>
</div></section></main>` + footer('');

/* ---------- styles: shared base + one block per style ---------- */
const P = t.primary || '#1f4d7a', A = t.accent || '#f5b301', D = t.dark || '#0f1b2a';
const base = `:root{--p:${P};--a:${A};--d:${D};--fd:${FONTS.display},system-ui,sans-serif;--fb:${FONTS.body},system-ui,sans-serif}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:90px;-webkit-text-size-adjust:100%}
body{margin:0;font:17px/1.65 var(--fb);color:var(--ink);background:var(--bg);overflow-x:clip;-webkit-font-smoothing:antialiased}
img{max-width:100%;height:auto;display:block}a{color:inherit}
h1,h2,h3{font-family:var(--fd);line-height:1.08;margin:0 0 .45em;text-wrap:balance;letter-spacing:-.01em}
h2{font-size:clamp(30px,4vw,48px)}h3{font-size:21px}p{margin:0 0 1em}
.wrap{max-width:1180px;margin:0 auto;padding:0 clamp(18px,4vw,32px)}.narrow{max-width:760px}
.skip{position:absolute;left:-999px;top:8px;z-index:99;background:#000;color:#fff;padding:8px 14px;border-radius:6px}.skip:focus{left:8px}
:focus-visible{outline:3px solid var(--a);outline-offset:3px}
.demo-bar{background:#0B0920;color:#fff;text-align:center;font:600 14px/1.4 system-ui;padding:9px 12px}.demo-bar a{color:#7FE3EE}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:12px 24px;font:600 16px/1.1 var(--fb);text-decoration:none;border:2px solid transparent;cursor:pointer;transition:transform .2s,background .2s,color .2s,border-color .2s}
.btn:active{transform:scale(.98)}.wide{width:100%}
.top{position:sticky;top:0;z-index:40}.bar{display:flex;align-items:center;gap:26px;min-height:72px}
.brand{display:flex;align-items:center;gap:10px;font:700 21px/1 var(--fd);text-decoration:none;margin-right:auto}.brand img{height:40px;width:auto}
.links{display:flex;gap:24px}.links a{text-decoration:none;font-weight:500}
.ctas{display:flex;flex-wrap:wrap;gap:12px;margin:28px 0 0}
.band{padding:clamp(64px,8vw,112px) 0}.sec-head{display:flex;flex-wrap:wrap;align-items:end;justify-content:space-between;gap:12px 40px;margin-bottom:36px}.sec-head h2{margin:0}.sec-head p{margin:0;max-width:420px}
.split{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(32px,5vw,72px);align-items:start}
.svc{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:18px}
.svc-item{position:relative;display:flex;flex-direction:column;text-decoration:none;padding:28px}.svc-item p{flex:1;margin:0 0 16px}.svc-item .n,.svc-img{display:none}
main{display:flex;flex-direction:column}main>*{order:5}main>.hero,main>.alert{order:0}
.price{font-weight:600}.go{font-weight:600}
.checks{list-style:none;padding:0;margin:20px 0 0;display:grid;gap:10px}.checks li{position:relative;padding-left:30px}.checks li::before{content:"";position:absolute;left:0;top:.45em;width:16px;height:9px;border-left:2.5px solid var(--a);border-bottom:2.5px solid var(--a);transform:rotate(-45deg)}
.areas{list-style:none;padding:0;margin:0;columns:2;column-gap:28px}.areas li{padding:7px 0;break-inside:avoid}
.map{width:100%;height:360px;border:0}
.gallery{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.gallery figure{margin:0;overflow:hidden}.gallery .wide{grid-column:span 2;grid-row:span 2}.gallery img{width:100%;height:100%;object-fit:cover;aspect-ratio:4/3}
.rev{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:18px;margin:8px 0 28px}.rev-item{margin:0;padding:28px;display:flex;flex-direction:column}.rev-item blockquote{margin:12px 0 16px;flex:1}.rev-item figcaption{font-weight:600}.stars{letter-spacing:2px;color:var(--a)}
details{border-bottom:1px solid var(--line);padding:18px 0}summary{cursor:pointer;font-weight:600;font-size:18px;list-style:none;display:flex;justify-content:space-between;gap:16px}summary::-webkit-details-marker{display:none}summary::after{content:"+";font-size:24px;line-height:1;transition:transform .25s}details[open] summary::after{transform:rotate(45deg)}details p{margin:12px 0 0}
.big{font:700 clamp(28px,3.4vw,40px)/1.1 var(--fd)}.big a{text-decoration:none}
.hours{list-style:none;padding:0;max-width:400px;margin:20px 0 0}.hours li{display:flex;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid var(--line)}
.form{padding:28px}.form label{display:block;font-weight:600;font-size:15px;margin-bottom:14px}
.form input,.form select,.form textarea{display:block;width:100%;margin-top:6px;padding:13px 14px;font:inherit;font-size:16px;color:inherit;background:var(--field);border:1px solid var(--line)}
.form input:focus,.form select:focus,.form textarea:focus{outline:2px solid var(--a);outline-offset:1px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.small{font-size:14px;text-align:center;margin:12px 0 0;opacity:.8}.hp,.form .hp{display:none!important}
.pro{padding:40px 0}.pro-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:20px}.pro h2{margin:0;font-size:clamp(24px,3vw,34px)}.pro-btns{display:flex;gap:12px;flex-wrap:wrap}
.page-hero{padding:clamp(56px,8vw,104px) 0 clamp(40px,5vw,64px)}.page-hero h1{font-size:clamp(36px,5.4vw,64px);max-width:16ch}.crumbs{font-size:15px;margin-bottom:18px;opacity:.8}.crumbs a{text-decoration:none}
.prose p{max-width:62ch}.big-price{font:700 30px var(--fd)}
.foot{padding:64px 0 0;font-size:15px}.foot-grid{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:36px}.foot ul{list-style:none;padding:0;margin:0}.foot li{padding:4px 0}.foot a{text-decoration:none}.foot a:hover{text-decoration:underline}
.foot-name{font:700 22px var(--fd);margin-bottom:10px}.foot-h{font-weight:600;margin-bottom:10px}
.fine{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;margin-top:44px;padding:20px clamp(18px,4vw,32px);font-size:13px;border-top:1px solid var(--line)}
.mobile-bar{display:none}
.art{background:linear-gradient(135deg,var(--d),var(--p));min-height:360px}
[data-reveal]{opacity:0;transform:translateY(24px);transition:opacity .8s cubic-bezier(.2,.7,.2,1),transform .8s cubic-bezier(.2,.7,.2,1)}[data-reveal].in{opacity:1;transform:none}
/* logo, More menu, phone menu */
.brand img{height:44px;width:auto;max-width:200px;object-fit:contain}.brand.logo-wide img{height:50px;max-width:240px}.brand.logo-wide span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.links{align-items:center;gap:22px}.links a,.more-btn{white-space:nowrap}.more{position:relative}.more-btn{background:none;border:0;padding:0;font:inherit;font-weight:500;color:inherit;cursor:pointer}.links .more-btn{color:inherit}.more-btn::after{content:"";display:inline-block;width:6px;height:6px;margin-left:8px;border-right:2px solid;border-bottom:2px solid;transform:translateY(-3px) rotate(45deg)}
.more-menu{position:absolute;right:0;top:calc(100% + 16px);min-width:230px;padding:8px;display:none;flex-direction:column;background:var(--panel,var(--bg,#fff));border:1px solid var(--line);border-radius:14px;box-shadow:0 26px 50px -22px rgba(0,0,0,.4);z-index:60}.more-menu::before{content:"";position:absolute;left:0;right:0;top:-16px;height:16px}
.more:hover .more-menu,.more:focus-within .more-menu,.more.open .more-menu{display:flex}.links .more-menu a{padding:10px 12px;border-radius:9px;color:var(--ink)}.links .more-menu a:hover{background:color-mix(in srgb,var(--p) 12%,transparent)}
.mnav{display:none;border:0;padding:0}.mnav summary{width:46px;height:46px;display:grid;place-items:center;border:1px solid var(--line);border-radius:12px;color:inherit}.mnav summary::after{display:none}.mnav summary span{width:20px;height:2px;background:currentColor;box-shadow:0 -6px 0 currentColor,0 6px 0 currentColor;transition:transform .25s}
.mnav[open] summary span{box-shadow:none;transform:rotate(45deg)}.mnav[open] summary span::after{content:"";display:block;width:20px;height:2px;background:currentColor;transform:rotate(-90deg)}
.mnav-panel{position:absolute;left:0;right:0;top:100%;height:calc(100vh - 72px);height:calc(100dvh - 72px);box-sizing:border-box;overflow:auto;display:flex;flex-direction:column;padding:12px clamp(18px,4vw,32px) 120px;background:var(--panel,var(--bg,#fff));z-index:60;animation:mnav .25s ease-out}.mnav-panel a{padding:15px 4px;font-size:20px;font-weight:600;text-decoration:none;color:var(--ink);border-bottom:1px solid var(--line)}.mnav-panel .btn{margin-top:22px;border-bottom:0;color:#fff}
@keyframes mnav{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
/* pages rebuilt from the client's current site */
.ds-page{width:100%}.ds-page .wrap{width:100%;box-sizing:border-box}
.ds-hero{padding:clamp(64px,9vw,120px) 0 clamp(44px,6vw,72px);background:radial-gradient(900px 420px at 85% 0%,color-mix(in srgb,var(--a) 22%,transparent),transparent 70%),linear-gradient(160deg,color-mix(in srgb,var(--p) 13%,var(--bg,#fff)),var(--bg,#fff))}
.ds-hero .wrap{display:grid;grid-template-columns:1.1fr .9fr;gap:clamp(28px,5vw,64px);align-items:center}.ds-hero.no-img .wrap{grid-template-columns:minmax(0,860px)}
.ds-kicker{display:inline-block;font-size:14px;font-weight:600;letter-spacing:.02em;padding:6px 12px;border-radius:999px;background:color-mix(in srgb,var(--p) 14%,transparent);margin-bottom:16px}
.ds-hero h1{font-size:clamp(38px,5.6vw,70px);line-height:1.04;margin:0 0 18px;max-width:17ch}.ds-hero p{font-size:clamp(17px,1.6vw,20px);max-width:58ch;opacity:.86}
.ds-hero img,.ds-media img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:24px;box-shadow:0 44px 80px -44px rgba(0,0,0,.5);display:block}
.ds-sec{padding:clamp(52px,7vw,96px) 0}.ds-sec.alt{background:color-mix(in srgb,var(--p) 6%,var(--bg,#fff))}
.ds-sec .wrap{display:grid;grid-template-columns:1fr 1fr;gap:clamp(28px,5vw,72px);align-items:center}.ds-sec.no-img .wrap{grid-template-columns:minmax(0,860px)}.ds-sec.flip .ds-media{order:-1}
.ds-sec h2{margin:0 0 16px}.ds-sec p{max-width:62ch}.ds-sec .checks{margin-top:18px}
.ds-cards{list-style:none;padding:0;margin:26px 0 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:14px}.ds-cards li{padding:20px 22px;border:1px solid var(--line);border-radius:16px;background:var(--panel,transparent)}.ds-cards b{display:block;margin-bottom:4px}
.ds-gallery{columns:3 260px;column-gap:14px}.ds-gallery a{display:block;margin:0 0 14px;break-inside:avoid;border-radius:16px;overflow:hidden;cursor:zoom-in}.ds-gallery img{width:100%;height:auto;display:block;transition:transform .6s cubic-bezier(.2,.7,.2,1)}.ds-gallery a:hover img{transform:scale(1.05)}
.ds-strip{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin-top:28px}.ds-strip a{display:block;border-radius:14px;overflow:hidden;cursor:zoom-in}.ds-strip img{width:100%;aspect-ratio:1;object-fit:cover;display:block;transition:transform .5s}.ds-strip a:hover img{transform:scale(1.06)}
.ds-faq{max-width:860px}.ds-note{padding:18px 20px;border-radius:14px;border:1px dashed var(--line);margin-top:18px}
.ds-cta{padding:clamp(56px,8vw,104px) 0;text-align:center;background:linear-gradient(135deg,var(--d,#111),color-mix(in srgb,var(--p) 70%,#000));color:#fff}.ds-cta h2{color:#fff;margin:0 0 12px}.ds-cta p{opacity:.85;margin:0 auto 6px;max-width:56ch}.ds-cta .ctas{justify-content:center}
.ds-cta .btn-main{background:#fff;color:#14111f;border-color:#fff}.ds-cta .btn-alt{background:transparent;color:#fff;border-color:rgba(255,255,255,.65)}.ds-cta .btn-alt:hover{background:rgba(255,255,255,.12)}
.ds-page .ctas a[href^="tel:"]~a[href^="tel:"]{display:none}
.lb{position:fixed;inset:0;z-index:200;background:rgba(5,5,8,.9);display:none;place-items:center;padding:24px}.lb.on{display:grid}.lb img{max-width:100%;max-height:88vh;border-radius:12px;box-shadow:0 30px 80px rgba(0,0,0,.6)}.lb button{position:absolute;top:14px;right:20px;font-size:42px;line-height:1;color:#fff;background:none;border:0;cursor:pointer}
@media(max-width:560px){.brand{font-size:18px;min-width:0}.brand span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.brand img{height:38px;max-width:150px}}
@media(max-width:900px){.mnav{display:block}.ds-hero .wrap,.ds-sec .wrap{grid-template-columns:1fr}.ds-sec.flip .ds-media{order:0}}
@media(max-width:900px){.links,.call{display:none}.split,.foot-grid{grid-template-columns:1fr}
.mobile-bar{display:grid;grid-template-columns:1fr 1fr;gap:8px;position:fixed;left:0;right:0;bottom:0;padding:10px;z-index:50;background:var(--bg);border-top:1px solid var(--line)}.foot{padding-bottom:90px}.gallery{grid-template-columns:1fr 1fr}}
@media(max-width:560px){.two{grid-template-columns:1fr}.areas{columns:1}.gallery .wide{grid-column:span 2;grid-row:auto}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}[data-reveal]{opacity:1;transform:none}}
`;

const STYLES = {
/* AURORA: night navy, cursor-lit */
aurora: `:root{--bg:#0F1626;--panel:#162036;--panel2:#1C2843;--ink:#E7ECF5;--muted:#9EABC2;--line:rgba(231,236,245,.1);--field:#0F1626;--glow:color-mix(in srgb,var(--p) 55%,#7dd3fc)}
body{color:var(--ink)}p{color:var(--muted)}h1,h2,h3{color:#fff;font-weight:700;letter-spacing:-.025em}
.btn{border-radius:12px}.btn-main{background:var(--a);color:#0F1626}.btn-main:hover{background:#fff}.btn-alt{background:transparent;color:#fff;border-color:rgba(255,255,255,.22)}.btn-alt:hover{border-color:#fff}
.top{background:rgba(15,22,38,.82);backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}.brand{color:#fff}.links a{color:var(--muted)}.links a:hover{color:#fff}
.hero{position:relative;padding:clamp(56px,8vw,110px) 0 clamp(70px,9vw,120px);overflow:hidden;--mx:70%;--my:30%;background:radial-gradient(600px circle at var(--mx) var(--my),color-mix(in srgb,var(--glow) 22%,transparent),transparent 60%),var(--bg)}
.hero::before{content:"";position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.07) 1px,transparent 1px);background-size:28px 28px;mask-image:radial-gradient(500px circle at var(--mx) var(--my),#000,transparent 70%);-webkit-mask-image:radial-gradient(500px circle at var(--mx) var(--my),#000,transparent 70%);pointer-events:none}
.hero-grid{position:relative;display:grid;grid-template-columns:1.1fr .9fr;gap:clamp(30px,5vw,64px);align-items:center}
.hero h1{font-size:clamp(40px,5.6vw,72px)}.lead{font-size:19px;max-width:560px}.rating{color:#fff;font-weight:500;font-size:15px}
.hero-media{position:relative}.hero-img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:28px;box-shadow:0 40px 90px -30px rgba(0,0,0,.7)}
.chips{position:absolute;left:-18px;bottom:24px;list-style:none;margin:0;padding:0;display:grid;gap:8px}.chips li{background:rgba(15,22,38,.85);backdrop-filter:blur(8px);border:1px solid var(--line);color:#fff;font-size:14px;padding:9px 14px;border-radius:12px;width:max-content}
.proof{display:flex;gap:36px;list-style:none;padding:0;margin:40px 0 0}.proof b{display:block;font:700 34px/1 var(--fd);color:#fff}.proof span{font-size:14px;color:var(--muted)}
.services{background:linear-gradient(var(--bg),#121b2f)}
.svc-item{border-radius:20px;background:var(--panel);border:1px solid var(--line);overflow:hidden;--x:50%;--y:50%;transition:transform .25s,border-color .25s}
.svc-item::before{content:"";position:absolute;inset:0;background:radial-gradient(320px circle at var(--x) var(--y),color-mix(in srgb,var(--glow) 18%,transparent),transparent 65%);opacity:0;transition:opacity .3s;pointer-events:none}
.svc-item:hover{border-color:color-mix(in srgb,var(--glow) 50%,transparent)}.svc-item:hover::before{opacity:1}.svc-item h3,.svc-item p,.svc-item span{position:relative}.price{color:var(--a)}.go{color:#fff}.go::after{content:"";display:inline-block;width:7px;height:7px;border-top:2px solid;border-right:2px solid;transform:rotate(45deg);margin-left:8px;vertical-align:1px}
.about-card{background:var(--panel);border:1px solid var(--line);border-radius:24px;padding:40px}.about-num b{font:700 64px/1 var(--fd);color:#fff}.about-img{border-radius:24px;width:100%;aspect-ratio:4/5;object-fit:cover}
.rev-item{background:var(--panel);border:1px solid var(--line);border-radius:20px}.rev-item blockquote{color:var(--ink)}
.map{border-radius:20px;filter:invert(.9) hue-rotate(180deg) saturate(.6)}
.areas li{border-bottom:1px solid var(--line);color:var(--ink)}
.contact{background:var(--panel)}.form{background:var(--bg);border:1px solid var(--line);border-radius:20px}.form input,.form select,.form textarea{border-radius:10px}.big a{color:var(--a)}
.pro{background:var(--panel2)}.page-hero{background:radial-gradient(500px circle at 80% 0,color-mix(in srgb,var(--glow) 20%,transparent),transparent 60%)}
.foot{background:#0A101C;color:var(--muted)}.foot-name,.foot-h{color:#fff}.gallery figure{border-radius:16px}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.hero-img{aspect-ratio:4/3}.chips{left:12px}}`,

/* MOTION: concrete + condensed, headline slides on scroll */
motion: `:root{--bg:#EDEFF1;--panel:#FFFFFF;--ink:#16191D;--muted:#575E66;--line:#D5D9DE;--field:#F6F7F8}
h1,h2,h3{font-weight:800;text-transform:none;letter-spacing:-.005em}h2{font-size:clamp(38px,5.2vw,64px);line-height:.98}p{color:var(--muted)}
.btn{border-radius:4px;text-transform:none;font-weight:600}.btn-main{background:var(--a);color:#111}.btn-main:hover{background:var(--ink);color:#fff}.btn-alt{border-color:var(--ink);color:var(--ink);background:transparent}.btn-alt:hover{background:var(--ink);color:#fff}
.top{background:var(--bg);border-bottom:2px solid var(--ink)}.brand{font-size:26px;text-transform:uppercase;letter-spacing:.01em}.links a{color:var(--ink)}.links a:hover{color:var(--p)}
.hero{position:relative;background:var(--ink);color:#fff;overflow:hidden}
.hero-photo{position:relative;height:clamp(300px,52vw,620px);overflow:hidden;clip-path:polygon(0 0,100% 0,100% 86%,0 100%)}
.hero-img{width:100%;height:100%;object-fit:cover;transform:scale(1.08);will-change:transform}
.hero-photo::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.45))}
.hero-band{position:relative;padding:0 0 clamp(48px,6vw,80px);margin-top:calc(-1 * clamp(70px,9vw,130px))}
.mega{position:relative;z-index:2;margin:0 0 18px;white-space:nowrap;font:800 clamp(64px,13vw,190px)/.85 var(--fd);color:var(--a);will-change:transform;transform:translateX(var(--shift,0px))}
.hero-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(24px,4vw,60px);align-items:end}
.hero h1{font-size:clamp(28px,3.2vw,40px);color:#fff;font-weight:700;margin:0}.hero .lead{color:rgba(255,255,255,.78);font-size:18px}.hero .btn-alt{border-color:#fff;color:#fff}.hero .btn-alt:hover{background:#fff;color:var(--ink)}
.ticker{background:var(--a);color:#111;overflow:hidden;border-block:2px solid var(--ink)}.ticker div{display:flex;width:max-content;animation:tick 38s linear infinite}.ticker span{font:700 22px/1 var(--fd);text-transform:uppercase;padding:16px 28px;white-space:nowrap}.ticker span::after{content:"/";margin-left:56px;opacity:.5}
@keyframes tick{to{transform:translateX(-33.333%)}}
.svc{grid-template-columns:1fr;gap:0;border-top:2px solid var(--ink)}
.svc-item{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.4fr) auto auto;align-items:center;gap:20px 40px;padding:28px 6px;border-bottom:1px solid var(--line);transition:background .25s,padding .25s}
.svc-item h3{font-size:clamp(26px,2.6vw,34px);margin:0}.svc-item p{margin:0}.svc-item:hover{background:var(--panel);padding-left:20px}.price{color:var(--p)}
.go{font-size:0;width:52px;height:52px;border-radius:50%;border:2px solid var(--ink);position:relative;transition:background .25s}.go::after{content:"";position:absolute;left:50%;top:50%;width:12px;height:12px;border-top:2.5px solid;border-right:2.5px solid;transform:translate(-65%,-50%) rotate(45deg)}.svc-item:hover .go{background:var(--a);border-color:var(--a)}
.about{background:var(--panel)}.about-card{background:var(--ink);color:#fff;padding:44px;clip-path:polygon(0 0,100% 0,100% 88%,88% 100%,0 100%)}.about-card p{color:rgba(255,255,255,.75)}.about-num b{font:800 96px/.9 var(--fd);color:var(--a)}
.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;clip-path:polygon(0 0,100% 0,100% 90%,0 100%)}
.rev-item{background:var(--panel);border-left:6px solid var(--a)}
.areas li{font:600 20px var(--fd);border-bottom:1px solid var(--line)}
.contact{background:var(--ink);color:#fff}.contact p{color:rgba(255,255,255,.75)}.contact h2{color:#fff}.contact .big a{color:var(--a)}.contact .hours li{border-color:rgba(255,255,255,.15)}
.form{background:var(--panel);color:var(--ink);border-top:6px solid var(--a)}.form input,.form select,.form textarea{border-radius:3px}
.pro{background:var(--a);color:#111}.page-hero{background:var(--ink);color:#fff}.page-hero h1{color:#fff}.page-hero .lead{color:rgba(255,255,255,.78)}.page-hero .btn-alt{border-color:#fff;color:#fff}.crumbs a{color:#fff}
.foot{background:var(--ink);color:#B6BCC4}.foot-name{color:#fff;font-size:28px;text-transform:uppercase}.foot-h{color:#fff}.fine{border-color:rgba(255,255,255,.12)}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.svc-item{grid-template-columns:1fr auto auto}.svc-item p{grid-column:1/-1;grid-row:2}}`,

/* LUXE: sage-white, serif, arched reveal */
luxe: `:root{--bg:#EEF0EA;--panel:#F8F9F5;--ink:#25201E;--muted:#6B6460;--line:#D9DCD2;--field:#F8F9F5}
h1,h2,h3{font-weight:500;letter-spacing:-.01em}h1{font-style:normal}h2{font-size:clamp(36px,4.8vw,60px)}h3{font-size:26px;font-weight:600}
body{font-size:17px;line-height:1.75}p{color:var(--muted)}
.btn{border-radius:999px;font-weight:500;letter-spacing:.01em}.btn-main{background:var(--ink);color:var(--bg)}.btn-main:hover{background:var(--p);color:#fff}.btn-alt{border-color:var(--ink);color:var(--ink);background:transparent}.btn-alt:hover{background:var(--ink);color:var(--bg)}
.top{background:color-mix(in srgb,var(--bg) 88%,transparent);backdrop-filter:blur(10px)}.brand{font-size:28px;font-weight:600}.links a{color:var(--ink)}.links a:hover{color:var(--p)}
.hero{padding:clamp(40px,6vw,80px) 0 clamp(64px,8vw,110px)}
.hero-grid{display:grid;grid-template-columns:1fr .85fr;gap:clamp(30px,6vw,90px);align-items:center}
.hero h1{font-size:clamp(46px,6.6vw,92px);line-height:.98}.hero .lead{font-size:19px;max-width:30em}
.arch{position:relative;border-radius:999px 999px 18px 18px;overflow:hidden;aspect-ratio:3/4;animation:archIn 1.4s cubic-bezier(.65,0,.2,1) both}
.arch .hero-img{width:100%;height:100%;object-fit:cover;transform:scale(1.12);animation:archImg 2.2s cubic-bezier(.2,.7,.2,1) both}
@keyframes archIn{from{clip-path:inset(100% 0 0 0 round 999px 999px 18px 18px)}to{clip-path:inset(0 0 0 0 round 999px 999px 18px 18px)}}@keyframes archImg{to{transform:scale(1)}}
.hero-hours{display:flex;flex-wrap:wrap;gap:12px 36px;margin:40px 0 0;padding-top:24px;border-top:1px solid var(--line)}.hero-hours dt{font-size:14px;color:var(--muted)}.hero-hours dd{margin:2px 0 0;font:500 21px var(--fd)}
.services{background:var(--panel)}.svc{grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 56px}
.svc-item{padding:26px 0;border-bottom:1px solid var(--line);display:grid;grid-template-columns:1fr auto;gap:4px 20px}.svc-item h3{margin:0}.svc-item p{grid-column:1/-1;margin:6px 0 0}.price{font:500 22px var(--fd);color:var(--p);align-self:center}.go{display:none}
.svc-item h3{background:linear-gradient(currentColor,currentColor) 0 100%/0 1px no-repeat;transition:background-size .5s;width:max-content;max-width:100%}.svc-item:hover h3{background-size:100% 1px}
.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:999px 999px 18px 18px}
.about-card{border:1px solid var(--line);border-radius:999px 999px 18px 18px;padding:80px 40px 50px;text-align:center}.about-num b{font:500 72px/1 var(--fd);color:var(--p)}
.rev-item{background:transparent;border-top:1px solid var(--ink);padding:28px 0}.rev-item blockquote{font:italic 500 24px/1.4 var(--fd);color:var(--ink)}
.areas li{font:500 22px var(--fd)}
.map{border-radius:18px;filter:grayscale(.6) sepia(.15)}
.contact{background:var(--ink);color:var(--bg)}.contact h2,.contact .big a{color:var(--bg)}.contact p{color:rgba(238,240,234,.7)}.contact .hours li{border-color:rgba(238,240,234,.15)}
.form{background:var(--bg);color:var(--ink);border-radius:18px}.form input,.form select,.form textarea{border-radius:10px}
.pro{background:var(--p);color:#fff}.pro .btn-main{background:#fff;color:var(--ink)}.page-hero h1{font-size:clamp(44px,6vw,80px)}
.foot{background:var(--bg);border-top:1px solid var(--line);color:var(--muted)}.foot-name{font-size:30px;font-weight:600;color:var(--ink)}.foot-h{color:var(--ink)}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.arch{max-width:420px;aspect-ratio:4/5}}`,

/* FRESH: bright, rounded, springy */
fresh: `:root{--bg:#FFFFFF;--tint:color-mix(in srgb,var(--p) 9%,#fff);--tint2:color-mix(in srgb,var(--a) 22%,#fff);--ink:#1D2230;--muted:#5A6172;--line:#E6E8EE;--field:#F7F8FB}
h1,h2,h3{font-weight:800;letter-spacing:-.02em}h2{font-size:clamp(34px,4.4vw,54px)}p{color:var(--muted)}
.btn{border-radius:999px;font-weight:700;transition:transform .35s cubic-bezier(.34,1.56,.64,1),background .2s}.btn:hover{transform:translateY(-3px)}.btn-main{background:var(--p);color:#fff}.btn-alt{background:var(--tint);color:var(--ink)}
.top{background:rgba(255,255,255,.9);backdrop-filter:blur(10px)}.brand{color:var(--ink)}.brand span{position:relative}.links a{color:var(--ink);font-weight:500}.links a:hover{color:var(--p)}
.hero{padding:clamp(40px,6vw,84px) 0 clamp(64px,8vw,110px);background:linear-gradient(180deg,var(--tint),#fff 70%)}
.hero-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(30px,5vw,70px);align-items:center}
.hero h1{font-size:clamp(42px,6vw,80px);line-height:1}.hero .lead{font-size:19px;max-width:30em}
.hero-media{position:relative;padding:24px}.blob{position:absolute;inset:0;background:var(--tint2);border-radius:42% 58% 63% 37% / 41% 44% 56% 59%;animation:morph 14s ease-in-out infinite alternate}
@keyframes morph{to{border-radius:58% 42% 38% 62% / 55% 38% 62% 45%}}
.hero-img{position:relative;width:100%;aspect-ratio:1;object-fit:cover;border-radius:40% 40% 40% 40% / 36% 36% 44% 44%}
.sticker{position:absolute;right:0;top:0;width:128px;height:128px;margin:0;display:grid;place-items:center;background:var(--a);color:var(--ink);border-radius:50%;box-shadow:0 14px 30px -10px rgba(0,0,0,.25)}
.sticker svg{position:absolute;inset:0;width:100%;height:100%;animation:spin 22s linear infinite}.sticker text{font:700 11px var(--fb);fill:currentColor}.sticker span{font-size:30px;line-height:1;position:relative}
@keyframes spin{to{transform:rotate(360deg)}}
.proof{display:flex;flex-wrap:wrap;gap:12px;list-style:none;padding:0;margin:34px 0 0}.proof li{background:#fff;border:1px solid var(--line);border-radius:18px;padding:12px 18px;display:flex;align-items:baseline;gap:8px}.proof b{font:800 26px var(--fd);color:var(--p)}.proof span{font-size:14px}
.svc-item{background:var(--field);border-radius:26px;transition:transform .45s cubic-bezier(.34,1.56,.64,1),background .25s}.svc-item:hover{transform:translateY(-6px) rotate(-.6deg);background:var(--tint)}.svc-item:nth-child(even):hover{transform:translateY(-6px) rotate(.6deg)}
.price{display:inline-block;background:#fff;border-radius:999px;padding:4px 12px;color:var(--p);font-size:14px;width:max-content;margin-bottom:12px}.go{color:var(--p)}
.about{background:var(--tint)}.about-card{background:#fff;border-radius:32px;padding:44px;text-align:center}.about-num b{font:800 72px/1 var(--fd);color:var(--p)}.about-img{border-radius:32px;width:100%;aspect-ratio:4/5;object-fit:cover}
.checks li::before{border-color:var(--p)}
.rev-item{background:var(--field);border-radius:26px}.rev-item:nth-child(3n+2){background:var(--tint2)}
.areas li::before{content:"";display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--a);margin-right:10px;vertical-align:2px}
.map{border-radius:26px}
.contact{background:var(--ink);color:#fff}.contact h2{color:#fff}.contact p{color:rgba(255,255,255,.72)}.contact .big a{color:var(--a)}.contact .hours li{border-color:rgba(255,255,255,.15)}
.form{background:#fff;color:var(--ink);border-radius:28px}.form input,.form select,.form textarea{border-radius:14px}
.pro{background:var(--p);color:#fff}.pro .btn-main{background:#fff;color:var(--p)}.page-hero{background:var(--tint)}
.foot{background:var(--field);color:var(--muted)}.foot-name,.foot-h{color:var(--ink)}.gallery figure{border-radius:22px}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.hero-media{max-width:460px}.sticker{width:104px;height:104px}}`,

/* RAPID: emergency-first, numbered tiles */
rapid: `:root{--bg:#F4F7FB;--panel:#fff;--ink:#0D1B2A;--muted:#4A5A6E;--line:#D8E0EA;--field:#F4F7FB}
h1,h2,h3{font-weight:900;font-stretch:88%;letter-spacing:-.02em}h2{font-size:clamp(34px,4.6vw,56px)}p{color:var(--muted)}
.btn{border-radius:8px;font-weight:700}.btn-main{background:var(--a);color:var(--ink)}.btn-main:hover{background:var(--ink);color:#fff}.btn-alt{background:#fff;color:var(--ink);border-color:var(--line)}.btn-alt:hover{border-color:var(--ink)}
.alert{background:var(--p);color:#fff;font-weight:600;font-size:15px}.alert .wrap{display:flex;align-items:center;gap:12px;min-height:44px;flex-wrap:wrap}.alert a{margin-left:auto;color:#fff;font-weight:800}
.alert .dot{width:10px;height:10px;border-radius:50%;background:#4ADE80;box-shadow:0 0 0 0 rgba(74,222,128,.7);animation:ping 1.6s infinite}@keyframes ping{70%{box-shadow:0 0 0 10px rgba(74,222,128,0)}100%{box-shadow:0 0 0 0 rgba(74,222,128,0)}}
.top{background:#fff;border-bottom:1px solid var(--line)}.brand{font-stretch:100%;font-weight:900}.links a{color:var(--ink)}
.hero{padding:clamp(40px,6vw,80px) 0 clamp(56px,7vw,96px);background:linear-gradient(115deg,#fff 55%,color-mix(in srgb,var(--p) 10%,#fff) 55%)}
.hero-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:clamp(28px,5vw,64px);align-items:center}
.hero h1{font-size:clamp(42px,6vw,78px);line-height:.95;text-transform:uppercase}.lead{font-size:19px;max-width:34em}
.phone-xl{display:inline-block;margin-top:8px;text-decoration:none;font:900 clamp(36px,5vw,58px)/1 var(--fd);font-stretch:75%;color:var(--p)}.phone-xl small{display:block;font:600 14px var(--fb);color:var(--muted);margin-bottom:6px}
.hero-media{position:relative}.hero-img{width:100%;aspect-ratio:5/4;object-fit:cover;border-radius:18px;box-shadow:0 30px 60px -30px rgba(13,27,42,.5)}
.eta{position:absolute;left:-20px;bottom:-22px;margin:0;background:var(--ink);color:#fff;border-radius:14px;padding:16px 20px;max-width:280px}.eta b{display:block;font:800 19px var(--fd)}.eta span{font-size:14px;opacity:.8}
.svc{grid-template-columns:repeat(auto-fit,minmax(240px,1fr));counter-reset:s}
.svc-item{background:#fff;border-radius:16px;border:1px solid var(--line);border-top:5px solid var(--p);transition:transform .2s,box-shadow .2s}.svc-item:hover{transform:translateY(-4px);box-shadow:0 20px 40px -24px rgba(13,27,42,.4)}
.svc-item .n{display:grid;place-items:center;width:46px;height:46px;border-radius:12px;background:color-mix(in srgb,var(--p) 12%,#fff);color:var(--p);font:900 18px var(--fd);margin-bottom:16px}.price{color:var(--p)}.go{color:var(--ink)}
.about{background:#fff}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:18px}.about-card{background:var(--ink);color:#fff;border-radius:18px;padding:40px}.about-num b{font:900 70px/1 var(--fd);color:var(--a)}
.rev-item{background:#fff;border-radius:16px;border:1px solid var(--line)}.map{border-radius:16px}.areas li{border-bottom:1px solid var(--line);font-weight:600}
.contact{background:var(--p);color:#fff}.contact h2,.contact .big a{color:#fff}.contact p{color:rgba(255,255,255,.82)}.contact .hours li{border-color:rgba(255,255,255,.2)}
.form{background:#fff;color:var(--ink);border-radius:16px}.form input,.form select,.form textarea{border-radius:8px}
.pro{background:var(--a)}.page-hero{background:#fff;border-bottom:1px solid var(--line)}.foot{background:var(--ink);color:#B8C4D3}.foot-name,.foot-h{color:#fff}.fine{border-color:rgba(255,255,255,.12)}.gallery figure{border-radius:14px}
main>.services{order:1}main>.areas-band{order:2}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.hero{background:#fff}.eta{left:12px}}`,

/* CLIMATE: cool-to-warm, comfort dial */
climate: `:root{--bg:#F6F8FC;--panel:#fff;--ink:#101828;--muted:#526077;--line:#E1E6EF;--field:#F6F8FC;--cool:#38BDF8;--warm:#FB923C}
h1,h2,h3{font-weight:800;letter-spacing:-.025em}h2{font-size:clamp(32px,4.2vw,52px)}p{color:var(--muted)}
.btn{border-radius:999px;font-weight:600}.btn-main{background:linear-gradient(90deg,var(--p),color-mix(in srgb,var(--p) 50%,var(--cool)));color:#fff}.btn-main:hover{filter:brightness(1.1)}.btn-alt{background:#fff;color:var(--ink);border-color:var(--line)}
.top{background:rgba(255,255,255,.85);backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.hero{padding:clamp(48px,7vw,96px) 0;background:radial-gradient(800px 400px at 0 0,color-mix(in srgb,var(--cool) 18%,transparent),transparent),radial-gradient(700px 400px at 100% 100%,color-mix(in srgb,var(--warm) 16%,transparent),transparent),#fff}
.hero-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(30px,5vw,70px);align-items:center}.hero h1{font-size:clamp(40px,5.6vw,72px);line-height:1}.lead{font-size:19px}
.hero-media{position:relative;padding:0 0 40px 40px}.hero-img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:36px}
.dial{position:absolute;left:0;bottom:0;width:170px;height:170px;border-radius:50%;display:grid;place-content:center;text-align:center;background:#fff;box-shadow:0 24px 50px -20px rgba(16,24,40,.35)}
.dial::before{content:"";position:absolute;inset:10px;border-radius:50%;background:conic-gradient(from 220deg,var(--cool),var(--p) 40%,var(--warm) 80%,transparent 0);-webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 10px),#000 0);mask:radial-gradient(farthest-side,transparent calc(100% - 10px),#000 0);animation:dialIn 1.6s cubic-bezier(.2,.7,.2,1) both}
@keyframes dialIn{from{transform:rotate(-120deg);opacity:0}}
.dial span{font:900 52px/1 var(--fd)}.dial sup{font-size:24px}.dial small{font-size:13px;color:var(--muted);font-weight:600}
.proof{display:flex;gap:32px;list-style:none;padding:0;margin:36px 0 0}.proof b{display:block;font:900 34px/1 var(--fd);color:var(--p)}.proof span{font-size:14px}
.svc-item{background:#fff;border-radius:22px;border:1px solid var(--line);overflow:hidden;padding-top:34px;transition:transform .25s}.svc-item::before{content:"";position:absolute;left:0;right:0;top:0;height:6px;background:linear-gradient(90deg,var(--cool),var(--p))}
.svc-item:nth-child(even)::before{background:linear-gradient(90deg,var(--warm),#F43F5E)}.svc-item:hover{transform:translateY(-5px)}.price{color:var(--p)}.go{color:var(--p)}
.about{background:#fff}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:32px}.about-card{background:linear-gradient(135deg,var(--p),var(--cool));color:#fff;border-radius:32px;padding:40px}.about-num b{font:900 72px/1 var(--fd)}.about-card p{color:#fff}
.rev-item{background:#fff;border-radius:22px;border:1px solid var(--line)}.map{border-radius:22px}.areas li{border-bottom:1px solid var(--line)}
.contact{background:var(--ink);color:#fff}.contact h2{color:#fff}.contact p{color:rgba(255,255,255,.75)}.contact .big a{color:var(--cool)}.contact .hours li{border-color:rgba(255,255,255,.15)}
.form{background:#fff;color:var(--ink);border-radius:24px}.form input,.form select,.form textarea{border-radius:12px}
.page-hero{background:linear-gradient(120deg,color-mix(in srgb,var(--cool) 14%,#fff),color-mix(in srgb,var(--warm) 12%,#fff))}.foot{background:#0B1220;color:#A4B0C4}.foot-name,.foot-h{color:#fff}.fine{border-color:rgba(255,255,255,.1)}.gallery figure{border-radius:20px}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.dial{width:130px;height:130px}.dial span{font-size:40px}}`,

/* GARAGE: charcoal + hazard yellow */
garage: `:root{--bg:#18191B;--panel:#222326;--panel2:#2B2C30;--ink:#F2F2F0;--muted:#A3A6AD;--line:rgba(255,255,255,.1);--field:#18191B}
body{color:var(--ink)}h1,h2,h3{font-weight:700;text-transform:uppercase;letter-spacing:.01em;color:#fff}h2{font-size:clamp(32px,4.4vw,54px)}p{color:var(--muted)}
.btn{border-radius:2px;text-transform:uppercase;font-weight:700;letter-spacing:.04em;clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%);padding-inline:30px}.btn-main{background:var(--a);color:#111}.btn-main:hover{background:#fff}.btn-alt{background:rgba(255,255,255,.08);color:#fff}.btn-alt:hover{background:rgba(255,255,255,.18)}
.top{background:#111214;border-bottom:3px solid var(--a)}.brand{color:#fff;text-transform:uppercase}.links a{color:var(--muted);text-transform:uppercase;font-size:14px;letter-spacing:.08em}.links a:hover{color:var(--a)}
.hero{position:relative;min-height:min(88vh,760px);display:flex;flex-direction:column;justify-content:flex-end;overflow:hidden}
.hero-bg{position:absolute;inset:0}.hero-bg .hero-img{width:100%;height:110%;object-fit:cover;will-change:transform}.hero-bg::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(17,18,20,.95) 0%,rgba(17,18,20,.7) 45%,rgba(17,18,20,.15) 100%)}
.hero-in{position:relative;padding-block:120px 60px;width:100%}.hero h1{font-size:clamp(44px,6.4vw,88px);line-height:.95;max-width:12ch}.hero .lead{font-size:19px;max-width:34em;color:#C9CBD0}
.hazard{position:relative;background:repeating-linear-gradient(-45deg,var(--a) 0 22px,#111 22px 44px);padding:8px 0}
.spec{list-style:none;margin:0 auto;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding-block:0}.spec li{background:#111214;color:#fff;font-weight:600;padding:16px 18px;display:flex;gap:12px;align-items:center}.spec span{font:700 14px var(--fd);color:var(--a)}
.services{background:var(--bg)}.svc{grid-template-columns:1fr;gap:10px}
.svc-item{display:grid;grid-template-columns:90px 1fr 1.4fr auto;gap:10px 30px;align-items:center;background:var(--panel);border-left:4px solid transparent;padding:24px 28px;transition:border-color .2s,background .2s}.svc-item:hover{border-left-color:var(--a);background:var(--panel2)}
.svc-item .n{display:block;font:700 34px var(--fd);color:var(--a)}.svc-item .n::before{content:"BAY ";font-size:12px;letter-spacing:.1em;color:var(--muted);display:block}.svc-item h3{margin:0}.svc-item p{margin:0}.price{color:var(--a);font:700 18px var(--fd)}.go{display:none}
.about{background:var(--panel)}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;filter:grayscale(.3) contrast(1.05)}.about-card{background:var(--a);color:#111;padding:40px}.about-card p{color:#111}.about-num b{font:700 80px/1 var(--fd)}.checks li::before{border-color:var(--a)}
.rev-item{background:var(--panel);border-top:3px solid var(--a)}.map{filter:invert(.9) hue-rotate(180deg) grayscale(.6)}.areas li{border-bottom:1px solid var(--line);color:#fff;text-transform:uppercase;font-weight:600;letter-spacing:.04em}
.contact{background:#111214}.contact h2{color:#fff}.contact .big a{color:var(--a)}.form{background:var(--panel);border-top:4px solid var(--a)}.form input,.form select,.form textarea{border-radius:0;color:#fff}
.gallery figure img{filter:grayscale(.2)}.pro{background:var(--a);color:#111}.page-hero{background:#111214}.foot{background:#0D0E0F;color:var(--muted)}.foot-name,.foot-h{color:#fff}.mobile-bar{background:#111214}
@media(max-width:900px){.spec{grid-template-columns:1fr 1fr}.svc-item{grid-template-columns:auto 1fr}.svc-item p{grid-column:1/-1}.hero-bg::after{background:linear-gradient(0deg,rgba(17,18,20,.96) 30%,rgba(17,18,20,.4))}}`,

/* PULSE: black + neon, stacked headline */
pulse: `:root{--bg:#0A0A0A;--panel:#141414;--ink:#F5F5F5;--muted:#9CA3AF;--line:rgba(255,255,255,.12);--field:#0A0A0A;--neon:var(--a)}
body{color:var(--ink)}h1,h2,h3{font-weight:400;text-transform:uppercase;letter-spacing:.005em;color:#fff;line-height:.95}h2{font-size:clamp(44px,6.4vw,92px)}h3{font-size:28px}p{color:var(--muted)}
.btn{border-radius:0;text-transform:uppercase;font-weight:800;letter-spacing:.06em}.btn-main{background:var(--neon);color:#000}.btn-main:hover{background:#fff}.btn-alt{background:transparent;color:#fff;border-color:#fff}.btn-alt:hover{background:#fff;color:#000}
.top{background:rgba(10,10,10,.75);backdrop-filter:blur(10px)}.brand{color:#fff;text-transform:uppercase;font-weight:400;font-size:26px;letter-spacing:.04em}.links a{color:#fff;text-transform:uppercase;font-weight:700;font-size:14px;letter-spacing:.1em}.links a:hover{color:var(--neon)}
.hero{position:relative;min-height:min(94vh,860px);display:flex;align-items:flex-end;overflow:hidden}
.hero-bg{position:absolute;inset:0}.hero-bg .hero-img{width:100%;height:110%;object-fit:cover;filter:grayscale(1) contrast(1.15);will-change:transform}.hero-bg::after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,#0A0A0A 8%,rgba(10,10,10,.35) 60%,rgba(10,10,10,.6)),linear-gradient(90deg,color-mix(in srgb,var(--p) 55%,transparent),transparent 60%);mix-blend-mode:normal}
.hero-in{position:relative;padding-block:140px 70px;width:100%}
.stack{font-size:clamp(64px,12vw,168px);line-height:.86;margin:0 0 24px;max-width:10ch}.stack span{display:inline-block;animation:rise .9s cubic-bezier(.2,.8,.2,1) both;animation-delay:calc(var(--i)*.09s)}.stack span:nth-child(even){color:transparent;-webkit-text-stroke:2px var(--neon)}
@keyframes rise{from{transform:translateY(60%);opacity:0}}
.hero .lead{font-size:19px;max-width:32em;color:#D1D5DB}
.proof{display:flex;gap:40px;list-style:none;padding:0;margin:40px 0 0}.proof b{display:block;font:400 52px/1 var(--fd);color:var(--neon)}.proof span{font-size:13px;text-transform:uppercase;letter-spacing:.1em}
.svc{grid-template-columns:1fr;gap:0;border-top:1px solid var(--line)}
.svc-item{display:grid;grid-template-columns:70px 1fr 1fr auto;gap:12px 32px;align-items:center;padding:30px 0;border-bottom:1px solid var(--line);transition:padding .3s}
.svc-item .n{display:block;font:400 22px var(--fd);color:var(--muted)}.svc-item h3{margin:0;font-size:clamp(30px,3.6vw,52px);transition:color .2s}.svc-item:hover h3{color:transparent;-webkit-text-stroke:1.5px var(--neon)}.svc-item:hover{padding-left:16px}.svc-item p{margin:0}.price{color:var(--neon);font-weight:800;text-transform:uppercase;font-size:14px;letter-spacing:.08em}.go{display:none}
.about{background:var(--panel)}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;filter:grayscale(1)}.about-card{border:2px solid var(--neon);padding:40px}.about-num b{font:400 96px/1 var(--fd);color:var(--neon)}.checks li::before{border-color:var(--neon)}
.rev-item{background:var(--panel)}.map{filter:invert(.92) grayscale(1)}.areas li{text-transform:uppercase;border-bottom:1px solid var(--line);font-weight:700;letter-spacing:.06em}
.contact{background:var(--neon);color:#000}.contact h2,.contact p,.contact .big a{color:#000}.contact .hours li{border-color:rgba(0,0,0,.2)}.form{background:#0A0A0A;color:#fff}.form input,.form select,.form textarea{border-radius:0}
.gallery figure img{filter:grayscale(1);transition:filter .4s}.gallery figure:hover img{filter:none}.pro{background:var(--p)}.page-hero{background:#000}.foot{background:#000;color:var(--muted)}.foot-name{color:#fff;text-transform:uppercase}.foot-h{color:#fff}.mobile-bar{background:#000}
main>.gallery-band{order:1}
@media(max-width:900px){.svc-item{grid-template-columns:50px 1fr}.svc-item p,.svc-item .price{grid-column:2}}`,

/* GROVE: cream + forest, centered serif, zig-zag rows */
grove: `:root{--bg:#F5F1E8;--panel:#FBF8F1;--ink:#1F2A1F;--muted:#5D6657;--line:#DCD5C4;--field:#FBF8F1}
h1,h2,h3{font-weight:500;letter-spacing:-.015em}h2{font-size:clamp(36px,4.8vw,62px)}h3{font-size:28px}p{color:var(--muted)}body{line-height:1.75}
.btn{border-radius:999px;font-weight:600}.btn-main{background:var(--p);color:#fff}.btn-main:hover{background:var(--ink)}.btn-alt{border-color:var(--p);color:var(--p);background:transparent}.btn-alt:hover{background:var(--p);color:#fff}
.top{background:var(--bg)}.bar{justify-content:space-between}.brand{font-weight:600;font-size:26px}.links a{color:var(--ink)}
.hero{padding:clamp(40px,6vw,80px) 0 0;text-align:center}.hero-copy{max-width:900px}.hero h1{font-size:clamp(46px,7vw,100px);line-height:.98}.hero h1::after{content:"";display:block;width:64px;height:28px;margin:22px auto 0;background:var(--p);-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 28'%3E%3Cpath d='M32 26C20 26 8 18 4 4c14 0 24 8 28 22zm0 0c4-14 14-22 28-22-4 14-16 22-28 22z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 28'%3E%3Cpath d='M32 26C20 26 8 18 4 4c14 0 24 8 28 22zm0 0c4-14 14-22 28-22-4 14-16 22-28 22z'/%3E%3C/svg%3E") center/contain no-repeat}
.hero .lead{font-size:20px;max-width:36em;margin:0 auto}.hero .ctas{justify-content:center}
.pano{position:relative;margin-top:clamp(40px,6vw,70px);border-radius:300px 300px 24px 24px;overflow:hidden}.pano .hero-img{width:100%;aspect-ratio:21/9;object-fit:cover}
.chips{position:absolute;left:50%;bottom:24px;transform:translateX(-50%);display:flex;gap:10px;list-style:none;margin:0;padding:0;flex-wrap:wrap;justify-content:center;width:max-content;max-width:92%}.chips li{background:var(--bg);color:var(--ink);font-weight:500;padding:9px 16px;border-radius:999px;font-size:15px}
.services{background:var(--bg)}.sec-head{justify-content:center;text-align:center;flex-direction:column;align-items:center}.svc{grid-template-columns:1fr;gap:clamp(36px,5vw,64px)}
.svc-item{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:auto auto auto 1fr;column-gap:clamp(30px,5vw,70px);padding:0;align-items:start}
.svc-item .svc-img{display:block;grid-row:1/-1;width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:24px}.svc-item:nth-child(even) .svc-img{grid-column:2}.svc-item:nth-child(even)>:not(.svc-img){grid-column:1}
.svc-item .n{display:block;font:italic 500 20px var(--fd);color:var(--p);margin:18px 0 4px}.svc-item h3{font-size:clamp(30px,3.4vw,44px)}.price{font:500 20px var(--fd);color:var(--p)}.go{color:var(--p);margin-top:10px}
.about{background:var(--p);color:#fff}.about h2{color:#fff}.about p{color:rgba(255,255,255,.82)}.checks li::before{border-color:#fff}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:24px 200px 24px 24px}.about-card{background:rgba(255,255,255,.1);border-radius:24px;padding:40px}.about-num b{font:500 72px/1 var(--fd)}
.rev-item{background:var(--panel);border-radius:24px}.rev-item blockquote{font:italic 500 21px/1.5 var(--fd);color:var(--ink)}.map{border-radius:24px;filter:sepia(.25) saturate(.8)}.areas li{font:500 21px var(--fd);border-bottom:1px solid var(--line)}
.contact{background:var(--panel)}.form{background:#fff;border-radius:24px;border:1px solid var(--line)}.form input,.form select,.form textarea{border-radius:12px}
.pro{background:var(--ink);color:#fff}.page-hero{text-align:center}.page-hero h1{margin-inline:auto}.page-hero .ctas{justify-content:center}.foot{background:var(--ink);color:#B9C2B0}.foot-name,.foot-h{color:#fff}.fine{border-color:rgba(255,255,255,.12)}.gallery figure{border-radius:20px}
@media(max-width:900px){.svc-item{grid-template-columns:1fr}.svc-item .svc-img,.svc-item:nth-child(even) .svc-img,.svc-item:nth-child(even)>:not(.svc-img){grid-column:1;grid-row:auto}.pano{border-radius:120px 120px 18px 18px}.pano .hero-img{aspect-ratio:4/3}.chips{position:static;transform:none;margin:12px auto 0}}`,

/* PLAYFUL: pastels, round photo, bubbles */
playful: `:root{--bg:#FFFBF5;--panel:#fff;--ink:#2A1F3D;--muted:#6A5F7A;--line:#EEE6F5;--field:#FBF7FF;--c1:color-mix(in srgb,var(--p) 16%,#fff);--c2:color-mix(in srgb,var(--a) 35%,#fff);--c3:#D9F4EA;--c4:#FFE0E6}
h1,h2,h3{font-weight:800;letter-spacing:-.01em;line-height:1.02}h2{font-size:clamp(36px,4.8vw,58px)}h3{font-size:26px}p{color:var(--muted)}
body{background-image:radial-gradient(color-mix(in srgb,var(--p) 14%,transparent) 2px,transparent 2.5px);background-size:34px 34px}
.btn{border-radius:999px;font-weight:700;border-width:3px;box-shadow:0 5px 0 var(--ink);transition:transform .15s,box-shadow .15s}.btn:hover{transform:translateY(2px);box-shadow:0 3px 0 var(--ink)}.btn-main{background:var(--p);color:#fff;border-color:var(--ink)}.btn-alt{background:#fff;color:var(--ink);border-color:var(--ink)}
.top{background:var(--bg);border-bottom:3px dashed var(--line)}.brand{font-weight:800;font-size:26px;color:var(--p)}.links a{color:var(--ink);font-weight:700}
.hero{padding:clamp(40px,6vw,80px) 0 clamp(60px,8vw,100px)}.hero-grid{display:grid;grid-template-columns:1fr 1fr;gap:clamp(30px,5vw,60px);align-items:center}.hero h1{font-size:clamp(44px,6.4vw,84px)}.lead{font-size:19px}
.hero-media{position:relative;padding:30px}.ring{border-radius:50%;padding:14px;background:conic-gradient(var(--p),var(--a),#5EEAD4,var(--p));animation:spin 18s linear infinite}.ring .hero-img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:50%;border:8px solid var(--bg);animation:spin 18s linear infinite reverse}
@keyframes spin{to{transform:rotate(360deg)}}
.bubble{position:absolute;background:#fff;border:3px solid var(--ink);border-radius:999px;padding:10px 16px;font-weight:700;font-size:15px;box-shadow:0 5px 0 var(--ink);animation:bob 3.2s ease-in-out infinite}.b0{left:0;top:12%}.b1{right:0;top:44%;animation-delay:.6s;background:var(--c2)}.b2{left:10%;bottom:4%;animation-delay:1.2s;background:var(--c3)}
@keyframes bob{50%{transform:translateY(-10px)}}
.svc{grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:22px}.svc-item{border-radius:32px;border:3px solid var(--ink);background:var(--c1);box-shadow:0 7px 0 var(--ink);transition:transform .2s,box-shadow .2s}.svc-item:nth-child(4n+2){background:var(--c2)}.svc-item:nth-child(4n+3){background:var(--c3)}.svc-item:nth-child(4n+4){background:var(--c4)}
.svc-item:hover{transform:translateY(4px) rotate(-1deg);box-shadow:0 3px 0 var(--ink)}.price{background:#fff;border:2px solid var(--ink);border-radius:999px;padding:3px 12px;width:max-content;font-size:14px;margin-bottom:12px}.go{font-weight:800}
.about-img{width:100%;aspect-ratio:1;object-fit:cover;border-radius:50% 50% 50% 12px;border:3px solid var(--ink)}.about-card{background:var(--c2);border:3px solid var(--ink);border-radius:32px;padding:40px;text-align:center}.about-num b{font:800 72px/1 var(--fd);color:var(--p)}.checks li::before{border-color:var(--p)}
.rev-item{background:#fff;border:3px solid var(--ink);border-radius:28px}.map{border-radius:28px;border:3px solid var(--ink)}.areas li{font-weight:700}.areas li::before{content:"\\2665";color:var(--p);margin-right:10px}
.contact{background:var(--p);color:#fff}.contact h2,.contact .big a{color:#fff}.contact p{color:rgba(255,255,255,.85)}.contact .hours li{border-color:rgba(255,255,255,.25)}.contact .btn{box-shadow:0 5px 0 var(--ink)}
.form{background:#fff;color:var(--ink);border:3px solid var(--ink);border-radius:28px}.form input,.form select,.form textarea{border-radius:14px;border-width:2px}
.pro{background:var(--c2)}.page-hero{background:var(--c1)}.foot{background:var(--ink);color:#CFC6DC}.foot-name,.foot-h{color:#fff}.fine{border-color:rgba(255,255,255,.12)}.gallery figure{border-radius:28px;border:3px solid var(--ink)}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.hero-media{max-width:440px;margin:auto}}`,

/* ARTISAN: kraft paper, framed photo, menu board */
artisan: `:root{--bg:#F3EADB;--panel:#FAF4E8;--ink:#2E1F14;--muted:#6E5A48;--line:#D8C7AE;--field:#FAF4E8}
body{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2'/%3E%3CfeColorMatrix values='0 0 0 0 .4 0 0 0 0 .3 0 0 0 0 .2 0 0 0 .06 0'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E")}
h1,h2,h3{font-weight:700;letter-spacing:-.01em}h1 em,h2 em{font-style:italic}h2{font-size:clamp(36px,4.8vw,58px)}h3{font-size:24px}p{color:var(--muted)}
.btn{border-radius:4px;font-weight:700}.btn-main{background:var(--p);color:#fff}.btn-main:hover{background:var(--ink)}.btn-alt{border-color:var(--ink);color:var(--ink);background:transparent}.btn-alt:hover{background:var(--ink);color:var(--bg)}
.top{background:var(--bg);border-bottom:1px solid var(--line)}.bar{flex-wrap:wrap}.brand{font-style:italic;font-size:28px}.links a{color:var(--ink)}
.hero{padding:clamp(40px,6vw,84px) 0 clamp(60px,8vw,100px)}.hero-grid{display:grid;grid-template-columns:.9fr 1.1fr;gap:clamp(36px,6vw,90px);align-items:center}
.frame{position:relative;margin:0;background:#fff;padding:14px 14px 56px;box-shadow:0 30px 50px -30px rgba(46,31,20,.55);transform:rotate(-2.2deg)}.frame .hero-img{width:100%;aspect-ratio:4/5;object-fit:cover}.frame::before{content:"";position:absolute;top:-14px;left:50%;width:120px;height:32px;transform:translateX(-50%) rotate(3deg);background:rgba(232,214,180,.85)}
.frame figcaption{position:absolute;left:0;right:0;bottom:14px;text-align:center;font:italic 600 22px var(--fd);color:var(--ink)}
.hero h1{font-size:clamp(46px,6.2vw,86px);line-height:1}.lead{font-size:19px}
.hero-hours{display:flex;flex-wrap:wrap;gap:12px 32px;margin:36px 0 0;padding:18px 0 0;border-top:2px dotted var(--line)}.hero-hours dt{font-size:13px;letter-spacing:.06em;color:var(--muted)}.hero-hours dd{margin:2px 0 0;font:600 19px var(--fd)}
.services{background:var(--ink);color:var(--bg)}.services h2{color:var(--bg)}.services .sec-head p{color:#CDBBA2}
.svc{grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:6px 60px}.svc-item{display:grid;grid-template-columns:auto 1fr auto;column-gap:12px;padding:20px 0;align-items:baseline}
.svc-item h3{margin:0;color:var(--bg)}.svc-item::after{content:"";grid-column:2;grid-row:1;border-bottom:2px dotted rgba(243,234,219,.35);transform:translateY(-6px)}.svc-item .price{grid-column:3;grid-row:1;font:600 20px var(--fd);color:var(--a)}.svc-item p{grid-column:1/-1;margin:6px 0 0;color:#CDBBA2}.go{display:none}
.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;border:12px solid #fff;box-shadow:0 20px 40px -24px rgba(46,31,20,.5);transform:rotate(1.5deg)}.about-card{border:2px dashed var(--line);padding:40px;text-align:center}.about-num b{font:italic 700 72px/1 var(--fd);color:var(--p)}.checks li::before{border-color:var(--p)}
.rev-item{background:var(--panel);border:1px solid var(--line)}.rev-item blockquote{font:italic 600 20px/1.5 var(--fd);color:var(--ink)}.map{filter:sepia(.4)}.areas li{border-bottom:1px dotted var(--line)}
.contact{background:var(--panel)}.form{background:#fff;border:1px solid var(--line)}.form input,.form select,.form textarea{border-radius:4px}
.gallery figure{background:#fff;padding:10px;box-shadow:0 14px 30px -20px rgba(46,31,20,.5)}.gallery figure:nth-child(odd){transform:rotate(-1deg)}.gallery figure:nth-child(even){transform:rotate(1deg)}
.pro{background:var(--p);color:#fff}.page-hero{border-bottom:1px solid var(--line)}.foot{background:var(--ink);color:#CDBBA2}.foot-name{color:var(--bg);font-style:italic}.foot-h{color:var(--bg)}.fine{border-color:rgba(255,255,255,.12)}
main>.about{order:1}main>.gallery-band{order:3}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.frame{max-width:420px}.svc{grid-template-columns:1fr}}`,

/* BISTRO: dark wine + gold, two-column menu */
bistro: `:root{--bg:#160F10;--panel:#1F1617;--panel2:#291D1E;--ink:#F3E9DC;--muted:#BFAE9C;--line:rgba(243,233,220,.14);--field:#160F10;--gold:#C9A45C}
body{color:var(--ink)}h1,h2,h3{font-weight:400;color:#fff;letter-spacing:0}h2{font-size:clamp(38px,5vw,64px)}h3{font-size:24px}p{color:var(--muted)}
.btn{border-radius:0;font-weight:500;letter-spacing:.12em;text-transform:uppercase;font-size:14px}.btn-main{background:var(--gold);color:#160F10}.btn-main:hover{background:#fff}.btn-alt{border-color:var(--gold);color:var(--gold);background:transparent}.btn-alt:hover{background:var(--gold);color:#160F10}
.top{position:absolute;top:auto;left:0;right:0;background:transparent}.top .bar{justify-content:center;flex-wrap:wrap;gap:12px 34px;padding-block:14px}.brand{margin:0;color:#fff;font-size:28px;flex-basis:100%;justify-content:center}.links a{color:#fff;text-transform:uppercase;letter-spacing:.14em;font-size:13px}.call{background:none;color:var(--gold);border:0;min-height:0;padding:0}
.hero{position:relative;min-height:min(96vh,880px);display:flex;flex-direction:column;justify-content:center;text-align:center;overflow:hidden}
.hero-bg{position:absolute;inset:0}.hero-bg .hero-img{width:100%;height:110%;object-fit:cover;will-change:transform}.hero-bg::after{content:"";position:absolute;inset:0;background:radial-gradient(ellipse at center,rgba(22,15,16,.35),rgba(22,15,16,.85))}
.hero-in{position:relative;padding-block:170px 120px;max-width:880px}.hero h1{font-size:clamp(50px,7.6vw,110px);line-height:.98}.hero h1::before{content:"";display:block;width:1px;height:60px;background:var(--gold);margin:0 auto 26px}.hero .lead{font-size:19px;max-width:34em;margin:0 auto;color:#E6D8C6}.hero .ctas{justify-content:center}
.hours-bar{position:absolute;left:0;right:0;bottom:0;border-top:1px solid var(--line);background:rgba(22,15,16,.6);backdrop-filter:blur(8px)}.hours-bar dl{display:flex;justify-content:center;gap:12px 60px;flex-wrap:wrap;margin:0 auto;padding-block:18px}.hours-bar dt{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--gold)}.hours-bar dd{margin:2px 0 0;color:#fff}
.services{background:var(--bg)}.sec-head{flex-direction:column;align-items:center;text-align:center}.sec-head h2::after{content:"";display:block;width:50px;height:1px;background:var(--gold);margin:18px auto 0}
.svc{grid-template-columns:1fr 1fr;gap:4px 70px;max-width:1000px;margin:0 auto}.svc-item{display:grid;grid-template-columns:auto 1fr auto;column-gap:14px;padding:22px 0;align-items:baseline}
.svc-item h3{margin:0}.svc-item::after{content:"";grid-column:2;grid-row:1;border-bottom:1px dotted rgba(201,164,92,.5);transform:translateY(-6px)}.svc-item .price{grid-column:3;grid-row:1;color:var(--gold);font:400 20px var(--fd)}.svc-item p{grid-column:1/-1;margin:6px 0 0;font-size:15px}.go{display:none}.svc-item:hover h3{color:var(--gold)}
.about{background:var(--panel)}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;outline:1px solid var(--gold);outline-offset:14px}.about-card{border:1px solid var(--gold);padding:44px;text-align:center}.about-num b{font:400 76px/1 var(--fd);color:var(--gold)}.checks li::before{border-color:var(--gold)}
.rev-item{border-top:1px solid var(--gold);padding:28px 0}.rev-item blockquote{font:italic 400 23px/1.45 var(--fd);color:var(--ink)}.map{filter:invert(.9) hue-rotate(180deg) sepia(.4)}.areas li{border-bottom:1px solid var(--line)}
.contact{background:var(--panel2)}.contact .big a{color:var(--gold)}.form{background:var(--bg);border:1px solid var(--line)}.form input,.form select,.form textarea{border-radius:0;color:#fff}
.gallery{grid-template-columns:repeat(3,1fr);gap:4px}.pro{background:var(--gold);color:#160F10}.page-hero{background:var(--panel);padding-top:160px}.foot{background:#0E090A;color:var(--muted)}.foot-name,.foot-h{color:#fff}.mobile-bar{background:#0E090A}
main>.about{order:1}main>.services{order:2}main>.gallery-band{order:3}
@media(max-width:900px){.svc{grid-template-columns:1fr}.top{position:sticky;background:#160F10}.brand{flex-basis:auto}.hours-bar{position:relative}.hero-in{padding-block:90px 60px}}`,

/* CLINIC: clean white + mint, appointment card */
clinic: `:root{--bg:#FFFFFF;--panel:#F3F8F8;--ink:#0F2A33;--muted:#557079;--line:#E2ECEE;--field:#F7FAFB;--mint:color-mix(in srgb,var(--a) 30%,#fff)}
h1,h2,h3{font-weight:800;letter-spacing:-.03em}h2{font-size:clamp(32px,4.2vw,50px)}h3{font-size:20px;font-weight:700}p{color:var(--muted)}
.btn{border-radius:14px;font-weight:600}.btn-main{background:var(--p);color:#fff}.btn-main:hover{background:var(--ink)}.btn-alt{background:var(--panel);color:var(--ink)}.btn-alt:hover{background:var(--line)}
.top{background:#fff;box-shadow:0 1px 0 var(--line)}.brand{font-weight:800}.links a{color:var(--muted);font-weight:500}.links a:hover{color:var(--p)}.call{border-radius:14px;background:var(--panel);color:var(--p)}
.hero{padding:28px 0 clamp(50px,6vw,80px)}.hero-card{display:grid;grid-template-columns:1fr 1fr;background:var(--panel);border-radius:36px;overflow:hidden;min-height:540px}
.hero-card .hero-copy{padding:clamp(32px,5vw,72px);align-self:center}.hero h1{font-size:clamp(38px,5vw,64px);line-height:1.04}.lead{font-size:18px}
.hero-card .hero-media{position:relative}.hero-img{width:100%;height:100%;object-fit:cover}
.appt{position:absolute;left:24px;bottom:24px;background:#fff;border-radius:20px;padding:18px 22px;box-shadow:0 20px 40px -18px rgba(15,42,51,.35);display:grid;gap:2px;min-width:230px}.appt span{font-size:13px;color:var(--muted)}.appt b{font-size:20px}.appt a{color:var(--p);font-weight:700;text-decoration:none;margin-top:6px}
.trust{list-style:none;padding:0;margin:20px 0 0;display:flex;flex-wrap:wrap;gap:10px}.trust li{display:flex;align-items:center;gap:8px;background:#fff;border:1px solid var(--line);border-radius:999px;padding:9px 16px;font-weight:600;font-size:15px}.trust li::before{content:"";width:18px;height:18px;border-radius:50%;background:var(--mint) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 18'%3E%3Cpath d='M5 9.5l2.5 2.5L13 6.5' fill='none' stroke='%230F2A33' stroke-width='2'/%3E%3C/svg%3E")}
.services{background:var(--panel)}.svc{grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:16px}.svc-item{background:#fff;border-radius:24px;transition:box-shadow .25s,transform .25s}.svc-item:hover{box-shadow:0 24px 40px -26px rgba(15,42,51,.45);transform:translateY(-3px)}
.svc-item .n{display:grid;place-items:center;width:44px;height:44px;border-radius:50%;background:var(--mint);color:var(--ink);font-weight:800;margin-bottom:18px}.price{color:var(--p)}.go{color:var(--p)}
.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;border-radius:32px}.about-card{background:var(--panel);border-radius:32px;padding:40px}.about-num b{font:800 64px/1 var(--fd);color:var(--p)}.checks li::before{border-color:var(--p)}
.rev-item{background:var(--panel);border-radius:24px}.map{border-radius:24px}.areas li{border-bottom:1px solid var(--line)}
.faq{background:var(--panel)}.contact{background:#fff}.form{background:var(--panel);border-radius:24px}.form input,.form select,.form textarea{border-radius:12px;background:#fff}
.pro{background:var(--p);color:#fff}.page-hero{background:var(--panel)}.foot{background:var(--ink);color:#A9C0C6}.foot-name,.foot-h{color:#fff}.fine{border-color:rgba(255,255,255,.12)}.gallery figure{border-radius:22px}
main>.faq{order:4}main>.contact{order:6}
@media(max-width:900px){.hero-card{grid-template-columns:1fr}.hero-card .hero-media{min-height:320px}}`,

/* LEDGER: navy on ruled paper, statement card */
ledger: `:root{--bg:#F7F6F2;--panel:#FFFFFF;--ink:#14213D;--muted:#55607A;--line:#DCDDE3;--field:#FFFFFF}
body{background-image:linear-gradient(transparent 31px,rgba(20,33,61,.045) 32px);background-size:100% 32px}
h1,h2,h3{font-weight:500;letter-spacing:-.01em}h2{font-size:clamp(34px,4.4vw,54px)}h3{font-size:22px;font-weight:600}p{color:var(--muted)}
.btn{border-radius:3px;font-weight:600}.btn-main{background:var(--ink);color:#fff}.btn-main:hover{background:var(--p)}.btn-alt{border-color:var(--ink);color:var(--ink);background:transparent}.btn-alt:hover{background:var(--ink);color:#fff}
.top{background:var(--bg);border-bottom:2px solid var(--ink)}.brand{font-weight:600}.links a{color:var(--ink)}
.hero{padding:clamp(48px,7vw,100px) 0}.hero-grid{display:grid;grid-template-columns:1.1fr .9fr;gap:clamp(30px,6vw,80px);align-items:center}
.hero h1{font-size:clamp(40px,5.4vw,70px);line-height:1.04}.hero h1::after{content:"";display:block;width:90px;height:3px;background:var(--a);margin-top:24px}.lead{font-size:19px}
.statement{background:#fff;border:1px solid var(--line);box-shadow:0 30px 60px -36px rgba(20,33,61,.45);padding:26px}
.st-head{display:flex;justify-content:space-between;font:600 13px var(--fb);letter-spacing:.08em;text-transform:uppercase;color:var(--muted);border-bottom:2px solid var(--ink);padding-bottom:12px;margin-bottom:16px}
.st-img{width:100%;aspect-ratio:16/10;object-fit:cover;filter:saturate(.75)}
.statement ul{list-style:none;padding:0;margin:14px 0 0}.statement li{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid var(--line);font-weight:500}.statement li b{color:var(--p)}.statement li:last-child{border-bottom:3px double var(--ink)}
.services{background:var(--panel)}.svc{grid-template-columns:1fr;gap:0;border-top:2px solid var(--ink)}
.svc-item{display:grid;grid-template-columns:60px 1fr 1.5fr 120px;gap:10px 30px;align-items:baseline;padding:22px 4px;border-bottom:1px solid var(--line);transition:background .2s}.svc-item:hover{background:var(--bg)}
.svc-item .n{display:block;font:500 15px var(--fd);color:var(--muted)}.svc-item h3{margin:0}.svc-item p{margin:0}.price{text-align:right;font:600 18px var(--fd);color:var(--ink);font-variant-numeric:tabular-nums}.go{display:none}
.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;filter:saturate(.8);border:1px solid var(--line);padding:10px;background:#fff}.about-card{background:#fff;border:1px solid var(--line);padding:40px}.about-num b{font:500 70px/1 var(--fd);color:var(--ink)}.checks li::before{border-color:var(--p)}
.rev-item{background:#fff;border:1px solid var(--line)}.rev-item blockquote{font:italic 500 19px/1.55 var(--fd);color:var(--ink)}.map{filter:grayscale(.8)}.areas li{border-bottom:1px solid var(--line)}
.contact{background:var(--ink);color:#fff}.contact h2,.contact .big a{color:#fff}.contact p{color:rgba(255,255,255,.75)}.contact .hours li{border-color:rgba(255,255,255,.15)}.form{background:#fff;color:var(--ink)}.form input,.form select,.form textarea{border-radius:2px}
.pro{background:var(--a)}.page-hero{border-bottom:1px solid var(--line)}.foot{background:#0E172B;color:#A7B0C4}.foot-name,.foot-h{color:#fff}.fine{border-color:rgba(255,255,255,.12)}
main>.faq{order:4}
@media(max-width:900px){.hero-grid{grid-template-columns:1fr}.svc-item{grid-template-columns:40px 1fr auto}.svc-item p{grid-column:2/-1}}`,

/* ESTATE: editorial magazine, photo cards */
estate: `:root{--bg:#FAF9F7;--panel:#F0EEEA;--ink:#151515;--muted:#5F5E5A;--line:#DEDBD5;--field:#fff}
h1,h2,h3{font-weight:500;letter-spacing:-.02em}h2{font-size:clamp(38px,5.2vw,68px)}h3{font-size:26px}p{color:var(--muted)}
.btn{border-radius:0;font-weight:600;letter-spacing:.02em}.btn-main{background:var(--ink);color:#fff}.btn-main:hover{background:var(--p)}.btn-alt{border-color:var(--ink);color:var(--ink);background:transparent}.btn-alt:hover{background:var(--ink);color:#fff}
.top{background:var(--bg);border-bottom:1px solid var(--ink)}.brand{font-size:26px;letter-spacing:.02em}.links a{color:var(--ink);font-size:15px}
.hero{padding:clamp(40px,6vw,80px) 0 0}.hero h1{font-size:clamp(54px,10vw,150px);line-height:.9;letter-spacing:-.04em;max-width:14ch;margin-bottom:30px}
.hero-row{display:grid;grid-template-columns:1fr auto;gap:20px 60px;align-items:end;border-top:1px solid var(--ink);padding-top:24px}.hero-row .lead{margin:0;max-width:36em;font-size:18px}.hero-row .ctas{margin:0}
.wide-shot{margin:clamp(36px,5vw,60px) 0 0;position:relative}.wide-shot .hero-img{width:100%;aspect-ratio:21/9;object-fit:cover}.wide-shot figcaption{position:absolute;left:0;right:0;bottom:0;color:#fff;font-size:14px;letter-spacing:.14em;text-transform:uppercase;padding-bottom:18px;text-shadow:0 1px 8px rgba(0,0,0,.5)}
.svc{grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:28px}.svc-item{padding:0;background:transparent}.svc-item .svc-img{display:block;width:100%;aspect-ratio:3/4;object-fit:cover;margin-bottom:18px;transition:transform .6s cubic-bezier(.2,.7,.2,1)}.svc-item:hover .svc-img{transform:scale(1.03)}
.svc-item .n{display:block;font-size:13px;letter-spacing:.14em;color:var(--muted);margin-bottom:6px}.price{font:500 18px var(--fd);color:var(--ink)}.go{text-decoration:underline;text-underline-offset:4px}
.about{background:var(--ink);color:#fff}.about h2{color:#fff}.about p{color:#BDBAB3}.checks li::before{border-color:var(--a)}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover}.about-card{border:1px solid #444;padding:44px}.about-num b{font:500 80px/1 var(--fd);color:#fff}
.rev-item{border-top:1px solid var(--ink);padding:28px 0}.rev-item blockquote{font:500 22px/1.45 var(--fd);color:var(--ink)}.map{filter:grayscale(1)}.areas li{font:500 22px var(--fd);border-bottom:1px solid var(--line)}
.contact{background:var(--panel)}.form{background:#fff;border:1px solid var(--line)}.form input,.form select,.form textarea{border-radius:0}
.gallery{gap:20px}.pro{background:var(--p);color:#fff}.page-hero h1{font-size:clamp(46px,7vw,96px)}.foot{background:var(--bg);border-top:1px solid var(--ink);color:var(--muted)}.foot-name{font-size:30px;color:var(--ink)}.foot-h{color:var(--ink)}
main>.gallery-band{order:1}main>.services{order:2}
@media(max-width:900px){.hero-row{grid-template-columns:1fr}.wide-shot .hero-img{aspect-ratio:4/3}}`,

/* GALLERY: black & white mosaic, minimal list */
gallery: `:root{--bg:#0B0B0B;--panel:#141414;--ink:#EDEDED;--muted:#8E8E8E;--line:rgba(255,255,255,.12);--field:#0B0B0B}
body{color:var(--ink);font-weight:300}h1,h2,h3{font-weight:700;color:#fff;letter-spacing:-.03em}h2{font-size:clamp(38px,5vw,66px)}h3{font-size:24px;font-weight:600}p{color:var(--muted)}
.btn{border-radius:999px;font-weight:500}.btn-main{background:#fff;color:#000}.btn-main:hover{background:var(--a)}.btn-alt{border-color:rgba(255,255,255,.4);color:#fff;background:transparent}.btn-alt:hover{border-color:#fff}
.top{background:rgba(11,11,11,.7);backdrop-filter:blur(10px);mix-blend-mode:normal}.brand{color:#fff;font-weight:800;letter-spacing:-.02em}.links a{color:var(--muted)}.links a:hover{color:#fff}
.hero{position:relative;padding:0 0 clamp(50px,6vw,80px)}
.mosaic{display:grid;grid-template-columns:2fr 1fr 1fr;grid-template-rows:repeat(2,minmax(160px,34vh));gap:6px}.mosaic .m{width:100%;height:100%;object-fit:cover;object-position:center 22%;filter:grayscale(1);transition:filter .6s}.mosaic .m:hover{filter:none}
.mosaic .m0{grid-row:1/3}.mosaic .m1{grid-column:2/4}.mosaic .m2{grid-column:2}.mosaic .m3{grid-column:3}
.mosaic .m{animation:fadeUp 1.1s cubic-bezier(.2,.7,.2,1) both}.mosaic .m1{animation-delay:.12s}.mosaic .m2{animation-delay:.24s}.mosaic .m3{animation-delay:.36s}@keyframes fadeUp{from{opacity:0;transform:translateY(30px)}}
.hero-in{display:grid;grid-template-columns:1.2fr 1fr;gap:20px 60px;align-items:end;padding-top:clamp(40px,5vw,64px)}.hero h1{font-size:clamp(46px,7vw,104px);line-height:.92;margin:0;grid-row:1/3}.hero .lead{margin:0;font-size:18px}.hero .ctas{margin:0}
.svc{grid-template-columns:1fr;gap:0;counter-reset:s}.svc-item{display:grid;grid-template-columns:80px 1fr 1fr auto;gap:10px 30px;align-items:baseline;padding:34px 0;border-top:1px solid var(--line)}
.svc-item .n{display:block;color:var(--muted);font-size:15px}.svc-item h3{margin:0;font-size:clamp(28px,3.4vw,46px);transition:transform .35s}.svc-item:hover h3{transform:translateX(12px)}.svc-item p{margin:0}.price{color:#fff}.go{display:none}
.about{background:#fff;color:#111}.about h2{color:#111}.about p{color:#555}.checks li::before{border-color:#111}.about-img{width:100%;aspect-ratio:4/5;object-fit:cover;filter:grayscale(1)}.about-card{border:1px solid #ddd;padding:40px}.about-num b{font:800 80px/1 var(--fd)}
.gallery{grid-template-columns:repeat(3,1fr);gap:6px}.gallery figure img{filter:grayscale(1);transition:filter .5s}.gallery figure:hover img{filter:none}
.rev-item{border-top:1px solid var(--line);padding:28px 0}.map{filter:invert(.92) grayscale(1)}.areas li{border-bottom:1px solid var(--line)}
.contact{background:var(--panel)}.form{background:var(--bg);border:1px solid var(--line);border-radius:20px}.form input,.form select,.form textarea{border-radius:10px;color:#fff}
.pro{background:#fff;color:#000}.page-hero{background:var(--bg)}.foot{background:#000;color:var(--muted)}.foot-name,.foot-h{color:#fff}.mobile-bar{background:#000}
main>.gallery-band{order:1}
@media(max-width:900px){.mosaic{grid-template-columns:1fr 1fr;grid-template-rows:repeat(3,28vh)}.mosaic .m0{grid-row:auto;grid-column:1/3}.mosaic .m1{grid-column:1/3}.mosaic .m2{grid-column:1}.mosaic .m3{grid-column:2}.hero-in{grid-template-columns:1fr}.hero h1{grid-row:auto}.svc-item{grid-template-columns:50px 1fr}.svc-item p,.svc-item .price{grid-column:2}}`,
};

const RICH_CSS = `
/* RICH MOTION LAYER */
.js-rich [data-rv]{opacity:0;transform:perspective(1000px) translateY(42px) rotateX(9deg);transform-origin:50% 100%;transition:opacity .9s cubic-bezier(.2,.7,.2,1),transform .9s cubic-bezier(.2,.7,.2,1);transition-delay:var(--d,0s)}
.js-rich [data-rv=left]{transform:perspective(1000px) translateX(-56px) rotateY(14deg)}
.js-rich [data-rv=zoom]{transform:perspective(1000px) scale(.86) rotateX(10deg)}
.js-rich [data-rv].in{opacity:1;transform:none}
.tilt{position:relative;transform-style:preserve-3d;transition:transform .4s cubic-bezier(.2,.7,.2,1),box-shadow .4s;will-change:transform}
.tilt:hover{box-shadow:0 30px 60px -28px rgba(0,0,0,.45)}
.tilt .glare{position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(420px circle at var(--gx,50%) var(--gy,50%),rgba(255,255,255,.35),transparent 55%);opacity:0;transition:opacity .3s;mix-blend-mode:soft-light;z-index:2}
.tilt:hover .glare{opacity:1}
.hero-3d{transform:perspective(1400px) rotateY(var(--ry,-8deg)) rotateX(var(--rx,4deg));transition:transform .25s ease-out;filter:drop-shadow(0 40px 50px rgba(0,0,0,.28));will-change:transform}
.scroll-bar{position:fixed;top:0;left:0;height:3px;width:100%;transform-origin:0 50%;transform:scaleX(var(--p,0));background:var(--a);z-index:1000;pointer-events:none}
@media (prefers-reduced-motion:reduce){.js-rich [data-rv]{opacity:1;transform:none}.hero-3d{transform:none}.tilt{transform:none!important}}
`;
const TILT = ['aurora', 'fresh', 'rapid', 'climate', 'playful', 'clinic', 'estate'].includes(STYLE) ? '.svc-item, .gallery figure' : '.gallery figure';
const RICH_JS = `
if(!RM){var D=document.documentElement;D.classList.add('js-rich');
[['main .band h2','up'],['main .band .lead','up'],['.svc-item','zoom'],['.about img','left'],['.gallery figure','zoom'],['main details','up'],['.reviews blockquote, .reviews li','up'],['.areas li','up'],['.hours li','up'],['.contact form','up'],['.page-hero h1','up'],['.page-hero p','up']].forEach(function(p){document.querySelectorAll(p[0]).forEach(function(el,i){if(el.closest('.hero')||el.hasAttribute('data-parallax'))return;el.setAttribute('data-rv',p[1]);el.style.setProperty('--d',(Math.min(i,6)*0.08)+'s');});});
var ro=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');ro.unobserve(e.target);}});},{threshold:.12,rootMargin:'0px 0px -6% 0px'});
document.querySelectorAll('[data-rv]').forEach(function(el){ro.observe(el);});
if(matchMedia('(hover: hover)').matches){document.querySelectorAll(${JSON.stringify(TILT)}).forEach(function(c){c.classList.add('tilt');var g=document.createElement('span');g.className='glare';c.appendChild(g);
c.addEventListener('pointermove',function(e){var r=c.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;c.style.transform='perspective(900px) rotateX('+((.5-y)*10)+'deg) rotateY('+((x-.5)*12)+'deg) translateZ(8px)';c.style.setProperty('--gx',x*100+'%');c.style.setProperty('--gy',y*100+'%');});
c.addEventListener('pointerleave',function(){c.style.transform='';});});
var hm=document.querySelector(${JSON.stringify(STYLE === 'clinic' ? '.none' : '.hero .hero-media, .hero .arch, .hero .frame, .hero .statement')}),hs=document.querySelector('.hero');if(hm&&hs){hm.classList.add('hero-3d');hs.addEventListener('pointermove',function(e){var r=hs.getBoundingClientRect();hm.style.setProperty('--ry',(((e.clientX-r.left)/r.width-.5)*14-6)+'deg');hm.style.setProperty('--rx',((.5-(e.clientY-r.top)/r.height)*10+3)+'deg');});hs.addEventListener('pointerleave',function(){hm.style.removeProperty('--ry');hm.style.removeProperty('--rx');});}}
var bar=document.createElement('div');bar.className='scroll-bar';document.body.appendChild(bar);var tq=false;function sp(){tq=false;var p=D.scrollTop/((D.scrollHeight-D.clientHeight)||1);bar.style.setProperty('--p',p);}addEventListener('scroll',function(){if(!tq){tq=true;requestAnimationFrame(sp);}},{passive:true});}
`;
/* ---------- behaviour (small, one signature moment per style) ---------- */
const js = `(function(){var RM=matchMedia('(prefers-reduced-motion: reduce)').matches;var S=document.documentElement.className;
var bi=document.querySelector('.brand img');function bw(){if(bi.naturalWidth>bi.naturalHeight*2.6)bi.parentNode.classList.add('logo-wide');}if(bi){if(bi.complete&&bi.naturalWidth)bw();else bi.addEventListener('load',bw);}
document.querySelectorAll('.more-btn').forEach(function(b){b.addEventListener('click',function(){var o=b.parentNode.classList.toggle('open');b.setAttribute('aria-expanded',o);});});
var lbs=document.querySelectorAll('a[data-lb]');if(lbs.length){var ov=document.createElement('div');ov.className='lb';ov.innerHTML='<button type="button" aria-label="Close">&times;</button><img alt="">';document.body.appendChild(ov);var oi=ov.querySelector('img');lbs.forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();oi.src=a.getAttribute('href');oi.alt=(a.querySelector('img')||{}).alt||'';ov.classList.add('on');});});ov.addEventListener('click',function(){ov.classList.remove('on');});addEventListener('keydown',function(e){if(e.key==='Escape')ov.classList.remove('on');});}
${STYLE === 'aurora' ? `var h=document.querySelector('.hero');if(h&&!RM){h.addEventListener('pointermove',function(e){var r=h.getBoundingClientRect();h.style.setProperty('--mx',(e.clientX-r.left)+'px');h.style.setProperty('--my',(e.clientY-r.top)+'px');});}
document.querySelectorAll('.svc-item').forEach(function(c){c.addEventListener('pointermove',function(e){var r=c.getBoundingClientRect();c.style.setProperty('--x',(e.clientX-r.left)+'px');c.style.setProperty('--y',(e.clientY-r.top)+'px');});});` : ''}
${STYLE === 'motion' ? `var m=document.querySelector('.mega'),im=document.querySelector('.hero-img'),tk=false;function mv(){tk=false;var y=window.scrollY;if(m)m.style.setProperty('--shift',(-y*0.6)+'px');if(im)im.style.transform='scale(1.08) translateY('+(y*0.18)+'px)';}
if(!RM&&m){addEventListener('scroll',function(){if(!tk){tk=true;requestAnimationFrame(mv);}},{passive:true});}` : ''}
${STYLE === 'luxe' ? `var ps=[].slice.call(document.querySelectorAll('[data-parallax]')),tk=false;function px(){tk=false;ps.forEach(function(p){var r=p.getBoundingClientRect(),c=(r.top+r.height/2-innerHeight/2)/innerHeight;p.style.transform='translateY('+(c*-30)+'px)';});}
if(!RM&&ps.length){addEventListener('scroll',function(){if(!tk){tk=true;requestAnimationFrame(px);}},{passive:true});px();}` : ''}
var hb=document.querySelector('.hero-bg .hero-img'),tb=false;function hp(){tb=false;if(hb)hb.style.transform='translateY('+(window.scrollY*0.25)+'px)';}
if(!RM&&hb){addEventListener('scroll',function(){if(!tb){tb=true;requestAnimationFrame(hp);}},{passive:true});}
// count up the proof numbers once
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(e){if(!e.isIntersecting)return;io.unobserve(e.target);var el=e.target,to=+el.getAttribute('data-count'),t0=null;if(RM||!to)return;function st(t){t0=t0||t;var k=Math.min(1,(t-t0)/1200);el.textContent=Math.round(to*(1-Math.pow(1-k,3)));if(k<1)requestAnimationFrame(st);}requestAnimationFrame(st);});},{threshold:.6});document.querySelectorAll('[data-count]').forEach(function(n){io.observe(n);});}
${RICH ? RICH_JS : ''}
})();`;

/* ---------- write everything ---------- */
fs.rmSync(OUT, { recursive: true, force: true });

/* Suspended by DataSpark Tech (non-payment or terms): serve only a holding page */
if (cfg.suspended) {
  fs.mkdirSync(OUT, { recursive: true });
  const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(b.name)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#f5f6f8;color:#1d2330;text-align:center;padding:24px}h1{font-size:24px;margin:0 0 8px}p{color:#5b6475;margin:0}</style></head>
<body><main><h1>${esc(b.name)}</h1><p>${esc(cfg.suspendedMessage || 'This website is temporarily unavailable.')}</p></main></body></html>`;
  fs.writeFileSync(path.join(OUT, 'index.html'), page);
  fs.writeFileSync(path.join(OUT, '404.html'), page);
  fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
  console.log('Site is suspended: wrote holding page only.');
  process.exit(0);
}
fs.mkdirSync(path.join(OUT, 'services'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), home());
fs.writeFileSync(path.join(OUT, 'thanks.html'), simplePage('Thank you', 'Thanks, we got your message.', `We'll get back to you shortly. Need help now? Call <a href="${tel(b.phone)}">${esc(b.phone)}</a>.`, '/thanks.html', 'noindex'));
fs.writeFileSync(path.join(OUT, '404.html'), simplePage('Page not found', 'That page isn&rsquo;t here.', 'It may have moved. Head back to the home page or give us a call.', '/404.html', 'noindex'));
fs.writeFileSync(path.join(OUT, 'styles.css'), base + STYLES[STYLE] + (RICH ? RICH_CSS : '') + (custom.css ? '\n/* custom */\n' + String(custom.css).replace(/@import[^;]*;?/gi, '').replace(/<\/?style[^>]*>/gi, '') : ''));
custom.pages.forEach((p) => fs.writeFileSync(path.join(OUT, `${p.slug}.html`), head({ title: `${p.title} | ${b.name}`, description: p.description || p.title, canonical: `/${p.slug}.html`, rel: '' }) + header('') + `\n<main id="main" class="custom-page">\n${fill(p.html, '')}\n</main>` + footer('')));
fs.writeFileSync(path.join(OUT, 'site.js'), js);
if (STORE) fs.writeFileSync(path.join(OUT, 'shop.html'), head({ title: `${STORE.label} | ${b.name}`, description: `Shop ${b.name} online${city ? ' in ' + city : ''}. Secure checkout, shipping and local pickup.`, canonical: '/shop.html', rel: '' }) + header('') + `\n<main id="main" class="shop-page">\n<div id="ds-store" data-key="${esc(STORE.key)}"><noscript>The shop needs JavaScript. Please call <a href="${tel(b.phone)}">${esc(b.phone)}</a>.</noscript></div>\n<script src="https://websites.datasparktech.com/assets/addons/store.js?v=${BUILD}" defer></script>\n</main>` + footer(''));
if (ORDER) fs.writeFileSync(path.join(OUT, 'order.html'), head({ title: `${ORDER.label} | ${b.name}`, description: `Order online from ${b.name}${city ? ' in ' + city : ''}. Pay securely and pick a time that suits you.`, canonical: '/order.html', rel: '' }) + header('') + `\n<main id="main" class="order-page">\n<div id="ds-order" data-key="${esc(ORDER.key)}"><noscript>Online ordering needs JavaScript. Please call <a href="${tel(b.phone)}">${esc(b.phone)}</a>.</noscript></div>\n<script src="https://websites.datasparktech.com/assets/addons/ordering.js?v=${BUILD}" defer></script>\n</main>` + footer(''));
cfg.services.forEach((x) => fs.writeFileSync(path.join(OUT, 'services', `${x.slug}.html`), servicePage(x)));

const urls = [['/', '1.0'], ...cfg.services.map((x) => [`/services/${x.slug}.html`, '0.8']), ...custom.pages.map((p) => [`/${p.slug}.html`, '0.6']), ...(ORDER ? [['/order.html', '0.9']] : []), ...(STORE ? [['/shop.html', '0.9']] : [])];
if (domain && !cfg.demo && !cfg.noindex) {
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([u, pr]) => `  <url><loc>${esc(domain + u)}</loc><lastmod>${today}</lastmod><priority>${pr}</priority></url>`).join('\n')}\n</urlset>\n`);
}
fs.writeFileSync(path.join(OUT, 'robots.txt'), cfg.demo || cfg.noindex ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nDisallow: /thanks.html\n${domain ? `Sitemap: ${domain}/sitemap.xml\n` : ''}`);

const assets = path.join(ROOT, 'assets');
if (fs.existsSync(assets)) fs.cpSync(assets, path.join(OUT, 'assets'), { recursive: true });

console.log(`Built ${urls.length + 2} pages for "${b.name}" in the ${STYLE} style -> dist/`);
if (cfg.noindex) console.log('Preview mode: hidden from search engines until launch (noindex).');
else if (!domain) console.log('Note: set site.domain to enable canonical URLs and sitemap.xml (important for Google).');
if (JSON.stringify(cfg.reviews).includes('Sample review')) console.log('Note: sample reviews are hidden. Add real reviews to show the reviews section.');
