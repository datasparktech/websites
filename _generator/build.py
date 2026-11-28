#!/usr/bin/env python3
"""Generates the DataSpark Tech LLC website-services pages at the repo root.
Shared header/footer live here once; each page body is defined below."""
import os, shutil, html

# Run from anywhere: `python3 _generator/build.py` regenerates the HTML pages at the repo root.
# Edit assets/ (CSS, JS, images) directly at the repo root; this script only writes the pages.
SRC = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.dirname(SRC)
DOMAIN = 'https://websites.datasparktech.com'
EMAIL = 'connect@datasparktech.com'

# Free photos under the Unsplash License (commercial use allowed, no attribution required; credited in README).
IMG = {
    'desk':    ('photo-1672957581665-bdc4a16b8347', 'Designer desk with laptop and monitor in a dark studio'),
    'owner':   ('photo-1687293233211-6b0cc3beba70', 'Small business owner standing at her shop counter'),
    'team':    ('photo-1758873269317-51888e824b28', 'Team collaborating around a table in an office'),
    'board':   ('photo-1758873268998-2f77c2d38862', 'Team planning around a whiteboard'),
    'charts':  ('photo-1758873271687-ec6b5bc28fe8', 'Team reviewing charts together'),
    'monitor': ('photo-1760199789464-eff5ba507e32', 'Man using a smartphone in front of computer monitors'),
    'barber':  ('photo-1634480257305-7f4ca3582e6a', 'Barber giving a client a haircut'),
    'lawn':    ('photo-1734303023491-db8037a21f09', 'Landscaper mowing a lawn'),
    'phone':   ('photo-1671418285905-acc08f6c4b59', 'Person holding a smartphone'),
}
def src(key, w=1600):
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

NAV = [('index.html','Home'),('services.html','Services'),('work.html','Work'),('pricing.html','Pricing'),('process.html','Process'),('about.html','About')]

def layout(page, title, desc, body):
    nav = ''.join(f'<a href="{h}"{" class=\"active\" aria-current=\"page\"" if h==page else ""}>{t}</a>' for h,t in NAV)
    mnav = ''.join(f'<a href="{h}">{t}</a>' for h,t in NAV) + '<a href="contact.html">Contact</a>'
    canon = DOMAIN + ('/' if page == 'index.html' else '/' + page)
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{canon}">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:type" content="website">
<meta property="og:url" content="{canon}">
<meta property="og:image" content="{src('desk', 1200)}">
<meta name="theme-color" content="#0B0920">
<link rel="icon" type="image/png" href="assets/img/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preconnect" href="https://images.unsplash.com">
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/css/site.css">
<script type="application/ld+json">{{"@context":"https://schema.org","@type":"ProfessionalService","name":"DataSpark Tech LLC","url":"{DOMAIN}","email":"{EMAIL}","description":"Website design and local SEO for small and local service businesses.","priceRange":"$39-$350","address":{{"@type":"PostalAddress","addressLocality":"Dallas","addressRegion":"TX","addressCountry":"US"}},"areaServed":"US","parentOrganization":{{"@type":"Organization","name":"DataSpark Tech LLC","url":"https://datasparktech.com"}}}}</script>
</head>
<body>
<div class="progress" aria-hidden="true"></div>
<header class="site-header">
  <div class="wrap bar">
    <a href="index.html" class="logo" aria-label="DataSpark Tech LLC home">
      <img src="assets/img/badge.svg" alt="">
      <span><span class="w">Data<span>Spark</span></span><span class="s">TECH LLC</span></span>
    </a>
    <nav class="nav" aria-label="Main">{nav}</nav>
    <div class="header-cta"><a href="contact.html" class="btn btn-primary">Free preview {ARROW}</a></div>
    <button class="menu-btn" aria-label="Open menu" aria-expanded="false"><span></span></button>
  </div>
</header>
<nav class="mobile-nav" aria-label="Mobile">{mnav}<a href="contact.html" class="btn btn-primary">Get my free preview {ARROW}</a></nav>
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
      <div><h4>Explore</h4><ul><li><a href="services.html">Services</a></li><li><a href="work.html">Our work</a></li><li><a href="pricing.html">Pricing</a></li><li><a href="process.html">Process</a></li></ul></div>
      <div><h4>Company</h4><ul><li><a href="about.html">About</a></li><li><a href="contact.html">Contact</a></li><li><a href="https://datasparktech.com">datasparktech.com</a></li></ul></div>
      <div><h4>Legal</h4><ul><li><a href="https://datasparktech.com/privacy.html">Privacy</a></li><li><a href="https://datasparktech.com/terms.html">Terms</a></li><li><a href="https://datasparktech.com/accessibility.html">Accessibility</a></li></ul></div>
    </div>
    <div class="foot-big" aria-hidden="true">DataSpark Tech</div>
    <div class="foot-bot"><span>&copy; <span id="yr">2026</span> DataSpark Tech LLC &middot; Dallas, TX</span><span>Websites that get local businesses found.</span></div>
  </div>
</footer>
<div class="mobile-cta"><a href="contact.html" class="btn btn-primary">Get my free preview {ARROW}</a></div>
<script src="assets/js/site.js" defer></script>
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
        <div class="hero-ctas"><a href="contact.html" class="btn btn-primary">Get my free preview {ARROW}</a><a href="pricing.html" class="btn btn-glass">View pricing</a></div>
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
    return f'''<a class="proj reveal" href="{url}" rel="noopener" target="_blank">
  {browser(dom, name, c1, c2, shot)}
  <div class="proj-body"><span class="cat">{cat}</span><h3>{name}</h3><p>{desc}</p><span class="go">Visit live site {ARROW}</span></div>
</a>'''

PLANS = f'''<div class="plans" data-stagger>
  <div class="plan reveal">
    <h3>Starter</h3><div class="for">Pay once. Own it.</div>
    <div class="price">$350<small>one-time</small></div><div class="price-note">Free hosting included</div>
    <ul><li>Up to 5 custom pages</li><li>Mobile-first, fast design</li><li>Click-to-call, quote form &amp; map</li><li>Local SEO foundations</li><li>2 rounds of revisions</li><li>Later edits $40/hr</li></ul>
    <a href="contact.html?plan=starter" class="btn btn-line btn-block">Start with a free preview</a>
  </div>
  <div class="plan hot reveal">
    <span class="tag">Most popular</span>
    <h3>Care</h3><div class="for">$0 down. We handle everything.</div>
    <div class="price">$39<small>/month</small></div><div class="price-note">12-month minimum, then month-to-month</div>
    <ul><li>Everything in Starter</li><li>Managed hosting &amp; SSL</li><li>30 min of edits every month</li><li>Uptime monitoring</li><li>Yearly design refresh</li><li>Priority support</li></ul>
    <a href="contact.html?plan=care" class="btn btn-primary btn-block">Start with a free preview</a>
  </div>
  <div class="plan reveal">
    <h3>Pro</h3><div class="for">For payments &amp; bookings.</div>
    <div class="price">$59<small>/month</small></div><div class="price-note">12-month minimum, then month-to-month</div>
    <ul><li>Everything in Care</li><li>Online payments &amp; deposits (Stripe)</li><li>Online booking calendar</li><li>Pro-grade hosting</li><li>Payouts go straight to you</li></ul>
    <a href="contact.html?plan=pro" class="btn btn-line btn-block">Start with a free preview</a>
  </div>
</div>'''

def faq(items):
    return '<div class="faq">' + ''.join(f'<details class="reveal"><summary>{q}</summary><p>{a}</p></details>' for q,a in items) + '</div>'

FAQ_PRICING = [
 ('Is the preview really free?', 'Yes. We design your site and send a private preview link. If you don&rsquo;t love it, you owe nothing. We just ask you to fill out a short intake form first so we have what we need.'),
 ('What else do I pay for?', 'Only your domain name (like yourbusiness.com), usually $10&ndash;20 per year, registered in your name so you always own it. Pro sites also pay standard card processing fees to Stripe.'),
 ('What&rsquo;s the difference between Starter and Care?', 'Starter is a one-time $350 and the site is yours; later edits are $40/hr. Care is $0 down and $39/month with managed hosting and 30 minutes of edits every month.'),
 ('Why a 12-month minimum on monthly plans?', 'Because we build your site with nothing down. If you cancel early, you can keep the site by paying the balance up to $350, or let it go offline.'),
 ('Can you replace my existing website?', 'Yes. We rebuild it, keep your domain, and switch over only once you approve the new site.'),
 ('Do you work outside Dallas?', 'Yes. We&rsquo;re based in Dallas, TX and work with local businesses across the US. Everything happens online.'),
]

# ------------------------------------------------------------------ pages
PAGES = {}

PAGES['index.html'] = ('DataSpark Tech LLC | High-Quality Websites for Local Businesses',
 'Professional, mobile-first websites for local service businesses. $350 one-time or $39/month. We build your site first; you pay only if you love it. Dallas, TX.',
f'''<section class="dark hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
  <div class="wrap hero-grid">
    <div>
      <span class="pill reveal"><b>New</b> We build it first. You pay only if you love it.</span>
      <h1 class="split-words">Websites that make local businesses look <span class="grad-text">big-league.</span></h1>
      <p class="lead reveal" style="--d:.35s">Agency-quality design, built to win calls and quote requests, from <strong style="color:#fff">$350 one-time</strong> or <strong style="color:#fff">$39/month</strong>. See your finished site before you spend a cent.</p>
      <div class="hero-ctas reveal" style="--d:.5s"><a href="contact.html" class="btn btn-primary">Get my free preview {ARROW}</a><a href="work.html" class="btn btn-glass">See our work</a></div>
      <div class="hero-meta reveal" style="--d:.65s">
        <div><strong>$0</strong>to see your site</div>
        <div><strong>~7 days</strong>to launch</div>
        <div><strong>100%</strong>yours: domain &amp; content</div>
      </div>
    </div>
    <div class="collage reveal zoom" style="--d:.2s">
      <div class="frame a" data-depth="-14">{img('desk', 1400, eager=True)}</div>
      <div class="frame b" data-depth="18">{img('owner', 1000, eager=True)}</div>
      <div class="float-card c1" data-depth="26"><div class="row"><span class="dot">{icon('chat')}</span><div><strong>New quote request</strong><small>From your website &middot; just now</small></div></div></div>
      <div class="float-card c2" data-depth="-22"><small>Monthly site visitors</small><strong style="font-size:18px">Trending up</strong><div class="bars"><i style="height:30%"></i><i style="height:45%"></i><i style="height:40%"></i><i style="height:62%"></i><i style="height:74%"></i><i style="height:100%"></i></div></div>
      <div class="float-card c3" data-depth="12"><div class="row"><span style="color:#facc15;letter-spacing:2px">★★★★★</span><small style="margin:0">Reviews front &amp; center</small></div></div>
    </div>
  </div>
</section>

<div class="marquee" aria-label="Industries we serve"><div class="track">{"".join(f"<span>{x}</span>" for x in ["Plumbers","HVAC","Electricians","Roofers","Landscapers","Salons &amp; barbers","Auto repair","Cleaners","Pest control","Restaurants","Contractors","Fitness","Consultants","Photographers"]*2)}</div></div>

<section class="sec">
  <div class="wrap">
    <div class="sec-head center">
      <span class="kicker reveal">Why DataSpark Tech</span>
      <h2 class="split-words">Premium work. <span class="grad-text">Small-business price.</span></h2>
      <p class="reveal">Most local businesses are stuck choosing between a $5,000 agency and a DIY builder that eats their weekends. We built a third option.</p>
    </div>
    <div class="grid-3" data-stagger>
      <div class="card reveal"><div class="ic">{icon('eye')}</div><h3>See it before you pay</h3><p>We design your full site first and send a private preview. If it isn&rsquo;t right, you walk away. No invoice, no awkward call.</p></div>
      <div class="card reveal"><div class="ic">{icon('phone')}</div><h3>Built to make the phone ring</h3><p>Click-to-call buttons, quote forms and clear service pages, designed around what your customers do on their phones.</p></div>
      <div class="card reveal"><div class="ic">{icon('search')}</div><h3>Ready for Google</h3><p>Local SEO foundations on every site: service-area pages, business schema, fast load times and Google Business Profile alignment.</p></div>
      <div class="card reveal"><div class="ic">{icon('bolt')}</div><h3>Live in about a week</h3><p>Our proven build process takes you from first message to a live site on your domain in roughly 7 days.</p></div>
      <div class="card reveal"><div class="ic">{icon('shield')}</div><h3>You own everything</h3><p>Your domain is registered in your name and your content is yours. No hostage situations, ever.</p></div>
      <div class="card reveal"><div class="ic">{icon('chat')}</div><h3>Real people, fast edits</h3><p>Need new hours, a photo or a service added? Care and Pro plans include edits every month.</p></div>
    </div>
  </div>
</section>

<section class="sec tint">
  <div class="wrap">
    <div class="feature-row">
      <div class="media clip">{img('lawn', 1400)}<span class="badge"><i></i> Site live &middot; getting calls</span></div>
      <div>
        <span class="kicker reveal">Built for service businesses</span>
        <h2 class="split-words">Your best work deserves a website that shows it off.</h2>
        <p class="reveal">You&rsquo;re great at what you do. We make sure customers can see it in five seconds on their phone, then tap to call.</p>
        <ul class="ticks" data-stagger><li class="reveal">Your services, service areas and reviews, front and center</li><li class="reveal">One-tap calling and a quote form that lands in your inbox</li><li class="reveal">Photos of your real work, not generic templates</li></ul>
        <a href="services.html" class="btn btn-primary reveal">Explore services {ARROW}</a>
      </div>
    </div>
    <div class="feature-row flip">
      <div class="media clip">{img('barber', 1400)}<span class="badge"><i></i> Online booking enabled</span></div>
      <div>
        <span class="kicker reveal">Bookings &amp; payments</span>
        <h2 class="split-words">Take bookings and payments while you work.</h2>
        <p class="reveal">On our Pro plan, customers can book appointments or pay deposits right from your site. Money goes straight to your own Stripe account.</p>
        <a href="pricing.html" class="btn btn-line reveal">Compare plans {ARROW}</a>
      </div>
    </div>
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <div class="split-head">
      <div class="sec-head"><span class="kicker reveal">Selected work</span><h2 class="split-words">Sites we&rsquo;ve designed and built.</h2></div>
      <a href="work.html" class="btn btn-line reveal">View all work {ARROW}</a>
    </div>
    <div class="work-grid" data-stagger>{"".join(proj_card(p,i) for i,p in enumerate(PROJECTS))}</div>
  </div>
</section>

<section class="dark sec">
  <div class="aurora" aria-hidden="true" style="opacity:.5"><i></i><i></i><i></i></div>
  <div class="wrap">
    <div class="sec-head center"><span class="kicker reveal">How it works</span><h2 class="split-words">From hello to live in four simple steps.</h2></div>
    <div class="stats" data-stagger>
      <div class="stat reveal"><strong class="grad-text">01</strong><span><b style="color:#fff">Tell us about you.</b> A 10-minute intake form: services, area, photos, reviews.</span></div>
      <div class="stat reveal"><strong class="grad-text">02</strong><span><b style="color:#fff">Get your preview.</b> Your full site on a private link within about 3 days.</span></div>
      <div class="stat reveal"><strong class="grad-text">03</strong><span><b style="color:#fff">Fine-tune it.</b> Two rounds of revisions until it feels exactly right.</span></div>
      <div class="stat reveal"><strong class="grad-text">04</strong><span><b style="color:#fff">Go live.</b> Approve, pick a plan, and we launch on your domain.</span></div>
    </div>
    <p class="reveal" style="text-align:center;margin-top:44px"><a href="process.html" class="btn btn-glass">See the full process {ARROW}</a></p>
  </div>
</section>

<section class="sec tint">
  <div class="wrap">
    <div class="sec-head center"><span class="kicker reveal">Simple pricing</span><h2 class="split-words">Agency quality without the agency invoice.</h2><p class="reveal">Every plan starts with a free preview. You only pay once you&rsquo;ve seen your site and love it.</p></div>
    {PLANS}
  </div>
</section>

<section class="sec">
  <div class="wrap">
    <div class="sec-head center"><span class="kicker reveal">FAQ</span><h2 class="split-words">Questions owners ask us.</h2></div>
    {faq(FAQ_PRICING[:4])}
  </div>
</section>
{CTA}''')

PAGES['services.html'] = ('Services | DataSpark Tech LLC Website Design & Local SEO',
 'Website design, local SEO, Google Business Profile setup, online payments and booking, and managed hosting for local businesses.',
page_hero('Services', 'Everything your business needs to <span class="grad-text">win online.</span>',
 'Design, search visibility, bookings and ongoing care, handled by one team so you can get back to running your business.') + f'''
<section class="sec">
  <div class="wrap">
    <div class="feature-row" id="design">
      <div class="media clip">{img('desk', 1400)}</div>
      <div>
        <span class="kicker reveal">01 &middot; Website design</span>
        <h2 class="split-words">Custom websites that look as good as your work.</h2>
        <p class="reveal">No cookie-cutter templates. We design around your brand, your services and your customers, then build it to load fast on every phone.</p>
        <ul class="ticks" data-stagger><li class="reveal">Up to 5 custom pages: Home, Services, About, Reviews, Contact</li><li class="reveal">Mobile-first layouts with one-tap calling</li><li class="reveal">Quote and contact forms delivered to your inbox</li><li class="reveal">Your logo, colors and real photos</li></ul>
      </div>
    </div>
    <div class="feature-row flip" id="seo">
      <div class="media clip">{img('phone', 1400)}</div>
      <div>
        <span class="kicker reveal">02 &middot; Local SEO</span>
        <h2 class="split-words">Show up when neighbors search for what you do.</h2>
        <p class="reveal">Every site ships with the technical groundwork Google looks for when ranking local businesses.</p>
        <ul class="ticks" data-stagger><li class="reveal">Service and city-specific page titles and descriptions</li><li class="reveal">LocalBusiness schema markup and XML sitemap</li><li class="reveal">Consistent name, address and phone with your Google profile</li><li class="reveal">Google Search Console setup at launch</li></ul>
      </div>
    </div>
    <div class="feature-row" id="payments">
      <div class="media clip">{img('barber', 1400)}</div>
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
  <a class="btn btn-primary" href="{p[0]}" rel="noopener" target="_blank">Visit {p[1]} {ARROW}</a></div>
</article>''' for p in PROJECTS)

PAGES['work.html'] = ('Our Work | DataSpark Tech LLC',
 'Live websites designed and built by DataSpark Tech LLC, including HRGrove, MyHealthyGlucose and Little India Kitchen.',
page_hero('Work', 'Real sites. <span class="grad-text">Real businesses.</span>',
 'A selection of live projects designed and built by DataSpark Tech LLC, from SaaS and health apps to local food marketplaces.') + f'''
<section class="sec tint"><div class="wrap">{cases}</div></section>
<section class="sec">
  <div class="wrap">
    <div class="feature-row">
      <div class="media clip">{img('owner', 1400)}</div>
      <div>
        <span class="kicker reveal">Your business here</span>
        <h2 class="split-words">Your site could be our next showcase.</h2>
        <p class="reveal">We&rsquo;re growing our portfolio of local service businesses. Get a free preview of your new site with zero commitment.</p>
        <a href="contact.html" class="btn btn-primary reveal">Get my free preview {ARROW}</a>
      </div>
    </div>
  </div>
</section>
{CTA}''')

PAGES['pricing.html'] = ('Pricing | DataSpark Tech LLC Websites from $350',
 'Simple website pricing for local businesses: $350 one-time, $39/month Care, or $59/month Pro with payments and booking. Free preview first.',
page_hero('Pricing', 'Simple pricing. <span class="grad-text">Zero risk.</span>',
 'Pick a plan after you&rsquo;ve seen your finished site. Every plan includes design, mobile optimization and local SEO foundations.') + f'''
<section class="sec tint">
  <div class="wrap">
    {PLANS}
    <p class="reveal" style="text-align:center;margin-top:30px;color:var(--ink-soft)">You pay for your own domain name (usually $10&ndash;20/year), registered in your name.</p>
    <div class="sec-head center" style="margin:90px auto 0"><span class="kicker reveal">Add-ons</span><h2 class="split-words" style="font-size:clamp(28px,3.4vw,42px)">Optional extras</h2></div>
    <div class="addons" data-stagger>
      <div class="addon reveal"><b>$50</b><span>Extra page beyond 5</span></div>
      <div class="addon reveal"><b>$75</b><span>Simple text logo</span></div>
      <div class="addon reveal"><b>$75</b><span>Google Business Profile setup</span></div>
      <div class="addon reveal"><b>$100</b><span>Rush 48-hour preview</span></div>
    </div>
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
PAGES['process.html'] = ('Our Process | DataSpark Tech LLC',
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
      <div class="media clip">{img('board', 1400)}</div>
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

PAGES['about.html'] = ('About | DataSpark Tech LLC',
 'DataSpark Tech LLC is a Dallas, TX technology company building high-quality, affordable websites for local businesses.',
page_hero('About', 'Big-agency craft for <span class="grad-text">Main Street businesses.</span>',
 'DataSpark Tech LLC is a Dallas-based technology company. We build software, apps and websites, and we believe every local business deserves a site it&rsquo;s proud of.') + f'''
<section class="sec">
  <div class="wrap">
    <div class="feature-row">
      <div class="media clip">{img('team', 1400)}</div>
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

PAGES['contact.html'] = ('Get a Free Website Preview | DataSpark Tech LLC',
 'Request a free website preview from DataSpark Tech LLC. We design your site first; you pay only if you love it.',
page_hero('Contact', 'Let&rsquo;s build your <span class="grad-text">free preview.</span>',
 'Tell us a little about your business. We&rsquo;ll reply within one business day with next steps and a short intake form.') + f'''
<section class="sec">
  <div class="wrap contact-grid">
    <div>
      <div class="info-card reveal"><h3>Email us</h3><p><a href="mailto:{EMAIL}">{EMAIL}</a></p></div>
      <div class="info-card reveal"><h3>Where we are</h3><p>Dallas, Texas. Serving local businesses across the US.</p></div>
      <div class="info-card reveal"><h3>What happens next</h3><p>1. We reply within one business day.<br>2. You fill out a 10-minute intake form.<br>3. Your free preview arrives in about 3 days.</p></div>
      <div class="media clip reveal" style="aspect-ratio:4/3;margin-top:8px">{img('monitor', 1000)}</div>
    </div>
    <form id="lead-form" class="form reveal right">
      <div class="row">
        <label>Your name<input name="name" required autocomplete="name"></label>
        <label>Business name<input name="business" required autocomplete="organization"></label>
      </div>
      <div class="row">
        <label>Email<input name="email" type="email" required autocomplete="email"></label>
        <label>Phone (optional)<input name="phone" type="tel" autocomplete="tel"></label>
      </div>
      <div class="row">
        <label>Type of business<input name="type" placeholder="e.g. Plumbing, salon, restaurant"></label>
        <label>Plan you&rsquo;re interested in
          <select name="plan" id="f-plan"><option>Not sure yet</option><option>Starter ($350 one-time)</option><option>Care ($39/month)</option><option>Pro ($59/month)</option></select>
        </label>
      </div>
      <label>Current website or Google listing (optional)<input name="site" placeholder="https://"></label>
      <label>Anything else we should know?<textarea name="message" placeholder="Services, service area, what you want your site to do..."></textarea></label>
      <button class="btn btn-primary btn-block" type="submit">Request my free preview {ARROW}</button>
      <p class="note">This opens your email app with your details filled in. Or email <a href="mailto:{EMAIL}" style="color:var(--violet)">{EMAIL}</a> directly. No payment info needed.</p>
      <div class="done" role="status">Thanks! Your email app should open with your request. If it doesn&rsquo;t, email {EMAIL}.</div>
    </form>
  </div>
</section>
<section class="sec tint"><div class="wrap"><div class="sec-head center"><span class="kicker reveal">FAQ</span><h2 class="split-words">Before you reach out.</h2></div>{faq(FAQ_PRICING)}</div></section>''')

# ------------------------------------------------------------------ write
for name, (title, desc, body) in PAGES.items():
    with open(os.path.join(OUT, name), 'w') as f: f.write(layout(name, title, desc, body))
with open(os.path.join(OUT, 'sitemap.xml'), 'w') as f:
    f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
            ''.join(f'  <url><loc>{DOMAIN}/{"" if n=="index.html" else n}</loc></url>\n' for n in PAGES) + '</urlset>\n')
with open(os.path.join(OUT, 'robots.txt'), 'w') as f: f.write(f'User-agent: *\nAllow: /\nSitemap: {DOMAIN}/sitemap.xml\n')
with open(os.path.join(OUT, 'CNAME'), 'w') as f: f.write('websites.datasparktech.com\n')
with open(os.path.join(OUT, '404.html'), 'w') as f:
    f.write(layout('404.html', 'Page not found | DataSpark Tech LLC', 'Page not found.', page_hero('404', 'This page <span class="grad-text">wandered off.</span>', 'Let&rsquo;s get you back on track.', f'<p class="reveal" style="--d:.4s;margin-top:30px"><a href="index.html" class="btn btn-primary">Back to home {ARROW}</a></p>')))
print('Built', len(PAGES) + 1, 'pages ->', OUT)
