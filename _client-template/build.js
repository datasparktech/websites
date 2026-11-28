#!/usr/bin/env node
/*
 * DataSpark Tech LLC - client site builder
 * Reads site.config.json and writes a complete static site to dist/.
 * No dependencies: run `node build.js` (Node 18+).
 *
 * Output:
 *   dist/index.html            home page (hero, services, about, reviews, areas, FAQ, contact)
 *   dist/services/<slug>.html  one page per service (better local SEO)
 *   dist/thanks.html           form confirmation page
 *   dist/styles.css, sitemap.xml, robots.txt, assets/*
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));

const b = cfg.business, s = cfg.site, t = s.theme;
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const tel = (p) => 'tel:+1' + String(p).replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
const domain = (s.domain || '').replace(/\/$/, '');
const cityState = [b.address.city, b.address.state].filter(Boolean).join(', ');
const year = new Date().getFullYear();
const pro = cfg.pro || {};

/* ---------- shared pieces ---------- */
const stars = (n) => '★★★★★'.slice(0, Math.round(n)) + '☆☆☆☆☆'.slice(0, 5 - Math.round(n));

const schema = () => JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'LocalBusiness',
  name: b.name,
  description: b.description,
  telephone: b.phone,
  email: b.email,
  url: domain || undefined,
  image: s.heroImage ? `${domain}/${s.heroImage}` : undefined,
  address: {
    '@type': 'PostalAddress',
    streetAddress: b.showAddress ? b.address.street : undefined,
    addressLocality: b.address.city,
    addressRegion: b.address.state,
    postalCode: b.address.zip,
    addressCountry: 'US'
  },
  areaServed: cfg.serviceAreas,
  aggregateRating: cfg.reviewSummary && cfg.reviewSummary.count ? {
    '@type': 'AggregateRating', ratingValue: cfg.reviewSummary.rating, reviewCount: cfg.reviewSummary.count
  } : undefined,
  sameAs: Object.values(b.social || {}).filter(Boolean)
}).replace(/</g, '\\u003c');

const ctaHref = (rel) => {
  if (s.primaryCta === 'book' && pro.bookingLink) return pro.bookingLink;
  if (s.primaryCta === 'quote') return `${rel}index.html#contact`;
  return tel(b.phone);
};

const head = ({ title, description, canonical, rel }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">${cfg.demo ? '<meta name="robots" content="noindex">' : ''}
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${domain ? `<link rel="canonical" href="${esc(domain + canonical)}">` : ''}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
${s.heroImage && domain ? `<meta property="og:image" content="${esc(domain + '/' + s.heroImage)}">` : ''}
${s.logo ? `<link rel="icon" href="${rel}${esc(s.logo)}">` : ''}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(t.font || 'Outfit')}:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${rel}styles.css">
${canonical === '/' && s.heroImage && /^https:/.test(s.heroImage) ? (heroMobile(s.heroImage)
  ? `<link rel="preload" as="image" href="${esc(heroMobile(s.heroImage))}" media="(max-width:700px)" fetchpriority="high"><link rel="preload" as="image" href="${esc(s.heroImage)}" media="(min-width:701px)" fetchpriority="high">`
  : `<link rel="preload" as="image" href="${esc(s.heroImage)}" fetchpriority="high">`) : ''}
<script type="application/ld+json">${schema()}</script>
${cfg.analytics && cfg.analytics.googleAnalyticsId ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(cfg.analytics.googleAnalyticsId)}"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${esc(cfg.analytics.googleAnalyticsId)}');</script>` : ''}
</head>
<body>
${cfg.demo ? `<div style="background:#0B0920;color:#fff;text-align:center;font:600 14px/1.4 system-ui;padding:9px 12px">Demo website by <a href="https://websites.datasparktech.com" style="color:#7FE3EE">DataSpark Tech LLC</a>. The business is fictional. <a href="https://websites.datasparktech.com/preview.html" style="color:#7FE3EE">Get your own free preview &rarr;</a></div>` : ''}`;

const header = (rel) => `
<header class="top">
  <div class="wrap bar">
    <a class="brand" href="${rel}index.html">${s.logo ? `<img src="${rel}${esc(s.logo)}" alt="${esc(b.name)} logo">` : ''}<span>${esc(b.name)}</span></a>
    <nav class="links">
      <a href="${rel}index.html#services">Services</a>
      <a href="${rel}index.html#about">About</a>
      ${cfg.reviews.length ? `<a href="${rel}index.html#reviews">Reviews</a>` : ''}
      <a href="${rel}index.html#contact">Contact</a>
    </nav>
    <a class="btn btn-accent call" href="${tel(b.phone)}">Call ${esc(b.phone)}</a>
  </div>
</header>`;

const footer = (rel) => `
<footer class="foot">
  <div class="wrap foot-grid">
    <div>
      <strong>${esc(b.name)}</strong>
      <p>${esc(b.tagline)}</p>
      <p><a href="${tel(b.phone)}">${esc(b.phone)}</a><br><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></p>
      ${b.showAddress && b.address.street ? `<p>${esc(b.address.street)}<br>${esc(cityState)} ${esc(b.address.zip)}</p>` : `<p>Serving ${esc(cityState)} and surrounding areas</p>`}
    </div>
    <div>
      <strong>Services</strong>
      <ul>${cfg.services.map((x) => `<li><a href="${rel}services/${esc(x.slug)}.html">${esc(x.name)}</a></li>`).join('')}</ul>
    </div>
    <div>
      <strong>Hours</strong>
      <ul>${b.hours.map((h) => `<li>${esc(h.days)}: ${esc(h.time)}</li>`).join('')}</ul>
    </div>
  </div>
  <div class="wrap fine">
    <span>&copy; ${year} ${esc(b.name.replace(/\.$/, ''))}. All rights reserved.</span>
    ${cfg.credit && cfg.credit.text ? `<a href="${esc(cfg.credit.url)}">${esc(cfg.credit.text)}</a>` : ''}
  </div>
</footer>
<div class="mobile-bar">
  <a class="btn btn-accent" href="${tel(b.phone)}">Call now</a>
  <a class="btn btn-light" href="${rel}index.html#contact">${esc(s.ctaText)}</a>
</div>
${formScript()}
${trackScript()}
</body>
</html>`;

// Built-in, cookie-free visitor counter (DataSpark portal). Off for demos, or set "analytics": { "visitorStats": false }.
const trackScript = () => {
  const key = cfg.contactForm && cfg.contactForm.portalKey;
  if (!key || cfg.demo || (cfg.analytics && cfg.analytics.visitorStats === false)) return '';
  return `<script>(function(){try{if(navigator.webdriver)return;var u=new URLSearchParams(location.search).get('utm_source')||'';var d=JSON.stringify({k:${JSON.stringify(key)},p:location.pathname,r:document.referrer,u:u});var e='https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/track';if(navigator.sendBeacon){navigator.sendBeacon(e,new Blob([d],{type:'text/plain'}))}else{fetch(e,{method:'POST',body:d,keepalive:true,headers:{'Content-Type':'text/plain'}})}}catch(_){}})();</script>`;
};

// smaller hero image for phones when the URL supports a width parameter (Unsplash etc.)
const heroMobile = (u) => (u && /[?&]w=\d+/.test(u)) ? u.replace(/([?&])w=\d+/, '$1w=900').replace(/([?&])q=\d+/, '$1q=70') : '';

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
    <label>Service needed
      <select name="service">
        ${cfg.services.map((x) => `<option${preselect === x.slug ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}
        <option>Something else</option>
      </select>
    </label>
    <label>How can we help?<textarea name="message" rows="4"></textarea></label>
    <button class="btn btn-accent wide" type="submit">${esc(s.ctaText)}</button>
    <p class="small">Prefer to talk? Call <a href="${tel(b.phone)}">${esc(b.phone)}</a>.</p>
    <p class="small form-note" role="status"></p>
  </form>`;
};
// Sends portal-connected and demo forms with JavaScript; other forms post normally.
const formScript = () => `<script>
document.querySelectorAll('form[data-portal],form[data-demo]').forEach(function(f){f.addEventListener('submit',function(e){e.preventDefault();
var note=f.querySelector('.form-note'),btn=f.querySelector('button[type=submit]');
if(f.dataset.demo){note.textContent='This is a demo website, so the form is turned off. Your real site will send inquiries straight to you.';return;}
var v=function(n){var el=f.elements[n];return el?el.value.trim():''};
if(!v('phone')&&!v('email')){note.textContent='Please add a phone number or email.';return;}
btn.disabled=true;note.textContent='Sending...';
fetch('https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/intake',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'site',key:f.dataset.portal,_hp:v('_hp'),name:v('name'),phone:v('phone'),email:v('email'),service:v('service'),message:v('message'),page:location.pathname})})
.then(function(r){if(!r.ok)throw 0;location.href=f.dataset.thanks;}).catch(function(){btn.disabled=false;note.textContent='Sorry, that did not send. Please call us instead.';});});});
</script>`;

const proBlock = () => (pro.paymentLink || pro.bookingLink) ? `
<section class="band pro">
  <div class="wrap pro-row">
    <h2>Book or pay online</h2>
    <div class="pro-btns">
      ${pro.bookingLink ? `<a class="btn btn-accent" href="${esc(pro.bookingLink)}" rel="noopener">${esc(pro.bookingLabel)}</a>` : ''}
      ${pro.paymentLink ? `<a class="btn btn-light" href="${esc(pro.paymentLink)}" rel="noopener">${esc(pro.paymentLabel)}</a>` : ''}
    </div>
  </div>
</section>` : '';

/* ---------- home page ---------- */
const home = () => {
  const rel = '';
  const title = `${b.name} | ${cfg.services[0] ? cfg.services.slice(0, 2).map((x) => x.name).join(' & ') + ' in ' : ''}${cityState}`;
  return head({ title, description: b.description, canonical: '/', rel }) + header(rel) + `
<main>
<section class="hero"${s.heroImage ? ` style="--hero:url('${esc(s.heroImage)}')${heroMobile(s.heroImage) ? `;--hero-m:url('${esc(heroMobile(s.heroImage))}')` : ''}"` : ''}>
  <div class="wrap hero-in">
    <div>
      ${cfg.reviewSummary && cfg.reviewSummary.count ? `<p class="rating"><span class="stars">${stars(cfg.reviewSummary.rating)}</span> ${esc(cfg.reviewSummary.rating)} from ${esc(cfg.reviewSummary.count)}+ ${esc(cfg.reviewSummary.source)} reviews</p>` : ''}
      <h1>${esc(b.tagline)}</h1>
      <p class="lead">${esc(b.description)}</p>
      <div class="ctas">
        <a class="btn btn-accent" href="${esc(ctaHref(rel))}">${s.primaryCta === 'call' ? `Call ${esc(b.phone)}` : esc(s.ctaText)}</a>
        <a class="btn btn-ghost" href="#contact">${s.primaryCta === 'call' ? esc(s.ctaText) : 'Contact us'}</a>
      </div>
      <ul class="badges">${b.badges.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>
  </div>
</section>

<section id="services" class="band">
  <div class="wrap">
    <h2>Our services</h2>
    <div class="cards">
      ${cfg.services.map((x) => `
      <a class="card" href="services/${esc(x.slug)}.html">
        <h3>${esc(x.name)}</h3>
        <p>${esc(x.short)}</p>
        <span class="meta">${esc(x.price || '')}</span>
        <span class="more">Learn more &rarr;</span>
      </a>`).join('')}
    </div>
  </div>
</section>
${proBlock()}
<section id="about" class="band light">
  <div class="wrap split">
    <div>
      <h2>${esc(cfg.about.heading)}</h2>
      <p>${esc(cfg.about.text)}</p>
      ${b.yearFounded ? `<p class="stat"><strong>${year - b.yearFounded}+</strong> years serving ${esc(b.address.city)}</p>` : ''}
    </div>
    ${cfg.about.image ? `<img class="rounded" src="${esc(cfg.about.image)}" alt="${esc(b.name)} team" loading="lazy">` : `<ul class="checks">${b.badges.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`}
  </div>
</section>

${cfg.gallery.length ? `<section class="band"><div class="wrap"><h2>Our work</h2><div class="gallery">${cfg.gallery.map((g) => `<img src="${esc(g.src)}" alt="${esc(g.alt)}" loading="lazy">`).join('')}</div></div></section>` : ''}

${cfg.reviews.length ? `<section id="reviews" class="band">
  <div class="wrap">
    <h2>What customers say</h2>
    <div class="cards">
      ${cfg.reviews.map((r) => `
      <figure class="card review">
        <span class="stars">${stars(r.rating)}</span>
        <blockquote>&ldquo;${esc(r.text)}&rdquo;</blockquote>
        <figcaption>${esc(r.name)}</figcaption>
      </figure>`).join('')}
    </div>
    ${b.social.google ? `<p class="center"><a class="btn btn-outline" href="${esc(b.social.google)}" rel="noopener">See all reviews on Google</a></p>` : ''}
  </div>
</section>` : ''}

<section class="band light">
  <div class="wrap split">
    <div>
      <h2>Areas we serve</h2>
      <ul class="areas">${cfg.serviceAreas.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>
    </div>
    <iframe class="map" title="Map of ${esc(cityState)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
      src="https://maps.google.com/maps?q=${encodeURIComponent(b.showAddress && b.address.street ? `${b.address.street}, ${cityState}` : cityState)}&z=10&output=embed"></iframe>
  </div>
</section>

${cfg.faq.length ? `<section class="band"><div class="wrap narrow"><h2>Frequently asked questions</h2>${cfg.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div></section>` : ''}

<section id="contact" class="band dark">
  <div class="wrap split">
    <div>
      <h2>${esc(s.ctaText)}</h2>
      <p>Tell us what you need and we'll get back to you quickly. For urgent jobs, call us directly.</p>
      <p class="big"><a href="${tel(b.phone)}">${esc(b.phone)}</a></p>
      <ul class="hours">${b.hours.map((h) => `<li><span>${esc(h.days)}</span><span>${esc(h.time)}</span></li>`).join('')}</ul>
    </div>
    ${contactForm(rel)}
  </div>
</section>
</main>` + footer(rel);
};

/* ---------- service pages ---------- */
const servicePage = (x) => {
  const rel = '../';
  const title = `${x.name} in ${cityState} | ${b.name}`;
  const others = cfg.services.filter((o) => o.slug !== x.slug);
  return head({ title, description: `${x.short} Serving ${cfg.serviceAreas.slice(0, 4).join(', ')} and nearby. Call ${b.phone}.`, canonical: `/services/${x.slug}.html`, rel }) + header(rel) + `
<main>
<section class="hero compact">
  <div class="wrap hero-in">
    <div>
      <p class="crumbs"><a href="../index.html">Home</a> / ${esc(x.name)}</p>
      <h1>${esc(x.name)} in ${esc(cityState)}</h1>
      <p class="lead">${esc(x.short)}</p>
      <div class="ctas"><a class="btn btn-accent" href="${tel(b.phone)}">Call ${esc(b.phone)}</a><a class="btn btn-ghost" href="#quote">${esc(s.ctaText)}</a></div>
    </div>
  </div>
</section>
<section class="band">
  <div class="wrap split">
    <div>
      <h2>About our ${esc(x.name.toLowerCase())} service</h2>
      <p>${esc(x.details)}</p>
      ${x.price ? `<p class="stat"><strong>${esc(x.price)}</strong></p>` : ''}
      <ul class="checks">${b.badges.map((y) => `<li>${esc(y)}</li>`).join('')}</ul>
      <h3>Areas we serve</h3>
      <p>${cfg.serviceAreas.map(esc).join(' &middot; ')}</p>
    </div>
    <div id="quote">${contactForm(rel, x.slug)}</div>
  </div>
</section>
${others.length ? `<section class="band light"><div class="wrap"><h2>Other services</h2><div class="cards">${others.map((o) => `<a class="card" href="${esc(o.slug)}.html"><h3>${esc(o.name)}</h3><p>${esc(o.short)}</p><span class="more">Learn more &rarr;</span></a>`).join('')}</div></div></section>` : ''}
</main>` + footer(rel);
};

const thanksPage = () => head({ title: `Thank you | ${b.name}`, description: 'Thanks for reaching out.', canonical: '/thanks.html', rel: '' }) + header('') + `
<main><section class="band"><div class="wrap narrow center">
  <h1>Thanks! We got your message.</h1>
  <p class="lead dark-text">We'll get back to you shortly. Need help now? Call <a href="${tel(b.phone)}">${esc(b.phone)}</a>.</p>
  <p><a class="btn btn-accent" href="index.html">Back to home</a></p>
</div></section></main>` + footer('');

/* ---------- styles ---------- */
const css = `:root{--p:${t.primary};--a:${t.accent};--d:${t.dark};--l:${t.light};--ink:#14202b;--muted:#5b6876;--line:#e3e8ee;--f:'${t.font || 'Outfit'}',system-ui,sans-serif}
*{box-sizing:border-box;min-width:0}html{scroll-behavior:smooth;scroll-padding-top:80px}
body{margin:0;font:17px/1.6 var(--f);color:var(--ink);background:#fff;overflow-x:clip}
img{max-width:100%;display:block}a{color:inherit}
h1,h2,h3{line-height:1.12;margin:0 0 .5em;text-wrap:balance}h1{font-size:clamp(34px,5.2vw,56px);font-weight:800}h2{font-size:clamp(28px,3.6vw,40px);font-weight:700}h3{font-size:20px}
.wrap{max-width:1160px;margin:0 auto;padding:0 20px}.narrow{max-width:780px}.center{text-align:center}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:12px 24px;border-radius:10px;font-weight:700;text-decoration:none;border:2px solid transparent;cursor:pointer;font:inherit;font-weight:700;transition:transform .15s}
.btn:hover{transform:translateY(-1px)}.btn-accent{background:var(--a);color:#111}.btn-ghost{border-color:rgba(255,255,255,.6);color:#fff}.btn-outline{border-color:var(--p);color:var(--p);background:transparent}.btn-light{background:#fff;color:var(--d);border-color:var(--line)}.wide{width:100%}
.top{position:sticky;top:0;z-index:20;background:#fff;border-bottom:1px solid var(--line)}
.bar{display:flex;align-items:center;gap:24px;min-height:70px}.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:20px;text-decoration:none;color:var(--d);margin-right:auto}.brand img{height:42px;width:auto}
.links{display:flex;gap:22px}.links a{text-decoration:none;font-weight:500;color:var(--muted)}.links a:hover{color:var(--p)}
.hero{background:linear-gradient(120deg,rgba(0,0,0,.55),rgba(0,0,0,.15)),var(--hero,linear-gradient(135deg,var(--d),var(--p)));background-size:cover;background-position:center;color:#fff;padding:clamp(56px,9vw,120px) 0}
@media(max-width:700px){.hero{background-image:linear-gradient(120deg,rgba(0,0,0,.55),rgba(0,0,0,.15)),var(--hero-m,var(--hero,linear-gradient(135deg,var(--d),var(--p))))}}
.hero.compact{padding:clamp(44px,6vw,80px) 0}.hero-in{max-width:760px}.lead{font-size:19px;opacity:.92;max-width:620px}.dark-text{color:var(--muted)}
.ctas{display:flex;flex-wrap:wrap;gap:12px;margin:26px 0}.rating{font-weight:600}.stars{color:var(--a);letter-spacing:2px}
.badges{display:flex;flex-wrap:wrap;gap:10px;list-style:none;padding:0;margin:0}.badges li{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.25);padding:6px 14px;border-radius:999px;font-size:15px}
.crumbs{opacity:.85;font-size:15px}.crumbs a{color:#fff}
.band{padding:clamp(56px,7vw,96px) 0}.light{background:var(--l)}.dark{background:var(--d);color:#fff}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:20px;margin-top:28px}
.card{display:flex;flex-direction:column;background:#fff;border:1px solid var(--line);border-radius:14px;padding:26px;text-decoration:none;box-shadow:0 2px 0 rgba(0,0,0,.02);transition:box-shadow .15s,transform .15s}
a.card:hover{box-shadow:0 12px 30px rgba(0,0,0,.08);transform:translateY(-2px)}.card p{color:var(--muted);margin:0 0 14px;flex:1}.meta{font-weight:700;color:var(--p)}.more{margin-top:8px;color:var(--p);font-weight:600}
.review blockquote{margin:10px 0 14px;font-size:17px;flex:1}.review figcaption{font-weight:700}
.split{display:grid;grid-template-columns:1fr 1fr;gap:48px;align-items:start}
.checks{list-style:none;padding:0}.checks li{padding:8px 0 8px 32px;position:relative}.checks li::before{content:"✓";position:absolute;left:0;top:7px;width:22px;height:22px;border-radius:50%;background:var(--p);color:#fff;font-size:13px;display:grid;place-items:center}
.stat strong{font-size:34px;color:var(--p)}.rounded{border-radius:16px}
.areas{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 20px;list-style:none;padding:0}.areas li::before{content:"📍 "}
.map{width:100%;height:340px;border:0;border-radius:16px}
.gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}.gallery img{aspect-ratio:4/3;object-fit:cover;border-radius:12px;width:100%}
details{border-bottom:1px solid var(--line);padding:16px 0}summary{cursor:pointer;font-weight:700;font-size:18px}details p{color:var(--muted);margin:10px 0 0}
.big{font-size:30px;font-weight:800}.big a{text-decoration:none;color:var(--a)}
.hours{list-style:none;padding:0;max-width:380px}.hours li{display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,.15)}
.form{background:#fff;color:var(--ink);border-radius:16px;padding:26px;box-shadow:0 20px 50px rgba(0,0,0,.15);border:1px solid var(--line)}
.form label{display:block;font-weight:600;font-size:15px;margin-bottom:14px}.form input,.form select,.form textarea{display:block;width:100%;margin-top:6px;padding:12px 14px;font:inherit;font-size:16px;border:1px solid #cfd7df;border-radius:10px;background:#fff}
.form input:focus,.form select:focus,.form textarea:focus{outline:3px solid color-mix(in srgb,var(--p) 35%,transparent);border-color:var(--p)}
.two{display:grid;grid-template-columns:1fr 1fr;gap:14px}.small{font-size:14px;color:var(--muted);text-align:center;margin:12px 0 0}.hp{display:none}
.pro{background:var(--p);color:#fff;padding:40px 0}.pro-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:20px}.pro h2{margin:0}.pro-btns{display:flex;gap:12px;flex-wrap:wrap}
.foot{background:#0d1620;color:#b9c4cf;padding:52px 0 0;font-size:15px}.foot strong{color:#fff;display:block;margin-bottom:10px}.foot ul{list-style:none;padding:0;margin:0}.foot li{padding:3px 0}.foot a{color:#dfe7ee}
.foot-grid{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:32px}.fine{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;border-top:1px solid rgba(255,255,255,.1);margin-top:36px;padding:18px 20px;font-size:13px}
.mobile-bar{display:none}
@media(max-width:860px){.links{display:none}.split,.foot-grid{grid-template-columns:1fr}.call{display:none}
.mobile-bar{display:grid;grid-template-columns:1fr 1fr;gap:8px;position:fixed;left:0;right:0;bottom:0;padding:10px;background:#fff;border-top:1px solid var(--line);z-index:30}.foot{padding-bottom:80px}}
@media(max-width:520px){.two{grid-template-columns:1fr}.areas{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;scroll-behavior:auto!important}}
`;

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
fs.writeFileSync(path.join(OUT, 'thanks.html'), thanksPage());
fs.writeFileSync(path.join(OUT, 'styles.css'), css);
cfg.services.forEach((x) => fs.writeFileSync(path.join(OUT, 'services', `${x.slug}.html`), servicePage(x)));

const urls = ['/', ...cfg.services.map((x) => `/services/${x.slug}.html`)];
if (domain) {
  fs.writeFileSync(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${esc(domain + u)}</loc></url>`).join('\n')}\n</urlset>\n`);
}
fs.writeFileSync(path.join(OUT, 'robots.txt'), `User-agent: *\nAllow: /\n${domain ? `Sitemap: ${domain}/sitemap.xml\n` : ''}`);

const assets = path.join(ROOT, 'assets');
if (fs.existsSync(assets)) fs.cpSync(assets, path.join(OUT, 'assets'), { recursive: true });

console.log(`Built ${urls.length + 1} pages for "${b.name}" -> dist/`);
if (!cfg.contactForm.web3formsKey) console.log('Note: no Web3Forms key set; the contact form falls back to opening the visitor\'s email app.');
if (JSON.stringify(cfg.reviews).includes('Sample review')) console.log('Warning: sample reviews are still in site.config.json. Replace them before launch.');
