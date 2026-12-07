# New homepage (preview at /home-preview.html until approved). Executed by build.py after svc.py.
# The hero, services ring and template carousel are driven by assets/js/home2.js (Three.js + CSS 3D);
# the proven sections below reuse home.css / home.js.

def _svc_card(i, ico, name, line, price, href, extra=None):
    if extra:
        label, url = extra
        return f'''<div class="sv-card sv-has-extra" style="--i:{i}">
  <a class="sv-main" href="{href}" aria-label="{name}"></a>
  <span class="sv-ic">{icon(ico)}</span><b>{name}</b><span class="sv-line">{line}</span><span class="sv-price">{price}</span>
  <a class="sv-extra" href="{url}" target="_blank" rel="noopener">{label} &#8599;</a>
</div>'''
    return f'''<a class="sv-card" href="{href}" style="--i:{i}">
  <span class="sv-ic">{icon(ico)}</span><b>{name}</b><span class="sv-line">{line}</span><span class="sv-price">{price}</span>
</a>'''

SERVICES_RING = [
    ('design', 'Website design', 'Custom, mobile-first, built to get calls.', f'{PS("starter")} or {PS("care")}/mo', 'services.html#design'),
    ('eye', 'Premium templates', '25 designs made for one kind of business.', f'{PS("premium_template")}, free with yearly hosting', 'templates.html'),
    ('search', 'Local SEO', 'Show up when neighbors search for you.', f'{PS("seo")}/mo', 'local-seo.html'),
    ('pin', 'Google Business Profile', 'A profile that wins the map pack.', f'{PS("gbp_mgmt")}/mo', 'google-business-profile-management.html'),
    ('cal', 'Online booking', 'Customers book themselves, day or night.', f'{PS("booking")}/mo', 'online-booking.html'),
    ('card', 'Online store', 'Sell products with secure checkout.', f'from {PS("store_build")}', 'online-store.html', ('Sample preview', 'https://store-sample.datasparktechllc.workers.dev')),
    ('chat', 'AI chat assistant', 'Answers every website visitor, 24/7.', f'from {PS("assistant")}/mo', 'ai-support.html'),
    ('star', 'Reviews & reputation', 'More 5-star reviews, faster replies.', f'{PS("reputation")}/mo', 'reviews-reputation.html'),
    ('camera', 'Social media', 'Fresh posts that look like your brand.', f'{PS("social")}/mo', 'social-media-management.html'),
    ('mega', 'Ads management', 'Google and Facebook ads that pay off.', f'{PS("ads_mgmt")}/mo', 'ads-management.html'),
    ('design', 'Logo & branding', 'A look customers remember.', f'from {PS("brand_starter")}', 'branding.html'),
    ('shield', 'Domains, email & hosting', 'Fast, secure, and in your name.', f'hosting from {PS("host_starter")}/mo', 'https://domain.datasparktech.com'),
]

def _tpl_slide(t):
    c1, c2, c3 = (t.get('colors') or ['#222', '#888', '#111'])[:3]
    return f'''<article class="tc-card" style="--c1:{c1};--c2:{c2};--c3:{c3}">
  <a class="tc-shot" href="templates/premium/{t['slug']}/" target="_blank" rel="noopener" aria-label="Open the {A(t['label'])} template live preview">
    <img src="{A(t.get('hero',''))}" alt="" loading="lazy" decoding="async" draggable="false">
    <span class="tc-fx">{A(t.get('fx',''))}</span>
  </a>
  <div class="tc-meta"><small>{A(t['industry'])}</small><b>{A(t['name'])}</b><a href="templates/premium/{t['slug']}/" target="_blank" rel="noopener">Live preview</a></div>
</article>'''

_STEPS = [
    ('Design', 'A custom site around your brand, built for phones first.'),
    ('Get found', 'Local SEO and your Google profile put you at the top of the map.'),
    ('Get booked', 'Booking and deposits right on your site, paid straight to you.'),
    ('Never miss a lead', 'AI chat answers visitors 24/7 and sends you every lead.'),
    ('Launch & care', 'Hosting, security and edits handled. Live in about a week.'),
]

_PHOTO = next((t['hero'] for t in PREMIUM if t['slug'] == 'plumbing'), '').replace('w=900', 'w=1400')
HOME2_BODY = f"""<div class="hx h2">
<section class="h2-hero" id="h2-hero" aria-label="Introduction">
  <div class="h2-sticky">
    <div class="h2-bg" aria-hidden="true"><i class="g1"></i><i class="g2"></i><div class="h2-floor"></div></div>
    <div class="h2-stage" id="h2-stage" data-photo="{A(_PHOTO)}" role="img" aria-label="A laptop and phone showing a sample plumbing website being designed, ranked on Google, booked, and launched"><canvas id="h2-gl"></canvas><img class="h2-fallback" id="h2-fallback" alt="" hidden></div>
    <div class="wrap h2-grid">
      <div class="h2-copy">
        <div class="h2-intro">
          <a class="hx-badge" href="free-website.html" style="text-decoration:none"><b>10 FREE SITES</b> DFW businesses: get a custom website free. Apply &rarr;</a>
          <h1>Websites that bring in <span class="grad-text">customers.</span></h1>
          <p class="lead">Design, local SEO, booking, payments and AI that answers for you. One Dallas team, from <strong>{PS('starter')} one-time</strong> or <strong>{PS('care')}/month</strong>. See your finished site free before you pay.</p>
          <div class="hx-ctas"><a href="preview.html" class="btn btn-primary">Get my free preview {ARROW}</a><a href="#h2-services" class="btn btn-glass">See everything we do</a></div>
          <div class="hx-live" aria-label="This website's live Google scores">
            <span class="hx-chip"><i></i>Live Google score</span>
            <span class="hx-chip">Speed <b data-k="performance">99</b></span>
            <span class="hx-chip">SEO <b data-k="seo">100</b></span>
            <span class="hx-chip">Accessibility <b data-k="accessibility">95</b></span>
          </div>
        </div>
        <ol class="h2-steps" aria-label="What we build for you">
          {''.join(f'<li data-step="{i}"><span class="n">{i+1:02d}</span><div><b>{t}</b><p>{d}</p></div></li>' for i, (t, d) in enumerate(_STEPS))}
        </ol>
      </div>
    </div>
    <div class="h2-cue" aria-hidden="true"><i></i>Scroll to build a site</div>
  </div>
</section>

<div class="marquee" aria-label="Industries we serve"><div class="track">{"".join(f"<span>{x}</span>" for x in ["Plumbers","HVAC","Electricians","Roofers","Landscapers","Salons &amp; barbers","Auto repair","Cleaners","Pest control","Restaurants","Contractors","Fitness","Law firms","Photographers"]*2)}</div></div>

<section class="h2-svc" id="h2-services" aria-labelledby="h2-svc-h">
  <div class="h2-svc-sticky">
    <div class="wrap h2-svc-head">
      <span class="kicker">Everything online, one team</span>
      <h2 id="h2-svc-h">Your website is just <span class="grad-text">the beginning.</span></h2>
      <p class="sub">Twelve services that work together, so the site that wins the click also wins the call, the booking and the review.</p>
    </div>
    <div class="sv-scene">
      <div class="sv-ring" id="sv-ring"><div class="sv-core" aria-hidden="true"><img src="assets/img/badge.svg" alt=""><span>DataSpark</span></div>{''.join(_svc_card(i, *s) for i, s in enumerate(SERVICES_RING))}</div>
    </div>
    <p class="wrap sv-foot"><a href="services.html" class="btn btn-line">All services {ARROW}</a></p>
  </div>
</section>

<section class="hx-sec h2-tpl" aria-labelledby="h2-tpl-h">
  <div class="wrap">
    <div class="split-head">
      <div><span class="kicker reveal">Premium templates</span><h2 class="reveal" id="h2-tpl-h">A head start, <span class="grad-text">built for your trade.</span></h2>
        <p class="sub reveal" style="max-width:560px">{len(PREMIUM)} multi-page designs with 3D effects and booking built in. {PS('premium_template')} once, or free with yearly hosting. Open any one and click around.</p></div>
      <a href="templates.html#premium" class="btn btn-line reveal">Browse all templates {ARROW}</a>
    </div>
  </div>
  <div class="tc" id="tc" tabindex="0" aria-roledescription="carousel" aria-label="Premium templates">
    <div class="tc-track">{''.join(_tpl_slide(t) for t in PREMIUM)}</div>
  </div>
  <div class="tc-nav"><button type="button" class="tc-prev" aria-label="Previous template">&larr;</button><span class="tc-count" aria-live="polite"></span><button type="button" class="tc-next" aria-label="Next template">&rarr;</button></div>
</section>
"""

# Reuse the proven sections of the current homepage: from the proof section to the end.
_cur = PAGES['index.html'][2]
_start = _cur.index('<section class="hx-sec hx-proof"')
HOME2_BODY += _cur[_start:]

PAGES['index.html'] = (PAGES['index.html'][0], PAGES['index.html'][1], HOME2_BODY)

# Services page: lead with the full set of 12 services (same cards as the homepage ring, as a grid).
_t, _d, _b = PAGES['services.html']
_grid = f'''<section class="sec svc-all" aria-labelledby="svc-all-h"><div class="wrap">
  <div class="sec-head center"><span class="kicker reveal">Everything we do</span><h2 class="split-words" id="svc-all-h">Twelve services, one team.</h2>
  <p class="sub center reveal">Pick one, or let them work together. Every price comes from our live price list.</p></div>
  <div class="svc-all-grid" data-stagger>{''.join(_svc_card(i, *x).replace('class="sv-card"', 'class="sv-card reveal"') for i, x in enumerate(SERVICES_RING))}</div>
</div></section>'''
_i = _b.index('<section class="sec">')
PAGES['services.html'] = (_t, _d, _b[:_i] + _grid + _b[_i:])
