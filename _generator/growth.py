# Growth pages for websites.datasparktech.com: local SEO (industries + DFW cities), free audit tool,
# blog, referral program, book a call, demo sites, comparison, privacy policy. Executed by build.py.
SUPA_URL = 'https://toptsrkvtjckqjeiplfa.supabase.co'
SUPA_KEY = 'sb_publishable_lBhvNR5RXAWnSq1cJAeiFQ_TJJDtO-u'

def hp(): return '<input type="text" name="_hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">'
def lead_form(fid, source, fields, button, success_title, success_text, subject):
    return f'''<form id="{fid}" class="form lead-form" data-endpoint="{FORM_ENDPOINT}" data-kind="{source}" novalidate>
  <input type="hidden" name="_subject" value="{A(subject)}">{hp()}<input type="text" name="_honey" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
  <div class="fgrid">{fields}</div>
  <button type="submit" class="btn btn-primary">{button} {ARROW}</button>
  <p class="form-msg" role="status" aria-live="polite"></p>
</form>
<div class="form-success" id="{fid}-ok" hidden><div class="ok-ic">{icon('shield')}</div><h3>{success_title}</h3><p>{success_text}</p></div>'''

# ---------------- industries ----------------
INDUSTRIES = [
 ('plumbers','Plumbers','plumbing','Emergency calls come from phones at the worst moments. Your site has to load fast, show your number big and prove you&rsquo;re licensed.',
  ['Tap-to-call header and sticky mobile call bar','Emergency service and same-day messaging','Service pages for leaks, drains, water heaters','License, insurance and upfront-pricing badges','Service-area pages for every city you cover','Quote request form that texts like a conversation']),
 ('hvac','HVAC Companies','HVAC','Peak seasons are short. When the AC dies in a Texas July, homeowners call the first company that looks trustworthy and answers.',
  ['Seasonal banners for AC tune-ups and heating checks','Financing and maintenance-plan pages','Brand and equipment pages (Trane, Carrier, Lennox...)','Online booking for tune-ups','Reviews from Google front and center','Fast load times on mobile data']),
 ('roofers','Roofing Contractors','roofing','Roofing jobs are big-ticket and storm-driven. Homeowners compare three roofers online before they call any of them.',
  ['Before/after project gallery','Storm and insurance claim help pages','Free inspection request form','Material and warranty explainers','Financing options page','Neighborhood and city project pages']),
 ('landscapers','Landscapers & Lawn Care','landscaping','Lawn care is recurring revenue. Your site should sell the monthly plan, not just the one-time cleanup.',
  ['Weekly and monthly plan pricing cards','Seasonal services (aeration, leaf removal, holiday lights)','Photo gallery of your best yards','Quote form with lot size and service picker','Service-area map','Online payments for recurring clients (Pro)']),
 ('cleaning','Cleaning Services','cleaning','Clients book cleaners on trust. Clear pricing, background-check badges and easy booking win the job.',
  ['Instant-estimate style booking form','Residential, move-out and commercial pages','Trust badges: insured, bonded, background-checked','Recurring plan options','Online booking and deposits (Pro)','Reviews and before/after photos']),
 ('salons','Salons & Barbershops','salon','Your chair time is your inventory. Every empty slot is lost money, so booking has to be one tap.',
  ['Online booking linked to your calendar (Pro)','Service menu with prices and durations','Stylist and barber profiles','Instagram-style gallery','Gift card and deposit payments (Pro)','Google Maps directions and hours']),
 ('restaurants','Restaurants & Food Trucks','restaurant','Hungry people decide in seconds. Menu, hours, location and ordering must be impossible to miss.',
  ['Mobile-first menu (no PDFs)','Order online and delivery app links','Hours, map and parking info','Catering and private event inquiry forms','Specials and events section','Food-truck schedule and location updates']),
 ('auto-repair','Auto Repair Shops','auto repair','Drivers want to know you&rsquo;re honest before they hand over the keys. Your site should earn that trust before they call.',
  ['Service pages (brakes, AC, diagnostics, oil changes)','Appointment request form','Warranty and certifications (ASE)','Make and model specialties','Reviews and shop photos','Directions, hours and loaner/shuttle info']),
 ('dental-clinics','Dentists & Clinics','clinic','Patients choose providers who feel modern, clear and easy to book. Insurance info and new-patient steps matter most.',
  ['New patient page and online forms','Insurance and payment options','Service pages for each treatment','Provider bios with photos','Appointment requests and reminders','Accessible, ADA-minded design']),
 ('contractors','General Contractors & Remodelers','contractor','Remodeling is a big decision. Homeowners hire the contractor whose portfolio and process make them feel safe.',
  ['Project portfolio by type (kitchens, baths, additions)','Step-by-step process page','Free estimate request with photo notes','Licensing, insurance and warranty info','Financing options','Reviews and project testimonials']),
]
exec(open(os.path.join(SRC, 'local.py')).read())
def ind_page(i):
    slug, name, word, pain, feats = i
    others = ''.join(f'<li><a href="websites-for-{x[0]}.html">Websites for {x[1]}</a></li>' for x in INDUSTRIES if x[0] != slug)[:2000]
    cities = ''.join(f'<a class="chip" href="web-design-{c[0]}-tx.html">{c[1]}</a>' for c in CITIES)
    body = page_hero('<a href="industries.html">Industries</a> &nbsp;/&nbsp; ' + name, f'Websites for <span class="grad-text">{name.lower()}</span> that win jobs.',
      f'Professional {word} websites from $350 one-time or $39/month, built in about a week. See your finished site free before you pay anything.',
      f'<div class="hero-ctas reveal" style="--d:.45s"><a href="preview.html?industry={slug}" class="btn btn-primary">Get my free {word} website preview {ARROW}</a><a href="demos.html" class="btn btn-glass">See demo sites</a></div>') + f'''
<section class="sec"><div class="wrap">
  <div class="feature-row">
    <div><span class="kicker reveal">The challenge</span><h2 class="split-words">What {name.lower()} need from a website</h2><p class="reveal">{pain}</p>
      <p class="reveal">We build sites for {name.lower()} around one goal: turning visitors into calls, bookings and quote requests.</p></div>
    <div class="card reveal"><h3>Included on every {word} site</h3><ul class="ticks">{''.join(f'<li>{f}</li>' for f in feats)}</ul></div>
  </div>
</div></section>
<section class="sec tint"><div class="wrap narrow"><div class="sec-head"><h2 class="split-words">What makes a great {word} website</h2></div><div class="prose reveal">{IND_GUIDE[slug][0]}</div></div></section>
<section class="sec"><div class="wrap">
  <div class="sec-head center"><span class="kicker reveal">Simple pricing</span><h2 class="split-words">Choose what fits your business</h2></div>
  {PLANS}
</div></section>
<section class="sec tint"><div class="wrap">
  <div class="sec-head center"><span class="kicker reveal">Serving DFW and beyond</span><h2 class="split-words">{name} websites across Dallas&ndash;Fort Worth</h2></div>
  <div class="chips reveal" style="justify-content:center">{cities}</div>
</div></section>
<section class="sec"><div class="wrap"><div class="sec-head center"><h2 class="split-words">Questions from {name.lower()}</h2></div>
{faq(IND_GUIDE[slug][1] + [(f'How much does a website for {name.lower()} cost?', 'Starter is $350 one-time. Care is $39/month with hosting, updates and monthly edits. Pro is $59/month and adds online payments and booking. You pay only after you approve a free preview.'),
      ('How long does it take?', 'Most sites go live in about 7 days after we receive your details.'),
      ('Will it show up on Google?', 'Every site includes local SEO basics: city and service pages, business schema markup, fast load times and alignment with your Google Business Profile.'),
      ('Do I own it?', 'Yes. Your domain and content are yours, and the site transfers to you once it&rsquo;s paid in full.')])}
<div class="sec-head center" style="margin-top:40px"><h3>Other industries we serve</h3></div><ul class="link-cols">{others}</ul>
</div></section>
{CTA}'''
    return (f'Websites for {name} | From $350 | DataSpark Tech LLC', f'Professional websites for {name.lower()}: mobile-first, Google-ready and built to win calls. From $350 or $39/mo. Free preview first. Dallas, TX.', body)

# ---------------- cities ----------------
CITIES = [
 ('dallas','Dallas','Dallas County','Deep Ellum, Uptown, Oak Cliff, Lake Highlands'),
 ('fort-worth','Fort Worth','Tarrant County','Downtown, the Near Southside, Alliance, Westover Hills'),
 ('plano','Plano','Collin County','Legacy West, Downtown Plano, Willow Bend'),
 ('irving','Irving','Dallas County','Las Colinas, Valley Ranch, Downtown Irving'),
 ('arlington','Arlington','Tarrant County','the Entertainment District, Downtown, South Arlington'),
 ('frisco','Frisco','Collin and Denton Counties','The Star, Frisco Square, Stonebriar'),
 ('garland','Garland','Dallas County','Downtown Garland, Firewheel, Lake Ray Hubbard'),
 ('mckinney','McKinney','Collin County','Historic Downtown, Craig Ranch, Stonebridge'),
 ('richardson','Richardson','Dallas and Collin Counties','the Telecom Corridor, CityLine, Canyon Creek'),
 ('carrollton','Carrollton','Dallas, Denton and Collin Counties','Downtown Carrollton, Castle Hills, Josey Ranch'),
]
def city_page(c):
    slug, name, county, hoods = c
    inds = ''.join(f'<a class="chip" href="websites-for-{i[0]}.html">{i[1]}</a>' for i in INDUSTRIES)
    near = ''.join(f'<a class="chip" href="web-design-{x[0]}-tx.html">{x[1]}</a>' for x in CITIES if x[0] != slug)
    body = page_hero('<a href="areas.html">Areas</a> &nbsp;/&nbsp; ' + name, f'Website design in <span class="grad-text">{name}, TX</span>',
      f'Affordable, agency-quality websites for {name} small businesses. From $350 one-time or $39/month, with a free preview before you pay.',
      f'<div class="hero-ctas reveal" style="--d:.45s"><a href="preview.html?city={slug}" class="btn btn-primary">Get my free preview {ARROW}</a><a href="audit.html" class="btn btn-glass">Free website audit</a></div>') + f'''
<section class="sec"><div class="wrap">
  <div class="feature-row">
    <div><span class="kicker reveal">Local web design</span><h2 class="split-words">Helping {name} businesses get found</h2>
      <p class="reveal">Whether you serve customers in {hoods} or across {county}, your website is often the first impression. We build fast, mobile-first sites designed to rank in local search and turn visits into calls.</p>
      <p class="reveal">DataSpark Tech LLC is based in Dallas, so we know the DFW market, and every project happens online, so there&rsquo;s nothing to schedule around.</p>
      <a href="preview.html?city={slug}" class="btn btn-primary reveal">Start my free preview {ARROW}</a></div>
    <div class="card reveal"><h3>What {name} businesses get</h3><ul class="ticks"><li>Custom design, not a cookie-cutter template</li><li>{name} and nearby city pages for local SEO</li><li>Google Business Profile alignment</li><li>Click-to-call, quote and booking forms</li><li>Hosting, SSL, security and monthly edits (Care)</li><li>Online payments and booking (Pro)</li></ul></div>
  </div>
</div></section>
<section class="sec tint"><div class="wrap narrow"><div class="sec-head"><h2 class="split-words">Doing business in {name}</h2></div><div class="prose reveal">{CITY_LOCAL[slug][0]}</div></div></section>
<section class="sec"><div class="wrap"><div class="sec-head center"><span class="kicker reveal">Industries</span><h2 class="split-words">Websites for {name} service businesses</h2></div><div class="chips reveal" style="justify-content:center">{inds}</div></div></section>
<section class="sec tint"><div class="wrap"><div class="sec-head center"><span class="kicker reveal">Pricing</span><h2 class="split-words">Simple plans for {name} businesses</h2></div>{PLANS}</div></section>
<section class="sec"><div class="wrap"><div class="sec-head center"><h2 class="split-words">{name} website questions</h2></div>{faq(CITY_LOCAL[slug][1] + [('How much does a website cost in ' + name + '?', 'Starter is $350 one-time, Care is $39/month with hosting and monthly edits, and Pro is $59/month with online payments and booking. You only pay after approving a free preview.'), ('How long until my site is live?', 'Most sites launch about a week after we receive your details and photos.')])}
<div class="sec-head center" style="margin-top:40px"><h3>We also build websites in</h3></div><div class="chips reveal" style="justify-content:center">{near}</div></div></section>
{CTA}'''
    return (f'Website Design in {name}, TX | From $350 | DataSpark Tech LLC', f'Affordable website design for {name}, TX small businesses. Mobile-first, local-SEO ready, from $350 or $39/mo. See a free preview before you pay.', body)

for i in INDUSTRIES: PAGES[f'websites-for-{i[0]}.html'] = None  # placeholders keep order
for c in CITIES: PAGES[f'web-design-{c[0]}-tx.html'] = None
for i in INDUSTRIES: PAGES[f'websites-for-{i[0]}.html'] = ind_page(i)
for c in CITIES: PAGES[f'web-design-{c[0]}-tx.html'] = city_page(c)

PAGES['industries.html'] = ('Websites by Industry | Small Business Web Design | DataSpark Tech', 'Website design for plumbers, HVAC, roofers, landscapers, cleaners, salons, restaurants, auto repair, clinics and contractors.',
 page_hero('Industries', 'Websites built for <span class="grad-text">your trade.</span>', 'We know what customers look for in each industry, and we build every site around it.') +
 '<section class="sec"><div class="wrap"><div class="grid-3" data-stagger>' + ''.join(f'<a class="card reveal link-card" href="websites-for-{i[0]}.html"><h3>{i[1]}</h3><p>{i[3]}</p><span class="go">See {i[2]} websites {ARROW}</span></a>' for i in INDUSTRIES) + '</div></div></section>' + CTA)
PAGES['areas.html'] = ('Service Areas | Website Design in Dallas-Fort Worth | DataSpark Tech LLC', 'Website design for small businesses across Dallas-Fort Worth: Dallas, Fort Worth, Plano, Irving, Arlington, Frisco, Garland, McKinney, Richardson and Carrollton.',
 page_hero('Areas', 'Website design across <span class="grad-text">Dallas&ndash;Fort Worth.</span>', 'Based in Dallas, working with local businesses all over DFW and across the US.') +
 '<section class="sec"><div class="wrap"><div class="grid-3" data-stagger>' + ''.join(f'<a class="card reveal link-card" href="web-design-{c[0]}-tx.html"><h3>{c[1]}, TX</h3><p>{c[2]} &middot; {c[3]}</p><span class="go">Web design in {c[1]} {ARROW}</span></a>' for c in CITIES) + '</div></div></section>' + CTA)

# ---------------- free audit tool ----------------
PAGES['audit.html'] = ('Free Website Audit | Check Your Site Speed & SEO | DataSpark Tech LLC', 'Free instant website audit: check your site speed, mobile friendliness, SEO and accessibility scores, with plain-English fixes.',
 page_hero('Free audit', 'How good is your <span class="grad-text">current website?</span>', 'Enter your website address for a free, instant check of speed, mobile experience, SEO and accessibility, powered by Google Lighthouse.') + f'''
<section class="sec"><div class="wrap narrow">
  <form id="audit-form" class="card audit-box" novalidate>
    <label class="f full"><span>Your website address</span><input type="url" name="url" required placeholder="https://yourbusiness.com" autocomplete="url"></label>
    <button type="submit" class="btn btn-primary">Run my free audit {ARROW}</button>
    <p class="small muted">Takes about 20&ndash;40 seconds. We test the mobile version, like Google does.</p>
  </form>
  <div id="audit-result" hidden></div>
  <div id="audit-lead" hidden>
    <div class="card"><h3>Want us to fix these for you?</h3><p>Get your free report emailed and a free preview of a faster, better site. No obligation.</p>
    {lead_form('audit-lead-form','audit', fld('Your name','name',req=True,auto='name') + fld('Business name','business',req=True,auto='organization') + fld('Email','email','email',req=True,auto='email') + fld('Phone','phone','tel',auto='tel') + '<input type="hidden" name="website" id="audit-site"><input type="hidden" name="scores" id="audit-scores">', 'Send me my report', 'Got it!', 'We&rsquo;ll review your site and get back to you within 1 business day.', 'Website audit lead')}
    </div>
  </div>
</div></section>
<section class="sec tint"><div class="wrap"><div class="sec-head center"><h2 class="split-words">What the scores mean</h2></div>
<div class="grid-3" data-stagger>
<div class="card reveal"><div class="ic">{icon('bolt')}</div><h3>Performance</h3><p>How fast your site loads on a phone. Slow sites lose visitors and rank lower on Google.</p></div>
<div class="card reveal"><div class="ic">{icon('search')}</div><h3>SEO</h3><p>Whether Google can read and understand your pages: titles, descriptions, links and mobile setup.</p></div>
<div class="card reveal"><div class="ic">{icon('eye')}</div><h3>Accessibility</h3><p>How usable your site is for everyone, including people using screen readers. It also affects legal risk.</p></div>
</div></div></section>{CTA}''')

# ---------------- blog ----------------
PAGES['blog.html'] = ('Website & Local SEO Tips for Small Businesses | DataSpark Tech Blog', 'Practical website, local SEO and Google Business Profile tips for small and local service businesses.',
 page_hero('Blog', 'Grow your local business <span class="grad-text">online.</span>', 'Plain-English guides on websites, Google rankings and getting more calls.') +
 '<section class="sec"><div class="wrap"><div id="blog-list" class="grid-3" data-supa="posts"><p class="muted">Loading articles&hellip;</p></div></div></section>' + CTA)
PAGES['post.html'] = ('Article | DataSpark Tech LLC', 'Website and local SEO tips from DataSpark Tech LLC.',
 '<section class="dark page-hero"><div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap"><p class="crumb"><a href="index.html">Home</a> &nbsp;/&nbsp; <a href="blog.html">Blog</a></p><h1 id="post-title">Loading&hellip;</h1><p class="lead" id="post-meta"></p></div></section>'
 '<section class="sec"><div class="wrap narrow"><article class="legal post-body" id="post-body"></article><div class="card" style="margin-top:40px"><h3>Want a website that does this for you?</h3><p>See a free preview of your new site before you pay anything.</p><a class="btn btn-primary" href="preview.html">Get my free preview ' + ARROW + '</a></div></div></section>')

# ---------------- referral ----------------
PAGES['referral.html'] = ('Referral Program | Get $50 | DataSpark Tech LLC', 'Refer a business to DataSpark Tech LLC and get a $50 credit when they become a client.',
 page_hero('Referral program', 'Refer a business. <span class="grad-text">Get $50.</span>', 'Know a business owner who needs a better website? Introduce them. When they become a paying client, you get a $50 credit.') + f'''
<section class="sec"><div class="wrap">
 <div class="feature-row">
  <div><span class="kicker reveal">How it works</span><h2 class="split-words">Three easy steps</h2>
   <ol class="steps-list reveal"><li><b>Tell us who.</b> Share the business and how to reach them (with their OK).</li><li><b>We reach out.</b> We build them a free preview, with no pressure.</li><li><b>You get $50.</b> When they pay for their first plan, we credit $50 to your next invoice, or pay it out if you&rsquo;re not a client.</li></ol>
   <p class="small muted reveal">Credit is issued after the referred business&rsquo;s first payment clears. One credit per new client. No limit on referrals.</p></div>
  <div class="card reveal"><h3>Make a referral</h3>
  {lead_form('referral-form','referral', fld('Your name','referrer_name',req=True,auto='name') + fld('Your email','referrer_email','email',req=True,auto='email',help='Clients: use the email you sign in with so we can credit you.') + fld('Business you&rsquo;re referring','business',req=True) + fld('Their contact name','name') + fld('Their email','email','email') + fld('Their phone','phone','tel') + area('Anything we should know?','message',rows=3), 'Send referral', 'Thank you!', 'We&rsquo;ll reach out to them and keep you posted. Clients can track referrals in the portal.', 'New referral')}
  </div>
 </div>
</div></section>{CTA}''')

# ---------------- book a call ----------------
PAGES['book-call.html'] = ('Book a Free 15-Minute Call | DataSpark Tech LLC', 'Book a free 15-minute call with DataSpark Tech LLC to talk about your website.',
 page_hero('Book a call', 'Let&rsquo;s talk about <span class="grad-text">your website.</span>', 'A free, no-pressure 15-minute call. Pick the times that work for you and we&rsquo;ll confirm by email.') + f'''
<section class="sec"><div class="wrap narrow"><div class="card">
{lead_form('call-form','call', fld('Your name','name',req=True,auto='name') + fld('Business name','business',req=True,auto='organization') + fld('Email','email','email',req=True,auto='email') + fld('Phone (for the call)','phone','tel',req=True,auto='tel') +
  fld('Preferred date','pref_date','date',req=True) + sel('Best time (Central)','pref_time',['Morning (9-12)','Afternoon (12-3)','Late afternoon (3-6)','Evening (6-8)'],req=True) + sel('Call type','call_type',['Phone call','Google Meet / Zoom']) + fld('Current website (if any)','website','url',ph='https://') + area('What would you like to talk about?','message',rows=3),
  'Request my call', 'Request received!', 'We&rsquo;ll email you within 1 business day to confirm a time.', 'Call request')}
</div></div></section>''')

# ---------------- demo sites ----------------
DEMOS = [('plumbing','Lone Star Plumbing (demo)','Plumbing','#123C69'),('salon','Bloom Hair Studio (demo)','Salon','#7A2E58'),('restaurant','Spice Route Kitchen (demo)','Restaurant','#9A3412'),('landscaping','GreenEdge Lawn Care (demo)','Landscaping','#166534')]
PAGES['demos.html'] = ('Demo Websites | See Examples by Industry | DataSpark Tech LLC', 'Open live demo websites for plumbers, salons, restaurants and landscapers built with our DataSpark Tech LLC template.',
 page_hero('Demo sites', 'Click around a <span class="grad-text">real demo site.</span>', 'These are fully working demo websites for made-up businesses, built with the same system we use for clients. Yours will be custom to your brand.') +
 '<section class="sec"><div class="wrap"><div class="work-grid">' + ''.join(f'<a class="proj reveal" href="demos/{d[0]}/" target="_blank" rel="noopener">{browser(d[1].replace(" (demo)","").lower().replace(" ","")+".demo", d[1], d[3], "#f59e0b")}<div class="proj-body"><span class="cat">{d[2]} &middot; demo</span><h3>{d[1]}</h3><p>Fictional business. Shows the layout, service pages, quote form and mobile experience.</p><span class="go">Open demo {ARROW}</span></div></a>' for d in DEMOS) +
 '</div><p class="small muted" style="text-align:center;margin-top:20px">Demo businesses, names, phone numbers and content are fictional.</p></div></section>' + CTA)

# ---------------- compare + guarantees ----------------
PAGES['compare.html'] = ('DataSpark Tech vs Wix, Squarespace & Agencies | DataSpark Tech LLC', 'Compare DataSpark Tech LLC with DIY website builders and traditional agencies on price, time, quality and ownership.',
 page_hero('Compare', 'The <span class="grad-text">third option</span> for local businesses.', 'Agencies are expensive. DIY builders cost you weekends. Here&rsquo;s how we compare.') + f'''
<section class="sec"><div class="wrap"><div class="compare-wrap reveal"><table class="compare">
<thead><tr><th></th><th>DataSpark Tech</th><th>DIY builders (Wix, Squarespace)</th><th>Traditional agency</th></tr></thead>
<tbody>
<tr><td>Upfront cost</td><td class="us">$0 to see it, then $350 or $39/mo</td><td>$17&ndash;$50/mo plus your time</td><td>$3,000&ndash;$10,000+</td></tr>
<tr><td>Who builds it</td><td class="us">We do, for you</td><td>You do</td><td>They do</td></tr>
<tr><td>See it before you pay</td><td class="us">Yes, free preview</td><td>N/A</td><td>Rarely</td></tr>
<tr><td>Time to launch</td><td class="us">About 7 days</td><td>Weeks of evenings</td><td>4&ndash;12 weeks</td></tr>
<tr><td>Local SEO setup</td><td class="us">Included</td><td>Do it yourself</td><td>Often extra</td></tr>
<tr><td>Monthly edits</td><td class="us">Included (Care/Pro)</td><td>Do it yourself</td><td>Billed hourly</td></tr>
<tr><td>Payments &amp; booking</td><td class="us">Pro, $59/mo</td><td>Higher plans + add-ons</td><td>Custom quote</td></tr>
<tr><td>You own your site</td><td class="us">Yes, once paid in full</td><td>Locked to the platform</td><td>Usually</td></tr>
</tbody></table></div><p class="small muted" style="margin-top:12px">Competitor prices are typical public ranges and change often; check their sites for current pricing.</p></div></section>
<section class="sec tint"><div class="wrap"><div class="sec-head center"><span class="kicker reveal">Our promises</span><h2 class="split-words">Guarantees in plain English</h2></div>
<div class="grid-3" data-stagger>
<div class="card reveal"><div class="ic">{icon('eye')}</div><h3>No-risk preview</h3><p>We build your site first. If you don&rsquo;t love it, you walk away and owe nothing.</p></div>
<div class="card reveal"><div class="ic">{icon('bolt')}</div><h3>About a week to launch</h3><p>Once we have your details and approval, most sites go live in about 7 days.</p></div>
<div class="card reveal"><div class="ic">{icon('shield')}</div><h3>You own it</h3><p>Your domain is in your name. Once paid in full, the site and code transfer to you on request.</p></div>
<div class="card reveal"><div class="ic">{icon('tool')}</div><h3>Fast fixes</h3><p>If something on your site breaks, Care and Pro clients get it fixed fast, at no extra cost.</p></div>
<div class="card reveal"><div class="ic">{icon('chat')}</div><h3>Real people</h3><p>You talk to the team building your site, through your client portal or email.</p></div>
<div class="card reveal"><div class="ic">{icon('card')}</div><h3>Clear pricing</h3><p>No hidden fees. Taxes and your domain are the only extras, and we tell you up front.</p></div>
</div><p class="small muted" style="text-align:center;margin-top:18px">Full details are in our <a href="terms.html">Terms &amp; Conditions</a>.</p></div></section>{CTA}''')

# ---------------- privacy ----------------
PRIVACY = [
 ('who','1. Who we are', f'<p>This Privacy Policy explains how <strong>DataSpark Tech LLC</strong>, a Texas limited liability company based in Dallas, Texas (&ldquo;we,&rdquo; &ldquo;us&rdquo;), collects and uses information through websites.datasparktech.com, our client portal and our services. Contact: <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>'),
 ('collect','2. Information we collect', '<p><strong>Information you give us:</strong> name, business name, email, phone, website, business details, files and messages you submit through our forms, chat, audit tool, referral form or client portal.</p><p><strong>Payment information:</strong> payments are processed by Stripe. We receive confirmation details (name, email, billing address, amount, card brand and last four digits, transaction ID) but never your full card number.</p><p><strong>Agreement records:</strong> when you accept our terms, approve a preview or accept a quote, we record your typed name, the date and time, your IP address and browser information as evidence of the agreement.</p><p><strong>Automatic information:</strong> basic technical data such as browser type, pages visited and approximate location, through server logs and, if you consent, analytics cookies.</p>'),
 ('use','3. How we use it', '<p>To respond to you, build previews and websites, provide hosting and support, process payments, keep records required by law (including sales tax), prevent fraud and abuse, enforce our terms, and improve our services. With your consent, we use analytics to understand how our site is used.</p>'),
 ('share','4. How we share it', '<p>We do not sell your personal information. We share it only with service providers who help us operate (for example Stripe for payments and subscription billing, Supabase for our database and client portal, GitHub and Cloudflare for website hosting, FormSubmit for form delivery and Google for site performance tests), when required by law, to protect our rights, or with your permission.</p>'),
 ('cookies','5. Cookies', '<p>We use essential storage to keep you signed in to the client portal and remember your choices. Analytics cookies are used only if you click &ldquo;Accept&rdquo; on our cookie notice. You can change your choice by clearing your browser storage for this site.</p><p><strong>Advertising.</strong> Our blog may show ads served by Google AdSense. Ads load only if you click &ldquo;Accept&rdquo;. Google and its partners may then use cookies to show ads based on your visits to this and other websites. You can turn off personalized ads at <a href="https://adssettings.google.com" rel="noopener">Google Ads Settings</a>, and learn more at <a href="https://policies.google.com/technologies/ads" rel="noopener">How Google uses information from sites that use its services</a>. We never share your portal or client information with advertisers.</p>'),
 ('keep','6. How long we keep it', '<p>We keep information for as long as needed to provide services and as required for legal, tax and dispute purposes (generally up to 7 years for financial and agreement records). Leads that don&rsquo;t become clients are deleted or anonymized after 24 months.</p>'),
 ('rights','7. Your choices and rights', '<p>You may ask to access, correct or delete your personal information by emailing us. We will respond as required by applicable law, including the Texas Data Privacy and Security Act where it applies. We may keep records we are legally required or permitted to keep.</p>'),
 ('security','8. Security', '<p>We use reasonable safeguards, including encrypted connections, access controls and encrypted storage for credentials. No system is perfectly secure, so we cannot guarantee absolute security.</p>'),
 ('kids','9. Children', '<p>Our services are for businesses and are not directed to children under 13. We do not knowingly collect their information.</p>'),
 ('changes','10. Changes', f'<p>We may update this policy and will post the new date at the top. Questions? Email <a href="mailto:{EMAIL}">{EMAIL}</a>.</p>'),
]
PAGES['privacy.html'] = ('Privacy Policy | DataSpark Tech LLC', 'How DataSpark Tech LLC collects, uses and protects your information.',
 page_hero('Privacy Policy', 'Privacy <span class="grad-text">Policy</span>', 'How we collect, use and protect your information.') + legal_page(PRIVACY))

# ---------------- free templates ----------------
import json as _json, glob as _glob
_TPL_DIR = os.path.join(SRC, '..', '_client-template', 'templates')
TPL_ORDER = ['plumbing','hvac','roofing','cleaning','landscaping','auto-repair','salon','dental','fitness','pet-grooming','restaurant','bakery','real-estate','accountant','photographer']
TEMPLATES = []
for _s in TPL_ORDER:
    _f = os.path.join(_TPL_DIR, _s + '.json')
    if os.path.exists(_f): TEMPLATES.append((_s, _json.load(open(_f))))
TPL_PRICE = 19
STYLE_NAMES = {'rapid': 'Emergency-first', 'climate': 'Cool and warm', 'motion': 'Bold condensed', 'garage': 'Industrial', 'pulse': 'Neon athletic', 'grove': 'Organic serif', 'fresh': 'Bright and rounded', 'playful': 'Playful pastel', 'artisan': 'Kraft paper', 'bistro': 'Dark and gold', 'luxe': 'Arched serif', 'clinic': 'Clean clinical', 'ledger': 'Ruled ledger', 'estate': 'Editorial', 'gallery': 'Black and white gallery', 'aurora': 'Night glow'}
def _tpl_card(slug, d):
    b, s, th = d['business'], d['site'], d['site'].get('theme', {})
    hero = s.get('heroImage', '').replace('w=1600', 'w=900')
    ind = d.get('templateIndustry', 'Local business')
    label = d.get('templateLabel', slug.title())
    return f'''<article class="tpl reveal" data-ind="{A(ind)}" style="--p:{th.get('primary','#333')};--a:{th.get('accent','#f59e0b')};--k:{th.get('dark','#111')}">
  <div class="tpl-stage"><div class="tpl-frame">
    <div class="tpl-bar"><i></i><i></i><i></i><span>{label.lower().replace(' ','')}.template</span></div>
    <div class="tpl-shot">{f'<img class="real" src="assets/img/templates/{slug}.jpg" alt="The {A(label)} template home page" width="1200" height="656" loading="lazy" decoding="async">' if os.path.exists(os.path.join(os.path.dirname(_TPL_DIR), '..', 'assets', 'img', 'templates', slug + '.jpg')) else f'<img src="{hero}" alt="{A(d.get("seo",{}).get("heroAlt",""))}" loading="lazy" decoding="async"><div class="tpl-over"><b>{b["name"]}</b><span>{b["tagline"]}</span><em>{A(s.get("ctaText","Get in touch"))}</em></div>'}</div>
  </div><div class="tpl-phone"><img src="{hero}" alt="" loading="lazy" decoding="async"><b>{b['name']}</b></div></div>
  <div class="tpl-body"><span class="cat">{ind}</span><h3>{label}</h3><p>{b['description']}</p>
   <div class="tpl-meta"><span>{STYLE_NAMES.get(s.get('style',''), s.get('style','modern').title())} design</span><span>Scroll animations</span><span>Mobile-ready</span></div>
   <div class="tpl-ctas"><a class="btn btn-glass" href="templates/{slug}/" target="_blank" rel="noopener">Live preview</a><a class="btn btn-primary" href="#use" data-use="{slug}">Use this template</a></div>
  </div>
</article>'''
_inds = sorted({d.get('templateIndustry','') for _, d in TEMPLATES})
TPL_CSS = '''<style>
.tpl-filter{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:0 0 34px}
.tpl-filter button{font:600 14px/1 inherit;padding:10px 16px;border-radius:999px;border:1px solid rgba(15,23,42,.14);background:#fff;color:#0f172a;cursor:pointer}
.tpl-filter button[aria-pressed=true]{background:#0f172a;color:#fff;border-color:#0f172a}
.tpl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:34px}
.tpl{background:#fff;border-radius:22px;border:1px solid rgba(15,23,42,.08);overflow:hidden;display:flex;flex-direction:column;box-shadow:0 1px 2px rgba(15,23,42,.05)}
.tpl[hidden]{display:none}
.tpl-stage{position:relative;padding:30px 30px 0;background:radial-gradient(120% 90% at 20% 0%,var(--a),transparent 60%),linear-gradient(160deg,var(--p),var(--k));perspective:1100px;height:290px;overflow:hidden}
.tpl-frame{border-radius:12px 12px 0 0;overflow:hidden;background:#fff;transform:rotateX(14deg) rotateY(-12deg) translateZ(0);transform-origin:50% 100%;transition:transform .6s cubic-bezier(.2,.8,.2,1);box-shadow:0 30px 60px -20px rgba(0,0,0,.55);will-change:transform}
.tpl:hover .tpl-frame,.tpl:focus-within .tpl-frame{transform:rotateX(4deg) rotateY(-3deg) translateY(-6px)}
.tpl-bar{display:flex;align-items:center;gap:6px;padding:8px 10px;background:#f1f3f6}.tpl-bar i{width:8px;height:8px;border-radius:50%;background:#cfd5dd}.tpl-bar span{margin-left:8px;font-size:11px;color:#64748b}
.tpl-shot{position:relative;height:260px;overflow:hidden}.tpl-shot img{width:100%;height:100%;object-fit:cover;transform:scale(1.06);transition:transform 1.2s ease}
.tpl:hover .tpl-shot img{transform:scale(1.14)}
.tpl-shot img.real{object-fit:cover;object-position:left top;transform:none;transition:object-position 2.4s ease}.tpl:hover .tpl-shot img.real{transform:none}
.tpl-over{position:absolute;inset:0;padding:22px;display:flex;flex-direction:column;justify-content:flex-end;gap:6px;color:#fff;background:linear-gradient(180deg,transparent 25%,color-mix(in srgb,var(--k) 88%,transparent))}
.tpl-over b{font-size:20px;line-height:1.15}.tpl-over span{font-size:13px;opacity:.9}.tpl-over em{font-style:normal;font-weight:700;font-size:12px;align-self:flex-start;margin-top:6px;padding:7px 12px;border-radius:999px;background:var(--a);color:var(--k)}
.tpl-phone{position:absolute;right:18px;bottom:-30px;width:96px;height:180px;border-radius:18px;border:5px solid #0b1220;background:#fff;overflow:hidden;transform:rotate(6deg) translateZ(40px);box-shadow:0 20px 40px -12px rgba(0,0,0,.6);transition:transform .6s cubic-bezier(.2,.8,.2,1)}
.tpl:hover .tpl-phone{transform:rotate(2deg) translateY(-12px)}
.tpl-phone img{width:100%;height:60%;object-fit:cover}.tpl-phone b{display:block;padding:6px;font-size:9px;line-height:1.2;color:#0f172a}
.tpl-body{padding:24px 26px 26px;display:flex;flex-direction:column;gap:10px;flex:1}.tpl-body h3{margin:0}.tpl-body p{margin:0;color:#475569;font-size:15px}
.tpl-meta{display:flex;flex-wrap:wrap;gap:6px}.tpl-meta span{font-size:12px;padding:5px 10px;border-radius:999px;background:#f1f5f9;color:#334155}
.tpl-ctas{display:flex;gap:10px;margin-top:auto;padding-top:8px;flex-wrap:wrap}.tpl-ctas .btn{flex:1;justify-content:center}
.tpl-plan{display:grid;grid-template-columns:1.1fr 1fr;gap:34px;align-items:start}
.tpl-plan ul{list-style:none;padding:0;margin:16px 0 0;display:grid;gap:10px}.tpl-plan li{padding-left:26px;position:relative}.tpl-plan li:before{content:"";position:absolute;left:0;top:7px;width:14px;height:8px;border-left:2.5px solid #16a34a;border-bottom:2.5px solid #16a34a;transform:rotate(-45deg)}
.tpl-price{font-size:46px;font-weight:800;line-height:1}.tpl-price small{font-size:17px;font-weight:600;color:#64748b}
@media (max-width:800px){.tpl-plan{grid-template-columns:1fr}.tpl-grid{grid-template-columns:1fr}.tpl-stage{height:250px;padding:22px 22px 0}}
@media (prefers-reduced-motion:reduce){.tpl-frame,.tpl-phone,.tpl-shot img{transition:none}.tpl-frame{transform:none}}
</style>'''
TPL_JS = '''<script>
(function(){var bs=document.querySelectorAll('#free .tpl-filter button'),cards=document.querySelectorAll('.tpl');
bs.forEach(function(b){b.addEventListener('click',function(){bs.forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});var v=b.dataset.f;cards.forEach(function(c){c.hidden=!(v==='all'||c.dataset.ind===v)})})});
var sel=document.querySelector('#tpl-form select[name="template"]');
var SL=__SLUGS__;function pick(s){var i=SL.indexOf(s);if(sel&&i>-1)sel.selectedIndex=i+1}
document.querySelectorAll('[data-use]').forEach(function(a){a.addEventListener('click',function(){pick(a.dataset.use)})});
var m=location.hash.match(/^#use-(.+)$/);if(m){pick(m[1]);var u=document.getElementById('use');if(u)setTimeout(function(){u.scrollIntoView()},50)}
if(window.matchMedia('(hover:hover)').matches&&!window.matchMedia('(prefers-reduced-motion:reduce)').matches){
document.querySelectorAll('.tpl-stage').forEach(function(st){var f=st.querySelector('.tpl-frame');st.addEventListener('mousemove',function(e){var r=st.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;f.style.transform='rotateX('+(4-y*8)+'deg) rotateY('+(x*14-3)+'deg) translateY(-6px)'});st.addEventListener('mouseleave',function(){f.style.transform=''})})}
})();
</script>'''

# ---- premium templates (built by _client-template/premium/gen.py into templates/premium/<slug>/)
_PREM_CAT = os.path.join(OUT, 'templates', 'premium', 'catalog.json')
PREMIUM = _json.load(open(_PREM_CAT)) if os.path.exists(_PREM_CAT) else []
_pp = lambda i, d: P(i) if i in CATALOG else d
PREM_PRICE, PREM_MONTH, PREM_YEAR = _pp('premium_template', 49), _pp('template', 19), _pp('template_year', 228)
def _prem_card(t):
    c1, c2, c3 = (t.get('colors') or ['#222', '#888', '#111'])[:3]
    return f'''<article class="ptpl reveal" data-ind="{A(t['industry'])}" style="--p:{c1};--a:{c2};--k:{c3}">
  <a class="ptpl-shot" href="templates/premium/{t['slug']}/" target="_blank" rel="noopener" aria-label="Open the {A(t['label'])} live preview">
    <img src="{A(t.get('hero',''))}" alt="" loading="lazy" decoding="async"><span class="ptpl-fx">{A(t.get('fx',''))}</span>
    <span class="ptpl-name"><small>{A(t['industry'])}</small>{A(t['name'])}</span>
  </a>
  <div class="ptpl-body"><div class="ptpl-top"><h3>{A(t['label'])}</h3><span class="ptpl-tag">Premium</span></div>
   <p>{A(t['blurb'])}</p>
   <p class="ptpl-pages"><b>Pages:</b> Home, {A(', '.join(t.get('pages', [])))}</p>
   <div class="tpl-ctas"><a class="btn btn-glass" href="templates/premium/{t['slug']}/" target="_blank" rel="noopener">Live preview</a><a class="btn btn-primary" href="#buy-{t['slug']}" data-buy="{t['slug']}">Get this template</a></div>
  </div>
</article>'''
PREM_CSS = '''<style>
.prem{background:#0c111d;color:#e8ecf4}.prem h2,.prem h3{color:#fff}.prem .muted{color:#9aa4b8}
.prem-head{display:flex;justify-content:space-between;align-items:end;gap:30px;flex-wrap:wrap;margin-bottom:30px}.prem-head p{max-width:560px;margin:10px 0 0;color:#b6bfd0}
.prem-price{display:flex;gap:10px;flex-wrap:wrap}.prem-price span{padding:9px 14px;border-radius:12px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);font-size:14px}.prem-price b{color:#fff}
.prem .tpl-filter button{background:transparent;color:#d6dcea;border-color:rgba(255,255,255,.18)}.prem .tpl-filter button[aria-pressed=true]{background:#fff;color:#0c111d;border-color:#fff}
.ptpl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:28px}
.ptpl{background:#141a29;border:1px solid rgba(255,255,255,.08);border-radius:20px;overflow:hidden;display:flex;flex-direction:column}.ptpl[hidden]{display:none}
.ptpl-shot{position:relative;display:block;aspect-ratio:16/10;overflow:hidden;background:linear-gradient(150deg,var(--p),var(--k))}
.ptpl-shot img{width:100%;height:100%;object-fit:cover;transition:transform 1.4s cubic-bezier(.2,.8,.2,1)}.ptpl:hover .ptpl-shot img{transform:scale(1.07)}
.ptpl-shot:after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 35%,color-mix(in srgb,var(--k) 92%,transparent))}
.ptpl-fx{position:absolute;z-index:1;top:14px;left:14px;font-size:12px;font-weight:700;padding:6px 11px;border-radius:999px;background:var(--a);color:#fff;box-shadow:0 6px 20px -6px rgba(0,0,0,.5)}
.ptpl-name{position:absolute;z-index:1;left:18px;right:18px;bottom:16px;color:#fff;font-weight:700;font-size:20px;line-height:1.2}.ptpl-name small{display:block;font-size:12px;font-weight:600;opacity:.8;margin-bottom:3px}
.ptpl-body{padding:20px 22px 22px;display:flex;flex-direction:column;gap:10px;flex:1}.ptpl-body p{margin:0;color:#b6bfd0;font-size:15px}.ptpl-pages{font-size:13px!important}.ptpl-pages b{color:#e8ecf4}
.ptpl-top{display:flex;justify-content:space-between;align-items:center;gap:10px}.ptpl-top h3{margin:0}
.ptpl-tag{font-size:12px;font-weight:700;padding:5px 10px;border-radius:999px;background:linear-gradient(90deg,#f5c451,#f08a4b);color:#1b1206}
.prem .btn-glass{color:#fff;border-color:rgba(255,255,255,.25)}
.pbuy{display:grid;grid-template-columns:1fr 1.05fr;gap:34px;align-items:start}.pbuy-anchors{position:relative;top:-90px}
.pbuy-opt{display:block;padding:16px 18px;border:2px solid rgba(15,23,42,.12);border-radius:14px;cursor:pointer;margin-bottom:10px;background:#fff}
.pbuy-opt:has(input:checked){border-color:#2563eb;box-shadow:0 0 0 4px rgba(37,99,235,.12)}.form .pbuy-opt input[type=radio]{width:auto;height:auto;display:inline-block;margin:0 8px 0 0;padding:0;vertical-align:middle;box-shadow:none}.pbuy-opt b{font-size:17px}.pbuy-opt small{display:block;color:#64748b;margin:4px 0 0 24px}
.pbuy-opt em{font-style:normal;font-size:12px;font-weight:700;color:#15803d;background:#dcfce7;padding:3px 8px;border-radius:999px;margin-left:6px}
@media (max-width:800px){.pbuy{grid-template-columns:1fr}.ptpl-grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){.ptpl-shot img{transition:none}}
</style>'''
PREM_JS = '''<script>
(function(){var bs=document.querySelectorAll('.prem .tpl-filter button'),cards=document.querySelectorAll('.ptpl');
bs.forEach(function(b){b.addEventListener('click',function(){bs.forEach(function(x){x.setAttribute('aria-pressed',x===b?'true':'false')});var v=b.dataset.f;cards.forEach(function(c){c.hidden=!(v==='all'||c.dataset.ind===v)})})});
var sel=document.querySelector('.svc-buy select[name="template"]');function pick(s){if(!sel)return;for(var i=0;i<sel.options.length;i++)if(sel.options[i].value===s)sel.selectedIndex=i}
document.querySelectorAll('[data-buy]').forEach(function(a){a.addEventListener('click',function(){pick(a.dataset.buy)})});
var m=location.hash.match(/^#buy-(.+)$/);if(m)pick(m[1]);
})();
</script>'''
_pinds = sorted({t['industry'] for t in PREMIUM})
PREM_HTML = (f'''<section class="sec prem" id="premium"><div class="wrap">
 <div class="prem-head"><div><span class="kicker reveal">Premium templates</span><h2 class="reveal">Built like a custom site, priced like a template.</h2>
  <p class="reveal">{len(PREMIUM)} premium designs, each made for one kind of business: multi-page layouts, 3D effects, scroll animations and a step-by-step quote or booking form. Open any live preview to click through the real site.</p></div>
  <div class="prem-price reveal"><span><b>${PREM_PRICE}</b> one-time</span><span><b>Free</b> with yearly hosting</span></div></div>
 <div class="tpl-filter" role="group" aria-label="Filter premium templates by industry"><button type="button" data-f="all" aria-pressed="true">All</button>{''.join(f'<button type="button" data-f="{A(i)}" aria-pressed="false">{i}</button>' for i in _pinds)}</div>
 <div class="ptpl-grid">{''.join(_prem_card(t) for t in PREMIUM)}</div>
 <p class="small muted" style="text-align:center;margin-top:22px">Previews use sample businesses, sample prices and sample reviews. At setup we replace them with your real details and photos.</p>
</div></section>
<section class="sec tint" id="buy"><div class="pbuy-anchors">{''.join(f'<span id="buy-{t["slug"]}"></span>' for t in PREMIUM)}</div><div class="wrap"><div class="pbuy">
 <div><span class="kicker reveal">Get a premium template</span><h2 class="reveal">Pay yearly and the template is free.</h2>
  <ul class="reveal" style="list-style:none;padding:0;margin:16px 0 0;display:grid;gap:10px">
   <li>&#10003; We set it up with your name, logo, colors, photos, services and prices</li>
   <li>&#10003; Fast, secure hosting with SSL on your own domain</li>
   <li>&#10003; Quote, booking or order form that sends requests to your email and portal</li>
   <li>&#10003; Edit text, photos, hours and prices yourself in the client portal</li>
   <li>&#10003; Upgrade to Care or Pro any time</li>
  </ul>
  <p class="small muted reveal" style="margin-top:16px">Monthly hosting has a 12-month minimum, then month-to-month. The ${PREM_PRICE} template fee is non-refundable once setup starts. See our <a href="terms.html">Terms</a>.</p>
 </div>
 <form class="form card svc-buy" data-from="templates" novalidate>
  <h3>Choose your template and plan</h3>
  <div class="f"><label>Template<select name="template" required>{''.join(f'<option value="{t["slug"]}">{A(t["label"])} ({A(t["industry"])})</option>' for t in PREMIUM)}</select></label></div>
  <div class="svc-opts" style="margin:6px 0 4px">
   <label class="pbuy-opt"><input type="radio" name="svc_item" value="template_year" data-price="{PREM_YEAR}" checked><b>${PREM_YEAR:,}/year hosting</b><em>Template free</em><small>Save the ${PREM_PRICE} template fee by paying for the year up front.</small></label>
   <label class="pbuy-opt"><input type="radio" name="svc_item" value="premium_monthly" data-price="{PREM_PRICE + PREM_MONTH}"><b>${PREM_PRICE} today + ${PREM_MONTH}/month</b><small>${PREM_PRICE} template fee, then monthly hosting (12-month minimum).</small></label>
  </div>
  <div class="row">
   <div class="f"><label>Business name<input name="biz" required autocomplete="organization"></label></div>
   <div class="f"><label>Email<input name="email" type="email" required autocomplete="email"></label></div>
  </div>
  <label class="agree"><input type="checkbox" name="agree" required><span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a>, including the refund and cancellation terms.</span></label>
  <button class="btn btn-primary" type="submit" style="margin-top:14px">Continue to secure checkout {ARROW}</button>
  <p class="form-msg" role="status" aria-live="polite"></p>
  <p class="small muted">Card, Apple Pay or Google Pay through Stripe. Texas sales tax (6.6%) is added at checkout. After you pay, we email you within 1 business day for your logo, photos and details.</p>
 </form>
</div></div></section>
<script src="assets/js/svc.js?v={ver('assets/js/svc.js')}" defer></script>''' + PREM_JS) if PREMIUM else ''
_opts = ''.join(f'<option data-slug="{s}">{A(d.get("templateLabel",""))} ({A(d.get("templateIndustry",""))})</option>' for s, d in TEMPLATES)
PAGES['templates.html'] = ('Website Templates for Local Businesses: Premium and Free | DataSpark Tech LLC',
 f'{len(PREMIUM)} premium and {len(TEMPLATES)} free website templates for local businesses, with 3D effects and scroll animations. Premium is ${PREM_PRICE}, free with yearly hosting.',
 TPL_CSS + PREM_CSS + page_hero('Templates', 'Pick a design. <span class="grad-text">We set it up for you.</span>',
  f'{len(PREMIUM)} premium templates made for specific businesses, plus {len(TEMPLATES)} free ones. Choose one, send us your details, and we launch it with your name, photos and services.', '<div class="hero-ctas reveal" style="margin-top:22px"><a class="btn btn-primary" href="#premium">See premium templates</a><a class="btn btn-glass" href="#free">See free templates</a></div>' if PREMIUM else '') + PREM_HTML + f'''
<section class="sec" id="free"><div class="wrap">
 <div style="text-align:center;margin-bottom:26px"><span class="kicker reveal">Free templates</span><h2 class="reveal">The template is free. Hosting is ${TPL_PRICE}/month.</h2></div>
 <div class="tpl-filter" role="group" aria-label="Filter templates by industry"><button type="button" data-f="all" aria-pressed="true">All</button>{''.join(f'<button type="button" data-f="{A(i)}" aria-pressed="false">{i}</button>' for i in _inds)}</div>
 <div class="tpl-grid">{''.join(_tpl_card(s, d) for s, d in TEMPLATES)}</div>
 <p class="small muted" style="text-align:center;margin-top:22px">Template previews use sample businesses. Photos are from Pexels and are swapped for yours at setup.</p>
</div></section>
<section class="sec tint" id="use"><div class="wrap"><div class="tpl-plan">
 <div><span class="kicker reveal">Template plan</span><h2 class="reveal">The template is free. You only pay for hosting.</h2>
  <div class="tpl-price reveal">${TPL_PRICE}<small>/month</small></div><p class="small muted">12-month minimum, then month-to-month. Taxes may apply.</p>
  <ul class="reveal">
   <li>Free setup: we add your business name, logo, colors, photos, services and contact details</li>
   <li>Fast, secure hosting with SSL on your own domain</li>
   <li>Free domain for the first year, then $17.99/year (.com)</li>
   <li>Edit your text, photos, hours and prices yourself in the client portal</li>
   <li>Contact form that sends leads to your email and portal</li>
   <li>Upgrade to Care or Pro any time for monthly edits, AI chat, payments and booking</li>
  </ul>
  <p class="small muted reveal" style="margin-top:16px">Domains are non-refundable. If you cancel within the first 12 months, the free domain is billed at $30. See our <a href="terms.html">Terms</a>.</p>
 </div>
 <div class="card reveal"><h3>Use a template</h3><p class="small muted">Tell us which one and we&rsquo;ll send your setup link within 1 business day.</p>
 {lead_form('tpl-form','template', sel('Template','template',[f"{d.get('templateLabel','')} ({d.get('templateIndustry','')})" for _, d in TEMPLATES],req=True,full=True) + fld('Your name','name',req=True,auto='name') + fld('Business name','business',req=True,auto='organization') + fld('Email','email','email',req=True,auto='email') + fld('Phone','phone','tel',auto='tel') + fld('Domain you want or already own','website',ph='yourbusiness.com') + area('Anything we should know?','message',rows=3),
   'Start my free setup', 'Got it!', 'We&rsquo;ll email your setup link within 1 business day. Reply with your logo and photos, or we&rsquo;ll use high-quality stock photos to start.', 'Template request')}
 </div>
</div></div></section>''' + CTA + TPL_JS.replace('__SLUGS__', _json.dumps([s for s, _ in TEMPLATES])))
