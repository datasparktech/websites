# Pricing and About pages in the new homepage style (dark, glowing, 3D touches). Executed by build.py after home2.py.
# Uses only facts already on the site and prices from the price list (PS()).

def _chk(t): return f'<li>{CHECK}<span>{t}</span></li>'

def _plan(cls, name, tag, price_m, unit_m, note_m, feats, cta, href, price_y=None, unit_y=None, note_y=None, badge=''):
    yr = f' data-y="{price_y}" data-yu="{unit_y}" data-yn="{A(note_y)}" data-m="{price_m}" data-mu="{unit_m}" data-mn="{A(note_m)}"' if price_y else ''
    return f'''<article class="p2-plan {cls}" data-tilt{yr}>
  {f'<span class="p2-badge">{badge}</span>' if badge else ''}
  <h3>{name}</h3><p class="p2-for">{tag}</p>
  <div class="p2-price"><b data-price>{price_m}</b><small data-unit>{unit_m}</small></div><p class="p2-note" data-note>{note_m}</p>
  <ul>{''.join(_chk(f) for f in feats)}</ul>
  <a href="{href}" class="btn {'btn-primary' if 'hot' in cls else 'btn-glass'} btn-block">{cta}</a>
</article>'''

_tail = PAGES['pricing.html'][2]
_tail = _tail[_tail.index(CTA) + len(CTA):] if CTA in _tail else ''   # "More services, priced up front" block added by svc.py

PRICING2 = page_hero('Pricing', 'Simple pricing. <span class="grad-text">Zero risk.</span>',
 'Pick a plan after you&rsquo;ve seen your finished site. Every plan includes design, mobile optimization and local SEO foundations.') + f'''
<div class="p2">
<section class="p2-sec p2-offers"><div class="wrap p2-offer-grid">
  <a class="p2-offer reveal" href="free-website.html" data-tilt><span class="p2-chip mint">DFW only &middot; 10 spots</span><b>Free custom website for local businesses</b><span>No plan, no contract. Free hosting on our address. Pay only if you want your own domain.</span><em>Apply now {ARROW}</em></a>
  <a class="p2-offer hot reveal" href="flash-sale.html" data-sale-end="2026-12-31T23:59:59-06:00" data-tilt><span class="p2-chip amber">Flash sale &middot; ends Dec 31</span><b>Website, domain &amp; hosting for {PS('flash')}</b><span>Custom build plus domain, hosting, SSL and security for your first year. Then $17.99/year domain renewal plus a hosting plan.</span><em>See the deal {ARROW}</em></a>
</div></section>

<section class="p2-sec p2-plans" id="plans"><div class="wrap">
  <div class="p2-head"><span class="kicker reveal">Plans</span><h2 class="reveal">See it first. <span class="grad-text">Then choose.</span></h2>
    <p class="sub reveal">Every plan starts with a free preview of your finished site. You only pay once you love it.</p>
    <div class="p2-toggle reveal" role="group" aria-label="Billing"><button type="button" data-bill="m" aria-pressed="true">Monthly</button><button type="button" data-bill="y" aria-pressed="false">Yearly <em>2 months free</em></button></div></div>
  <div class="p2-plan-grid">
    {_plan('', 'Starter', 'Pay once. Own it.', PS('starter'), 'one-time', 'Free hosting included', ['Up to 5 custom pages', 'Mobile-first, fast design', 'Click-to-call, quote form &amp; map', 'Local SEO foundations', '2 rounds of revisions', 'Later edits $40/hr'], 'Start with a free preview', 'preview.html?plan=starter')}
    {_plan('hot', 'Care', '$0 down. We handle everything.', PS('care'), '/month', '12-month minimum, then month-to-month', ['Everything in Starter', 'Managed hosting &amp; SSL', '30 min of edits every month', 'Uptime monitoring', 'Yearly design refresh', 'Priority support'], 'Start with a free preview', 'preview.html?plan=care', PS('care_year'), '/year', 'Paid yearly, plus tax. Choose yearly at checkout.', 'Most popular')}
    {_plan('', 'Pro', 'For payments &amp; bookings.', PS('pro'), '/month', '12-month minimum, then month-to-month', ['Everything in Care', 'Online payments &amp; deposits (Stripe)', 'Online booking calendar', 'AI chat assistant included', 'Pro-grade hosting', 'Payouts go straight to you'], 'Start with a free preview', 'preview.html?plan=pro', PS('pro_year'), '/year', 'Paid yearly, plus tax. Choose yearly at checkout.')}
  </div>
  <p class="p2-fine reveal">Domain: get your own on <a href="https://domain.datasparktech.com">DataSpark Domains</a> from $17.99/year for .com (or anywhere you like), or we register and manage it for you for $30/year. Always in your business name. All plans are subject to our <a href="terms.html">Terms &amp; Conditions</a>.</p>
</div></section>

<section class="p2-sec p2-small"><div class="wrap">
  <div class="p2-head"><span class="kicker reveal">On a tighter budget?</span><h2 class="reveal">Start from a ready-made design.</h2></div>
  <div class="p2-small-grid">
    <a class="p2-tpl reveal" href="templates.html#premium" data-tilt><span class="p2-chip gold">Premium</span><b>{PS('premium_template')} one-time</b><span>Or free with yearly hosting ({PS('template_year')}/year). 25 multi-page designs made for one kind of business, with 3D effects and booking built in.</span><em>See premium templates {ARROW}</em></a>
    <a class="p2-tpl reveal" href="templates.html#free" data-tilt><span class="p2-chip">Free</span><b>{PS('template')}/month hosting</b><span>The template is free and we set it up for you. 15 professional designs with fast mobile pages. 12-month minimum.</span><em>See free templates {ARROW}</em></a>
  </div>
</div></section>

<section class="p2-sec p2-compare"><div class="wrap">
  <div class="p2-head"><span class="kicker reveal">Compare</span><h2 class="reveal">How we stack up.</h2></div>
  <div class="p2-table-wrap reveal"><table class="p2-table">
    <thead><tr><th></th><th class="us">DataSpark Tech</th><th>Typical agency</th><th>DIY site builder</th></tr></thead>
    <tbody>
      <tr><td>Upfront cost</td><td class="us">$0 &ndash; {PS('starter')}</td><td>$2,000 &ndash; $10,000</td><td>$0</td></tr>
      <tr><td>Who builds it</td><td class="us">We do</td><td>They do</td><td>You do</td></tr>
      <tr><td>See it before you pay</td><td class="us">Yes</td><td>Rarely</td><td>&mdash;</td></tr>
      <tr><td>Time to launch</td><td class="us">About 7 days</td><td>4&ndash;12 weeks</td><td>Your nights &amp; weekends</td></tr>
      <tr><td>Local SEO setup</td><td class="us">Included</td><td>Often extra</td><td>Up to you</td></tr>
      <tr><td>Ongoing edits</td><td class="us">Included on Care &amp; Pro</td><td>Hourly billing</td><td>Up to you</td></tr>
    </tbody></table></div>
</div></section>

<section class="p2-sec p2-addons"><div class="wrap">
  <div class="p2-head"><span class="kicker reveal">Add-ons</span><h2 class="reveal">Optional extras.</h2></div>
  <div class="p2-addon-grid">{''.join(f'<div class="p2-addon reveal"><b>{p}</b><span>{t}</span></div>' for p, t in [
    (PS('extra_page'), 'Extra page beyond 5'), (PS('logo'), 'Simple text logo'), (PS('brand_starter'), '<a href="branding.html">Logo &amp; brand starter kit</a>'),
    (PS('gbp'), 'Google Business Profile setup'), (PS('gbp_care') + '/mo', '<a href="google-business-profile-management.html">Google Profile care</a>'), (PS('rush'), 'Rush 48-hour preview'),
    (PS('assistant') + '/mo', 'AI chat assistant (free with Pro)'), ('$5/user/mo', 'Business email (Zoho Mail)'), ('$12/user/mo', 'Google Workspace or Microsoft 365 email')])}</div>
  <div class="p2-feature-grid">
    <div class="p2-feature reveal"><span class="p2-chip">New</span><h3>An AI assistant for your website</h3><p>It answers your visitors 24/7 about your services, prices and hours, only talks about your business, and sends you their name and number when they want a quote. {PS('assistant')}/month, or included free with the Pro plan.</p><a href="demos/plumbing/">Try it on our demo plumbing site {ARROW}</a></div>
    <div class="p2-feature reveal"><h3>Email that matches your website</h3><p>you@yourbusiness.com instead of a Gmail address. Pick Zoho Mail ($5 per user a month), Google Workspace or Microsoft 365 ($12 per user a month). We set up the mailboxes, the DNS records and your phone for free, and bill monthly with no contract.</p><a href="contact.html?topic=business-email">Ask us to set up email {ARROW}</a></div>
  </div>
</div></section>

<section class="p2-sec p2-faq"><div class="wrap">
  <div class="p2-head"><span class="kicker reveal">FAQ</span><h2 class="reveal">Pricing questions, answered.</h2></div>
  {faq(FAQ_PRICING)}
</div></section>
</div>
{CTA}{_tail}'''
PAGES['pricing.html'] = (PAGES['pricing.html'][0], PAGES['pricing.html'][1], PRICING2)

# ---------------------------------------------------------------- About
_stack = ['plumbing', 'salon', 'restaurant', 'landscaping']
ABOUT2 = page_hero('About', 'Big-agency craft for <span class="grad-text">Main Street businesses.</span>',
 'DataSpark Tech LLC is a Dallas-based technology company. We build software, apps and websites, and we believe every local business deserves a site it&rsquo;s proud of.') + f'''
<div class="p2">
<section class="p2-sec ab-story"><div class="wrap ab-story-grid">
  <div>
    <span class="kicker reveal">Our story</span>
    <h2 class="reveal">We saw great businesses with websites <span class="grad-text">holding them back.</span></h2>
    <p class="reveal">Talented plumbers, stylists and cooks were losing customers to competitors with better websites, because a good site cost thousands or ate their weekends.</p>
    <p class="reveal">So we built a better way: a streamlined studio process, modern tools and a promise that you see your finished site before you pay anything.</p>
    <a href="templates.html" class="btn btn-glass reveal">See our designs {ARROW}</a>
  </div>
  <div class="ab-stack" id="ab-stack" aria-hidden="true">{''.join(f'<div class="ab-card" style="--k:{i}"><div class="ab-bar"><i></i><i></i><i></i></div><img src="assets/img/templates/{k}.jpg" alt="" width="1200" height="656" loading="lazy" decoding="async"></div>' for i, k in enumerate(_stack))}</div>
</div></section>

<section class="p2-sec ab-nums"><div class="wrap ab-num-grid">
  {''.join(f'<div class="ab-num reveal"><b>{n}</b><span>{t}</span></div>' for n, t in [('25', 'premium templates, each made for one kind of business'), ('15', 'free templates, set up for you'), ('12', 'services under one roof'), ('~7 days', 'typical time from hello to live')])}
</div></section>

<section class="p2-sec ab-values"><div class="wrap">
  <div class="p2-head"><span class="kicker reveal">What we stand for</span><h2 class="reveal">Four promises we keep.</h2></div>
  <div class="ab-value-grid">
    {''.join(f'<div class="ab-value reveal" data-tilt><span class="sv-ic">{icon(ic)}</span><h3>{h}</h3><p>{p}</p></div>' for ic, h, p in [
      ('eye', 'Show, don&rsquo;t sell', 'We build first and let the work speak. No pressure, no contracts until you love it.'),
      ('card', 'Honest pricing', 'Flat, published prices. No surprise invoices, no hidden fees.'),
      ('shield', 'You own it', 'Your domain and content are always in your name.'),
      ('bolt', 'Built to perform', 'Every design decision is aimed at one thing: more calls and customers for you.')])}
  </div>
</div></section>

<section class="p2-sec ab-div"><div class="wrap">
  <div class="p2-head"><span class="kicker reveal">One company, three teams</span><h2 class="reveal">Backed by a full <span class="grad-text">technology company.</span></h2>
    <p class="sub reveal">When your business is ready for more, we can grow with you.</p></div>
  <div class="ab-div-grid">
    <a class="ab-divc reveal" href="services.html" data-tilt><span class="sv-ic">{icon('design')}</span><h3>Websites &amp; marketing</h3><p>Custom sites, premium templates, local SEO, booking, reviews and AI chat for local businesses.</p><em>Our services {ARROW}</em></a>
    <a class="ab-divc reveal" href="https://datasparktech.com" data-tilt><span class="sv-ic">{icon('bolt')}</span><h3>Software &amp; AI</h3><p>Custom software, AI-powered automation and apps for businesses that have outgrown spreadsheets.</p><em>datasparktech.com {ARROW}</em></a>
    <a class="ab-divc reveal" href="https://domain.datasparktech.com" data-tilt><span class="sv-ic">{icon('shield')}</span><h3>Domains &amp; hosting</h3><p>Domain names, business email, hosting and servers, all in your name.</p><em>DataSpark Domains {ARROW}</em></a>
  </div>
</div></section>
</div>
{CTA}'''
PAGES['about.html'] = (PAGES['about.html'][0], PAGES['about.html'][1], ABOUT2)
