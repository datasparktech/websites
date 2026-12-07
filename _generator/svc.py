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

SAMPLE_STORE = 'https://store-sample.datasparktechllc.workers.dev'

def svc_plan(item, name, price, per, note, feats, hot=False, cta='Order now', preview=None):
    if item in CATALOG:
        if P(item) != price: print(f'  PRICE CHECK: {item} card says ${price}, price list says {PS(item)} (the card shows the price list; review the page text)')
        price = P(item)
    shown = PS(item) if item in CATALOG else f'${price:,}'
    return f'''<div class="plan{' hot' if hot else ''} reveal">
    {'<span class="tag">Best value</span>' if hot else ''}
    <h3>{name}</h3>
    <div class="price">{shown}<small>{per}</small></div><div class="price-note">{note}</div>
    <ul>{''.join(f'<li>{f}</li>' for f in feats)}</ul>
    <button type="button" class="btn {'btn-primary' if hot else 'btn-line'} btn-block" data-pick="{item}" data-price="{price}" data-label="{name} ({shown}{per})">{cta}</button>{f'<a class="btn btn-line btn-block plan-preview" href="{preview}" target="_blank" rel="noopener">Sample preview &#8599;</a><p class="plan-preview-note">A live sample store: shop it, check out with a test card, open the admin.</p>' if preview else ''}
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

def svc_waitlist(label):
    return f'''<section class="sec" id="order" style="padding-top:0">
  <div class="wrap narrow">
    <form class="form svc-ticket" data-topic="Other" data-kind="Waitlist" novalidate>
      <h2>Join the waitlist</h2>
      <p class="muted">{label} is coming soon. Leave your details and we&rsquo;ll email you when it&rsquo;s ready. No payment, no obligation.</p>
      <input type="hidden" name="need" value="{label}">
      <input type="text" name="_hp" tabindex="-1" autocomplete="off" class="sr-only" aria-hidden="true">
      <div class="row">
        <div class="f"><label>Your name<input name="name" required autocomplete="name"></label></div>
        <div class="f"><label>Email<input name="email" type="email" required autocomplete="email"></label></div>
        <div class="f"><label>Business name<input name="domain" autocomplete="organization"></label></div>
        <div class="f"><label>Phone (optional)<input name="phone" type="tel" autocomplete="tel"></label></div>
      </div>
      <div class="f"><label>Anything we should know? (optional)<textarea name="message" rows="3" placeholder="Your trade, how many calls you get, current phone setup."></textarea></label></div>
      <button class="btn btn-primary" type="submit" style="margin-top:14px">Join the waitlist {ARROW}</button>
      <p class="form-msg" role="status" aria-live="polite"></p>
    </form>
  </div>
</section>'''

def svc_request(slug, label):
    # hand-fulfilled services: ask first, then we confirm and send a payment link (no instant checkout)
    return f'''<section class="sec" id="order" style="padding-top:0">
  <div class="wrap narrow">
    <form class="form svc-ticket" data-topic="Other" data-kind="Service request" novalidate>
      <h2>Request {label}</h2>
      <input type="hidden" name="need" value="{label}">
      <input type="text" name="_hp" tabindex="-1" autocomplete="off" class="sr-only" aria-hidden="true">
      <div class="row">
        <div class="f"><label>Your name<input name="name" required autocomplete="name"></label></div>
        <div class="f"><label>Email<input name="email" type="email" required autocomplete="email"></label></div>
        <div class="f"><label>Business name<input name="domain" required autocomplete="organization"></label></div>
        <div class="f"><label>Phone (optional)<input name="phone" type="tel" autocomplete="tel"></label></div>
      </div>
      <div class="f"><label>Tell us about your business<textarea name="message" rows="4" required placeholder="Your website, city, and anything that helps us get started."></textarea></label></div>
      <button class="btn btn-primary" type="submit" style="margin-top:14px">Send request {ARROW}</button>
      <p class="form-msg" role="status" aria-live="polite"></p>
      <p class="small muted">We reply within 1 business day to confirm the details. You only pay once we&rsquo;ve confirmed, by a secure payment link. Nothing is charged today.</p>
    </form>
  </div>
</section>'''

def svc_page(slug, crumb, h1, lead, title, desc, plans, order_items, incl, faqs, extra='', request=None, waitlist=None):
    incl_html = ''.join(f'<div class="svc-incl reveal"><span class="svc-ico">{icon(k)}</span><div><h3>{h}</h3><p>{p}</p></div></div>' for k, h, p in incl)
    body = page_hero(crumb, h1, lead, f'<p class="reveal" style="--d:.45s;margin-top:22px"><a href="#order" class="btn btn-primary">{'Join the waitlist' if waitlist else 'Request it' if request else 'Order now'} {ARROW}</a> <a href="https://domain.datasparktech.com/contact.html" class="btn btn-glass">Ask a question</a></p>') + f'''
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
{svc_waitlist(waitlist) if waitlist else svc_request(slug, request) if request else svc_order(slug, order_items)}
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
  ('ai-receptionist', 'AI receptionist', 'Coming soon: join the waitlist', 'phone'),
  ('reviews-reputation', 'Reviews &amp; reputation', 'More 5-star reviews, replies drafted', 'chat'),
  ('social-media-management', 'Social media', '12 posts a month, done for you', 'mega'),
  ('blog-content', 'Blog &amp; content', '2 articles a month on your site', 'doc'),
  ('business-listings', 'Business listings', 'Correct on Yelp, Apple Maps, Bing', 'pin'),
  ('ads-management', 'Ads management', 'Google and Facebook ads', 'chart'),
  ('website-accessibility', 'Accessibility', 'WCAG audit and fixes', 'access'),
  ('google-workspace-microsoft-365', 'Google Workspace &amp; M365', 'Set up on your domain', 'mail'),
  ('business-extras', 'Printing, photos &amp; LLC', 'Quoted and handled for you', 'print'),
  ('online-ordering', 'Online ordering', 'Restaurant orders and payments', 'card'),
  ('ai-support', 'AI support assistant', 'Answers customers 24/7, chat and email', 'chat'),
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


# Online store: plan comparison (only features each plan really has)
_Y, _N = '<span class="cmp-y" aria-label="Included">&#10003;</span>', '<span class="cmp-n" aria-label="Not included">&mdash;</span>'
_CMP_ROWS = [
    ('Price', f'{PS("online_store")}/month', f'{PS("store_monthly")}/month', f'{PS("store_build")} once, then {PS("store_monthly")}/month'),
    ('Commitment', 'Cancel any time', 'None. Cancel any time', 'First month free, then cancel any time'),
    ('Needs a DataSpark website', 'Yes', 'No', 'No'),
    ('What you get', 'A shop page inside your website', 'Your own complete store, on its own address or your domain', 'The full Store plan, designed and loaded by us'),
    ('Products, sizes, colors and stock', _Y, _Y, _Y),
    ('Secure Stripe checkout, money straight to you', _Y, _Y, _Y),
    ('Discount codes, returns and customer accounts', _Y, _Y, _Y),
    ('Live USPS and UPS rates at checkout', _N, _Y, _Y),
    ('Buy and print shipping labels', _N, _Y, _Y),
    ('Invoices and payment links', _N, _Y, _Y),
    ('Sales tax tracker and profit reports', _N, _Y, _Y),
    ('Product reviews and a blog on your store', _N, _Y, _Y),
    ('Design', 'Matches your website', '10 business templates with 3D homepages, then make it yours', 'Custom design by our team'),
    ('Who adds the products', 'You', 'You, with a guided setup wizard', 'We load up to 25 for you'),
    ('Hosting, SSL, backups and monitoring', 'With your website plan', _Y, _Y),
]
STORE_COMPARE = f'''<div class="cmp-wrap reveal">
  <h3 class="cmp-title">Which store is right for you?</h3>
  <p class="cmp-sub">The Store plan is the best value: for {PS("store_monthly")} a month you get the same complete store as our {PS("store_build")} build, with shipping labels, invoices and tax reports the add-on doesn&rsquo;t have, and no website needed.</p>
  <div class="cmp-scroll"><table class="cmp">
    <thead><tr><th scope="col"></th><th scope="col">Store add-on</th><th scope="col" class="cmp-hot"><span class="cmp-tag">Best value</span>Store plan</th><th scope="col">Done-for-you</th></tr></thead>
    <tbody>{''.join(f'<tr><th scope="row">{r}</th><td>{a}</td><td class="cmp-hot">{b}</td><td>{c}</td></tr>' for r, a, b, c in _CMP_ROWS)}</tbody>
  </table></div>
  <p class="cmp-cta"><a class="btn btn-primary" href="{SAMPLE_STORE}" target="_blank" rel="noopener">Open the sample store &#8599;</a> <a class="btn btn-line" href="{SAMPLE_STORE}/templates" target="_blank" rel="noopener">See all 10 store templates &#8599;</a> <a class="btn btn-glass" href="demos/salon/shop.html">Try the add-on demo shop</a></p>
</div>'''

# ---- Online store ----
svc_page('online-store', 'Online store', 'Your own online store, <span class="grad-text">ready to sell.</span>',
 f'Get your own complete online store for {PS("store_monthly")} a month: checkout, shipping labels, invoices, sales tax and reports, hosted for you with no commitment. Or add a simple shop to your DataSpark website, or let us build and load the whole store.',
 'Online Store for Small Business Websites | DataSpark Tech', f'Add an online store to your website for {PS("online_store")}/month: variants and stock, shipping, pickup, local delivery, digital downloads, discount codes and returns. No fees on your sales.',
 [svc_plan('online_store', 'Store add-on', 39, '/month', 'Only for DataSpark websites. Cancel any time.', ['A shop page inside your DataSpark website', 'Products with sizes, colors and stock', 'Shipping, pickup or local delivery', 'Digital downloads and gift cards', 'Discount codes and returns', 'Customer accounts and order emails', 'No fees on your sales']),
  svc_plan('store_monthly', 'Store plan', 50, '/month', 'No commitment. Cancel any time.', ['Your own complete online store, no website needed', 'Live USPS and UPS rates at checkout', 'Buy and print shipping labels', 'Invoices and payment links', 'Sales tax and profit reports', 'Reviews, blog and newsletter built in', '10 templates for your type of business, with animated 3D homepages', 'Hosting, SSL, backups and monitoring included'], hot=True, preview=SAMPLE_STORE),
  svc_plan('store_build', 'Done-for-you store', 699, ' one-time', 'Everything in the Store plan, built for you', ['The full Store plan', 'Custom store design', 'Up to 25 products loaded for you', '2 rounds of revisions', 'First month of the Store plan free, then $50/month (cancel any time)'], preview=SAMPLE_STORE)],
 [('store_monthly', 'Store plan: $50/month (no commitment)'), ('online_store', 'Store add-on: $39/month'), ('store_build', 'Done-for-you store: $699 one-time')],
 [('card', 'Secure checkout', 'Customers pay by card, Apple Pay or Google Pay through Stripe. Money goes straight to your own Stripe account.'),
  ('tool', 'Products, sizes and stock', 'Add products with photos, sizes or colors, and stock counts. You get an email when something runs low.'),
  ('pin', 'Shipping, pickup or delivery', 'Set a flat rate, free shipping over an amount, rates by order total, free pickup, or local delivery by ZIP code.'),
  ('chat', 'Orders and returns in one place', 'Mark orders shipped with tracking, print packing slips, refund in a click, and handle return requests customers send from their order page.'),
  ('doc', 'Digital products too', 'Sell gift cards, guides or files. Customers download right after paying.'),
  ('shield', 'No fees on your sales', 'You pay only Stripe&rsquo;s standard card fee. We never take a cut of your sales.')],
 [('Can I pick a design for my type of business?', f'Yes. The Store plan comes with 10 templates made for different businesses: coffee and bakery, fashion, beauty, jewelry, pets, tech, fitness and outdoor, kids and toys, organic food, and home goods. Each has its own colors, fonts and animated 3D homepage. <a href="{SAMPLE_STORE}/templates" target="_blank" rel="noopener">Preview them all</a>, apply one in a click, and change anything you like.'),
('Do you take a cut of my sales?', 'No. You pay Stripe&rsquo;s standard card processing fees directly; we don&rsquo;t add any fee on your sales.'),
  ('Can I try it first?', 'Yes. <a href="demos/salon/shop.html">Shop our demo store</a>: buy anything (no card is charged) and watch the order ship.'),
  ('Do I add the products myself?', 'With the add-on, yes, from an easy dashboard in your client portal. If you&rsquo;d rather we do it, pick the done-for-you store.'),
  ('I don&rsquo;t have a DataSpark website yet. Can I still get a store?', 'Yes. Pick the done-for-you store, or <a href="preview.html">get a free website preview</a> first and add the store to it.'),
  ('Can customers create accounts?', 'Yes. Customers can sign in with a one-time code sent to their email (no password) to see their orders, or check out as guests.')],
 extra=STORE_COMPARE)

# ---- Online ordering for restaurants ----
svc_page('online-ordering', 'Online ordering', 'Take orders on your own website, <span class="grad-text">with no commission.</span>',
 f'Pickup, delivery, dine-in table QR ordering and catering, paid online and sent straight to your kitchen screen. {PS("ordering")} a month, with no per-order fees.',
 f'Online Ordering for Restaurants: {PS("ordering")}/month, No Commission | DataSpark Tech', f'Commission-free online ordering for restaurants and cafes on your own website: pickup, delivery, table QR and catering, live order screen and receipt printing. {PS("ordering")}/month.',
 [svc_plan('ordering', 'Online ordering', 69, '/month', 'No per-order fees. Cancel any time.', ['Order online button and page on your website', 'Pickup, delivery, dine-in QR and catering', 'Menu with options, add-ons and sold-out switch', 'Live order screen with sound alerts', 'Receipt printing (any printer or 80mm)', 'Tips, promo codes and scheduled orders', 'Sales reports and CSV export'], hot=True)],
 [('ordering', 'Online ordering: $69/month')],
 [('card', 'Paid before you cook', 'Customers pay by card, Apple Pay or Google Pay through Stripe. Money goes straight to your bank, with no commission to us.'),
  ('bolt', 'Live order screen', 'New orders pop up on a tablet with a sound. Accept with a prep time, mark ready, and the customer sees it on their order page.'),
  ('print', 'Kitchen receipts', 'Print a ticket for every order on any printer, including 80mm thermal receipt printers.'),
  ('tool', 'Your menu, your rules', 'Sections, items, sizes and add-ons with prices, sold-out switches, hours, tax, tips, delivery ZIP codes and minimums.'),
  ('chart', 'Know what sells', 'Sales by day, top items, tips and an order history you can search or download.'),
  ('pin', 'Table QR codes', 'Print a QR code for each table. Guests scan, order and pay from their phone, and the table number comes with the order.')],
 [('How is this different from DoorDash or Uber Eats?', 'Those apps take a commission on every order. With online ordering on your own website, you pay a flat monthly price and keep the rest (minus Stripe&rsquo;s standard card fee).'),
  ('Can I try it?', 'Yes. <a href="demos/restaurant/order.html">Order from our demo restaurant</a>: no card is charged, and you can watch the order move through the kitchen.'),
  ('Do you deliver the food?', 'No. Delivery is by your own drivers to the ZIP codes you choose. You set the fee and the minimum order.'),
  ('Do I need a DataSpark website?', 'Online ordering is an add-on for DataSpark websites. <a href="preview.html">Get a free preview</a> of your new site first.'),
  ('Can I pause orders on a busy night?', 'Yes. One tap pauses online orders, and you can mark any item sold out.')],
 extra='<p class="center reveal" style="margin-top:22px"><a class="btn btn-glass" href="demos/restaurant/order.html">Try the live demo restaurant</a></p>')

# ---- AI support assistant (Sparky) ----
svc_page('ai-support', 'AI support assistant', 'Answer every customer, <span class="grad-text">day and night.</span>',
 f'An AI assistant that knows your business and answers customers on your website and by email, books appointments, checks orders and hands off to you when it should. {PS("assistant")} a month, free with the Pro plan.',
 f'AI Customer Support Assistant for Small Business: {PS("assistant")}/month | DataSpark Tech', f'An AI support assistant for your website and email: answers questions, books appointments, checks orders, captures leads and hands off to you. 300 conversations a month included. {PS("assistant")}/month.',
 [svc_plan('assistant', 'AI support assistant', 29, '/month', '300 conversations a month included, then 10&cent; each. Free with Pro.', ['Chat on every page of your website', 'Answers customer emails too', 'Books appointments into your schedule', 'Checks online order status', 'Captures leads and emails them to you', 'Hands off to you, and you reply live', 'Learns from your website, FAQs and documents'], hot=True)],
 [('assistant', 'AI support assistant: $29/month')],
 [('chat', 'Knows your business', 'It reads your website and learns from your questions and answers, menus, price lists and policies. It only answers from your facts.'),
  ('mail', 'Website chat and email', 'Customers chat on your site any time. Forward your support email and it answers those too, under your business name.'),
  ('cal', 'Books appointments', 'It offers open times from your schedule and books them, with a confirmation email to the customer and an alert to you.'),
  ('bolt', 'You can step in any time', 'When someone is upset or asks for a person, you get an alert and can reply live from your portal inbox.'),
  ('card', 'Checks orders', 'With online ordering or the online store, customers can ask where their order is and get an instant answer.'),
  ('shield', 'Safe and honest', 'It says it&rsquo;s an AI, never makes up prices or promises, and never asks for card numbers or passwords.')],
 [('What counts as a conversation?', 'One customer chat or email thread, however many messages it has. 300 a month are included; extra conversations are 10&cent; each on your monthly invoice.'),
  ('Can I try it?', 'Yes. Chat with Sparky on our demo <a href="demos/salon/">salon</a> (it books appointments), <a href="demos/restaurant/">restaurant</a> (it checks orders) or <a href="demos/plumbing/">plumber</a>.'),
  ('Will it make things up?', 'It only answers from your website, your answers and your documents. If it doesn&rsquo;t know, it takes the customer&rsquo;s details for you or hands off to a person.'),
  ('Is this the same as the AI phone receptionist?', 'No. This assistant handles website chat and email. The <a href="ai-receptionist.html">AI phone receptionist</a> (coming soon) will answer phone calls.'),
  ('Is it included in the Pro plan?', 'Yes. Pro plan websites get the AI support assistant at no extra cost; extra conversations past 300 a month are billed the same way.')],
 extra='<p class="center reveal" style="margin-top:22px"><a class="btn btn-glass" href="demos/salon/">Chat with the demo assistant</a></p>')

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
