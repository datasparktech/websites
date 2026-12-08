#!/usr/bin/env python3
"""Generates the DataSpark Tech LLC website-services pages at the repo root.
Shared header/footer live here once; each page body is defined below."""
import os, shutil, html, hashlib, re

# Run from anywhere: `python3 _generator/build.py` regenerates the HTML pages at the repo root.
# Edit assets/ (CSS, JS, images) directly at the repo root; this script only writes the pages.

SRC = os.path.dirname(os.path.abspath(__file__))

# ---- the one price list (public.catalog, edited in Admin > Prices). Checkout and the portal shop read the same table.
# The build reads it live and keeps a snapshot (catalog.json) so it still builds if the database can't be reached.
import json as _json, urllib.request as _ureq
CATALOG_FILE = os.path.join(SRC, 'catalog.json')
def _load_catalog():
    key = 'sb_publishable_lBhvNR5RXAWnSq1cJAeiFQ_TJJDtO-u'
    url = 'https://toptsrkvtjckqjeiplfa.supabase.co/rest/v1/catalog?select=id,kind,title,price,every,active&order=sort'
    try:
        rows = _json.load(_ureq.urlopen(_ureq.Request(url, headers={'apikey': key, 'Authorization': 'Bearer ' + key}), timeout=15))
        if not rows: raise ValueError('empty price list')
        rows = sorted(rows, key=lambda r: r['id'])
        old = open(CATALOG_FILE).read() if os.path.exists(CATALOG_FILE) else ''
        new = _json.dumps(rows, indent=1) + '\n'
        if new != old: open(CATALOG_FILE, 'w').write(new)
        print(f'Prices: {len(rows)} items from the price list')
    except Exception as e:
        rows = _json.load(open(CATALOG_FILE))
        print('Prices: using saved catalog.json (' + type(e).__name__ + ')')
    return {r['id']: r for r in rows}
CATALOG = _load_catalog()
def P(item):
    """Current price of a catalog item, as a number (whole dollars stay ints so pages read $39, not $39.00)."""
    v = float(CATALOG[item]['price'])
    return int(v) if v == int(v) else v
def PS(item):
    """Price as shown in copy: $39 or $39.50"""
    v = P(item)
    return f'${v:,}' if isinstance(v, int) else f'${v:,.2f}'
OUT = os.path.dirname(SRC)
DOMAIN = 'https://websites.datasparktech.com'
def ver(path):
    try: return hashlib.md5(open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), path),'rb').read()).hexdigest()[:8]
    except Exception: return '1'
EMAIL = 'connect@datasparktech.com'
PSI_KEY = 'AIzaSyAb5H1gIRpo4oR7h1oKF7LLskrtRudGGTw'  # Google PageSpeed Insights API key (free) for the audit tool. Restrict it to websites.datasparktech.com in Google Cloud.
GSC_VERIFY = ''   # optional Google Search Console HTML-tag code (the property can also be verified by DNS)
# AdSense: leave blank until Google approves the site. When set (ca-pub-...), ads load on blog pages only, after cookie consent, and ads.txt is written.
ADSENSE_PUB = 'ca-pub-2742837566701449'  # account ID: verification meta + ads.txt on every build
ADSENSE_CLIENT = ''
ADSENSE_SLOT = ''  # optional display ad unit ID; blank uses Auto ads inside the reserved slots
GA_ID = 'G-LW0PMXX916'  # Google Analytics 4 measurement ID (G-XXXXXXX). Loads only after visitor consent.

# Free photos under the Unsplash License (commercial use allowed, no attribution required; credited in README).
IMG = {
    'desk':    ('photo-1672957581665-bdc4a16b8347', 'Designer desk with laptop and monitor in a dark studio'),
    'owner':   ('photo-1687293233211-6b0cc3beba70', 'Small business owner standing at her shop counter'),
    'team':    ('photo-1758873269317-51888e824b28', 'Team collaborating around a table in an office'),
    'board':   ('photo-1758873268998-2f77c2d38862', 'Team planning around a whiteboard'),
    'charts':  ('pexels:4955393', 'Code for a custom software project on a monitor'),
    'monitor': ('photo-1760199789464-eff5ba507e32', 'Man using a smartphone in front of computer monitors'),
    'barber':  ('photo-1634480257305-7f4ca3582e6a', 'Barber giving a client a haircut'),
    'lawn':    ('photo-1734303023491-db8037a21f09', 'Landscaper mowing a lawn'),
    'phone':   ('photo-1671418285905-acc08f6c4b59', 'Person holding a smartphone'),
}
OG_IMG = 'https://websites.datasparktech.com/assets/img/og-designs.jpg'
def src(key, w=1600):
    if IMG[key][0].startswith('pexels:'):
        i = IMG[key][0][7:]; return f'https://images.pexels.com/photos/{i}/pexels-photo-{i}.jpeg?auto=compress&cs=tinysrgb&w={w}'
    return f'https://images.unsplash.com/{IMG[key][0]}?auto=format&fit=crop&w={w}&q=80'
def img(key, w=1600, cls='', eager=False):
    pid, alt = IMG[key]
    srcset = ', '.join(f'{src(key, x)} {x}w' for x in (640, 1024, 1600, 2400) if x <= max(w, 1024) * 1.5)
    return (f'<img src="{src(key, w)}" srcset="{srcset}" sizes="(max-width: 900px) 100vw, 50vw" '
            f'alt="{html.escape(alt)}" {"" if eager else "loading=\"lazy\""} decoding="async" onerror="this.classList.add(&#39;broken&#39;)"{f" class=\"{cls}\"" if cls else ""}>')

ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'
ICON = {
 'design': '<path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.6 7.6"/><circle cx="11" cy="11" r="2"/>',
 'search': '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
 'pin': '<path d="M12 22s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
 'card': '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
 'shield': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
 'phone': '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
 'bolt': '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
 'star': '<path d="M12 2 15 8.5l7 .9-5 4.9 1.2 7L12 18l-6.2 3.3L7 14.3 2 9.4l7-.9z"/>',
 'chat': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
 'cal': '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 'eye': '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
 'tool': '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9l-3.8 3.8z"/>',
}
def icon(k): return f'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{ICON[k]}</svg>'

NAV = [('index.html','Home'),('services.html','Services'),('work.html','Work'),('templates.html','Templates'),('pricing.html','Pricing'),('process.html','Process'),('about.html','About'),('contact.html','Contact')]

HOME_PAGES = {'index.html'}
HOME2_PAGES = {'index.html', 'services.html', 'pricing.html', 'about.html'}
PAGES2 = {'pricing.html', 'about.html'}
HOME2_JS = {'index.html'}
def layout(page, title, desc, body):
    M = globals().get('META', {}).get(page, {})
    title = tidy_title(html.unescape(title)); desc = tidy_desc(desc)
    nav = ''.join(f'<a href="{h}"{" class=\"active\" aria-current=\"page\"" if h==page else ""}>{t}</a>' for h,t in NAV)
    mnav = ''.join(f'<a href="{h}">{t}</a>' for h,t in NAV) + '<a href="preview.html">Free preview</a>'
    canon = DOMAIN + ('/' if page == 'index.html' else '/' + page)
    return f'''<!DOCTYPE html>
<html lang="en" data-ga="{GA_ID}" data-psi="{PSI_KEY}"{f' data-ads="{ADSENSE_CLIENT}"' if ADSENSE_CLIENT and M.get('ads') else ''}>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">{'<base href="../">' if '/' in page else ''}
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{canon}">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:type" content="{M.get('type', 'website')}">
<meta property="og:url" content="{canon}">
<meta property="og:site_name" content="DataSpark Tech">
<meta property="og:locale" content="en_US">
<meta property="og:image" content="{M.get('image') or OG_IMG}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="800">
<meta property="og:image:alt" content="{html.escape(M.get('image_alt', 'Four website designs by DataSpark Tech for local businesses'))}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{html.escape(title)}">
<meta name="twitter:description" content="{html.escape(desc)}">
<meta name="twitter:image" content="{M.get('image') or OG_IMG}">{M.get('head', '')}
<meta name="theme-color" content="#0B0920">
<meta name="google-adsense-account" content="{ADSENSE_PUB}">
<meta name="robots" content="{"noindex, nofollow" if page in globals().get("NOINDEX", set()) else "index, follow, max-image-preview:large, max-snippet:-1"}">{f'<meta name="google-site-verification" content="{GSC_VERIFY}">' if GSC_VERIFY else ''}
<link rel="icon" type="image/png" href="assets/img/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://images.unsplash.com">
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/css/site.css?v={ver('assets/css/site.css')}">{f'<link rel="stylesheet" href="assets/css/home.css?v={ver("assets/css/home.css")}">' if page in HOME_PAGES else ''}{f'<link rel="stylesheet" href="assets/css/home2.css?v={ver("assets/css/home2.css")}">' if page in HOME2_PAGES else ''}{f'<link rel="stylesheet" href="assets/css/pages2.css?v={ver("assets/css/pages2.css")}">' if page in PAGES2 else ''}
<script type="application/ld+json">{schema(page, title, desc, body, M)}</script>
</head>
<body>
<div class="progress" aria-hidden="true"></div>
<header class="site-header">
  <div class="wrap bar">
    <a href="index.html" class="logo">
      <img src="assets/img/badge.svg" alt="">
      <span><span class="w">Data<span>Spark</span></span><span class="s">TECH LLC</span></span>
    </a>
    <nav class="nav" aria-label="Main">{nav}</nav>
    <div class="header-cta"><a href="portal/" class="client-login">Client login</a><a href="portal/admin.html" class="client-login">Admin</a><a href="preview.html" class="btn btn-primary">Free preview {ARROW}</a></div>
    <button class="menu-btn" aria-label="Open menu" aria-expanded="false"><span></span></button>
  </div>
</header>
<nav class="mobile-nav" aria-label="Mobile">{mnav}<a href="portal/">Client login</a><a href="portal/admin.html">Admin login</a><a href="preview.html" class="btn btn-primary">Get my free preview {ARROW}</a></nav>
<main>
{body}
</main>
<footer class="site-footer">
  <div class="aurora" aria-hidden="true" style="opacity:.35"><i></i><i></i><i></i></div>
  <div class="wrap">
    <div class="foot-top">
      <div>
        <a href="index.html" class="logo" style="margin-bottom:18px"><img src="assets/img/badge.svg" alt=""><span><span class="w">Data<span>Spark</span></span><span class="s">TECH LLC</span></span></a>
        <p style="max-width:340px">High-quality websites for local businesses, at a price that makes sense. Built in Dallas, TX.</p>
        <p><a href="mailto:{EMAIL}" style="color:#fff;font-weight:600">{EMAIL}</a></p>
      </div>
      <div><h2 class="fh">Explore</h2><ul><li><a href="services.html">Services</a></li><li><a href="work.html">Our work</a></li><li><a href="templates.html">Templates</a></li><li><a href="demos.html">Demo sites</a></li><li><a href="pricing.html">Pricing</a></li><li><a href="compare.html">Compare</a></li><li><a href="process.html">Process</a></li><li><a href="preview.html">Free preview</a></li></ul></div>
      <div><h2 class="fh">Resources</h2><ul><li><a href="instant-preview.html">See your website instantly</a></li><li><a href="tools.html">Free business tools</a></li><li><a href="audit.html">Free website audit</a></li><li><a href="book-call.html">Book a call</a></li><li><a href="blog.html">Blog</a></li><li><a href="industries.html">Industries</a></li><li><a href="areas.html">Areas we serve</a></li><li><a href="referral.html">Refer &amp; earn $50</a></li><li><a href="partners.html">Partner program</a></li><li><a href="https://domain.datasparktech.com">Domains &amp; business email</a></li><li><a href="https://domain.datasparktech.com/help.html">Help center</a></li><li><a href="status.html">Service status</a></li><li><a href="support.html">Support &amp; response times</a></li></ul></div>
      <div><h2 class="fh">Company</h2><ul><li><a href="about.html">About</a></li><li><a href="contact.html">Contact</a></li><li><a href="portal/">Client login</a></li><li><a href="portal/admin.html">Admin login</a></li><li><a href="https://datasparktech.com">datasparktech.com</a></li></ul></div>
      <div><h2 class="fh">Legal</h2><ul><li><a href="terms.html">Terms &amp; Conditions</a></li><li><a href="terms-of-use.html">Terms of Use</a></li><li><a href="privacy.html">Privacy Policy</a></li><li><a href="cookies.html">Cookie Policy</a></li><li><a href="acceptable-use.html">Acceptable Use</a></li><li><a href="privacy-choices.html">Your Privacy Choices</a></li><li><a href="legal.html">All legal policies</a></li><li><a href="https://datasparktech.com/accessibility.html">Accessibility</a></li></ul></div>
    </div>
    <div class="foot-big" aria-hidden="true">DataSpark Tech</div>
    <div class="foot-bot"><span>&copy; <span id="yr">2026</span> DataSpark Tech LLC &middot; Dallas, TX</span><span>Websites that get local businesses found.</span></div>
  </div>
</footer>
<div class="mobile-cta"><a href="preview.html" class="btn btn-primary">Get my free preview {ARROW}</a></div>
<script src="assets/js/site.js?v={ver('assets/js/site.js')}" defer></script>
<script src="assets/js/growth.js?v={ver('assets/js/growth.js')}" defer></script>{f'<script src="assets/js/home.js?v={ver("assets/js/home.js")}" defer></script>' if page in HOME_PAGES else ''}{f'<script type="module" src="assets/js/home2.js?v={ver("assets/js/home2.js")}"></script>' if page in HOME2_JS else ''}{f'<script src="assets/js/pages2.js?v={ver("assets/js/pages2.js")}" defer></script>' if page in PAGES2 else ''}
{'' if page == 'flash-sale.html' else '<a class="sale-pill" id="sale-pill" href="flash-sale.html" hidden><span class="sp-dot"></span><span><b>Flash sale:</b> website + domain + hosting for a year, $99</span><span class="sp-cta">Ends Dec 31</span></a><script>(function(){{if(Date.now()>Date.parse("2026-12-31T23:59:59-06:00"))return;var p=document.getElementById("sale-pill");try{{if(sessionStorage.getItem("ds_sale_x"))return;}}catch(e){{}}p.hidden=false;var x=document.createElement("button");x.type="button";x.className="sp-x";x.setAttribute("aria-label","Hide sale banner");x.textContent="\u00d7";x.onclick=function(e){{e.preventDefault();p.remove();try{{sessionStorage.setItem("ds_sale_x","1")}}catch(_){{}}}};p.appendChild(x);}})();</script>'}
</body>
</html>
'''

def page_hero(crumb, h1, lead, extra=''):
    return f'''<section class="dark page-hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
  <div class="wrap">
    <p class="crumb reveal"><a href="index.html">Home</a> &nbsp;/&nbsp; {crumb}</p>
    <h1 class="split-words">{h1}</h1>
    <p class="lead reveal" style="--d:.3s">{lead}</p>
    {extra}
  </div>
</section>'''

CTA = f'''<section class="sec" style="padding-top:0">
  <div class="wrap">
    <div class="dark cta-band reveal zoom">
      <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
      <div style="position:relative;z-index:2">
        <h2>See your new website <span class="grad-text">before you pay a cent.</span></h2>
        <p>Tell us about your business. We'll design your site and send you a private preview. Love it, or walk away.</p>
        <div class="hero-ctas"><a href="preview.html" class="btn btn-primary">Get my free preview {ARROW}</a><a href="pricing.html" class="btn btn-glass">View pricing</a></div>
      </div>
    </div>
  </div>
</section>'''

def browser(url, title, c1, c2, shot=None):
    if shot:
        inner = f'<div class="shot"><img src="assets/img/work/{shot}" alt="Screenshot of the {html.escape(title)} website" loading="lazy" decoding="async"></div>'
    else:
        inner = f'<div class="pg"><b>{title}</b><div class="ln"></div><div class="ln s"></div><span class="cta" style="background:linear-gradient(90deg,{c1},{c2})"></span><div class="tiles"><i></i><i></i><i></i></div></div>'
    return f'''<div class="browser" style="background:linear-gradient(135deg,{c1},{c2})">
  <div class="chrome"><div class="tb"><i></i><i></i><i></i><span>{url}</span></div>{inner}</div>
</div>'''

PROJECTS = [
  ('https://hrgrove.com','hrgrove.com','HRGrove','HR software &middot; SaaS','#14532d','#22c55e',
   'Marketing site for an AI-powered HR platform for small businesses, bringing onboarding, time off, performance reviews and compliance together in one login.',
   ['SaaS marketing','Feature pages','Product storytelling'], 'hrgrove.jpg'),
  ('https://myhealthyglucose.com','myhealthyglucose.com','MyHealthyGlucose','Digital health &middot; App','#0e4f8a','#22b3c9',
   'Diabetes care site and app with free carb and BMI calculators, guides, and tracking for glucose, HbA1c, blood pressure, meals and medication.',
   ['Health app','Calculators','Content guides'], 'myhealthyglucose.jpg'),
  ('https://littleindiakitchen.com','littleindiakitchen.com','Little India Kitchen','Food &middot; Local marketplace','#9a3412','#f59e0b',
   'Marketplace connecting Texas customers with independent home cooks of Indian food, with search by city or dish, weekly tiffin plans and catering quotes.',
   ['Marketplace','Local search','Ordering flows'], 'littleindiakitchen.jpg'),
]

def proj_card(p, i):
    url, dom, name, cat, c1, c2, desc, _, shot = p
    return f'''<a class="proj reveal" href="{url}" rel="noopener" target="_blank" rel="noopener">
  {browser(dom, name, c1, c2, shot)}
  <div class="proj-body"><span class="cat">{cat}</span><h3>{name}</h3><p>{desc}</p><span class="go">Visit live site {ARROW}</span></div>
</a>'''

PLANS = f'''<div class="plans" data-stagger>
  <div class="plan reveal">
    <h3>Starter</h3><div class="for">Pay once. Own it.</div>
    <div class="price">{PS('starter')}<small>one-time</small></div><div class="price-note">Free hosting included</div>
    <ul><li>Up to 5 custom pages</li><li>Mobile-first, fast design</li><li>Click-to-call, quote form &amp; map</li><li>Local SEO foundations</li><li>2 rounds of revisions</li><li>Later edits $40/hr</li></ul>
    <a href="preview.html?plan=starter" class="btn btn-line btn-block">Start with a free preview</a>
  </div>
  <div class="plan hot reveal">
    <span class="tag">Most popular</span>
    <h3>Care</h3><div class="for">$0 down. We handle everything.</div>
    <div class="price">{PS('care')}<small>/month</small></div><div class="price-note">12-month minimum, then month-to-month</div>
    <ul><li>Everything in Starter</li><li>Managed hosting &amp; SSL</li><li>30 min of edits every month</li><li>Uptime monitoring</li><li>Yearly design refresh</li><li>Priority support</li></ul>
    <a href="preview.html?plan=care" class="btn btn-primary btn-block">Start with a free preview</a>
  </div>
  <div class="plan reveal">
    <h3>Pro</h3><div class="for">For payments &amp; bookings.</div>
    <div class="price">{PS('pro')}<small>/month</small></div><div class="price-note">12-month minimum, then month-to-month</div>
    <ul><li>Everything in Care</li><li>Online payments &amp; deposits (Stripe)</li><li>Online booking calendar</li><li>AI chat assistant included</li><li>Pro-grade hosting</li><li>Payouts go straight to you</li></ul>
    <a href="preview.html?plan=pro" class="btn btn-line btn-block">Start with a free preview</a>
  </div>
</div>'''

def faq(items):
    return '<div class="faq">' + ''.join(f'<details class="reveal"><summary>{q}</summary><p>{a}</p></details>' for q,a in items) + '</div>'

FAQ_PRICING = [
 ('Is the preview really free?', 'Yes. We design your site and send a private preview link. If you don&rsquo;t love it, you owe nothing. We just ask you to fill out a short intake form first so we have what we need.'),
 ('What else do I pay for?', 'Only your domain name (like yourbusiness.com). Buy it yourself on our domain store at domain.datasparktech.com from $17.99 a year for .com (or at any registrar), or let us register and renew it for you for $30 per year (plus tax). Business email on your domain is optional: $5 per user a month for Zoho Mail, or $12 for Google Workspace or Microsoft 365, set up free. Either way it&rsquo;s registered in your business name. Pro sites also pay standard card processing fees to Stripe.'),
 ('Can I track my site and make changes myself?', 'Yes. Every client gets a login to our client portal, where you can see your site&rsquo;s status, update your text, hours, services and photos, send requests, and see your invoices and payments.'),
 ('Do I own my website?', 'Yes. Once it&rsquo;s paid in full (the Starter fee, or the 12-month minimum on a monthly plan) we transfer the code, domain and hosting to you on request, and you can keep it with us or take it anywhere.'),
 ('What&rsquo;s the difference between Starter and Care?', 'Starter is a one-time $350 and the site is yours; later edits are $40/hr. Care is $0 down and $39/month with managed hosting and 30 minutes of edits every month.'),
 ('Why a 12-month minimum on monthly plans?', 'Because we build your site with nothing down. If you cancel early, you can keep the site by paying the balance up to $350, or let it go offline.'),
 ('Can you replace my existing website?', 'Yes. We rebuild it, keep your domain, and switch over only once you approve the new site.'),
 ('Do you work outside Dallas?', 'Yes. We&rsquo;re based in Dallas, TX and work with local businesses across the US. Everything happens online.'),
]


# ------------------------------------------------------------------ custom illustrations (meaningful visuals per service)
STAR5 = '<span class="st">★★★★★</span>'
ILLO = {}
ILLO['design'] = f'''<div class="media illo illo-design clip" role="img" aria-label="Illustration: a custom website design shown on desktop and phone with design tools">
  <div class="grid-bg"></div>
  <div class="i-browser fl1">
    <div class="i-tb"><i></i><i></i><i></i><span>yourbusiness.com</span></div>
    <div class="i-site">
      <div class="i-nav"><b>Lone Star Plumbing</b><span></span><span></span><span></span><em>Call now</em></div>
      <div class="i-hero"><div><small>Dallas &middot; Licensed &amp; insured</small><h5>Fast, honest plumbing</h5><p></p><p class="s"></p><em>Get a free quote</em></div><div class="i-photo"></div></div>
      <div class="i-cards"><div><i></i><b>Leak repair</b></div><div><i></i><b>Water heaters</b></div><div><i></i><b>Drain cleaning</b></div></div>
    </div>
    <span class="guide gx"></span><span class="guide gy"></span>
  </div>
  <div class="i-phone fl2"><div class="notch"></div><div class="i-pscreen"><b>Lone Star Plumbing</b><div class="i-photo sm"></div><h6>Fast, honest plumbing</h6><em>Call now</em><div class="ln"></div><div class="ln s"></div></div></div>
  <div class="i-panel fl3"><small>Brand</small><div class="sw"><i style="background:#123C69"></i><i style="background:#1F6F8B"></i><i style="background:#FFB703"></i><i style="background:#F5F8FB;border:1px solid #ddd"></i></div><small>Type</small><div class="aa">Aa <span>Outfit &middot; Bold</span></div></div>
  <div class="i-cursor fl1"><svg viewBox="0 0 24 24"><path d="M4 2l16 9-7 2-3 7z" fill="#0B0920" stroke="#fff" stroke-width="1.5"/></svg><span>Designer</span></div>
</div>'''

ILLO['seo'] = f'''<div class="media illo illo-seo clip" role="img" aria-label="Illustration: a local search for plumber near me with a map and your business ranked first">
  <div class="i-map"><svg viewBox="0 0 400 320" preserveAspectRatio="xMidYMid slice"><rect width="400" height="320" fill="#E8F1EC"/><path d="M0 210 C80 190 120 240 200 215 S330 170 400 190 L400 320 L0 320Z" fill="#CFE3F5"/><g stroke="#fff" stroke-width="10" fill="none"><path d="M-10 90 L410 130"/><path d="M120 -10 L160 330"/><path d="M290 -10 L250 330"/></g><g stroke="#fff" stroke-width="4" fill="none" opacity=".9"><path d="M-10 40 L410 60"/><path d="M-10 160 L410 175"/><path d="M60 -10 L80 330"/><path d="M220 -10 L205 330"/><path d="M350 -10 L340 330"/></g><g fill="#D7E8DC"><rect x="20" y="100" width="80" height="45" rx="6"/><rect x="175" y="20" width="35" height="55" rx="6"/><rect x="300" y="70" width="70" height="40" rx="6"/></g></svg>
    <span class="pin p1"><i>1</i></span><span class="pin p2 dim"><i>2</i></span><span class="pin p3 dim"><i>3</i></span><span class="pulse"></span>
  </div>
  <div class="i-search fl1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><span>plumber near me</span></div>
  <div class="i-results fl2">
    <div class="r top"><span class="rank">1</span><div><b>Your Business</b><div>{STAR5} <small>4.9 (128)</small></div><small>Open now &middot; 2.1 mi &middot; Website &middot; Call</small></div><em>Top result</em></div>
    <div class="r"><span class="rank">2</span><div><b class="blur">Competitor</b><div><span class="st dimst">★★★★</span><small>4.1</small></div></div></div>
    <div class="r"><span class="rank">3</span><div><b class="blur">Competitor</b><div><span class="st dimst">★★★</span><small>3.8</small></div></div></div>
  </div>
  <div class="i-chip fl3"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M3 17l6-6 4 4 8-8"/><path d="M14 7h7v7"/></svg><span>Calls from Google</span><b>&uarr; up</b></div>
</div>'''

ILLO['booking'] = f'''<div class="media illo illo-book clip" role="img" aria-label="Illustration: an online booking calendar, a paid deposit and a booking confirmation">
  <div class="i-cal fl1">
    <div class="ch"><b>Book an appointment</b><small>December</small></div>
    <div class="days"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span>{"".join(f'<i class="{c}">{d}</i>' for d,c in [(1,""),(2,""),(3,"x"),(4,""),(5,""),(6,"x"),(7,"x"),(8,""),(9,"sel"),(10,""),(11,""),(12,""),(13,"x"),(14,"x")])}</div>
    <div class="slots"><span>9:00</span><span class="sel">10:00</span><span>11:30</span><span>2:00</span></div>
  </div>
  <div class="i-pay fl2">
    <small>Deposit</small><b>$50.00</b>
    <div class="card-ui"><span class="chipc"></span><span class="num">&bull;&bull;&bull;&bull; 4242</span></div>
    <div class="paid"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6 9 17l-5-5"/></svg> Paid securely</div>
  </div>
  <div class="i-note fl3"><span class="dot"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg></span><div><b>New booking confirmed</b><small>Tue, Dec 9 &middot; 10:00 AM &middot; deposit paid</small></div></div>
  <div class="i-payout fl1"><small>Payout to your bank</small><b>+$50.00</b></div>
</div>'''

ILLO['care'] = f'''<div class="media illo illo-care clip" role="img" aria-label="Illustration: a website care dashboard showing uptime, security, backups and completed edits">
  <div class="i-dash fl1">
    <div class="dh"><b>Your website</b><span class="live"><i></i> Online</span></div>
    <div class="kpis"><div><small>Uptime</small><b>99.9%</b></div><div><small>SSL</small><b class="ok">Secure</b></div><div><small>Speed</small><b>Fast</b></div></div>
    <div class="spark"><svg viewBox="0 0 300 60" preserveAspectRatio="none"><path d="M0 45 L30 40 L60 42 L90 30 L120 34 L150 22 L180 26 L210 15 L240 18 L270 8 L300 10" fill="none" stroke="url(#cg)" stroke-width="3"/><defs><linearGradient id="cg" x1="0" x2="1"><stop offset="0" stop-color="#5B2EC9"/><stop offset="1" stop-color="#00C2D1"/></linearGradient></defs></svg><small>Visitors this month</small></div>
    <ul class="tasks"><li><i></i>Daily backup completed</li><li><i></i>Security updates applied</li><li><i></i>Holiday hours updated</li></ul>
  </div>
  <div class="i-note fl2"><span class="dot"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg></span><div><b>Edit request done</b><small>&ldquo;Add our new service&rdquo; &middot; same day</small></div></div>
</div>'''

def showcase(key, site, tagline, cta, c1):
    """Real photo of a local business + phone showing that business's website."""
    return f'''<div class="media clip showcase" role="img" aria-label="{IMG[key][1]}, with their website shown on a phone">{img(key, 1400)}
  <div class="i-phone on-photo fl2"><div class="notch"></div><div class="i-pscreen"><b>{site}</b><div class="i-photo sm" style="background:linear-gradient(135deg,{c1},#9be7a3)"></div><h6>{tagline}</h6><em style="background:{c1};color:#fff">{cta}</em><div class="ln"></div><div class="ln s"></div></div></div>
  <span class="badge"><i></i> Site live &middot; getting calls</span></div>'''

# ------------------------------------------------------------------ pages
PAGES = {}

MINI = """<div class="mini"><div class="m-nav"><span data-f="name"></span><nav><span>Services</span><span>About</span><span>Reviews</span></nav><em data-f="cta"></em></div>
<div class="m-hero"><small data-f="city"></small><h4 data-f="tag"></h4><p data-f="line"></p><div class="btns"><span data-f="cta"></span><span>Call now</span></div></div>
<div class="m-cards" data-f="svc"></div><div class="m-trust" data-f="trust"></div></div>"""
def win(url, cls=''):
    return f'<div class="hx-win glass {cls}"><div class="bar"><i></i><i></i><i></i><span>{url}</span></div>{MINI}</div>'
PHONE = f'<div class="hx-phone">{MINI}</div>'
def gauge(label, v):
    return f'<div class="gauge" data-v="{v}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="trk" cx="50" cy="50" r="45"/><circle class="val" cx="50" cy="50" r="45"/></svg><b>{v}</b><span>{label}</span></div>'
def opt(v, label, on=False): return f'<button type="button" data-v="{v}" aria-pressed="{"true" if on else "false"}">{label}</button>'
CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M20 6 9 17l-5-5"/></svg>'

PAGES['index.html'] = ('DataSpark Tech LLC | Fast, Modern Websites for Local Businesses',
 'Fast, modern, mobile-first websites for local businesses. See your site free before you pay. $350 one-time or $39/month. Built in Dallas, TX.',
f"""<div class="hx">
<section class="hx-hero noise" aria-label="Introduction">
  <canvas id="hx-canvas" aria-hidden="true"></canvas><div class="grid-floor" aria-hidden="true"></div>
  <div class="wrap hx-hero-grid">
    <div>
      <a class="hx-badge reveal" href="free-website.html" style="text-decoration:none"><b>10 FREE SITES</b> DFW businesses: get a custom website free. Apply &rarr;</a>
      <h1 class="reveal" style="--d:.1s">Websites that make<br><span class="rot"><span data-words="plumbers|salons|restaurants|landscapers|contractors|local shops">local businesses</span></span><br>look future&#8209;ready.</h1>
      <p class="lead reveal" style="--d:.25s">Lightning-fast, beautiful websites built to turn visitors into calls, from <strong>$350 one-time</strong> or <strong>$39/month</strong>. See your finished site before you spend a cent.</p>
      <div class="hx-ctas reveal" style="--d:.4s"><a href="preview.html" class="btn btn-primary">Get my free preview {ARROW}</a><a href="instant-preview.html" class="btn btn-glass">See your website in 10 seconds</a></div>
      <div class="hx-live reveal" style="--d:.55s" aria-label="This website's live Google scores">
        <span class="hx-chip"><i></i>Live Google score</span>
        <span class="hx-chip">Speed <b data-k="performance">99</b></span>
        <span class="hx-chip">SEO <b data-k="seo">100</b></span>
        <span class="hx-chip">Accessibility <b data-k="accessibility">95</b></span>
      </div>
    </div>
    <div class="h3d-col">
      <div class="h3d-stage" id="h3d" role="img" aria-label="3D preview of a sample small business website assembling itself">
        <div class="h3d-rig" id="h3d-rig">
          <div class="h3d-ly h3d-frame" data-z="0" data-x="0" data-y="0" data-ez="-120"></div>
          <div class="h3d-ly h3d-bar" data-z="14" data-x="0" data-y="-110" data-ez="40"><i></i><i></i><i></i><u data-h="url">lonestarplumbing.com</u></div>
          <div class="h3d-ly h3d-nav" data-z="30" data-x="-20" data-y="-55" data-ez="90"><span data-h="name">Lone Star Plumbing</span><em>Services &middot; Areas &middot; Reviews</em><b>Call now</b><span class="h3d-tag" style="right:-6px;top:-30px">Tap-to-call header</span></div>
          <div class="h3d-ly h3d-photo" data-z="26" data-x="120" data-y="-40" data-ez="70"><div data-h="art"></div><span class="h3d-tag" style="left:12px;top:10px">Real photos of your work</span></div>
          <div class="h3d-ly h3d-head" data-z="44" data-x="-60" data-y="-20" data-ez="120"><span data-h="tag">Fast, honest plumbing</span><span class="h3d-tag" style="left:0;top:-30px">Clear headline</span></div>
          <div class="h3d-ly h3d-sub" data-z="36" data-x="-70" data-y="10" data-ez="80" data-h="line">Licensed plumbers on call 24/7. Upfront pricing, no surprises.</div>
          <div class="h3d-ly h3d-cta" data-z="70" data-x="-10" data-y="40" data-ez="170"><span data-h="cta">Get a free quote</span><span class="h3d-tag" style="left:110%;top:4px">One clear next step</span></div>
          <div class="h3d-ly h3d-card h3d-c1" data-z="40" data-x="-90" data-y="90" data-ez="100"><i></i><b data-h="s0">Leak repair</b><p data-h="d0">Same-day fixes</p><span class="h3d-tag" style="left:8px;bottom:-30px">A page for every service</span></div>
          <div class="h3d-ly h3d-card h3d-c2" data-z="48" data-x="0" data-y="110" data-ez="130"><i></i><b data-h="s1">Water heaters</b><p data-h="d1">Repair &amp; install</p></div>
          <div class="h3d-ly h3d-card h3d-c3" data-z="40" data-x="90" data-y="90" data-ez="100"><i></i><b data-h="s2">Drain cleaning</b><p data-h="d2">Clogs cleared fast</p></div>
          <div class="h3d-ly h3d-rev" data-z="90" data-x="70" data-y="-10" data-ez="210"><s>&#9733;&#9733;&#9733;&#9733;&#9733;</s> Your Google reviews<span class="h3d-tag" style="left:0;top:-32px">Reviews front and center</span></div>
          <div class="h3d-ly h3d-phone" data-z="64" data-x="90" data-y="30" data-ez="150"><div><b></b><b></b><span></span><em>Call now</em></div><span class="h3d-tag" style="left:-40px;bottom:-32px">Built for phones first</span></div>
        </div>
      </div>
      <div class="h3d-tools" role="group" aria-label="Try a design style">
        <span>Try a style</span>
        <button type="button" data-style="aurora" aria-pressed="true">Aurora</button><button type="button" data-style="motion" aria-pressed="false">Motion</button><button type="button" data-style="luxe" aria-pressed="false">Luxe</button><button type="button" data-style="fresh" aria-pressed="false">Fresh</button><button type="button" id="h3d-parts" aria-pressed="false">See the parts</button>
      </div>
    </div>
  </div>
  <div class="scroll-cue" aria-hidden="true"><i></i>Scroll</div>
</section>

<div class="marquee" aria-label="Industries we serve"><div class="track">{"".join(f"<span>{x}</span>" for x in ["Plumbers","HVAC","Electricians","Roofers","Landscapers","Salons &amp; barbers","Auto repair","Cleaners","Pest control","Restaurants","Contractors","Fitness","Consultants","Photographers"]*2)}</div></div>

<section class="hx-sec hx-proof" id="proof">
  <div class="glow-line" style="top:0"></div>
  <div class="wrap">
    <div class="center" style="max-width:760px"><span class="kicker reveal">Measured, not promised</span><h2 class="reveal">Built fast. <span class="grad-text">Proven by Google.</span></h2>
      <p class="sub center reveal">Speed and SEO decide who gets the call. These are the live Google PageSpeed scores for this website, checked automatically every day. Every site we build uses the same engine.</p></div>
    <div class="proof-grid">
      <div class="glass gauges reveal">
        <svg width="0" height="0" style="position:absolute"><defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stop-color="#7A4DF0"/><stop offset="1" stop-color="#00C2D1"/></linearGradient></defs></svg>
        {gauge('Performance',99)}{gauge('SEO',100)}{gauge('Accessibility',95)}{gauge('Best practices',100)}
        <p class="cap">Measured by Google PageSpeed Insights (mobile). Re-checked daily.</p>
      </div>
      <div class="proof-tiles">
        <div class="glass ptile reveal"><b><span id="p-lcp">1.5</span><em>sec</em></b><span>Time to show the main content on a phone</span></div>
        <div class="glass ptile reveal"><b><span id="p-demo">88</span><em>/100</em></b><span>Average speed score of our demo client sites</span></div>
        <div class="glass ptile reveal"><b><span id="p-up">99.9</span><em>%</em></b><span id="p-up-l">Uptime target, monitored every 30 minutes</span></div>
        <div class="glass ptile reveal"><b><span id="p-sites">7</span><em>days</em></b><span id="p-sites-l">Typical time from hello to live</span></div>
        <div class="glass ptile reveal" hidden><b><span id="p-leads">0</span></b><span>Leads delivered to our clients</span></div>
      </div>
    </div>
    <p class="center reveal" style="margin-top:30px"><a href="audit.html" class="btn btn-glass">Test your current website free {ARROW}</a></p>
  </div>
</section>

<section class="hx-sec hx-build" id="builder">
  <div class="wrap">
    <div class="center" style="max-width:760px"><span class="kicker reveal">Try it live</span><h2 class="reveal">Design your website <span class="grad-text">in 10 seconds.</span></h2>
      <p class="sub center reveal">Pick your industry, type your business name and choose a color. Watch your site come together, then get the real thing built free.</p></div>
    <div class="build-grid">
      <div class="glass build-ctl reveal">
        <label class="t" id="l-ind">Your industry</label>
        <div class="opts" id="b-ind" role="group" aria-labelledby="l-ind">{opt('plumbing','Plumbing',True)}{opt('salon','Salon')}{opt('restaurant','Restaurant')}{opt('landscaping','Landscaping')}{opt('hvac','HVAC')}{opt('auto','Auto repair')}{opt('cleaning','Cleaning')}{opt('fitness','Fitness')}</div>
        <label class="t" for="b-name">Business name</label>
        <input type="text" id="b-name" placeholder="e.g. Lone Star Plumbing" maxlength="40" autocomplete="organization">
        <label class="t" for="b-city">City</label>
        <input type="text" id="b-city" placeholder="e.g. Dallas, TX" maxlength="40" autocomplete="address-level2">
        <label class="t" id="l-pal">Brand colors</label>
        <div class="swatches" id="b-pal" role="group" aria-labelledby="l-pal">{"".join(f'<button type="button" data-v="{i}" aria-pressed="false" aria-label="Color theme {i+1}" style="background:linear-gradient(135deg,{a},{b})"></button>' for i,(a,b) in enumerate([("#123C69","#1F9BD1"),("#0F766E","#22c55e"),("#1F2937","#F59E0B"),("#7C3AED","#EC4899"),("#9A3412","#F59E0B")]))}</div>
        <label class="t" id="l-sty">Style</label>
        <div class="opts" id="b-style" role="group" aria-labelledby="l-sty">{opt('bold','Bold',True)}{opt('clean','Clean')}</div>
        <a href="preview.html" id="b-go" class="btn btn-primary">Build this for me, free {ARROW}</a>
        <p class="note">No payment, no card. We send a private preview in about 3 days.</p>
      </div>
      <div class="build-view reveal" style="--d:.15s" aria-live="polite">
        <div class="bwin2"><div class="bar"><i></i><i></i><i></i><span id="b-url">yourbusiness.com</span></div><div class="tp-fit" id="tp-desk"><div class="tp-canvas"></div></div></div>
        <div class="bphone2"><div class="notch"></div><div class="tp-fit" id="tp-phone"><div class="tp-canvas"></div></div></div>
        <p class="tp-note">Sample business and photos for illustration. Your site uses your own name, photos and details.</p>
      </div>
    </div>
  </div>
</section>

<section class="hx-sec hx-story">
  <div class="wrap">
    <div class="center" style="max-width:760px"><span class="kicker reveal">How it works</span><h2 class="reveal">From hello to live, <span class="grad-text">in four steps.</span></h2>
      <p class="sub center reveal">Most sites go live about a week after you fill out the form. You only pay once you&rsquo;ve seen it and love it.</p></div>
    <div class="hw-line" aria-hidden="true"></div>
    <div class="hw-grid"><article class="hw-step reveal" style="--d:0.00s"><div class="hw-media"><img src="https://images.pexels.com/photos/6684764/pexels-photo-6684764.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=900" srcset="https://images.pexels.com/photos/6684764/pexels-photo-6684764.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=600 600w, https://images.pexels.com/photos/6684764/pexels-photo-6684764.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=900 900w, https://images.pexels.com/photos/6684764/pexels-photo-6684764.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1200 1200w" sizes="(max-width:700px) 100vw, (max-width:1100px) 50vw, 25vw" alt="Shop owner at her counter filling out a form on a laptop" loading="lazy" decoding="async"><div class="hw-ui hw-form"><small>Intake form</small><p><i></i>Business name<b>Done</b></p><p><i></i>Services &amp; areas<b>Done</b></p><p class="on"><i></i>Photos<b>Uploading</b></p></div></div><div class="hw-txt"><span class="hw-n">01<i>10 minutes</i></span><h3>Tell us about your business.</h3><p>A short online form: your services, service area, photos and what makes you different. No meetings, no jargon.</p></div></article><article class="hw-step reveal" style="--d:0.08s"><div class="hw-media"><img src="assets/img/templates/landscaping.jpg" alt="A finished DataSpark website design for a lawn care company" width="1200" height="656" loading="lazy" decoding="async" style="object-position:top center"><div class="hw-ui hw-design"><small>Designing</small><div class="sw"><i style="background:#7A4DF0"></i><i style="background:#EC4899"></i><i style="background:#F59E0B"></i><i style="background:#22D3A6"></i></div><div class="bar"><b style="width:72%"></b></div><span>72% built</span></div></div><div class="hw-txt"><span class="hw-n">02<i>About 3 days</i></span><h3>We design your full website.</h3><p>A custom design around your brand and customers, built mobile-first and tuned for speed and local search.</p></div></article><article class="hw-step reveal" style="--d:0.16s"><div class="hw-media"><img src="https://images.pexels.com/photos/5082579/pexels-photo-5082579.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=900" srcset="https://images.pexels.com/photos/5082579/pexels-photo-5082579.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=600 600w, https://images.pexels.com/photos/5082579/pexels-photo-5082579.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=900 900w, https://images.pexels.com/photos/5082579/pexels-photo-5082579.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1200 1200w" sizes="(max-width:700px) 100vw, (max-width:1100px) 50vw, 25vw" alt="Hands holding a phone showing a new website preview" loading="lazy" decoding="async"><div class="hw-ui hw-approve"><small>Your preview is ready</small><b>Looks great!</b><em>Approve &amp; launch</em></div></div><div class="hw-txt"><span class="hw-n">03<i>Free</i></span><h3>Review your private preview.</h3><p>See the finished site on your phone and computer and ask for changes. If you don&rsquo;t love it, you walk away and owe nothing.</p></div></article><article class="hw-step reveal" style="--d:0.24s"><div class="hw-media"><img src="https://images.pexels.com/photos/8475194/pexels-photo-8475194.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=900" srcset="https://images.pexels.com/photos/8475194/pexels-photo-8475194.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=600 600w, https://images.pexels.com/photos/8475194/pexels-photo-8475194.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=900 900w, https://images.pexels.com/photos/8475194/pexels-photo-8475194.jpeg?auto=compress&amp;cs=tinysrgb&amp;w=1200 1200w" sizes="(max-width:700px) 100vw, (max-width:1100px) 50vw, 25vw" alt="Shop owner in an apron taking a customer call" loading="lazy" decoding="async"><div class="hw-ui hw-lead"><span class="dot"></span><div><b>New quote request</b><small>from your website, just now</small></div></div></div><div class="hw-txt"><span class="hw-n">04<i>Launch day</i></span><h3>Go live and start getting calls.</h3><p>We connect your domain and keep the site fast, secure and monitored. New leads land in your inbox and client portal.</p></div></article></div>
  </div>
</section>

<section class="hx-sec hx-work">
  <div class="wrap">
    <div class="split-head">
      <div><span class="kicker reveal">Selected work</span><h2 class="reveal">Sites we&rsquo;ve designed and built.</h2></div>
      <a href="work.html" class="btn btn-line reveal">View all work {ARROW}</a>
    </div>
    <div class="work-grid" data-stagger>{"".join(proj_card(p,i) for i,p in enumerate(PROJECTS))}</div>
    <p class="reveal" style="margin-top:28px"><a href="templates.html" class="btn btn-glass">Browse templates {ARROW}</a> <a href="demos.html" class="btn btn-glass">Explore live demo sites {ARROW}</a></p>
  </div>
</section>

<section class="hx-sec hx-ba">
  <div class="wrap">
    <div class="center" style="max-width:780px"><span class="kicker reveal">The difference</span><h2 class="reveal">From &ldquo;fine, I guess&rdquo; <span class="grad-text">to booked solid.</span></h2>
      <p class="sub center reveal">Plenty of local businesses still have a site like the one on the left: a builder template, a stock slider and a pop-up before you can read a word. Drag the slider to see the same business, rebuilt by us.</p></div>
    <div class="ba ba2 reveal" role="group" aria-label="Before and after website comparison">
      <div class="side b4" aria-hidden="true">
        <div class="b4-top"><span>Call us today! (214) 555-0100</span><span>f &nbsp;t &nbsp;in &nbsp;&#9654;</span></div>
        <div class="b4-logo">GreenEdge<small>Lawn Care &amp; Landscaping LLC</small></div>
        <div class="b4-nav">HOME | ABOUT US | SERVICES | GALLERY | TESTIMONIALS | BLOG | FAQ | CONTACT US</div>
        <div class="b4-slide"><img src="https://images.unsplash.com/photo-1597201278257-3687be27d954?auto=format&fit=crop&w=900&q=75" alt="" loading="lazy" decoding="async"><div class="b4-cap">WELCOME TO OUR WEBSITE!<small>Quality Service Since 2009</small></div><i class="l">&lsaquo;</i><i class="r">&rsaquo;</i><div class="b4-dots"><b></b><b></b><b></b><b></b></div></div>
        <div class="b4-text"><h3>About Us</h3><p>GreenEdge Lawn Care &amp; Landscaping LLC is a full service lawn care company serving the area for many years. We offer a wide variety of services for residential and commercial customers including but not limited to mowing, edging, trimming, mulch, sod, irrigation and much more. Please contact us for more information or to schedule an estimate at your convenience.</p></div>
        <div class="b4-pop"><i>&times;</i><b>WAIT! Don&rsquo;t leave yet!</b><p>Subscribe to our newsletter and get 10% off your first service!</p><span class="in">Enter your email address</span><span class="go">SUBSCRIBE</span></div>
        <div class="b4-cookie">This website uses cookies to ensure you get the best experience on our website. <u>Learn more</u><span>Got it!</span></div>
        <div class="ba-notes bad"><span style="left:24%;top:52%">Pop-up blocks the page</span><span style="left:2%;top:63%">8 seconds to load on a phone</span><span style="left:19%;top:4.6%">Phone number buried</span><span style="left:3%;top:30%">Stock slider, vague headline</span></div>
      </div>
      <div class="side a4 after" aria-hidden="true">
        <div class="a4-hero"><img src="https://images.pexels.com/photos/37554739/pexels-photo-37554739.jpeg?auto=compress&cs=tinysrgb&w=1400" alt="" loading="lazy" decoding="async">
          <nav class="a4-nav"><b>GreenEdge Lawn Co.</b><span>Services</span><span>Reviews</span><span>Areas</span><em>Call now</em></nav>
          <div class="a4-copy"><small>Dallas &middot; Richardson &middot; Plano</small><h3>Beautiful lawns,<br>every single week.</h3><p>Mowing, landscaping and seasonal cleanups. Free estimate within 24 hours.</p><div class="a4-btns"><em>Get my free estimate</em><span>Call (214) 555-0100</span></div></div>
          <div class="a4-rev"><b>&#9733;&#9733;&#9733;&#9733;&#9733;</b>Google reviews</div>
        </div>
        <div class="a4-plans"><div><small>Weekly mowing</small><b>$35<i>/visit</i></b></div><div class="on"><small>Full lawn care</small><b>$129<i>/mo</i></b></div><div><small>Spring cleanup</small><b>Free quote</b></div></div>
        <div class="ba-notes good"><span style="right:3%;top:15%">Tap-to-call on every page</span><span style="left:55%;top:91%">Loads in about 1.5 seconds</span><span style="left:80%;top:91%">Prices up front</span><span style="left:55%;top:6.5%">Real photo, clear promise</span></div>
      </div>
      <span class="tag l">Before</span><span class="tag r">After DataSpark</span>
      <div class="handle" aria-hidden="true"></div>
      <input type="range" min="0" max="100" value="50" aria-label="Drag to compare the old and new website">
    </div>
    <p class="center reveal tp-note" style="text-align:center;margin-top:16px">Illustration of a typical outdated small business site. GreenEdge is a sample business.</p>
  </div>
</section>

<section class="hx-sec hx-show" id="client-showcase" hidden>
  <div class="wrap">
    <div class="center" style="max-width:760px"><span class="kicker reveal">Client websites</span><h2>Built for owners like you.</h2>
      <p class="sub center">Live websites we built for local businesses, shown with their permission.</p></div>
    <div class="sc-grid" data-sc></div>
  </div>
</section>

<section class="hx-sec hx-price">
  <div class="wrap">
    <div class="center" style="max-width:760px"><span class="kicker reveal">Simple pricing</span><h2 class="reveal">Agency quality, <span class="grad-text">without the agency invoice.</span></h2>
      <p class="sub center reveal">Every plan starts with a free preview. You only pay once you&rsquo;ve seen your site and love it.</p>
      <div class="ptoggle reveal" role="group" aria-label="Show plans"><button type="button" data-v="all" aria-pressed="true">All plans</button><button type="button" data-v="once" aria-pressed="false">Pay once, own it</button><button type="button" data-v="monthly" aria-pressed="false">$0 down, all-inclusive</button></div></div>
    {PLANS}
    <div class="glass roi reveal">
      <div>
        <h3>What could a better website earn you?</h3>
        <p class="sub" style="font-size:15px">Move the sliders. Most of our clients cover a full year of their plan with their first new customer.</p>
        <div class="row"><label for="r-job">Average value of one job <b id="r-job-v">$250</b></label><input type="range" id="r-job" min="50" max="2500" step="25" value="250"></div>
        <div class="row"><label for="r-n">Extra customers per month from your website <b id="r-n-v">3</b></label><input type="range" id="r-n" min="1" max="20" step="1" value="3"></div>
      </div>
      <div class="out" aria-live="polite"><small>Extra revenue per month</small><div class="big" id="r-out">$750</div><p>That&rsquo;s <b id="r-year" style="color:#fff">$9,000</b> a year, vs. $39/month for Care.</p><span class="x" id="r-x">18x your Care plan</span></div>
    </div>
    <p class="center small reveal" style="color:rgba(255,255,255,.5);font-size:13px;margin-top:14px">Illustration only. Results depend on your business, market and marketing.</p>
  </div>
</section>

<section class="hx-sec hx-faq">
  <div class="wrap">
    <div class="center"><span class="kicker reveal">FAQ</span><h2 class="reveal">Questions owners ask us.</h2></div>
    <div style="margin-top:40px">{faq(FAQ_PRICING[:5])}</div>
  </div>
</section>
</div>
{CTA}""")

PAGES['services.html'] = ('Website Design & Local SEO Services | DataSpark Tech',
 'Website design, local SEO, Google Business Profile setup, online payments and booking, and managed hosting for local businesses.',
page_hero('Services', 'Everything your business needs to <span class="grad-text">win online.</span>',
 'Design, search visibility, bookings and ongoing care, handled by one team so you can get back to running your business.') + f'''
<section class="sec">
  <div class="wrap">
    <div class="feature-row" id="design">
      {ILLO['design']}
      <div>
        <span class="kicker reveal">01 &middot; Website design</span>
        <h2 class="split-words">Custom websites that look as good as your work.</h2>
        <p class="reveal">No cookie-cutter templates. We design around your brand, your services and your customers, then build it to load fast on every phone.</p>
        <ul class="ticks" data-stagger><li class="reveal">Up to 5 custom pages: Home, Services, About, Reviews, Contact</li><li class="reveal">Mobile-first layouts with one-tap calling</li><li class="reveal">Quote and contact forms delivered to your inbox</li><li class="reveal">Your logo, colors and real photos</li></ul>
      </div>
    </div>
    <div class="feature-row flip" id="seo">
      {ILLO['seo']}
      <div>
        <span class="kicker reveal">02 &middot; Local SEO</span>
        <h2 class="split-words">Show up when neighbors search for what you do.</h2>
        <p class="reveal">Every site ships with the technical groundwork Google looks for when ranking local businesses.</p>
        <ul class="ticks" data-stagger><li class="reveal">Service and city-specific page titles and descriptions</li><li class="reveal">LocalBusiness schema markup and XML sitemap</li><li class="reveal">Consistent name, address and phone with your Google profile</li><li class="reveal">Google Search Console setup at launch</li></ul>
      </div>
    </div>
    <div class="feature-row" id="payments">
      {ILLO['booking']}
      <div>
        <span class="kicker reveal">03 &middot; Payments &amp; booking</span>
        <h2 class="split-words">Let customers book and pay online.</h2>
        <p class="reveal">On the Pro plan we connect secure online payments and appointment booking to your site. Payouts go straight to your own account.</p>
        <ul class="ticks" data-stagger><li class="reveal">Stripe payments, deposits and invoices</li><li class="reveal">Calendly or Cal.com booking embedded on your site</li><li class="reveal">Confirmation emails handled automatically</li></ul>
      </div>
    </div>
  </div>
</section>
<section class="sec tint">
  <div class="wrap">
    <div class="sec-head center"><span class="kicker reveal">Also included &amp; add-ons</span><h2 class="split-words">The details that make the difference.</h2></div>
    <div class="grid-3" data-stagger>
      <div class="card reveal"><div class="ic">{icon('pin')}</div><h3>Google Business Profile</h3><p>Set up or clean up your Google profile so it matches your site and shows up on Maps. $75 add-on.</p></div>
      <div class="card reveal"><div class="ic">{icon('shield')}</div><h3>Hosting &amp; security</h3><p>Fast global hosting with SSL. Managed for you on Care and Pro plans, free on Starter.</p></div>
      <div class="card reveal"><div class="ic">{icon('tool')}</div><h3>Monthly edits</h3><p>Care and Pro include 30 minutes of edits every month: new photos, hours, services, specials.</p></div>
      <div class="card reveal"><div class="ic">{icon('design')}</div><h3>Simple logo</h3><p>No logo yet? We&rsquo;ll create a clean text logo that fits your brand. $75 add-on.</p></div>
      <div class="card reveal"><div class="ic">{icon('star')}</div><h3>Reviews showcase</h3><p>Your best real customer reviews, featured where new visitors decide to call.</p></div>
      <div class="card reveal"><div class="ic">{icon('bolt')}</div><h3>Rush delivery</h3><p>Need it fast? We can deliver your preview in 48 hours. $100 add-on.</p></div>
    </div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="sec-head center"><span class="kicker reveal">Who we build for</span><h2 class="split-words">If you serve local customers, we&rsquo;ve got you.</h2></div>
    <div class="chips reveal">{"".join(f"<span>{x}</span>" for x in ["Plumbers","HVAC","Electricians","Roofers","Landscapers","House cleaners","Pest control","Painters","Auto repair","Salons &amp; barbers","Pool services","Handymen","Movers","Restaurants","Home cooks","Photographers","Personal trainers","Tutors","Consultants","Healthcare practices"])}</div>
  </div>
</section>
{CTA}''')

cases = ''.join(f'''<article class="case reveal">
  {browser(p[1], p[2], p[4], p[5], p[8])}
  <div><span class="kicker">{p[3]}</span><h3>{p[2]}</h3><p style="color:var(--ink-soft);font-size:18px">{p[6]}</p>
  <div class="tags">{"".join(f"<span>{t}</span>" for t in p[7])}</div>
  <a class="btn btn-primary" href="{p[0]}" rel="noopener" target="_blank" rel="noopener">Visit {p[1]} {ARROW}</a></div>
</article>''' for p in PROJECTS)

PAGES['work.html'] = ('Our Work | Website Design Portfolio | DataSpark Tech',
 'Live websites designed and built by DataSpark Tech LLC, including HRGrove, MyHealthyGlucose and Little India Kitchen.',
page_hero('Work', 'Real sites. <span class="grad-text">Real businesses.</span>',
 'A selection of live projects designed and built by DataSpark Tech LLC, from SaaS and health apps to local food marketplaces.') + f'''
<section class="sec tint"><div class="wrap">{cases}</div></section>
<section class="sec" id="client-showcase" hidden>
  <div class="wrap">
    <span class="kicker">Client websites</span>
    <h2>Local businesses we&rsquo;ve launched.</h2>
    <p class="sub">Live sites built for our website clients, shown with their permission.</p>
    <div class="sc-grid" data-sc></div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="feature-row">
      <div class="media clip">{img('owner', 1400)}</div>
      <div>
        <span class="kicker reveal">Your business here</span>
        <h2 class="split-words">Your site could be our next showcase.</h2>
        <p class="reveal">We&rsquo;re growing our portfolio of local service businesses. Get a free preview of your new site with zero commitment.</p>
        <a href="preview.html" class="btn btn-primary reveal">Get my free preview {ARROW}</a>
      </div>
    </div>
  </div>
</section>
{CTA}''')

PAGES['pricing.html'] = ('Website Pricing: $350 or $39/Month | DataSpark Tech',
 'Simple website pricing for local businesses: $350 one-time, $39/month Care, or $59/month Pro with payments and booking. Free preview first.',
page_hero('Pricing', 'Simple pricing. <span class="grad-text">Zero risk.</span>',
 'Pick a plan after you&rsquo;ve seen your finished site. Every plan includes design, mobile optimization and local SEO foundations.') + f'''
<section class="sec tint">
  <div class="wrap">
    <a class="sale-card free-card reveal" href="free-website.html"><span class="sc-tag">DFW only &middot; 10 spots</span><b>Free custom website for local businesses</b><span>No plan, no contract. Free hosting on our address. Pay only if you want your own domain. Apply now {ARROW}</span></a>
    <a class="sale-card reveal" href="flash-sale.html" data-sale-end="2026-12-31T23:59:59-06:00"><span class="sc-tag">Flash sale &middot; ends Dec 31</span><b>Website, domain &amp; hosting for $99</b><span>Custom build, domain, hosting, SSL and security for your first year. Then $17.99/year domain renewal plus a hosting plan. See the deal {ARROW}</span></a>
    {PLANS}
    <p class="reveal yearly-note"><b>Pay yearly, get 2 months free:</b> Care $390/year or Pro $590/year (plus tax). Choose yearly at checkout on the <a href="pay.html?plan=care">payment page</a>.</p>
    <p class="reveal yearly-note"><b>On a tighter budget?</b> Start from a ready-made design: <a href="templates.html#premium">premium templates</a> are {PS('premium_template')} one-time, or free with yearly hosting ({PS('template_year')}/year). <a href="templates.html#free">Free templates</a> start at {PS('template')}/month hosting.</p>
    <p class="reveal" style="text-align:center;margin-top:30px;color:var(--ink-soft)">Domain: get your own on <a href="https://domain.datasparktech.com" style="color:var(--violet);font-weight:600">DataSpark Domains</a> from $17.99/year for .com (or anywhere you like), or we register and manage it for you for $30/year. Always in your business name. All plans are subject to our <a href="terms.html" style="color:var(--violet);font-weight:600">Terms &amp; Conditions</a>.</p>
    <div class="sec-head center" style="margin:90px auto 0"><span class="kicker reveal">Add-ons</span><h2 class="split-words" style="font-size:clamp(28px,3.4vw,42px)">Optional extras</h2></div>
    <div class="addons" data-stagger>
      <div class="addon reveal"><b>$50</b><span>Extra page beyond 5</span></div>
      <div class="addon reveal"><b>$75</b><span>Simple text logo</span></div>
      <div class="addon reveal"><b>$99</b><span><a href="branding.html">Logo &amp; brand starter kit</a></span></div>
      <div class="addon reveal"><b>$75</b><span>Google Business Profile setup</span></div>
      <div class="addon reveal"><b>$29/mo</b><span><a href="google-business-profile-management.html">Google Profile care</a></span></div>
      <div class="addon reveal"><b>$100</b><span>Rush 48-hour preview</span></div>
      <div class="addon reveal"><b>{PS("assistant")}/mo</b><span>AI support assistant (free with Pro)</span></div>
      <div class="addon reveal"><b>$19/mo</b><span><a href="templates.html">Free template + hosting</a></span></div>
      <div class="addon reveal"><b>$5/user/mo</b><span>Business email (Zoho Mail)</span></div>
      <div class="addon reveal"><b>$12/user/mo</b><span>Google Workspace or Microsoft 365 email</span></div>
    </div>
    <div class="ai-addon reveal"><div><span class="sc-tag">New</span><h3>An AI assistant for your website</h3><p>It answers your customers 24/7 on your website and by email, books appointments, checks orders, and hands off to you when it should. {PS("assistant")}/month with 300 conversations included, or free with the Pro plan.</p><p><a href="ai-support.html">See how it works {ARROW}</a> &nbsp; <a href="demos/salon/">Try it on a demo site {ARROW}</a></p></div></div>
    <div class="ai-addon reveal"><div><h3>Email that matches your website</h3><p>you@yourbusiness.com instead of a Gmail address. Pick Zoho Mail ($5 per user a month), Google Workspace or Microsoft 365 ($12 per user a month). We set up the mailboxes, the DNS records and your phone for free, and bill monthly with no contract.</p><p><a href="contact.html?topic=business-email">Ask us to set up email {ARROW}</a> &nbsp; <a href="https://domain.datasparktech.com">Find a domain {ARROW}</a></p></div></div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="sec-head center"><span class="kicker reveal">Compare</span><h2 class="split-words">How we stack up.</h2></div>
    <div class="compare-wrap reveal">
      <table class="compare">
        <thead><tr><th></th><th>DataSpark Tech LLC</th><th>Typical agency</th><th>DIY site builder</th></tr></thead>
        <tbody>
          <tr><td>Upfront cost</td><td class="us">$0 &ndash; $350</td><td>$2,000 &ndash; $10,000</td><td>$0</td></tr>
          <tr><td>Who builds it</td><td class="us">We do</td><td>They do</td><td>You do</td></tr>
          <tr><td>See it before you pay</td><td class="us">Yes</td><td>Rarely</td><td>&mdash;</td></tr>
          <tr><td>Time to launch</td><td class="us">~7 days</td><td>4&ndash;12 weeks</td><td>Your nights &amp; weekends</td></tr>
          <tr><td>Local SEO setup</td><td class="us">Included</td><td>Often extra</td><td>Up to you</td></tr>
          <tr><td>Ongoing edits</td><td class="us">Included on Care &amp; Pro</td><td>Hourly billing</td><td>Up to you</td></tr>
        </tbody>
      </table>
    </div>
  </div>
</section>
<section class="sec tint"><div class="wrap"><div class="sec-head center"><span class="kicker reveal">FAQ</span><h2 class="split-words">Pricing questions, answered.</h2></div>{faq(FAQ_PRICING)}</div></section>
{CTA}''')

STEPS = [
 ('Day 0','Tell us about your business','Fill out a short intake form with your services, service area, hours, photos and favorite reviews. Ten minutes, tops.'),
 ('Days 1&ndash;3','We design your site','Our team designs and builds your complete website: copy, layout, photos, forms and local SEO setup.'),
 ('Day 3','Get your private preview','You get a private link to your finished site. Click around on your phone and share it with your team.'),
 ('Days 3&ndash;5','Fine-tune it together','Two rounds of revisions are included. Tell us what to change and we handle it, fast.'),
 ('Day 5','Approve &amp; choose a plan','Love it? Sign the simple agreement and choose Starter, Care or Pro. Not for you? Walk away, no charge.'),
 ('Days 5&ndash;7','Launch &amp; get found','We connect your domain, test everything, submit your site to Google and hand you a one-page summary.'),
]
PAGES['process.html'] = ('How It Works | Free Preview, Then Launch | DataSpark Tech',
 'How DataSpark Tech LLC builds your website in about 7 days, with a free preview before you pay.',
page_hero('Process', 'From first hello to live site <span class="grad-text">in about a week.</span>',
 'A simple, proven process with a free preview built in, so you never pay for something you don&rsquo;t love.') + f'''
<section class="sec">
  <div class="wrap">
    <div class="timeline"><span class="fill"></span>
      {"".join(f'<div class="step"><span class="n">{i+1}</span><div class="reveal"><span class="when">{w}</span><h3>{t}</h3><p>{d}</p></div></div>' for i,(w,t,d) in enumerate(STEPS))}
    </div>
  </div>
</section>
<section class="sec tint">
  <div class="wrap">
    <div class="feature-row">
      {ILLO['care']}
      <div>
        <span class="kicker reveal">After launch</span>
        <h2 class="split-words">We stick around after launch day.</h2>
        <p class="reveal">On Care and Pro plans we keep your site fast, secure and up to date, with monthly edits included.</p>
        <ul class="ticks" data-stagger><li class="reveal">Uptime monitoring and SSL renewals</li><li class="reveal">30 minutes of edits every month</li><li class="reveal">Yearly design refresh to keep things modern</li></ul>
        <a href="pricing.html" class="btn btn-primary reveal">See plans {ARROW}</a>
      </div>
    </div>
  </div>
</section>
{CTA}''')

PAGES['about.html'] = ('About DataSpark Tech | Dallas Web Design for Local Businesses',
 'DataSpark Tech LLC is a Dallas, TX technology company building high-quality, affordable websites for local businesses.',
page_hero('About', 'Big-agency craft for <span class="grad-text">Main Street businesses.</span>',
 'DataSpark Tech LLC is a Dallas-based technology company. We build software, apps and websites, and we believe every local business deserves a site it&rsquo;s proud of.') + f'''
<section class="sec">
  <div class="wrap">
    <div class="feature-row">
      <div class="media clip">{img('barber', 1400)}</div>
      <div>
        <span class="kicker reveal">Our story</span>
        <h2 class="split-words">We saw great businesses with websites holding them back.</h2>
        <p class="reveal">Talented plumbers, stylists and cooks were losing customers to competitors with better websites, because a good site cost thousands or ate their weekends.</p>
        <p class="reveal">So we built a better way: a streamlined studio process, modern tools and a promise that you see your finished site before you pay anything.</p>
      </div>
    </div>
  </div>
</section>
<section class="dark sec">
  <div class="aurora" aria-hidden="true" style="opacity:.45"><i></i><i></i><i></i></div>
  <div class="wrap">
    <div class="sec-head center"><span class="kicker reveal">What we stand for</span><h2 class="split-words">Four promises we keep.</h2></div>
    <div class="stats" data-stagger>
      <div class="value reveal"><span class="num">01</span><h3>Show, don&rsquo;t sell</h3><p>We build first and let the work speak. No pressure, no contracts until you love it.</p></div>
      <div class="value reveal"><span class="num">02</span><h3>Honest pricing</h3><p>Flat, published prices. No surprise invoices, no hidden fees.</p></div>
      <div class="value reveal"><span class="num">03</span><h3>You own it</h3><p>Your domain and content are always in your name.</p></div>
      <div class="value reveal"><span class="num">04</span><h3>Built to perform</h3><p>Every design decision is aimed at one thing: more calls and customers for you.</p></div>
    </div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="feature-row flip">
      <div class="media clip">{img('charts', 1400)}</div>
      <div>
        <span class="kicker reveal">More than websites</span>
        <h2 class="split-words">Backed by a full technology company.</h2>
        <p class="reveal">DataSpark Tech LLC also builds custom software, AI-powered automation and apps. When your business is ready for more, we can grow with you.</p>
        <a href="https://datasparktech.com" class="btn btn-line reveal">Visit datasparktech.com {ARROW}</a>
      </div>
    </div>
  </div>
</section>
{CTA}''')

# ------------------------------------------------------------------ legal pages
EFFECTIVE = 'December 5, 2026'
TERMS_VERSION = 'T&C ' + EFFECTIVE
def legal_page(sections):
    toc = ''.join(f'<a href="#{sid}">{t}</a>' for sid, t, _ in sections)
    body = ''.join(f'<section id="{sid}"><h2>{t}</h2>{c}</section>' for sid, t, c in sections)
    return f'''<section class="sec legal-wrap"><div class="wrap legal-grid">
<nav class="legal-toc" aria-label="On this page"><strong>On this page</strong>{toc}</nav>
<article class="legal"><p class="eff">Effective date: {EFFECTIVE} &middot; Last updated: {EFFECTIVE}</p>{body}
<p class="eff">Questions about these terms? Email <a href="mailto:{EMAIL}">{EMAIL}</a>.</p></article>
</div></section>'''

ARB = f'''<p><strong>Informal resolution.</strong> Before filing any claim, the party with a dispute must send the other a written notice describing it and the relief sought, and the parties will try in good faith to resolve it within thirty (30) days.</p>
<p><strong>BINDING ARBITRATION.</strong> Any dispute, claim or controversy arising out of or relating to these terms, our websites or our services, including their formation, scope or enforceability, will be resolved by final and binding arbitration administered by the American Arbitration Association under its Commercial Arbitration Rules before a single arbitrator, seated in Dallas County, Texas (hearings may be held by video). This agreement to arbitrate is governed by the Federal Arbitration Act, and judgment on the award may be entered in any court with jurisdiction. Either party may instead (a) bring an individual claim in a justice or small-claims court within its jurisdictional limits, including an action to collect unpaid fees, or (b) seek injunctive relief in court to protect its intellectual property or confidential information.</p>
<p class="caps">CLASS ACTION WAIVER: CLAIMS MAY BE BROUGHT ONLY IN AN INDIVIDUAL CAPACITY AND NOT AS A PLAINTIFF OR CLASS MEMBER IN ANY CLASS, COLLECTIVE, CONSOLIDATED OR REPRESENTATIVE PROCEEDING.</p>
<p class="caps">JURY TRIAL WAIVER: TO THE EXTENT ANY DISPUTE PROCEEDS IN COURT, EACH PARTY KNOWINGLY AND VOLUNTARILY WAIVES ANY RIGHT TO A TRIAL BY JURY.</p>
<p><strong>Attorneys&rsquo; fees.</strong> The prevailing party in any arbitration or action to enforce these terms may recover its reasonable attorneys&rsquo; fees and costs.</p>
<p><strong>Time limit.</strong> Any claim against DataSpark must be brought within two (2) years after it accrues, or it is permanently barred.</p>
<p><strong>Governing law and venue.</strong> These terms are governed by the laws of the State of Texas, without regard to conflict-of-laws rules. Subject to the arbitration agreement, the state and federal courts in Dallas County, Texas have exclusive jurisdiction and venue, and you consent to personal jurisdiction there.</p>'''

TERMS = [
 ('agreement','1. Agreement to these terms', f'''<p>These Website Services Terms and Conditions (the &ldquo;<strong>Terms</strong>&rdquo;) govern every website design, development, hosting, maintenance, search-optimization and related service (the &ldquo;<strong>Services</strong>&rdquo;) provided by <strong>DataSpark Tech LLC</strong>, a Texas limited liability company based in Dallas, Texas (&ldquo;<strong>DataSpark</strong>,&rdquo; &ldquo;<strong>we</strong>,&rdquo; &ldquo;<strong>us</strong>&rdquo;), to any customer (&ldquo;<strong>Client</strong>,&rdquo; &ldquo;<strong>you</strong>&rdquo;).</p>
<p>By requesting a preview, approving a preview, signing a Client Service Agreement, paying any fee, or using a website we built, you agree to these Terms. If you are accepting on behalf of a business, you represent that you have authority to bind it. If a signed Client Service Agreement conflicts with these Terms, the signed agreement controls.</p>
<p>The Services are offered for business and commercial purposes only. By using them you represent that you are acquiring them for a business and not for personal, family or household use.</p>'''),
 ('preview','2. Free preview', '''<p>We may build a preview website for you at no charge. You have fourteen (14) days after delivery to approve or decline it. If you decline or do not respond, you owe nothing and we may remove the preview.</p>
<p>All designs, code, text, layouts and other materials in any preview remain the exclusive property of DataSpark until paid for under these Terms. You may not copy, reproduce, host, publish, screenshot for reuse, or have any third party recreate a preview or a substantially similar design without paying for it. If you do, you agree to pay the Starter fee in effect at that time plus our costs of enforcement, in addition to any other remedy available to us.</p>'''),
 ('fees','3. Plans, fees and payment', '''<p><strong>Plans.</strong> Our current plans are Starter ($350 one-time), Care ($39 per month) and Pro ($59 per month), plus optional add-ons, as described on our pricing page or in your Client Service Agreement. Prices may change at any time for new orders. For existing monthly plans, price changes take effect only after the Minimum Term and with at least thirty (30) days&rsquo; notice.</p>
<p><strong>When fees are due.</strong> The Starter fee is due in full on approval of the preview and before launch on your domain. Monthly fees are due on approval and then monthly, in advance, on the same day each month.</p>
<p><strong>Automatic payments.</strong> You authorize DataSpark and its payment processor to charge your payment method on file automatically for all fees when due, including monthly renewals, until your plan is cancelled as permitted by these Terms. You agree to keep a valid payment method on file.</p>
<p><strong>What fees do not include.</strong> Fees exclude applicable taxes, domain registration and renewal, payment-processing fees (for example, Stripe fees on Pro sites), and third-party software or subscriptions, all of which you pay.</p>
<p><strong>Late payment.</strong> Any amount not paid when due accrues a late charge of one and one-half percent (1.5%) per month, or the maximum rate permitted by applicable law, whichever is less, from the due date until paid. If a payment remains unpaid ten (10) days after it is due, we may suspend your website and the Services until all past-due amounts are paid. You will reimburse our reasonable costs of collection, including collection-agency fees, court costs and reasonable attorneys&rsquo; fees. We never intend to charge interest above the maximum lawful rate; any such excess is automatically reduced to the lawful maximum and any excess paid will be credited or refunded.</p><p><strong>AI chat assistant add-on.</strong> If you add our AI chat assistant ($19 per month, or included with the Pro plan), it answers your website visitors using the business information on your website and any answers you give us or enter in your portal. Answers are generated automatically and may occasionally be incomplete or wrong; you are responsible for keeping that information accurate, and you can turn the assistant off at any time in your portal. Leads it collects are sent to you and stored in your portal. The add-on is billed monthly and can be cancelled at any time without affecting your plan's Minimum Term.</p><p><strong>Domains.</strong> Domain registrations and renewals are non-refundable once registered, because the registry fee is paid immediately. If an offer includes your domain free for the first year, and your plan is cancelled or ends before twelve (12) months, the domain is billed at $30 for that year.</p>'''),
 ('refunds','4. No refunds and chargebacks', '''<p class="caps">ALL FEES ARE NON-REFUNDABLE ONCE YOU APPROVE YOUR PREVIEW, EXCEPT WHERE A REFUND IS REQUIRED BY LAW.</p>
<p>The free preview is your opportunity to evaluate our work before you pay anything.</p>
<p><strong>Prepaid builds (including flash-sale orders).</strong> If you pay for your website build before seeing your preview and you don&rsquo;t like the preview, we will redo it based on your feedback. If you prefer to withdraw at any time before you approve your preview, tell us and we will refund the full build payment to your original payment method, no questions asked. Once you approve your preview, the build payment is non-refundable as described above.</p>
<p>Initiating a chargeback or payment dispute for fees that are owed is a material breach of these Terms; in that case we may immediately suspend or remove your website and recover the disputed amount plus all related fees and costs.</p>'''),
 ('term','5. Minimum term, renewal and cancellation', '''<p><strong>Minimum Term.</strong> Care and Pro plans have a minimum term of twelve (12) months from the first payment (the &ldquo;<strong>Minimum Term</strong>&rdquo;), then renew automatically month to month until cancelled by either party with thirty (30) days&rsquo; written notice.</p>
<p><strong>Early cancellation.</strong> If you cancel, or we terminate for cause, before the Minimum Term ends, you may either (a) pay a buyout equal to $350 minus the monthly fees you have already paid (not less than $0) and keep your website, or (b) allow us to take the website offline, with nothing further owed beyond amounts already due. Amounts already paid or due are never refunded.</p>
<p><strong>Starter.</strong> Starter is a one-time purchase. There is nothing to cancel after launch; hosting on a free third-party host continues as long as that host offers it.</p>'''),
 ('scope','6. Scope, revisions and your responsibilities', '''<p><strong>Scope.</strong> Each plan includes only the features described for that plan. Anything else, including new pages, features, integrations or redesigns, is a change order quoted and approved in writing before work begins.</p>
<p><strong>Revisions.</strong> Two (2) rounds of revisions are included before approval. A round is one consolidated list of changes submitted at one time. After launch, Starter edits are billed at $40 per hour in 15-minute increments; Care and Pro include up to thirty (30) minutes of edits per month, which do not roll over.</p>
<p><strong>Your content.</strong> You will provide accurate, complete and lawful information and content promptly. You represent and warrant that you own or have the right to use all text, photos, logos, trademarks, reviews and other materials you provide (&ldquo;<strong>Client Content</strong>&rdquo;); that Client Content does not infringe anyone&rsquo;s rights or violate any law; and that all claims, licenses, credentials, prices and reviews shown on your website are true and current. You grant us a non-exclusive, royalty-free license to use, copy, modify and display Client Content to provide the Services.</p>
<p><strong>Delays.</strong> If you do not provide requested content within thirty (30) days, we may close your project; fees already due remain payable.</p>
<p><strong>Your business.</strong> You are solely responsible for your domain registration and renewals, your email, your payment and booking accounts, your products and services, and your compliance with every law that applies to your business and your website, including privacy, advertising, accessibility and industry-specific rules.</p>'''),
 ('ip','7. Intellectual property', '''<p><strong>DataSpark Materials.</strong> We own and keep all rights in our pre-existing and independently developed templates, code, frameworks, components, designs, tools, processes and know-how, and all improvements to them (&ldquo;<strong>DataSpark Materials</strong>&rdquo;). Nothing in these Terms transfers ownership of DataSpark Materials.</p>
<p><strong>Transfer on full payment.</strong> When Full Payment is made, we assign to you our rights in the custom design and text created specifically for you (the &ldquo;<strong>Deliverables</strong>&rdquo;) and grant you a perpetual, non-exclusive, non-transferable license to use DataSpark Materials only as incorporated into your website. &ldquo;<strong>Full Payment</strong>&rdquo; means the Starter fee is paid, or the Minimum Term of a monthly plan is completed, or the buyout in Section 5 is paid, in each case together with all other amounts due.</p>
<p><strong>Before full payment.</strong> Until Full Payment, DataSpark owns the Deliverables and you receive only a limited, revocable, non-transferable license to display your website while your account is in good standing. That license ends automatically on non-payment or termination.</p>
<p><strong>Third-party materials.</strong> Fonts, stock photography, plugins and third-party services remain subject to their own licenses and terms.</p>
<p><strong>Portfolio and credit.</strong> We may display your website, business name and logo in our portfolio and marketing, and include a small &ldquo;Website by DataSpark Tech LLC&rdquo; footer link, unless you opt out in writing.</p>'''),
 ('third','8. Hosting and third-party services', '''<p>Hosting, domain registration, payment processing, booking tools, email, analytics and similar services are provided by independent third parties under their own terms. We are not responsible for their availability, security, performance, outages, data loss, policy changes or price changes, and we may change hosting providers at our discretion.</p>'''),
 ('suspension','9. Suspension and removal', '''<p>We may suspend, disable or remove any website or Service immediately and without liability if: (a) any amount is more than ten (10) days overdue; (b) you initiate a chargeback; (c) your content is, or we reasonably believe it is, unlawful, infringing, defamatory, deceptive, obscene or harmful; (d) suspension is needed for security or to comply with law or a provider&rsquo;s terms; or (e) you materially breach these Terms.</p>'''),
 ('results','10. No guarantee of results', '''<p>We do not promise or guarantee any search ranking, traffic, leads, calls, bookings, sales, revenue or other business result. Search engines, map listings, social platforms and customer behavior are outside our control. Any example, estimate or projection is illustrative only.</p>'''),
 ('warranty','11. Disclaimer of warranties', '''<p class="caps">TO THE MAXIMUM EXTENT PERMITTED BY LAW, THE SERVICES, ALL WEBSITES AND ALL DELIVERABLES ARE PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE.&rdquo; DATASPARK DISCLAIMS ALL WARRANTIES, WHETHER EXPRESS, IMPLIED OR STATUTORY, INCLUDING ANY IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, NON-INFRINGEMENT, AND GOOD AND WORKMANLIKE PERFORMANCE, AND ANY WARRANTY THAT ANY WEBSITE OR SERVICE WILL BE UNINTERRUPTED, ERROR-FREE, SECURE, OR FREE OF VIRUSES OR OTHER HARMFUL COMPONENTS.</p>'''),
 ('liability','12. Limitation of liability', '''<p class="caps">TO THE MAXIMUM EXTENT PERMITTED BY LAW: (A) DATASPARK WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY OR PUNITIVE DAMAGES, OR FOR ANY LOSS OF PROFITS, REVENUE, BUSINESS, GOODWILL OR DATA, HOWEVER CAUSED AND UNDER ANY THEORY OF LIABILITY, EVEN IF ADVISED OF THEIR POSSIBILITY; AND (B) DATASPARK&rsquo;S TOTAL CUMULATIVE LIABILITY ARISING OUT OF OR RELATING TO THESE TERMS OR THE SERVICES WILL NOT EXCEED THE FEES YOU ACTUALLY PAID TO DATASPARK IN THE THREE (3) MONTHS IMMEDIATELY BEFORE THE EVENT GIVING RISE TO THE CLAIM.</p>
<p>These limits apply even if a remedy fails of its essential purpose. You agree they are an essential part of the bargain and of our low pricing.</p>'''),
 ('indemnity','13. Indemnification', '''<p>You will defend, indemnify and hold harmless DataSpark and its members, managers, employees, contractors and agents from and against all claims, liabilities, damages, losses, fines, penalties, costs and expenses (including reasonable attorneys&rsquo; fees) arising out of or relating to: (a) Client Content or information you provide; (b) your products, services, business practices, advertising claims or reviews; (c) your breach of these Terms or violation of any law or third-party right; or (d) your use of your website or any payment, booking or other third-party service.</p>'''),
 ('termination','14. Termination', '''<p>We may terminate the Services (a) for convenience on thirty (30) days&rsquo; written notice, in which case we will give you a copy of your website files on request once all amounts due are paid, or (b) immediately for cause if you breach these Terms, fail to pay, or engage in abusive, threatening, unlawful or unethical conduct toward us. You may terminate only before approving a preview, or as provided in Section 5 for monthly plans. On any termination, all unpaid fees become immediately due.</p>'''),
 ('conf','15. Confidentiality and non-solicitation', '''<p>Each party will keep the other&rsquo;s non-public business information confidential and use it only to perform under these Terms, except as required by law. Our pricing methods, templates and processes are our confidential information.</p>
<p>During the Services and for twelve (12) months after, you will not directly or indirectly solicit or hire any DataSpark employee or contractor who worked on your project without our written consent.</p>'''),
 ('disputes','16. Disputes, arbitration and governing law', ARB + '''<p><strong>Texas Deceptive Trade Practices Act.</strong> If you are represented by your own legal counsel (not identified, suggested or selected by DataSpark) when you enter a Client Service Agreement, that agreement may include a signed waiver of your rights under the Texas Deceptive Trade Practices-Consumer Protection Act in the form required by Section 17.42 of the Texas Business &amp; Commerce Code.</p>'''),
 ('general','17. General', '''<p><strong>Independent contractor.</strong> We are an independent contractor; nothing here creates a partnership, joint venture, employment or agency relationship.</p>
<p><strong>Force majeure.</strong> We are not liable for delays or failures caused by events beyond our reasonable control, including hosting or internet outages, cyberattacks, natural disasters, government action, illness or labor shortages.</p>
<p><strong>Assignment.</strong> You may not assign your rights or obligations without our written consent. We may assign these Terms or subcontract any part of the Services without consent.</p>
<p><strong>Notices and electronic signatures.</strong> Notices may be sent by email to connect@datasparktech.com and to the email you give us, and are effective when sent. You agree to transact electronically; electronic signatures, typed names and click-to-accept are binding under the Texas Uniform Electronic Transactions Act and the federal E-SIGN Act.</p>
<p><strong>Changes.</strong> We may update these Terms by posting a new version on this page. Updates apply to new orders immediately and to existing monthly plans at the next renewal after the Minimum Term, with at least thirty (30) days&rsquo; notice.</p>
<p><strong>Severability; waiver; survival.</strong> If any provision is unenforceable, it will be enforced to the maximum extent permitted and the rest remains in effect. Our failure to enforce a provision is not a waiver. Provisions that by their nature should survive termination (including fees owed, no refunds, intellectual property, disclaimers, limitation of liability, indemnification, confidentiality and disputes) survive.</p>
<p><strong>Entire agreement.</strong> These Terms, together with any signed Client Service Agreement, are the entire agreement regarding the Services and replace all prior proposals and discussions.</p>'''),
]

USE = [
 ('accept','1. Acceptance', '''<p>These Terms of Use govern your access to and use of websites.datasparktech.com and any related pages operated by <strong>DataSpark Tech LLC</strong>, a Texas limited liability company (&ldquo;<strong>DataSpark</strong>,&rdquo; &ldquo;<strong>we</strong>,&rdquo; &ldquo;<strong>us</strong>&rdquo;) (the &ldquo;<strong>Site</strong>&rdquo;). By accessing or using the Site, you agree to these Terms of Use. If you do not agree, do not use the Site. Purchases of our services are governed separately by our <a href="terms.html">Website Services Terms and Conditions</a>.</p>
<p>You must be at least 18 years old and able to form a binding contract to use the Site.</p>'''),
 ('use','2. Permitted use', '''<p>We grant you a limited, revocable, non-exclusive, non-transferable license to view the Site for your own information and to contact us about our services. All other uses require our prior written permission.</p>'''),
 ('prohibited','3. Prohibited conduct', '''<p>You agree not to:</p><ul>
<li>copy, reproduce, scrape, frame, mirror, republish, sell or create derivative works from any part of the Site, including its design, layout, code, text or graphics;</li>
<li>use any robot, crawler, scraper or automated tool to access the Site or collect data from it, or use Site content to train or develop any machine-learning or AI model;</li>
<li>attempt to probe, scan, test, breach, disable or interfere with the Site, its servers or its security, or introduce viruses or other harmful code;</li>
<li>submit false, misleading, unlawful, infringing, harassing or spam content through any form, or impersonate any person or business;</li>
<li>use the Site in violation of any law, or to compete with DataSpark by copying our offers, materials or processes.</li></ul>'''),
 ('ip','4. Intellectual property', '''<p>The Site and all of its content, including text, designs, graphics, logos, code, pricing structures and the selection and arrangement of materials, are owned by DataSpark or its licensors and are protected by copyright, trademark and other laws. &ldquo;DataSpark&rdquo; and the DataSpark logo are trademarks of DataSpark Tech LLC. Portfolio websites shown on the Site belong to their respective owners and are displayed with permission. Stock photography is used under license from its providers. Nothing on the Site grants you any right to use our trademarks or content.</p>'''),
 ('submissions','5. Information you submit', '''<p>When you submit a form or contact us, you represent that the information is accurate and that you have the right to share it. You grant us permission to use it to respond to you and to provide and improve our services. Any ideas, suggestions or feedback you send us may be used by us without restriction or compensation to you.</p>'''),
 ('info','6. Site information and pricing', '''<p>Content on the Site is provided for general information only and may change without notice. Prices, plans and features shown are not an offer capable of acceptance; they become binding only through an approved preview and our Website Services Terms and Conditions or a signed Client Service Agreement. Portfolio descriptions are summaries and do not guarantee any result for your business.</p>'''),
 ('links','7. Third-party links', '''<p>The Site may link to third-party websites, including client websites and service providers. We do not control and are not responsible for their content, policies or practices, and a link is not an endorsement.</p>'''),
 ('disclaimer','8. Disclaimer of warranties', '''<p class="caps">THE SITE AND ALL CONTENT ARE PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE,&rdquo; WITHOUT WARRANTIES OF ANY KIND, EXPRESS, IMPLIED OR STATUTORY, INCLUDING WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, NON-INFRINGEMENT AND ACCURACY, TO THE MAXIMUM EXTENT PERMITTED BY LAW. WE DO NOT WARRANT THAT THE SITE WILL BE UNINTERRUPTED, ERROR-FREE, SECURE OR FREE OF HARMFUL COMPONENTS.</p>'''),
 ('liability','9. Limitation of liability', '''<p class="caps">TO THE MAXIMUM EXTENT PERMITTED BY LAW, DATASPARK WILL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, REVENUE, DATA OR GOODWILL, ARISING OUT OF OR RELATING TO YOUR USE OF THE SITE, AND OUR TOTAL LIABILITY FOR ALL CLAIMS RELATING TO THE SITE WILL NOT EXCEED ONE HUNDRED U.S. DOLLARS ($100).</p>'''),
 ('indemnity','10. Indemnification', '''<p>You will defend, indemnify and hold harmless DataSpark and its members, managers, employees, contractors and agents from all claims, damages, losses and expenses (including reasonable attorneys&rsquo; fees) arising out of your use of the Site, your submissions, or your violation of these Terms of Use or any law or third-party right.</p>'''),
 ('copyright','11. Copyright complaints', '''<p>If you believe content on the Site infringes your copyright, email <a href="mailto:connect@datasparktech.com">connect@datasparktech.com</a> with: your contact information; a description of the work and the material you claim is infringing, with its location on the Site; a statement that you have a good-faith belief the use is not authorized; a statement, under penalty of perjury, that your notice is accurate and that you are the owner or authorized to act for the owner; and your physical or electronic signature.</p>'''),
 ('access','12. Changes and termination of access', '''<p>We may change, suspend or discontinue any part of the Site at any time, and may restrict or terminate your access for any reason without notice. We may update these Terms of Use by posting a new version here; continued use after an update means you accept it.</p>'''),
 ('disputes','13. Disputes and governing law', ARB),
 ('general','14. General', '''<p>These Terms of Use, with our Website Services Terms and Conditions and any signed agreement, are the entire agreement regarding the Site. If any provision is unenforceable, the rest remains in effect. Our failure to enforce a provision is not a waiver. You may not assign these Terms of Use; we may assign them without restriction.</p>'''),
]

PAGES['terms.html'] = ('Terms and Conditions | DataSpark Tech LLC',
 'Website Services Terms and Conditions for DataSpark Tech LLC website design, hosting and maintenance services.',
 page_hero('Terms and Conditions', 'Website Services <span class="grad-text">Terms &amp; Conditions</span>', 'The terms that apply to every website, preview and plan provided by DataSpark Tech LLC. Please read them carefully, especially the sections on payment, refunds, liability and arbitration.') + legal_page(TERMS))
PAGES['terms-of-use.html'] = ('Terms of Use | DataSpark Tech LLC',
 'Terms of Use for websites.datasparktech.com, operated by DataSpark Tech LLC.',
 page_hero('Terms of Use', 'Terms of <span class="grad-text">Use</span>', 'The rules for using websites.datasparktech.com. By using this site, you agree to these terms.') + legal_page(USE))


# ------------------------------------------------------------------ forms (FormSubmit: emails connect@datasparktech.com directly)
FORM_ENDPOINT = 'https://formsubmit.co/ajax/' + EMAIL
def A(x): return html.escape(html.unescape(x))
def fld(label, name, typ='text', req=False, ph='', help='', full=False, auto=''):
    r = ' required' if req else ''
    a = f' autocomplete="{auto}"' if auto else ''
    h = f'<small>{help}</small>' if help else ''
    return f'<label class="f{" full" if full else ""}"><span>{label}{" <em>*</em>" if req else ""}</span><input type="{typ}" name="{name}" data-label="{A(label)}" placeholder="{html.escape(ph)}"{r}{a}>{h}</label>'
def area(label, name, req=False, ph='', help='', rows=4):
    r = ' required' if req else ''
    h = f'<small>{help}</small>' if help else ''
    return f'<label class="f full"><span>{label}{" <em>*</em>" if req else ""}</span><textarea name="{name}" rows="{rows}" data-label="{A(label)}" placeholder="{html.escape(ph)}"{r}></textarea>{h}</label>'
def sel(label, name, opts, req=False, full=False):
    r = ' required' if req else ''
    o = '<option value="">Choose one</option>' + ''.join(f'<option>{x}</option>' for x in opts)
    return f'<label class="f{" full" if full else ""}"><span>{label}{" <em>*</em>" if req else ""}</span><select name="{name}" data-label="{A(label)}"{r}>{o}</select></label>'
def chips(label, name, opts, kind='checkbox', req=False, help=''):
    h = f'<small>{help}</small>' if help else ''
    items = ''.join(f'<label class="chip"><input type="{kind}" name="{name}" value="{A(x)}" data-label="{A(label)}"{" required" if (req and kind=="radio" and i==0) else ""}><span>{x}</span></label>' for i,x in enumerate(opts))
    return f'<fieldset class="f full chips-f"{" data-req" if req else ""}><legend>{label}{" <em>*</em>" if req else ""}</legend><div class="chipset">{items}</div>{h}</fieldset>'
def step(n, title, intro, body):
    return f'<fieldset class="step-panel" data-step="{n}"{" hidden" if n>1 else ""}><legend class="sr">{title}</legend><div class="step-head"><span class="step-no">Step {n} of 5</span><h2>{title}</h2><p>{intro}</p></div><div class="fgrid">{body}</div></fieldset>'

HIDDEN = lambda subject: f'''<input type="hidden" name="_subject" value="{subject}"><input type="hidden" name="_template" value="table"><input type="hidden" name="_captcha" value="false"><input type="text" name="_honey" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">'''

PREVIEW_FORM = f'''<form id="preview-form" class="wizard" data-endpoint="{FORM_ENDPOINT}" data-kind="preview" novalidate>
{HIDDEN("New free preview request")}
<div class="wiz-progress"><div class="wiz-bar"><span></span></div><ol class="wiz-steps"><li class="on">Business</li><li>Services</li><li>Goals</li><li>Brand</li><li>Domain</li></ol></div>
{step(1, 'Your business', 'The basics we need to build your site and reach you.',
  fld('Your name','name',req=True,auto='name') + fld('Your role','role',ph='Owner, manager...') +
  fld('Email','email','email',req=True,auto='email') + fld('Phone','phone','tel',req=True,auto='tel') +
  fld('Business name (exactly as on Google)','business',req=True,full=True,auto='organization') +
  fld('Type of business','industry',req=True,ph='e.g. Plumbing, hair salon, home bakery') + fld('Year founded','founded','number',ph='e.g. 2015') +
  chips('Where do you serve customers?','location_type',['At my location (storefront/office)','At customers&rsquo; locations (service area)','Both','Online only'],'radio',req=True) +
  fld('Business address','address',full=True,help='Leave blank if you don&rsquo;t want your address shown.',auto='street-address') +
  area('Cities, neighborhoods or zip codes you serve','areas',req=True,ph='e.g. Dallas, Plano, Frisco, Richardson',rows=2) +
  area('Business hours','hours',ph='Mon-Fri 8am-6pm, Sat 9am-2pm, emergency calls 24/7',rows=2) +
  fld('Phone number to show on the website','public_phone','tel',help='If different from yours above.') + fld('Email to receive website inquiries','public_email','email') +
  fld('Current website (if any)','current_site','url',ph='https://') + fld('Google Business Profile link','google_profile','url',ph='https://g.page/...') +
  area('Social media links','socials',ph='Facebook, Instagram, Yelp, Nextdoor, TikTok...',rows=2))}
{step(2, 'Services &amp; customers', 'Help us explain what you do and why customers should choose you.',
  area('List your main services','services',req=True,ph='One per line, with a short description if you like',rows=5) +
  area('Which 1&ndash;3 services matter most to you (most profitable or most requested)?','top_services',rows=2) +
  chips('Show prices on the website?','show_prices',['Yes, exact prices','&ldquo;Starting at&rdquo; prices','No prices, call for a quote'],'radio') +
  area('Prices or price ranges (if showing)','prices',rows=2) +
  area('Who is your ideal customer?','ideal_customer',ph='e.g. homeowners in North Dallas, busy families, small offices',rows=2) +
  area('What makes you different from competitors?','different',req=True,ph='Speed, experience, family-owned, guarantees, specialties...',rows=3) +
  chips('Do you offer any of these?','offers',['Free estimates','Same-day service','24/7 emergency service','Warranty or guarantee','Financing','Senior or military discounts','Online ordering','Delivery','Gift cards','Memberships or plans']) +
  area('Licenses, certifications, insurance, awards or memberships to show','credentials',ph='License numbers, BBB, associations, awards...',rows=2) +
  chips('Languages you serve customers in','languages',['English','Spanish','Hindi','Gujarati','Vietnamese','Other']))}
{step(3, 'Website goals', 'Tell us what your website needs to do for your business.',
  chips('Main thing visitors should do','main_goal',['Call us','Request a quote','Book an appointment','Buy or pay online','Visit our location','Order food or products'],'radio',req=True) +
  chips('Pages you want','pages',['Home','Services','About','Reviews','Gallery / our work','Contact','FAQ','Service areas','Pricing','Menu','Careers','Blog'],help='Starter, Care and Pro include up to 5 pages; extra pages are $50 each.') +
  chips('Features you want','features',['Quote request form','Online booking','Online payments or deposits','Before &amp; after gallery','Google reviews','Google map','Click-to-call button','Coupons or specials','Newsletter signup','Spanish version','Live chat or WhatsApp button','Job application form']) +
  fld('Booking tool you already use (if any)','booking_tool',ph='Calendly, Square, Vagaro, Booksy...') + fld('Payment tool you already use (if any)','payment_tool',ph='Stripe, Square, PayPal...') +
  area('2&ndash;3 competitors&rsquo; websites','competitors',ph='https://...',rows=2) +
  area('Websites you like the look of, and what you like about them','inspiration',ph='https://... I like the big photos and simple layout',rows=3) +
  chips('Plan you&rsquo;re interested in','plan',['Starter ($350 one-time)','Care ($39/month)','Pro ($59/month)','Not sure yet'],'radio',req=True))}
{step(4, 'Brand, photos &amp; content', 'The look and feel of your site, and the content we&rsquo;ll use.',
  chips('Do you have a logo?','has_logo',['Yes','No, please make a simple one ($75)','No, use my business name as text'],'radio',req=True) +
  fld('Brand colors (if any)','colors',ph='e.g. navy and gold, or hex codes') + fld('Tagline or slogan (if any)','tagline') +
  chips('Style you want','style',['Modern &amp; clean','Bold &amp; energetic','Warm &amp; friendly','Luxury &amp; elegant','Rustic &amp; traditional','Fun &amp; playful','Professional &amp; corporate']) +
  area('Your story: how and why you started','story',ph='A few sentences is perfect. We&rsquo;ll polish the writing.',rows=3) +
  area('Team members to feature (names and roles)','team',rows=2) +
  chips('Photos you have','photos',['Professional photos','Good phone photos','A few photos','No photos, use quality stock images'],'radio',req=True) +
  fld('Link to your logo and photos','photo_link','url',full=True,ph='Google Drive, Dropbox, Google Photos or OneDrive link',help='Share a folder link, or email files to connect@datasparktech.com with your business name in the subject.') +
  chips('Reviews','reviews',['Use my Google reviews','I&rsquo;ll send reviews to feature','I don&rsquo;t have reviews yet'],'radio') +
  chips('Website text','copy',['Write it for me','I&rsquo;ll provide the text','A mix of both'],'radio',req=True))}
{step(5, 'Domain, timeline &amp; final details', 'Last step. Then we start building your free preview.',
  chips('Do you own a domain name?','has_domain',['Yes','No, help me pick and register one','Not sure'],'radio',req=True) +
  fld('Your domain (or names you&rsquo;d like)','domain',ph='yourbusiness.com') + fld('Where is it registered?','registrar',ph='GoDaddy, Namecheap, Google/Squarespace...') +
  chips('Do you have email at your domain?','domain_email',['Yes','No','I&rsquo;d like help setting it up']) +
  fld('Who manages your current website?','current_manager',ph='Myself, Wix, a past developer...',full=True) +
  sel('When do you want to launch?','timeline',['As soon as possible','Within 2 weeks','Within a month','In 1&ndash;3 months','Just exploring']) +
  sel('How did you hear about us?','referral',['Google search','Facebook or Instagram','Referral from a friend or client','Saw a website we built','We contacted you','Other']) +
  area('Anything else we should know?','notes',rows=3) +
  f'<label class="agree full"><input type="checkbox" name="agree" value="Yes" data-label="Agreed to terms" required><span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a> and <a href="terms-of-use.html" target="_blank" rel="noopener">Terms of Use</a>, the <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>, including binding individual arbitration and the class action waiver in Section 18, and understand the preview is free with no obligation. <em>*</em></span></label>')}
<div class="wiz-nav"><button type="button" class="btn btn-line" data-prev hidden>Back</button><span class="wiz-save">Your answers save automatically on this device.</span><button type="button" class="btn btn-primary" data-next>Continue {ARROW}</button><button type="submit" class="btn btn-primary" data-submit hidden>Send my preview request {ARROW}</button></div>
<div class="form-msg" role="status" aria-live="polite"></div>
</form>
<div class="form-success" id="preview-success" hidden><div class="ok-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg></div><h2>Request received!</h2><p>Thank you. Your answers were sent to our team. We&rsquo;ll review them and email you within one business day, and your free preview usually arrives in about 3 days.</p><a href="work.html" class="btn btn-line">See our work while you wait</a></div>'''

CONTACT_FORM = f'''<form id="contact-form" class="form" data-endpoint="{FORM_ENDPOINT}" data-kind="contact" novalidate>
{HIDDEN("New message from the website contact form")}
<div class="fgrid">
{fld('Your name','name',req=True,auto='name')}{fld('Business name','business',auto='organization')}
{fld('Email','email','email',req=True,auto='email')}{fld('Phone','phone','tel',auto='tel')}
{sel('What is this about?','topic',['A question about pricing or plans','Help with my existing website','Partnership or referral','Billing or my account','Something else'],req=True,full=True)}
{area('Message','message',req=True,rows=5)}
<label class="agree full"><input type="checkbox" name="agree" value="Yes" data-label="Agreed to terms" required><span>I agree to the <a href="terms-of-use.html" target="_blank" rel="noopener">Terms of Use</a>. <em>*</em></span></label>
</div>
<button class="btn btn-primary btn-block" type="submit">Send message {ARROW}</button>
<div class="form-msg" role="status" aria-live="polite"></div>
</form>
<div class="form-success" id="contact-success" hidden><div class="ok-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg></div><h2>Message sent!</h2><p>Thanks for reaching out. We&rsquo;ll reply within one business day.</p></div>'''

PAGES['preview.html'] = ('Get Your Free Website Preview | DataSpark Tech LLC',
 'Tell us about your business and we will design a free preview of your new website. No payment, no obligation.',
 page_hero('Free preview', 'Let&rsquo;s design your <span class="grad-text">free preview.</span>',
 'Answer a few questions about your business. It takes about 10 minutes, and the more you share, the closer your first preview will be to perfect.',
 '<div class="hero-chips reveal" style="--d:.45s"><span>No payment info</span><span>No obligation</span><span>Preview in ~3 days</span></div>') + f'''
<section class="sec tint"><div class="wrap wiz-wrap">{PREVIEW_FORM}</div></section>''')

PAGES['contact.html'] = ('Contact DataSpark Tech | Website Design in Dallas, TX',
 'Questions about our website services? Contact DataSpark Tech LLC in Dallas, Texas.',
 page_hero('Contact', 'Get in <span class="grad-text">touch.</span>',
 'Questions about plans, your current website, or anything else? Send us a message and we&rsquo;ll reply within one business day.') + f'''
<section class="sec">
  <div class="wrap contact-grid">
    <div>
      <div class="info-card reveal" style="background:var(--ink);color:#fff;border:0"><h3 style="color:#fff">Ready for a new website?</h3><p style="color:rgba(255,255,255,.75);margin-bottom:16px">Skip the back-and-forth. Our questionnaire gives us everything we need to build your free preview.</p><a href="preview.html" class="btn btn-primary">Start my free preview {ARROW}</a></div>
      <div class="info-card reveal"><h3>Email</h3><p><a href="mailto:{EMAIL}">{EMAIL}</a></p></div>
      <div class="info-card reveal"><h3>Location</h3><p>Dallas, Texas. Serving local businesses across the US.</p></div>
      <div class="info-card reveal"><h3>Response time</h3><p>We reply within one business day, Monday to Friday.</p></div>
    </div>
    <div class="reveal right">{CONTACT_FORM}</div>
  </div>
</section>
<section class="sec tint"><div class="wrap"><div class="sec-head center"><span class="kicker reveal">FAQ</span><h2 class="split-words">Common questions.</h2></div>{faq(FAQ_PRICING)}</div></section>''')


# ------------------------------------------------------------------ payments (Stripe) — unlisted pages for approved clients
PAYPAL_CLIENT_ID = 'BAAkMbWyb55BOF1aZVyKmg-UzThlG2z4oXbynnFE8I3Nv8kIrOktmudjQtUCPS-1alrFNoOhV7dGWownvI'  # DataSpark Tech app (Live)
PLAN_CARE = 'P-8EX61997VU772680CNMFGBNQ'
PLAN_PRO = 'P-8U941535L5075350SNMFGCNQ'
TAX = 0.066
def money(x): return f'${x:,.2f}'

LOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'

YEARLY = {'care': P('care_year'), 'pro': P('pro_year')}  # yearly prices (2 months free), from the price list
def plan_card(pid, name, price, period, desc, feats, kind, hot=False):
    price = P(kind)  # always the price list's price
    tax = round(price * TAX, 2); total = round(price + tax, 2)
    per = '/month' if period == 'month' else ' one-time'
    return f'''<article class="paycard{' hot' if hot else ''}" data-kind="{kind}" data-price="{price}" data-plan="{pid}" data-name="{html.escape(name)}">
  {'<span class="tag">Most popular</span>' if hot else ''}
  <div class="pc-head"><img src="assets/img/badge.svg" alt="" class="pc-logo"><div><h3>{name}</h3><p>{desc}</p></div></div>
  <div class="pc-price"><b>{money(price)}</b><span>{per}</span></div>
  <table class="pc-break"><tr><td>{name}</td><td>{money(price)}</td></tr><tr><td>Texas sales tax (6.6%)</td><td>{money(tax)}</td></tr><tr class="tot"><td>Total {'per month' if period=='month' else 'today'}</td><td>{money(total)}</td></tr></table>
  <ul class="pc-feats">{''.join(f'<li>{f}</li>' for f in feats)}</ul>
  {f'<label class="pc-yearly"><input type="checkbox" data-yearly="{YEARLY[kind]}" data-plan-year="{kind}_year"><span>Pay yearly: <b>{money(YEARLY[kind])}/year</b> + tax (2 months free)</span></label>' if kind in YEARLY else ''}
  <div class="pp-slot" id="pp-{kind}"><div class="pp-wait">Loading secure checkout…</div></div>
</article>'''

PAY_BODY = f'''<section class="dark page-hero pay-hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
  <div class="wrap">
    <span class="secure reveal">{LOCK} Secure checkout powered by Stripe</span>
    <h1 class="split-words">Complete your <span class="grad-text">payment.</span></h1>
    <p class="lead reveal" style="--d:.3s">Thank you for approving your website. Choose the option from your agreement below. You can pay with any major credit or debit card, Apple Pay or Google Pay.</p>
  </div>
</section>
<section class="sec tint pay-sec">
  <div class="wrap">
    <div class="pay-details reveal">
      <div class="pd-step"><span>1</span><div><h2>Your details</h2><p>So we can match your payment to your project.</p></div></div>
      <div class="fgrid">
        {fld('Business name','pay_business',req=True,auto='organization')}
        {fld('Email for your receipt','pay_email','email',req=True,auto='email')}
        <label class="agree full"><input type="checkbox" id="pay-agree" required><span>I approved my website preview and agree to the <a href="terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a> and my Client Service Agreement, including the no-refund policy and, for monthly plans, the 12-month minimum term and automatic monthly charges. I understand my website goes live on my domain, and ownership transfers to me, only after payment clears, and that disputing an authorized payment instead of contacting DataSpark Tech LLC first is a breach of the Terms. <em>*</em></span></label><p class="consent-note">For your protection and ours, we keep a record of this acceptance (date, time, terms version and the details above) with your payment.</p>
      </div>
    </div>

    <div class="pd-step reveal" style="margin-top:56px"><span>2</span><div><h2>Choose what you&rsquo;re paying for</h2><p>Pick the plan in your signed agreement. Prices include 6.6% Texas sales tax at checkout.</p></div></div>
    <div class="paygrid" data-stagger>
      {plan_card('', 'Starter Website', 350, 'once', 'Pay once. Own your website.', ['Up to 5 custom pages','Mobile-first design &amp; local SEO','Free hosting included'], 'starter')}
      {plan_card(PLAN_CARE, 'Care Plan', 39, 'month', '$0 down. We handle everything.', ['Managed hosting &amp; SSL','30 min of edits every month','12-month minimum, then monthly'], 'care', hot=True)}
      {plan_card(PLAN_PRO, 'Pro Plan', 59, 'month', 'For payments &amp; bookings.', ['Everything in Care','Online payments &amp; booking','AI chat assistant included','12-month minimum, then monthly'], 'pro')}
      {plan_card('', 'Template Plan', 19, 'month', 'A free template, set up for you.', ['Free setup with your details','Hosting, SSL &amp; free first-year domain','Edit it yourself in the portal','12-month minimum, then monthly'], 'template')}
    </div>

    <div class="paygrid two" data-stagger>
      <article class="paycard reveal" data-kind="addons">
        <div class="pc-head"><img src="assets/img/badge.svg" alt="" class="pc-logo"><div><h3>Add-ons</h3><p>Optional extras from your agreement.</p></div></div>
        <div class="addon-list">
          <label class="ao"><input type="number" min="0" max="20" value="0" data-addon="Extra Page" data-key="extra_page" data-price="{P('extra_page')}"><span>Extra page</span><b>{PS('extra_page')} each</b></label>
          <label class="ao"><input type="checkbox" data-addon="Simple Text Logo" data-key="logo" data-price="{P('logo')}"><span>Simple text logo</span><b>{PS('logo')}</b></label>
          <label class="ao"><input type="checkbox" data-addon="Google Business Profile Setup" data-key="gbp" data-price="{P('gbp')}"><span>Google Business Profile setup</span><b>{PS('gbp')}</b></label>
          <label class="ao"><input type="checkbox" data-addon="Rush Delivery (48-hour preview)" data-key="rush" data-price="{P('rush')}"><span>Rush 48-hour delivery</span><b>{PS('rush')}</b></label>
        </div>
        <table class="pc-break" id="addon-break"><tr><td>Subtotal</td><td id="ao-sub">$0.00</td></tr><tr><td>Texas sales tax (6.6%)</td><td id="ao-tax">$0.00</td></tr><tr class="tot"><td>Total</td><td id="ao-tot">$0.00</td></tr></table>
        <div class="pp-slot" id="pp-addons"><div class="pp-wait">Choose at least one add-on</div></div>
      </article>
      <article class="paycard reveal" data-kind="invoice">
        <div class="pc-head"><img src="assets/img/badge.svg" alt="" class="pc-logo"><div><h3>Pay an invoice or balance</h3><p>Hourly edits, custom work or an early-termination buyout.</p></div></div>
        <div class="fgrid">
          {sel('Payment for','inv_type',['Invoice','Early-termination buyout','Other agreed amount'],req=True,full=True)}
          {fld('Invoice or reference number','inv_ref',ph='e.g. INV-0012')}
          {fld('Amount due (USD)','inv_amount','number',req=True,ph='0.00',help='Enter the total shown on your invoice or buyout notice. Tax is already included.')}
        </div>
        <div class="pp-slot" id="pp-invoice"><div class="pp-wait">Enter the amount due</div></div>
      </article>
    </div>
    <div class="pay-trust reveal">
      <div>{LOCK}<span><b>Bank-level security.</b> Your card details go directly to Stripe and are never seen or stored by DataSpark.</span></div>
      <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 4h16v16H4z"/><path d="M4 9h16"/></svg><span><b>Instant receipt.</b> Stripe emails your receipt, and you can update your card or download invoices any time from your client portal.</span></div>
      <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span><b>Questions?</b> Email <a href="mailto:{EMAIL}">{EMAIL}</a> before paying.</span></div>
    </div>
    <div class="form-msg" id="pay-msg" role="status" aria-live="polite"></div>
  </div>
</section>
<script>window.DS_PAY={{tax:{TAX},terms:"{TERMS_VERSION}",from:"pay"}};</script>
<script src="assets/js/pay.js?v={ver('assets/js/pay.js')}" defer></script>'''

PAGES['pay.html'] = ('Secure Payment | DataSpark Tech LLC', 'Secure payment for approved DataSpark Tech LLC website clients.', PAY_BODY)
PAGES['payment-thanks.html'] = ('Payment Received | DataSpark Tech LLC', 'Thank you for your payment.',
 page_hero('Payment', 'Payment <span class="grad-text">received.</span>', 'Thank you! Your payment was processed securely by Stripe, and your receipt is on its way to your inbox.') + f'''
<section class="sec"><div class="wrap narrow center">
  <div class="form-success" style="box-shadow:var(--shadow)"><div class="ok-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6 9 17l-5-5"/></svg></div>
  <h2>You&rsquo;re all set.</h2><p id="ty-ref">We&rsquo;ll confirm your payment and next steps by email within one business day. If you chose a monthly plan, the same amount is charged to your card each month automatically. You can update your card any time from Billing in your client portal.</p>
  <p><b>Next step:</b> if you haven&rsquo;t sent us your business details yet, fill out the short website form (about 5 minutes) so we can start your preview right away.</p>
  <div class="hero-ctas" style="justify-content:center"><a href="preview.html" class="btn btn-primary">Send my business details {ARROW}</a><a href="mailto:{EMAIL}" class="btn btn-line">Email us</a></div></div>
</div></section>
<script>(function(){{var id=new URLSearchParams(location.search).get('session_id'),el=document.getElementById('ty-ref');if(!id||!el)return;
fetch('https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/stripe-pay',{{method:'POST',headers:{{'Content-Type':'application/json'}},body:JSON.stringify({{action:'session_status',session_id:id}})}}).then(function(r){{return r.json()}}).then(function(j){{
if(!j.ok)return;var t=j.paid?'Payment of $'+Number(j.total).toFixed(2)+' received'+(j.desc?' for '+j.desc:'')+'. A receipt is on its way to '+(j.email||'your inbox')+'.':'Your payment is processing. We will email you as soon as it clears.';
el.textContent=t+' If you chose a monthly plan, the same amount is charged to your card each month automatically, and you can update your card any time from Billing in your client portal.';}}).catch(function(){{}});}})();</script>''')
# Special offer link (offer.html?o=<token>): one client, one special price; Admin > Offers creates and emails it.
PAGES['offer.html'] = ('Your Special Offer | DataSpark Tech LLC', 'A special price prepared for you by DataSpark Tech LLC.',
 page_hero('Special offer', 'Your special <span class="grad-text">offer.</span>', 'A price we prepared just for your business. Review it below and pay securely with Stripe.') + f'''
<section class="sec tint pay-sec"><div class="wrap narrow">
  <article class="paycard hot" id="offer-card" style="max-width:560px;margin:0 auto">
    <div class="pc-head"><img src="assets/img/badge.svg" alt="" class="pc-logo"><div><h3 id="of-title">Loading your offer…</h3><p id="of-biz"></p></div></div>
    <div id="of-body" hidden>
      <div class="pc-price"><b id="of-price"></b><span id="of-per"></span></div>
      <p id="of-terms" class="price-note"></p>
      <table class="pc-break"><tr><td id="of-line"></td><td id="of-sub"></td></tr><tr><td>Texas sales tax (6.6%)</td><td id="of-tax"></td></tr><tr class="tot"><td id="of-totlab">Total today</td><td id="of-tot"></td></tr></table>
      <p id="of-desc" style="white-space:pre-line"></p>
      <label class="agree"><input type="checkbox" id="of-agree"><span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a>, including the no-refund policy{{monthly}}.</span></label>
      <button type="button" class="btn btn-primary" id="of-pay" style="width:100%;margin-top:14px">Pay securely</button>
      <p class="pay-methods">Card, Apple Pay or Google Pay · secured by Stripe</p>
    </div>
    <div class="form-msg" id="of-msg" role="status" aria-live="polite"></div>
  </article>
  <p class="center" style="margin-top:22px">Questions? Email <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>
</div></section>
<script src="assets/js/offer.js?v={ver('assets/js/offer.js')}" defer></script>'''.replace('{monthly}', ', and for monthly services, automatic charges each month until you cancel'))
# Invoice pay page (invoice.html?t=<pay_token>): see one invoice, pay it or download the PDF, no sign-in.
# The link is in every invoice, reminder and overdue email and on the PDF (stripe-pay invoice_view / invoice_pay).
PAGES['invoice.html'] = ('Your Invoice | DataSpark Tech LLC', 'View and pay your DataSpark Tech LLC invoice securely.',
 page_hero('Invoice', 'Your <span class="grad-text">invoice.</span>', 'Review what you’re paying for, then pay securely by card, Apple Pay or Google Pay. No sign-in needed.') + f'''
<section class="sec tint pay-sec"><div class="wrap narrow">
  <article class="paycard hot inv-card" id="inv-card" style="max-width:600px;margin:0 auto">
    <div class="pc-head"><img src="assets/img/badge.svg" alt="" class="pc-logo"><div><h3 id="iv-title">Loading your invoice…</h3><p id="iv-biz"></p></div></div>
    <div id="iv-body" hidden>
      <p class="inv-status" id="iv-status"></p>
      <dl class="inv-meta" id="iv-meta"></dl>
      <table class="pc-break" id="iv-items"></table>
      <p id="iv-desc" class="price-note"></p>
      <button type="button" class="btn btn-primary" id="iv-pay" style="width:100%;margin-top:6px" hidden>Pay securely</button>
      <p class="pay-methods" id="iv-methods" hidden>Card, Apple Pay or Google Pay · secured by Stripe</p>
      <button type="button" class="btn btn-line" id="iv-pdf" style="width:100%;margin-top:10px">Download PDF</button>
    </div>
    <div class="form-msg" id="iv-msg" role="status" aria-live="polite"></div>
  </article>
  <p class="center" style="margin-top:22px">Questions about this invoice? Email <a href="mailto:{EMAIL}">{EMAIL}</a> or reply to the invoice email.</p>
</div></section>
<script src="assets/js/invoice.js?v={ver('assets/js/invoice.js')}" defer></script>''')
exec(open(os.path.join(SRC, 'growth.py')).read())
exec(open(os.path.join(SRC, 'free.py')).read())
exec(open(os.path.join(SRC, 'status.py')).read())
exec(open(os.path.join(SRC, 'svc.py')).read())
exec(open(os.path.join(SRC, 'tools.py')).read())
exec(open(os.path.join(SRC, 'home2.py')).read())
exec(open(os.path.join(SRC, 'pages2.py')).read())
exec(open(os.path.join(SRC, 'cases.py')).read())
exec(open(os.path.join(SRC, 'legal.py')).read())
for _p in ('index.html', 'work.html'):
    t, d, b = PAGES[_p]; i = b.rfind(CTA)
    PAGES[_p] = (t, d, (b[:i] + '''<section class="sec tint" id="reviews-sec" hidden><div class="wrap"><div class="sec-head center"><span class="kicker">Reviews</span><h2>What our clients say</h2></div><div class="grid-3 reviews-grid"></div></div></section>''' + b[i:]) if i > -1 else b + '''<section class="sec tint" id="reviews-sec" hidden><div class="wrap"><div class="sec-head center"><span class="kicker">Reviews</span><h2>What our clients say</h2></div><div class="grid-3 reviews-grid"></div></div></section>''')

# ------------------------------------------------------------------ flash sale (through Dec 31, 2026)
SALE_END = '2026-12-31T23:59:59-06:00'
FLASH_BODY = f'''<section class="dark page-hero pay-hero sale-hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
  <div class="wrap">
    <span class="secure reveal">Flash sale &middot; ends December 31</span>
    <h1 class="split-words">A premium website for <span class="grad-text">$99.</span></h1>
    <p class="lead reveal" style="--d:.3s">One payment of $99 covers your custom website build plus your domain, hosting, SSL certificate and security for the first year. Business email is optional at $5/month. After the first year, your domain renews at $17.99/year and you continue on a hosting plan (from {PS('host_starter')}/month).</p>
    <p class="reveal" style="--d:.4s;margin:-6px 0 18px"><a href="instant-preview.html" style="color:#9fe9f0;font-weight:600">Not sure yet? See a sample of your website first &rarr;</a></p>
    <div class="sale-count reveal" style="--d:.45s" data-end="{SALE_END}" aria-live="polite"><div><b data-u="d">-</b><span>days</span></div><div><b data-u="h">-</b><span>hours</span></div><div><b data-u="m">-</b><span>minutes</span></div><div><b data-u="s">-</b><span>seconds</span></div></div>
  </div>
</section>
<section class="sec">
  <div class="wrap">
    <div class="sec-head center"><span class="kicker">What you get for $99</span><h2>Your website, domain and hosting for a year</h2></div>
    <div class="grid-3 sale-feats" data-stagger>
      <div class="card reveal"><h3>Up to 5 custom pages</h3><p>Home, services, about, gallery and contact, written for your business and designed from scratch. No cookie-cutter template.</p></div>
      <div class="card reveal"><h3>Built to get calls</h3><p>Click-to-call buttons, quote and contact forms, Google Maps and reviews, fast on every phone.</p></div>
      <div class="card reveal"><h3>Local SEO setup</h3><p>Page titles, Google-friendly structure, sitemap and Search Console so people nearby can find you.</p></div>
      <div class="card reveal"><h3>Free preview first</h3><p>We build a preview within days. Ask for changes until you love it, then we launch it on your domain.</p></div>
      <div class="card reveal"><h3>Domain, hosting, SSL &amp; security</h3><p>Your domain name, fast hosting, an SSL certificate (the padlock) and security monitoring, all included for the first year.</p></div>
      <div class="card reveal"><h3>Business email, if you want it</h3><p>A professional address like you@yourbusiness.com for $5/month. Completely optional.</p></div>
    </div>
  </div>
</section>
<section class="sec tint pay-sec" id="claim">
  <div class="wrap">
    <div class="sec-head center"><span class="kicker">Claim the deal</span><h2>Lock in $99 today</h2><p>Pay now and we start on your preview within one business day. Not happy with it? We redo it, or refund you in full before you approve it.</p></div>
    <div class="sale-ended card" hidden><h3>This sale has ended.</h3><p>Thanks for your interest! See our <a href="pricing.html">current pricing</a> or <a href="preview.html">get a free preview</a>.</p></div>
    <div class="sale-live">
    <div class="pay-details reveal">
      <div class="pd-step"><span>1</span><div><h2>Your details</h2><p>So we can match your payment to your project.</p></div></div>
      <div class="fgrid">
        {fld('Business name','pay_business',req=True,auto='organization')}
        {fld('Email for your receipt','pay_email','email',req=True,auto='email')}
        <label class="agree full"><input type="checkbox" id="pay-agree" required><span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a>. I understand the $99 covers the website build plus my domain, hosting, SSL and security for the first year (the build is fully refundable if I withdraw before approving my preview), that business email is optional at $5/month, and that after the first year the domain renews at $17.99/year and hosting continues on a hosting plan with a 12-month minimum, as described in the Terms. <em>*</em></span></label><p class="consent-note">We keep a record of this acceptance (date, time, terms version and the details above) with your payment.</p>
      </div>
    </div>
    <div class="paygrid one" data-stagger>
      <article class="paycard hot reveal" data-kind="flash" data-price="{P('flash')}">
        <span class="tag">Flash sale</span>
        <div class="pc-head"><img src="assets/img/badge.svg" alt="" class="pc-logo"><div><h3>Premium Website</h3><p>Full custom build. Normally {PS('starter')}.</p></div></div>
        <div class="pc-price"><b><s class="was">{PS('starter')}</s> {PS('flash')}</b><span> one-time</span></div>
        <table class="pc-break"><tr><td>Premium website build</td><td>{money(99)}</td></tr><tr><td>Texas sales tax (6.6%)</td><td>{money(round(99*TAX,2))}</td></tr><tr class="tot"><td>Total today</td><td>{money(round(99+99*TAX,2))}</td></tr><tr><td>Domain, hosting, SSL &amp; security</td><td>Included, year 1</td></tr><tr><td>After year 1</td><td>$17.99/yr domain + hosting plan</td></tr></table>
        <div class="pp-slot" id="pp-flash"><div class="pp-wait">Complete your details above to pay</div></div>
      </article>
    </div>
    </div>
    <div class="pay-trust reveal">
      <div>{LOCK}<span><b>Secure checkout.</b> Pay with any major card, Apple Pay or Google Pay. Your card details go directly to Stripe.</span></div>
      <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6 9 17l-5-5"/></svg><span><b>Love it or get your money back.</b> Don&rsquo;t like the preview? We&rsquo;ll redo it. Rather withdraw before approving it? Full refund, no questions asked.</span></div>
      <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span><b>Questions?</b> Email <a href="mailto:{EMAIL}">{EMAIL}</a>.</span></div>
    </div>
    <div class="form-msg" id="pay-msg" role="status" aria-live="polite"></div>
  </div>
</section>
<script>window.DS_PAY={{tax:{TAX},flashPrice:{P('flash')},terms:"{TERMS_VERSION}",from:"flash"}};
(function(){{var end=Date.parse("{SALE_END}"),c=document.querySelector(".sale-count");function t(){{var r=end-Date.now();if(r<=0){{document.querySelectorAll(".sale-live,.sale-count").forEach(function(e){{e.hidden=true}});document.querySelector(".sale-ended").hidden=false;return;}}var u={{d:Math.floor(r/864e5),h:Math.floor(r/36e5)%24,m:Math.floor(r/6e4)%60,s:Math.floor(r/1e3)%60}};Object.keys(u).forEach(function(k){{c.querySelector("[data-u="+k+"]").textContent=u[k]}});setTimeout(t,1000);}}t();}})();</script>
<script src="assets/js/pay.js?v={ver('assets/js/pay.js')}" defer></script>'''
PAGES['flash-sale.html'] = ('Flash Sale: Website, Domain & Hosting for $99 | DataSpark Tech', 'A custom website plus your domain, hosting, SSL and security for the first year, all for $99, through December 31. Free preview first. Then $17.99/year domain renewal plus a hosting plan.', FLASH_BODY)
NOINDEX = {'pay.html', 'payment-thanks.html', 'offer.html', 'invoice.html', '404.html', 'post.html', 'unsubscribe.html'}
exec(open(os.path.join(SRC, 'seo.py')).read())

# ------------------------------------------------------------------ write
for name, (title, desc, body) in PAGES.items():
    with open(os.path.join(OUT, name), 'w') as f: f.write(layout(name, title, desc, body))
write_sitemap(PAGES, NOINDEX)
write_ads_txt()
with open(os.path.join(OUT, 'robots.txt'), 'w') as f: f.write(f'User-agent: *\nAllow: /\nDisallow: /portal/\nSitemap: {DOMAIN}/sitemap.xml\n')
with open(os.path.join(OUT, 'CNAME'), 'w') as f: f.write('websites.datasparktech.com\n')
with open(os.path.join(OUT, '404.html'), 'w') as f:
    f.write(layout('404.html', 'Page not found | DataSpark Tech LLC', 'Page not found.', page_hero('404', 'This page <span class="grad-text">wandered off.</span>', 'Let&rsquo;s get you back on track.', f'<p class="reveal" style="--d:.4s;margin-top:30px"><a href="index.html" class="btn btn-primary">Back to home {ARROW}</a></p>')))
with open(os.path.join(OUT, 'unsubscribe.html'), 'w') as f:
    f.write(layout('unsubscribe.html', 'Unsubscribe | DataSpark Tech LLC', 'Stop emails from DataSpark Tech.', page_hero('Email preferences', 'Unsubscribe', 'One click and we won&rsquo;t email you again.',
      '''<div class="card" style="max-width:520px;margin:30px auto 0;text-align:center"><p id="un-msg">Click below to stop all sales emails from DataSpark Tech.</p><p><button class="btn btn-primary" id="un-btn" type="button">Unsubscribe me</button></p></div>
<script>(function(){var q=new URLSearchParams(location.search),b=document.getElementById('un-btn'),m=document.getElementById('un-msg');if(!q.get('e')||!q.get('t')){m.textContent='This link is incomplete. Reply to our email with "unsubscribe" and we will remove you.';b.hidden=true;return;}
b.onclick=function(){b.disabled=true;fetch('https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/sales-agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'unsub',e:q.get('e'),t:q.get('t')})}).then(function(r){return r.json()}).then(function(j){m.textContent=j.ok?'Done. You are unsubscribed and won\\'t hear from us again.':'This link is invalid. Reply to our email with "unsubscribe" and we will remove you.';b.hidden=true;}).catch(function(){b.disabled=false;m.textContent='Something went wrong. Please try again.';});};})();</script>''')))
print('Built', len(PAGES) + 1, 'pages ->', OUT)
exec(open(os.path.join(SRC, 'links.py')).read())
print('Home links fixed in', fix_home_links(OUT), 'pages')
