# Extra services with self-serve Stripe checkout (stripe-pay "pay_checkout"). Executed by build.py after status.py.
# Prices on plan cards, buttons and order options come from the price list (CATALOG, see build.py); the number passed
# to svc_plan is only a fallback. If the written copy disagrees with the price list, the build prints a warning.

ICON.update({
 'mail': '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><path d="m22 6-10 7L2 6"/>',
 'mega': '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
 'print': '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
 'camera': '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
 'doc': '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>',
 'access': '<circle cx="12" cy="4" r="2"/><path d="M4 8l8 2 8-2"/><path d="M12 10v5"/><path d="m8 21 4-6 4 6"/>',
 'chart': '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
})

def svc_plan(item, name, price, per, note, feats, hot=False, cta='Order now'):
    if item in CATALOG:
        if P(item) != price: print(f'  PRICE CHECK: {item} card says ${price}, price list says {PS(item)} (the card shows the price list; review the page text)')
        price = P(item)
    shown = PS(item) if item in CATALOG else f'${price:,}'
    return f'''<div class="plan{' hot' if hot else ''} reveal">
    {'<span class="tag">Best value</span>' if hot else ''}
    <h3>{name}</h3>
    <div class="price">{shown}<small>{per}</small></div><div class="price-note">{note}</div>
    <ul>{''.join(f'<li>{f}</li>' for f in feats)}</ul>
    <button type="button" class="btn {'btn-primary' if hot else 'btn-line'} btn-block" data-pick="{item}" data-price="{price}" data-label="{name} ({shown}{per})">{cta}</button>
  </div>'''

def svc_order(slug, items):
    # keep the order options' prices in step with the price list
    items = [(i, re.sub(r'\$[\d,]+(?:\.\d\d)?', PS(i), l, count=1) if i in CATALOG else l) for i, l in items]
    dp = lambda i: ' data-price="%s"' % P(i) if i in CATALOG else ''
    opts = ''.join(f'<label class="svc-opt"><input type="radio" name="svc_item" value="{i}"{dp(i)}{" checked" if n == 0 else ""}><span>{l}</span></label>' for n, (i, l) in enumerate(items))
    return f'''<section class="sec" id="order" style="padding-top:0">
  <div class="wrap narrow">
    <form class="form svc-buy" data-from="{slug}" novalidate>
      <h2>Place your order</h2>
      <div class="svc-opts"{' hidden' if len(items) == 1 else ''}>{opts}</div>
      <div class="row">
        <div class="f"><label>Business name<input name="biz" required autocomplete="organization"></label></div>
        <div class="f"><label>Email<input name="email" type="email" required autocomplete="email"></label></div>
      </div>
      <label class="agree"><input type="checkbox" name="agree" required><span>I agree to the <a href="terms.html" target="_blank" rel="noopener">Terms &amp; Conditions</a>, including the refund and cancellation terms for this service.</span></label>
      <button class="btn btn-primary" type="submit" style="margin-top:14px">Continue to secure checkout {ARROW}</button>
      <p class="form-msg" role="status" aria-live="polite"></p>
      <p class="small muted">Card, Apple Pay or Google Pay through Stripe. Texas sales tax (6.6%) is added at checkout. Have a promo or reseller code? Add it on the checkout page. After you pay, we email you within 1 business day to get started.</p>
    </form>
  </div>
</section>'''

def svc_page(slug, crumb, h1, lead, title, desc, plans, order_items, incl, faqs, extra=''):
    incl_html = ''.join(f'<div class="svc-incl reveal"><span class="svc-ico">{icon(k)}</span><div><h3>{h}</h3><p>{p}</p></div></div>' for k, h, p in incl)
    body = page_hero(crumb, h1, lead, f'<p class="reveal" style="--d:.45s;margin-top:22px"><a href="#order" class="btn btn-primary">Order now {ARROW}</a> <a href="https://domain.datasparktech.com/contact.html" class="btn btn-glass">Ask a question</a></p>') + f'''
<section class="sec">
  <div class="wrap">
    <div class="sec-head center"><h2>What&rsquo;s included</h2></div>
    <div class="svc-grid">{incl_html}</div>
  </div>
</section>
<section class="sec" style="padding-top:0">
  <div class="wrap">
    <div class="sec-head center"><h2>Pricing</h2></div>
    <div class="plans svc-plans" data-stagger style="--n:{len(plans)}">{''.join(plans)}</div>
    {extra}
  </div>
</section>
{svc_order(slug, order_items)}
<section class="sec" style="padding-top:0">
  <div class="wrap narrow">
    <div class="sec-head center"><h2>Questions</h2></div>
    {faq(faqs)}
  </div>
</section>
{MORE_SERVICES}
<script src="assets/js/svc.js?v={ver('assets/js/svc.js')}" defer></script>'''
    PAGES[slug + '.html'] = (title, desc, body)

SERVICES = [
  ('new-business-starter', 'New business starter', 'Website, domain, email, logo and cards', 'star'),
  ('ai-receptionist', 'AI receptionist', 'Answers your calls 24/7', 'phone'),
  ('reviews-reputation', 'Reviews &amp; reputation', 'More 5-star reviews, replies drafted', 'chat'),
  ('social-media-management', 'Social media', '12 posts a month, done for you', 'mega'),
  ('blog-content', 'Blog &amp; content', '2 articles a month on your site', 'doc'),
  ('business-listings', 'Business listings', 'Correct on Yelp, Apple Maps, Bing', 'pin'),
  ('ads-management', 'Ads management', 'Google and Facebook ads', 'chart'),
  ('website-accessibility', 'Accessibility', 'WCAG audit and fixes', 'access'),
  ('google-workspace-microsoft-365', 'Google Workspace &amp; M365', 'Set up on your domain', 'mail'),
  ('business-extras', 'Printing, photos &amp; LLC', 'Quoted and handled for you', 'print'),
  ('online-store', 'Online store', 'Sell online with your own store', 'card'),
  ('online-booking', 'Online booking', 'Let customers book 24/7', 'cal'),
  ('local-seo', 'Local SEO', 'Show up in local Google searches', 'search'),
  ('google-business-profile-management', 'Google Business Profile', 'Posts, photos and review replies', 'pin'),
  ('branding', 'Branding kit', 'Logo, colors and fonts', 'design'),
  ('website-care', 'Website care', 'Updates and backups for any site', 'shield'),
  ('website-migration', 'Site &amp; email move', 'Move to us without downtime', 'bolt'),
  ('reseller', 'Reseller program', '20% off for agencies and freelancers', 'star'),
]
MORE_SERVICES = '''<section class="sec" style="padding-top:0"><div class="wrap"><div class="sec-head center"><h2>More ways we can help</h2></div><div class="svc-more">''' + ''.join(
  f'<a class="svc-mini reveal" href="{s}.html"><span class="svc-ico">{icon(k)}</span><b>{n}</b><span>{d}</span></a>' for s, n, d, k in SERVICES) + \
  '<a class="svc-mini reveal" href="https://datasparktech.com/services.html"><span class="svc-ico">' + icon('tool') + '</span><b>Custom software &amp; AI</b><span>Apps, portals and automation</span></a></div></div></section>'

# ---- Online store ----
svc_page('online-store', 'Online store', 'Your own online store, <span class="grad-text">ready to sell.</span>',
 'A fast, good-looking store on your own domain with secure checkout. Pay once for the build, or spread it out monthly with hosting and updates included.',
 'Online Store Website for Small Businesses | DataSpark Tech', 'Get a custom online store with secure Stripe checkout: $699 one-time build, or $79/month with hosting and updates included.',
 [svc_plan('store_build', 'Store build', 699, ' one-time', 'Add a hosting plan from $12/month', ['Custom store design', 'Up to 25 products set up for you', 'Secure Stripe checkout', 'Shipping, delivery or pickup options', 'Order emails to you and your customer', '2 rounds of revisions']),
  svc_plan('store_monthly', 'Store plan', 79, '/month', '12-month minimum, then month-to-month', ['Everything in Store build', '$0 up front', 'Hosting, SSL and backups included', '1 hour of product and content edits a month', 'Uptime monitoring', 'Priority support'], hot=True)],
 [('store_build', 'Store build: $699 one-time'), ('store_monthly', 'Store plan: $79/month (12-month minimum)')],
 [('design', 'Designed for your brand', 'A custom storefront that looks like your business, not a template, and works great on phones.'),
  ('card', 'Secure checkout', 'Customers pay by card, Apple Pay or Google Pay through Stripe. Money goes straight to your Stripe account.'),
  ('tool', 'Products set up for you', 'Send us your photos, prices and descriptions and we load your first 25 products, with options like size or color.'),
  ('chat', 'Order notifications', 'You and your customer get an email for every order, so nothing slips through.'),
  ('search', 'Found on Google', 'Product pages are built with search in mind: fast, with clean titles and descriptions.'),
  ('shield', 'Hosting you don&rsquo;t think about', 'The monthly plan includes hosting, SSL, backups and monitoring. With the one-time build, pick any hosting plan.')],
 [('Do you take a cut of my sales?', 'No. You pay Stripe&rsquo;s standard card processing fees directly; we don&rsquo;t add any fee on your sales.'),
  ('How long does it take?', 'Most stores are ready to review in 1 to 2 weeks after we receive your products and photos.'),
  ('Can I add more than 25 products?', 'Yes. You can add products yourself any time, or we can load more for you at $40/hour.'),
  ('What happens after 12 months on the Store plan?', 'It continues month-to-month and you can cancel any time with 30 days&rsquo; notice. The store content and your products are yours.'),
  ('I already have a website. Can you add a store to it?', 'Often, yes. <a href="https://domain.datasparktech.com/contact.html">Send us a ticket</a> with your site address and we&rsquo;ll tell you the best option.')])

# ---- Online booking ----
svc_page('online-booking', 'Online booking', 'Let customers <span class="grad-text">book themselves.</span>',
 'Add online booking to your DataSpark website so customers can pick a service and time without calling. $15 a month, and included free on the Pro plan.',
 'Online Booking for Your Website | DataSpark Tech', 'Add online appointment booking to your DataSpark website for $15/month. Included in the Pro plan.',
 [svc_plan('booking', 'Booking add-on', 15, '/month', 'Cancel any time. Included in the Pro plan.', ['Booking page on your website', 'Your services, prices and lengths', 'Your opening hours and days off', 'Email confirmation to you and the customer', 'Works on phones', 'We set it up for you'], hot=True)],
 [('booking', 'Booking add-on: $15/month')],
 [('cal', 'Your schedule, your rules', 'Set opening hours, how long each service takes, breaks and days off. Customers only see times you&rsquo;re free.'),
  ('phone', 'Easy on phones', 'Most bookings happen on a phone, so the booking page is built for small screens first.'),
  ('chat', 'Confirmations by email', 'You and your customer get an email for every booking with the date, time and service.'),
  ('tool', 'Set up for you', 'Send us your services and hours and we configure everything and add a Book now button across your site.')],
 [('Do I need a DataSpark website?', 'Yes, booking is an add-on for websites we host. If you&rsquo;re on another platform, <a href="https://domain.datasparktech.com/contact.html">ask us</a> about adding it or moving your site.'),
  ('Is it included in any plan?', 'Yes. The Pro plan ($59/month) includes online booking at no extra cost.'),
  ('Can customers pay when they book?', 'Not with the basic add-on. If you need deposits or prepayment, <a href="https://domain.datasparktech.com/contact.html">ask us</a> and we&rsquo;ll quote it.'),
  ('Can I cancel?', 'Yes, any time. Booking is removed at the end of the month you&rsquo;ve paid for.')])

# ---- Local SEO ----
svc_page('local-seo', 'Local SEO', 'Get found by customers <span class="grad-text">near you.</span>',
 'Monthly local SEO for small businesses: we improve your site, your listings and your content so you show up when people nearby search for what you do.',
 'Local SEO Services for Small Businesses: $149/month | DataSpark Tech', 'Monthly local SEO for $149/month: on-page fixes, local listings, a new page or post every month and a plain-English report. Cancel any time.',
 [svc_plan('seo', 'Local SEO', 149, '/month', 'Cancel any time. No long contract.', ['Keyword and competitor research', 'On-page fixes every month', 'One new service, area or blog page a month', 'Local directory listings cleanup', 'Rank tracking for up to 15 keywords', 'Monthly report in plain English'], hot=True)],
 [('seo', 'Local SEO: $149/month')],
 [('search', 'Research first', 'We find the searches your customers actually use and where your competitors are beating you.'),
  ('tool', 'Fixes on your site', 'Titles, descriptions, speed, structure and local details, fixed every month. Works on DataSpark sites and most WordPress sites.'),
  ('design', 'Fresh content', 'Each month we write and publish one new page or post aimed at a search you want to win.'),
  ('pin', 'Consistent listings', 'We clean up your business name, address and phone across major directories so Google trusts them.'),
  ('eye', 'Clear reporting', 'A short monthly report shows where you rank, what we did and what&rsquo;s next.')],
 [('How fast will I see results?', 'Local SEO usually takes 3 to 6 months to show steady gains. We&rsquo;ll be honest about what&rsquo;s realistic for your market.'),
  ('Do you guarantee #1 on Google?', 'No one can honestly guarantee rankings. We guarantee the work: every month you&rsquo;ll see exactly what we did.'),
  ('Does it include my Google Business Profile?', 'We make sure your profile details match your site. Weekly posts, photos and review replies are our <a href="google-business-profile-management.html">Google Business Profile management</a> service ($49/month).'),
  ('Do I need a DataSpark website?', 'No. We work on DataSpark sites and most WordPress sites. For other platforms we&rsquo;ll check first and tell you what we can change.'),
  ('Can I cancel?', 'Yes, any time, effective at the end of the month you&rsquo;ve paid for.')])

# ---- GBP management ----
svc_page('google-business-profile-management', 'Google Business Profile', 'Keep your Google profile <span class="grad-text">busy and fresh.</span>',
 'Active profiles get more calls. We post updates, add photos, reply to reviews and keep your details right, from $29 a month.',
 'Google Business Profile Management from $29/month | DataSpark Tech', 'Google Business Profile care from $29/month: posts, review replies and a monthly Google Maps report. Full management with weekly posts and photos for $49/month.',
 [svc_plan('gbp_care', 'Profile care', 29, '/month', 'Cancel any time', ['2 posts a month', 'Replies to every review within 2 business days', 'Hours and holiday updates', 'Monthly Google Maps report (calls, views, directions)']),
  svc_plan('gbp_mgmt', 'Profile management', 49, '/month', 'Cancel any time', ['4 posts a month', 'New photos added monthly', 'Replies to every review within 2 business days', 'Hours, services and holiday updates', 'Questions answered', 'Monthly calls-and-views report'], hot=True)],
 [('gbp_mgmt', 'Profile management: $49/month (weekly posts and photos)'), ('gbp_care', 'Profile care: $29/month (posts twice a month and review replies)')],
 [('chat', 'Weekly posts', 'Offers, news and tips posted every week so your profile looks active to customers and to Google.'),
  ('star', 'Review replies', 'We reply to every review, good or bad, in your voice, and flag anything that needs your attention.'),
  ('eye', 'Photos that sell', 'We add fresh photos you send us, or from your website, every month.'),
  ('pin', 'Always accurate', 'Hours, holiday closures, services and links kept up to date.')],
 [('I don&rsquo;t have a profile yet. Can you set one up?', 'Yes. Profile setup is a one-time $75 add-on on our <a href="pay.html">payment page</a>, or just order management and we&rsquo;ll set it up as part of your first month.'),
  ('Do I have to give you my password?', 'No. You add us as a manager on your profile, and you can remove us any time.'),
  ('Will you reply to negative reviews?', 'Yes, calmly and professionally. We&rsquo;ll check with you before replying to anything sensitive.'),
  ('Can I cancel?', 'Yes, any time, effective at the end of the month you&rsquo;ve paid for.')])

# ---- Branding ----
svc_page('branding', 'Branding kit', 'A brand that looks <span class="grad-text">as good as your work.</span>',
 'A custom logo with matching colors, fonts and ready-to-use files for your website, social media and print. From $99.',
 'Small Business Logo &amp; Branding Kit from $99 | DataSpark Tech', 'Logo and brand starter kit for $99, or the full branding kit (3 logo concepts, colors, fonts, social images and print files) for $249 one-time.',
 [svc_plan('brand_starter', 'Logo &amp; brand starter', 99, ' one-time', 'Ready in about 5 business days', ['1 custom logo concept', '1 round of revisions', 'Color palette and font pairing', 'Social profile image', 'PNG and SVG files you own']),
  svc_plan('branding', 'Branding kit', 249, ' one-time', 'Ready in about 7 to 10 days', ['3 logo concepts', '2 rounds of revisions', 'Color palette and font pairing', 'Social profile and cover images', 'Business card design', 'PNG, SVG and PDF files you own'], hot=True)],
 [('branding', 'Full branding kit: $249 one-time'), ('brand_starter', 'Logo &amp; brand starter: $99 one-time')],
 [('design', 'Custom logo', 'Three original concepts based on a short questionnaire about your business, then two rounds of changes on the one you pick.'),
  ('eye', 'Colors and fonts', 'A palette and font pairing that work together on screens and in print.'),
  ('phone', 'Ready for social', 'Profile pictures and cover images sized for Facebook, Instagram and Google.'),
  ('card', 'Print-ready', 'A business card design and print-ready PDF files.'),
  ('tool', 'A one-page brand guide', 'Simple rules for using your logo, colors and fonts so everything stays consistent.')],
 [('Do I own the logo?', 'Yes. Once paid, you own the final logo and all the files.'),
  ('What if I don&rsquo;t like any of the concepts?', 'Tell us what&rsquo;s missing and we&rsquo;ll do one fresh round of concepts before revisions start.'),
  ('Can you use the brand on my website?', 'Yes. If we build or care for your website, we apply the new brand at no extra charge.'),
  ('I just need a simple text logo.', 'Our simple text logo is a $75 add-on on the <a href="pay.html">payment page</a>.')])

# ---- Website care (any site) ----
svc_page('website-care', 'Website care', 'Care for the website <span class="grad-text">you already have.</span>',
 'Updates, backups, monitoring and small edits for any small business website, including WordPress. $29 a month, cancel any time.',
 'Website Care &amp; Maintenance Plan: $29/month for Any Site | DataSpark Tech', 'Website maintenance for any site for $29/month: updates, daily backups, uptime monitoring, security checks and 30 minutes of edits.',
 [svc_plan('care_any', 'Website care', 29, '/month', 'Cancel any time. Works with your current host.', ['WordPress core, theme and plugin updates', 'Daily backups kept 30 days', 'Uptime checks every 30 minutes', 'Monthly security check', '30 minutes of small edits a month', 'Monthly report'], hot=True)],
 [('care_any', 'Website care: $29/month')],
 [('shield', 'Updates done safely', 'We update WordPress, themes and plugins with a backup taken first, and check the site afterwards.'),
  ('tool', 'Backups you can count on', 'Daily backups kept for 30 days, so a bad update or a hack doesn&rsquo;t mean starting over.'),
  ('eye', 'Monitoring', 'We check your site every 30 minutes and get an alert if it goes down.'),
  ('design', 'Small edits included', 'Up to 30 minutes a month for text, photo and price changes. Just email us.')],
 [('Does it work with my host?', 'Usually, yes. We need admin access to your site and, for backups, access to your hosting. We check before your first month starts and refund you if we can&rsquo;t support your setup.'),
  ('What platforms do you support?', 'WordPress fully. Wix, Squarespace and similar builders get monitoring and edits (they handle their own updates and backups).'),
  ('I have a DataSpark website.', 'Your Care or Pro plan already covers this. This plan is for sites built elsewhere.'),
  ('What if my site gets hacked?', 'We restore it from a backup at no extra cost. A deeper cleanup is quoted separately.'),
  ('Can I cancel?', 'Yes, any time, effective at the end of the month you&rsquo;ve paid for.')])

# ---- Migration ----
svc_page('website-migration', 'Site &amp; email move', 'Move your website and email <span class="grad-text">without the headache.</span>',
 'We copy your site and mailboxes to DataSpark, test everything, then switch over with little or no downtime. $99, or free with any paid hosting plan.',
 'Website &amp; Email Migration: $99, Free with Hosting | DataSpark Tech', 'We move your website and email to DataSpark for $99, or free with any paid hosting plan. Tested before the switch, little or no downtime.',
 [svc_plan('migration', 'Site &amp; email move', 99, ' one-time', 'Free with any paid hosting plan', ['Website files and database copied', 'Up to 5 mailboxes moved', 'Tested on a private link first', 'DNS switched for you', 'Little or no downtime', 'Done within 3 business days'], hot=True)],
 [('migration', 'Site and email move: $99 one-time')],
 [('tool', 'We do the heavy lifting', 'Files, database, email and DNS: we copy everything and keep your old site running until the new one is ready.'),
  ('eye', 'Tested first', 'You get a private link to check the moved site before anything switches over.'),
  ('chat', 'Email included', 'Up to 5 mailboxes copied with their existing messages. Larger moves are quoted.'),
  ('bolt', 'Fast switch', 'We change DNS at a quiet time. Most visitors never notice.')],
 [('Is it really free with hosting?', 'Yes. If you buy any paid <a href="https://domain.datasparktech.com/hosting.html">hosting plan</a>, the move is included. Just reply to your welcome email with your current host details.'),
  ('What do you need from me?', 'Access to your current hosting (or a full backup), your domain, and the passwords for any mailboxes we&rsquo;re moving. Where possible you add us as a user instead of sharing passwords, and we never ask for passwords by plain email.'),
  ('What can&rsquo;t you move?', 'A copy covers the site as it is today. Rebuilding, redesigning or fixing a broken site is quoted separately.'),
  ('Will my email stop working?', 'There can be a short gap of a few minutes while DNS updates. We schedule the switch out of business hours.')])

# ---- Reseller program ----
RES_FORM = '''<section class="sec" id="apply" style="padding-top:0"><div class="wrap narrow">
  <form class="form svc-ticket" novalidate>
    <h2>Apply to resell</h2>
    <input type="text" name="_hp" tabindex="-1" autocomplete="off" class="sr-only" aria-hidden="true">
    <div class="row">
      <div class="f"><label>Your name<input name="name" required autocomplete="name"></label></div>
      <div class="f"><label>Email<input name="email" type="email" required autocomplete="email"></label></div>
      <div class="f"><label>Business or agency<input name="domain" placeholder="Name or website"></label></div>
      <div class="f"><label>Phone (optional)<input name="phone" type="tel" autocomplete="tel"></label></div>
    </div>
    <div class="f"><label>Tell us about your clients<textarea name="message" rows="4" required placeholder="What you do, how many clients you have, and which services you&rsquo;d resell."></textarea></label></div>
    <button class="btn btn-primary" type="submit" style="margin-top:14px">Send application {ARROW}</button>
    <p class="form-msg" role="status" aria-live="polite"></p>
    <p class="small muted">We reply within 1 business day.</p>
  </form>
</div></section>'''.replace('{ARROW}', ARROW)
PAGES['reseller.html'] = ('Reseller Program for Agencies &amp; Freelancers: 20% Off | DataSpark Tech',
 'Resell DataSpark domains, hosting, websites and services to your clients at 20% off our list prices.',
 page_hero('Reseller program', 'Resell our services at <span class="grad-text">20% off.</span>',
  'For agencies, freelancers, IT consultants and marketers. Offer your clients domains, hosting, websites and marketing services, and keep the difference.',
  f'<p class="reveal" style="--d:.45s;margin-top:22px"><a href="#apply" class="btn btn-primary">Apply now {ARROW}</a></p>') + f'''
<section class="sec"><div class="wrap">
  <div class="sec-head center"><h2>How it works</h2></div>
  <div class="svc-grid">
    <div class="svc-incl reveal"><span class="svc-ico">{icon('star')}</span><div><h3>1. Apply</h3><p>Tell us about your business and clients. We review applications within 1 business day.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('card')}</span><div><h3>2. Get your code</h3><p>Approved resellers get a personal code that takes 20% off list prices at checkout.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('tool')}</span><div><h3>3. Order for clients</h3><p>Order domains, hosting, websites and services for your clients. You set your own price to them.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('chat')}</span><div><h3>4. We deliver</h3><p>We build, host and support. Your clients only deal with us if you want them to.</p></div></div>
  </div>
</div></section>
<section class="sec" style="padding-top:0"><div class="wrap narrow">
  <div class="sec-head center"><h2>What you can resell</h2></div>
  <table class="svc-table"><thead><tr><th>Service</th><th>List price</th><th>Your price</th></tr></thead><tbody>
  {''.join(f'<tr><td>{n}</td><td>{l}</td><td><b>{r}</b></td></tr>' for n, l, r in [
    ('Starter website', '$350', '$280'), ('Online store build', '$699', '$559.20'), ('Branding kit', '$249', '$199.20'),
    ('Local SEO', '$149/mo', '$119.20/mo'), ('Google Business Profile management', '$49/mo', '$39.20/mo'),
    ('Website care (any site)', '$29/mo', '$23.20/mo'), ('Site &amp; email move', '$99', '$79.20'),
    ('Domains and hosting', 'List price', '20% off')])}
  </tbody></table>
  <p class="small muted" style="margin-top:12px">Discount applies to list prices, before tax. Not combined with other promotions or sale prices.</p>
</div></section>
{RES_FORM}
<section class="sec" style="padding-top:0"><div class="wrap narrow"><div class="sec-head center"><h2>Questions</h2></div>{faq([
  ('Who can join?', 'Anyone who regularly buys web services for clients: agencies, freelancers, IT providers, marketers and consultants.'),
  ('Is there a minimum?', 'No minimum spend. We may review accounts with no orders after 12 months.'),
  ('Who owns the client&rsquo;s domain?', 'Domains should be registered in your client&rsquo;s name. ICANN rules make the person listed as registrant the owner.'),
  ('Who supports the client?', 'You choose: you handle your clients and we support you, or we support them directly.'),
])}</div></section>
{MORE_SERVICES}
<script src="assets/js/svc.js?v={ver('assets/js/svc.js')}" defer></script>''')

exec(open(os.path.join(SRC, 'svc_more.py')).read())

# Link the new services from the main services and pricing pages.
for _pg in ('services.html', 'pricing.html'):
    _t, _d, _b = PAGES[_pg]
    PAGES[_pg] = (_t, _d, _b + MORE_SERVICES.replace('More ways we can help', 'More services, priced up front'))
