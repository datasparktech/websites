# Instant website preview + free tools (QR code maker, email signature builder, business name & domain ideas).
# Executed by build.py after svc.py. The website checkup is the existing audit.html.
import json as _json, glob as _glob

# ---------------- instant preview data (from the live template demos) ----------------
TRADE_LABELS = {
  'plumbing': 'Plumber', 'hvac': 'Heating & air (HVAC)', 'roofing': 'Roofer / contractor', 'landscaping': 'Landscaping & lawn care',
  'cleaning': 'Cleaning service', 'auto-repair': 'Auto repair', 'salon': 'Salon / barber / spa', 'restaurant': 'Restaurant / food',
  'bakery': 'Bakery / cafe', 'fitness': 'Gym / fitness', 'dental': 'Dental / medical', 'pet-grooming': 'Pet grooming / pet care',
  'accountant': 'Accounting / tax / law', 'real-estate': 'Real estate', 'photographer': 'Photographer / creative',
}
_instant = {}
for _f in sorted(_glob.glob(os.path.join(OUT, '_client-template', 'templates', '*.json'))):
    _k = os.path.basename(_f)[:-5]
    if _k not in TRADE_LABELS or not os.path.exists(os.path.join(OUT, 'templates', _k, 'index.html')): continue
    _c = _json.load(open(_f)); _b = _c['business']
    _instant[_k] = {'label': TRADE_LABELS[_k], 'name': _b['name'], 'city': _b['address'].get('city', ''), 'state': _b['address'].get('state', ''),
                    'phone': _b.get('phone', ''), 'style': _c['site'].get('style', '')}
os.makedirs(os.path.join(OUT, 'assets', 'data'), exist_ok=True)
with open(os.path.join(OUT, 'assets', 'data', 'instant.json'), 'w') as _fh: _json.dump(_instant, _fh, separators=(',', ':'))
_trade_opts = ''.join(f'<option value="{k}">{html.escape(v["label"])}</option>' for k, v in sorted(_instant.items(), key=lambda kv: kv[1]['label']))
TOOLS_JS = f'<script src="assets/js/tools.js?v={ver("assets/js/tools.js")}" defer></script>'

INSTANT_BODY = f'''<section class="dark page-hero ip-hero">
  <div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="gridlines" aria-hidden="true"></div>
  <div class="wrap">
    <span class="secure reveal">Free &middot; takes 10 seconds &middot; no email needed</span>
    <h1 class="split-words">See your new website <span class="grad-text">right now.</span></h1>
    <p class="lead reveal" style="--d:.3s">Tell us your business name, what you do and where. We&rsquo;ll show you a sample homepage with your name on it, instantly. Like it? We&rsquo;ll make it fully yours.</p>
    <form class="ip-form card reveal" id="ip-form" style="--d:.45s" novalidate>
      <label class="f"><span>Business name</span><input name="name" required maxlength="60" placeholder="e.g. Rivera Plumbing" autocomplete="organization"></label>
      <label class="f"><span>What you do</span><select name="trade" required><option value="">Choose your business type</option>{_trade_opts}</select></label>
      <label class="f"><span>City</span><input name="city" required maxlength="40" placeholder="e.g. Plano, TX" autocomplete="address-level2"></label>
      <label class="f"><span>Phone <small>(optional)</small></span><input name="phone" type="tel" maxlength="20" placeholder="(214) 555-0123" autocomplete="tel"></label>
      <button class="btn btn-primary" type="submit">Show my website {ARROW}</button>
      <p class="form-msg" role="status" aria-live="polite"></p>
    </form>
  </div>
</section>
<section class="sec ip-result" id="ip-result" hidden>
  <div class="wrap">
    <div class="ip-bar">
      <div><h2 id="ip-title">Your website preview</h2><p class="muted">A sample made from one of our designs. Text and photos are placeholders we&rsquo;d replace with yours.</p></div>
      <div class="ip-tools">
        <div class="seg" role="group" aria-label="Screen size"><button type="button" data-dev="desk" aria-pressed="true">Computer</button><button type="button" data-dev="phone" aria-pressed="false">Phone</button></div>
        <label class="ip-other">Try another design <select id="ip-swap">{_trade_opts}</select></label>
      </div>
    </div>
    <div class="ip-frame" data-dev="desk"><div class="ip-chrome"><i></i><i></i><i></i><span id="ip-url">yourbusiness.com</span></div><iframe id="ip-iframe" title="Your website preview" loading="lazy"></iframe></div>
    <div class="ip-claim card" id="ip-claim">
      <div class="ip-claim-text"><h3>Like it? Let&rsquo;s make it yours.</h3><p>We&rsquo;ll swap in your real services, photos, colors and reviews, set up Google, and launch it on your own domain. You see the finished site before you pay anything final.</p></div>
      <form id="ip-save" novalidate>
        <label class="f"><span>Your email</span><input name="email" type="email" required autocomplete="email" placeholder="you@business.com"></label>
        <label class="f"><span>Phone <small>(optional)</small></span><input name="phone" type="tel" autocomplete="tel"></label>
        <input type="text" name="_hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
        <div class="ip-actions"><button class="btn btn-primary" type="submit" data-go="claim">Claim it for $99 {ARROW}</button><button class="btn btn-line" type="submit" data-go="save">Just send me this preview</button></div>
        <p class="small muted">Flash sale: $99 covers your website build plus domain, hosting, SSL and security for the first year. Then $17.99/year domain renewal plus a hosting plan. Don&rsquo;t love the finished preview? We redo it or refund you.</p>
        <p class="form-msg" role="status" aria-live="polite"></p>
      </form>
      <div class="ip-done" hidden><h3>Saved!</h3><p>We&rsquo;ll email you within one business day with next steps. Questions? <a href="mailto:{EMAIL}">{EMAIL}</a></p></div>
    </div>
  </div>
</section>
<section class="sec tint">
  <div class="wrap">
    <div class="sec-head center"><h2>From sample to your real website</h2></div>
    <ol class="free-steps" data-stagger>
      <li class="reveal"><b>See it</b><span>Your instant sample, above. Try a few designs.</span></li>
      <li class="reveal"><b>Tell us about you</b><span>Services, photos, hours and the areas you serve. A short form or a quick call.</span></li>
      <li class="reveal"><b>Custom preview</b><span>We build your real site, written for your business, usually within a few days.</span></li>
      <li class="reveal"><b>Launch</b><span>Approve it and it goes live on your domain, set up for Google.</span></li>
    </ol>
  </div>
</section>
<script>window.DS_INSTANT={{api:"{SUPA_URL}/functions/v1/intake"}};</script>{TOOLS_JS}'''
PAGES['instant-preview.html'] = ('See Your New Website Instantly, Free | DataSpark Tech', 'Type your business name and city and see a sample of your new website in seconds. Free, no email needed. Like it? We make it yours for $99.', INSTANT_BODY)

# ---------------- free tools hub ----------------
def tool_card(href, title, text, cta):
    return f'<a class="card tool-card reveal" href="{href}"><h3>{title}</h3><p>{text}</p><span class="tool-go">{cta} {ARROW}</span></a>'
TOOLS_BODY = page_hero('Free tools', 'Free tools for <span class="grad-text">small businesses.</span>', 'Quick, useful tools we built for local business owners. No sign-up, no cost.') + f'''
<section class="sec"><div class="wrap"><div class="grid-3 tool-grid" data-stagger>
  {tool_card('instant-preview.html', 'Instant website preview', 'Type your business name and city and see a sample of your new website in seconds.', 'See my website')}
  {tool_card('audit.html', 'Website checkup', 'Check your current site&rsquo;s speed, phone experience, SEO and accessibility, with plain-English fixes.', 'Check my site')}
  {tool_card('business-name-generator.html', 'Business name &amp; domain ideas', 'Get name ideas for your business and see which .com domains are still free to register.', 'Find a name')}
  {tool_card('qr-code-generator.html', 'QR code maker', 'Make a QR code for your website, Google review link, menu or Wi-Fi. Download as PNG or SVG.', 'Make a QR code')}
  {tool_card('email-signature-generator.html', 'Email signature builder', 'A clean, professional email signature for Gmail, Outlook or Apple Mail in one minute.', 'Build my signature')}
</div></div></section>
<section class="sec tint"><div class="wrap narrow center"><h2>Need more than a tool?</h2><p>We build fast, modern websites for local businesses, with a free preview first.</p><p><a class="btn btn-primary" href="instant-preview.html">See your website free {ARROW}</a></p></div></section>'''
PAGES['tools.html'] = ('Free Tools for Small Businesses | DataSpark Tech', 'Free tools for local business owners: instant website preview, website checkup, business name and domain ideas, QR code maker and email signature builder.', TOOLS_BODY)

def tool_cta():
    return f'''<section class="sec tint"><div class="wrap narrow center"><h2>Want a website to go with it?</h2><p>See a sample of your new website in 10 seconds. Free, no email needed.</p><p><a class="btn btn-primary" href="instant-preview.html">See my website {ARROW}</a> <a class="btn btn-line" href="tools.html">More free tools</a></p></div></section>'''

# ---------------- QR code maker ----------------
QR_BODY = page_hero('Free tool', 'Free <span class="grad-text">QR code maker.</span>', 'For your website, Google review link, menu, phone number or Wi-Fi. Works offline, never expires, no sign-up.') + f'''
<section class="sec"><div class="wrap"><div class="tool-split">
  <form class="card tool-form" id="qr-form" novalidate>
    <div class="seg qr-type" role="group" aria-label="QR code type"><button type="button" data-t="url" aria-pressed="true">Link</button><button type="button" data-t="tel" aria-pressed="false">Phone</button><button type="button" data-t="wifi" aria-pressed="false">Wi-Fi</button><button type="button" data-t="text" aria-pressed="false">Text</button></div>
    <div data-for="url"><label class="f"><span>Website or link</span><input name="url" placeholder="https://yourbusiness.com or your Google review link" value="https://"></label></div>
    <div data-for="tel" hidden><label class="f"><span>Phone number</span><input name="tel" type="tel" placeholder="(214) 555-0123"></label></div>
    <div data-for="wifi" hidden><label class="f"><span>Network name</span><input name="ssid"></label><label class="f"><span>Password</span><input name="pass"></label><label class="f"><span>Security</span><select name="enc"><option>WPA</option><option>WEP</option><option value="nopass">None</option></select></label></div>
    <div data-for="text" hidden><label class="f"><span>Text</span><textarea name="text" rows="3" maxlength="500"></textarea></label></div>
    <div class="fgrid"><label class="f"><span>Color</span><input name="color" type="color" value="#111111"></label><label class="f"><span>Size</span><select name="size"><option value="512">Medium (512px)</option><option value="1024" selected>Large (1024px)</option><option value="2048">Print (2048px)</option></select></label></div>
    <p class="small muted">Tip: test the code with your phone camera before you print it. Keep good contrast (dark code on a light background).</p>
  </form>
  <div class="card qr-out"><div id="qr-img" class="qr-img" aria-live="polite"><p class="muted">Your QR code appears here.</p></div>
    <div class="row"><button class="btn btn-primary" id="qr-png" type="button" disabled>Download PNG</button><button class="btn btn-line" id="qr-svg" type="button" disabled>Download SVG</button></div></div>
</div></div></section>
<section class="sec"><div class="wrap narrow">{faq([
  ('Do these QR codes expire?', 'No. The code contains your link or text directly, so it works forever and doesn&rsquo;t depend on our servers. Nothing is tracked.'),
  ('How do I get my Google review link?', 'Open your Google Business Profile, choose &ldquo;Ask for reviews&rdquo; (or &ldquo;Get more reviews&rdquo;) and copy the short link. Paste it above.'),
  ('PNG or SVG?', 'PNG is fine for screens, social posts and most printing. SVG stays sharp at any size, which is best for signs, banners and vehicle wraps.'),
])}</div></section>{tool_cta()}
<script src="assets/js/vendor/qrcode.js?v={ver('assets/js/vendor/qrcode.js')}" defer></script>{TOOLS_JS}'''
PAGES['qr-code-generator.html'] = ('Free QR Code Maker for Small Businesses (PNG & SVG) | DataSpark Tech', 'Make a free QR code for your website, Google review link, menu, phone or Wi-Fi. Download PNG or SVG. Never expires, no sign-up.', QR_BODY)

# ---------------- email signature builder ----------------
SIG_BODY = page_hero('Free tool', 'Free <span class="grad-text">email signature</span> builder.', 'A clean, professional signature for Gmail, Outlook or Apple Mail. Fill in your details, copy, paste. Done.') + f'''
<section class="sec"><div class="wrap"><div class="tool-split">
  <form class="card tool-form" id="sig-form" novalidate>
    <div class="fgrid">
      <label class="f"><span>Your name</span><input name="name" placeholder="Maria Lopez" autocomplete="name"></label>
      <label class="f"><span>Job title</span><input name="title" placeholder="Owner"></label>
      <label class="f"><span>Business name</span><input name="biz" placeholder="Lopez Landscaping" autocomplete="organization"></label>
      <label class="f"><span>Phone</span><input name="phone" type="tel" placeholder="(214) 555-0123" autocomplete="tel"></label>
      <label class="f"><span>Email</span><input name="email" type="email" placeholder="maria@lopezlandscaping.com" autocomplete="email"></label>
      <label class="f"><span>Website</span><input name="web" placeholder="lopezlandscaping.com"></label>
      <label class="f full"><span>Logo image link <small>(optional, must start with https://)</small></span><input name="logo" placeholder="https://.../logo.png"></label>
      <label class="f"><span>Accent color</span><input name="color" type="color" value="#5B2EC9"></label>
      <label class="f"><span>Layout</span><select name="layout"><option value="side">Logo on the left</option><option value="stack">Stacked</option></select></label>
    </div>
    <label class="agree"><input type="checkbox" name="credit" checked><span>Include a small &ldquo;Free signature by DataSpark&rdquo; link (optional, thank you!)</span></label>
  </form>
  <div class="card sig-out"><p class="small muted">Preview</p><div id="sig-preview" class="sig-preview"></div>
    <div class="row"><button class="btn btn-primary" id="sig-copy" type="button">Copy signature</button><button class="btn btn-line" id="sig-html" type="button">Copy HTML</button></div>
    <p class="form-msg" id="sig-msg" role="status" aria-live="polite"></p>
    <details class="small"><summary>How to add it</summary><p><b>Gmail:</b> Settings &rarr; See all settings &rarr; Signature &rarr; Create new &rarr; paste. <b>Outlook:</b> Settings &rarr; Mail &rarr; Compose and reply &rarr; paste. <b>Apple Mail:</b> Settings &rarr; Signatures &rarr; + &rarr; paste.</p></details>
  </div>
</div></div></section>{tool_cta()}{TOOLS_JS}'''
PAGES['email-signature-generator.html'] = ('Free Email Signature Generator for Small Business | DataSpark Tech', 'Build a clean, professional email signature for Gmail, Outlook or Apple Mail in one minute. Free, no sign-up.', SIG_BODY)

# ---------------- business name & domain ideas ----------------
NAME_BODY = page_hero('Free tool', 'Business name &amp; <span class="grad-text">domain ideas.</span>', 'Tell us what you do and where. We&rsquo;ll suggest names and check which domains you can still register.') + f'''
<section class="sec"><div class="wrap">
  <form class="card tool-form name-form" id="name-form" novalidate>
    <div class="fgrid">
      <label class="f"><span>What you do</span><input name="what" required maxlength="40" placeholder="e.g. lawn care, bakery, plumbing"></label>
      <label class="f"><span>City or area <small>(optional)</small></span><input name="city" maxlength="30" placeholder="e.g. Frisco"></label>
      <label class="f"><span>A word you like <small>(optional)</small></span><input name="word" maxlength="20" placeholder="e.g. your name, Lone Star, Green"></label>
      <label class="f"><span>Style</span><select name="vibe"><option value="classic">Classic &amp; trustworthy</option><option value="modern">Modern &amp; short</option><option value="local">Local pride</option></select></label>
    </div>
    <button class="btn btn-primary" type="submit">Get ideas {ARROW}</button>
    <p class="form-msg" role="status" aria-live="polite"></p>
  </form>
  <div id="name-results" class="name-results" aria-live="polite"></div>
  <p class="small muted center">Availability is checked live with the registrar. Before you settle on a name, also search your state&rsquo;s business registry and the USPTO trademark database.</p>
</div></section>{tool_cta()}
<script>window.DS_NAMES={{api:"{SUPA_URL}/functions/v1/domain-ideas",store:"https://domain.datasparktech.com/domains.html"}};</script>{TOOLS_JS}'''
PAGES['business-name-generator.html'] = ('Free Business Name Generator with Domain Check | DataSpark Tech', 'Get business name ideas for your local business and instantly see which .com domains are available to register. Free, no sign-up.', NAME_BODY)

# ---------------- referral partners ----------------
PARTNER_BODY = page_hero('Partners', 'Earn <span class="grad-text">$50</span> for every business you send us.', 'For accountants, bookkeepers, insurance agents, realtors, coaches and anyone small business owners trust. Share your link; when a business you refer becomes a paying client, you get $50.') + f'''
<section class="sec" id="pt-stats-sec" hidden><div class="wrap"><div class="card pt-stats" id="pt-stats"></div></div></section>
<section class="sec pt-info"><div class="wrap">
  <ol class="free-steps" data-stagger>
    <li class="reveal"><b>Sign up</b><span>Takes one minute. You get your own referral link right away, by email too.</span></li>
    <li class="reveal"><b>Share it</b><span>Send it to clients who need a website, a domain or business email, or mention us and have them use your link.</span></li>
    <li class="reveal"><b>Get paid</b><span>When they become a paying client, you earn $50. We email you when a referral comes in and when you&rsquo;ve earned it.</span></li>
  </ol>
</div></section>
<section class="sec tint pt-info" id="join"><div class="wrap narrow">
  <div class="sec-head center"><h2>Become a partner</h2><p>Free to join. No quotas, no selling required.</p></div>
  <form class="card tool-form" id="pt-form" novalidate>
    <div class="fgrid">
      <label class="f"><span>Your name</span><input name="name" required maxlength="100" autocomplete="name"></label>
      <label class="f"><span>Email</span><input name="email" type="email" required autocomplete="email"></label>
      <label class="f"><span>Business or firm <small>(optional)</small></span><input name="company" maxlength="120" autocomplete="organization"></label>
      <label class="f"><span>What you do</span><select name="partner_kind"><option>Accountant or bookkeeper</option><option>Insurance agent</option><option>Realtor</option><option>Business coach or consultant</option><option>Marketing or print shop</option><option>Happy customer</option><option>Other</option></select></label>
      <label class="f"><span>Phone <small>(optional)</small></span><input name="phone" type="tel" maxlength="40" autocomplete="tel"></label>
    </div>
    <input type="text" name="_hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true">
    <label class="agree"><input type="checkbox" name="agree" required><span>I agree to the partner terms below.</span></label>
    <button class="btn btn-primary" type="submit">Get my referral link {ARROW}</button>
    <p class="form-msg" role="status" aria-live="polite"></p>
  </form>
  <div class="card pt-done" id="pt-done" hidden><h3>You&rsquo;re in!</h3><p>Here&rsquo;s your referral link. We also emailed it to you, with a link to see your referrals and earnings.</p>
    <div class="pt-link"><input id="pt-link" readonly><button class="btn btn-primary" type="button" id="pt-copy">Copy</button></div></div>
</div></section>
<section class="sec pt-info"><div class="wrap narrow">
  <div class="sec-head center"><h2>Partner terms</h2></div>
  <ul class="pt-terms">
    <li>You earn <b>$50</b> for each business that comes to us through your link (or names you when they sign up) and becomes a paying client, for example by paying for a website build or starting a monthly plan.</li>
    <li>We pay monthly, after the client&rsquo;s first payment has cleared. Rewards are paid by PayPal or by check, whichever you prefer. WeWe&rsquo;ll ask how you&rsquo;d like to be paid when you earn your first reward.rsquo;ll ask when you earn your first reward.</li>
    <li>Referrals count for 60 days after someone first clicks your link. One reward per business. Refunded or cancelled orders don&rsquo;t earn a reward.</li>
    <li>You can&rsquo;t refer yourself or your own business, and please don&rsquo;t spam or make promises on our behalf.</li>
    <li>We may change or end the program with notice; rewards you&rsquo;ve already earned are still paid.</li>
  </ul>
  {faq([
    ('Who are good businesses to refer?', 'Any small local business that needs a new website, a refresh, a domain or business email: trades, salons, restaurants, shops, offices and new businesses that just registered.'),
    ('Do I have to sell anything?', 'No. Share your link or introduce us, and we take it from there. Every business gets a free preview before paying.'),
    ('Can my clients get a discount?', 'Our $99 flash sale runs through December 31, and every customer sees their website before they pay anything final.'),
  ])}
</div></section>
<script>window.DS_PARTNER={{api:"{SUPA_URL}/functions/v1/intake"}};</script>{TOOLS_JS}'''
PAGES['partners.html'] = ('Referral Partner Program: Earn $50 per Client | DataSpark Tech', 'Accountants, insurance agents, realtors and coaches: earn $50 for every small business you refer that becomes a DataSpark Tech website client. Free to join.', PARTNER_BODY)
