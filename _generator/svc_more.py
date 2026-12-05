# More services (Dec 2026): starter bundle, AI receptionist, reputation, social, content, listings, ads,
# accessibility, Google Workspace / Microsoft 365 setup, and partner services (printing, photos, LLC setup).
# Executed from svc.py. Prices are for display; stripe-pay ONE_TIME / PLANS is the source of truth.

# ---- New business starter bundle ----
svc_page('new-business-starter', 'New business starter', 'Everything a new business needs to <span class="grad-text">get online.</span>',
 'Website, domain, business email, logo, Google profile and printed business cards, set up for you in one go. $299 one-time, then $39 a month for hosting and care after launch.',
 'New Business Starter Bundle: Website, Domain &amp; Logo for $299',
 'Starting a business? Get a 5-page website, .com domain, business email, logo, Google Business Profile and 250 QR business cards for $299, then $39/month after launch.',
 [svc_plan('starter_bundle', 'Starter bundle', 299, ' one-time', 'Then Care plan $39/month after launch (12-month minimum)', ['Website up to 5 pages, built for phones', '.com domain for the first year, in your name', '1 business email mailbox (first year)', 'Logo starter: 1 concept + 1 revision', 'Google Business Profile set up', '250 QR business cards, printed and shipped', 'Free preview before you launch'], hot=True, cta='Get the bundle')],
 [('starter_bundle', 'New business starter bundle: $299 one-time')],
 [('design', 'A real website', 'Up to 5 pages written around your services and area, with click-to-call, a quote form and Google Maps.'),
  ('pin', 'Found on Google', 'We create or claim your Google Business Profile and match it to your site so you can show up on Maps.'),
  ('mail', 'Email on your domain', 'you@yourbusiness.com instead of a Gmail address, with the security records set up so mail lands in inboxes.'),
  ('star', 'A logo you own', 'One custom logo concept and one round of changes, delivered as PNG and SVG files.'),
  ('print', 'Cards in your hand', '250 business cards with a QR code that opens your new website, printed and shipped to you.'),
  ('shield', 'Looked after', 'After launch, the Care plan covers hosting, SSL, backups and 30 minutes of edits every month.')],
 [('What does it cost after the $299?', 'Once your site is live, the Care plan is $39/month (or $390/year) for hosting, security, updates and monthly edits, with a 12-month minimum. You never pay before you have seen and approved your preview.'),
  ('Who owns the domain?', 'You do. It is registered in your business name. The first year is included; after that it renews at $30/year.'),
  ('How long does it take?', 'Most bundles are live in about 1 to 2 weeks, depending on how quickly we get your details and logo feedback.'),
  ('What if I already have a logo or domain?', 'Great, we use what you have. We&rsquo;ll put the difference toward extra pages or more cards.'),
  ('What if I don&rsquo;t like the preview?', 'We redo it based on your feedback. If you withdraw before approving the preview, we refund the $99 website part of the bundle; domain and printing costs already incurred are not refundable.')])

# ---- AI phone receptionist ----
svc_page('ai-receptionist', 'AI receptionist (coming soon)', 'Never miss a call <span class="grad-text">again.</span>',
 'Coming soon: a local business number with an AI receptionist that answers 24/7, takes messages and texts back missed calls. Join the waitlist and we&rsquo;ll let you know when it launches.',
 'AI Phone Receptionist for Small Businesses (Coming Soon) | DataSpark Tech',
 'An AI receptionist that answers your business calls 24/7, takes messages, sends your booking link and texts back missed calls. Coming soon: join the waitlist.',
 [svc_plan('receptionist', 'AI receptionist', 79, '/month', 'Planned price. Coming soon: join the waitlist below.', ['Local business phone number', 'Answers calls 24/7 in a natural voice', 'Knows your services, hours and prices', 'Takes messages and texts your booking link', 'Missed-call text-back', 'Forwards urgent calls to your cell', 'Call summary by email after every call'], hot=True, cta='Join the waitlist')],
 [('receptionist', 'AI phone receptionist: $79/month')],
 [('phone', 'Answers every call', 'Day, night and weekends. Callers get a friendly answer instead of voicemail, and you get the lead.'),
  ('chat', 'Knows your business', 'We train it on your services, prices, service area, hours and common questions from your website.'),
  ('cal', 'Books and follows up', 'It texts callers your booking link or quote form, and takes detailed messages when they would rather talk to you.'),
  ('bolt', 'Missed-call text-back', 'If a call is missed, the caller gets a text within seconds so they don&rsquo;t call your competitor next.'),
  ('mail', 'Summaries in your inbox', 'After every call you get the caller&rsquo;s name, number, what they need and how urgent it is.'),
  ('shield', 'Honest with callers', 'It introduces itself as your virtual assistant and passes urgent calls straight to you.')],
 [('Can I keep my current number?', 'Yes. Forward your existing number to the new one (when busy, after hours, or always), or we can port your number over.'),
  ('What happens after 200 minutes?', 'Extra minutes are 20&cent; each. Most small businesses use well under 200 minutes a month. We let you know before you go over.'),
  ('Will callers know it&rsquo;s AI?', 'Yes. It introduces itself as your virtual assistant. Callers can ask for you at any time and it will forward the call or take a message.'),
  ('When will it launch?', 'We are finishing setup now. Join the waitlist and we will email you as soon as it is ready. Joining is free and there is no obligation.'),
  ('Can I cancel?', 'Yes, any time, effective at the end of the month you have paid for.')], waitlist='The AI phone receptionist')

# ---- Reviews & reputation ----
svc_page('reviews-reputation', 'Reviews &amp; reputation', 'More 5-star reviews, <span class="grad-text">on autopilot.</span>',
 'We ask your happy customers for reviews, draft replies to every review for your OK, and send you a monthly rating report. $39 a month.',
 'Review Management for Small Businesses: $39/month | DataSpark Tech',
 'Get more Google reviews with automatic review requests, replies drafted for every review and a monthly reputation report. $39/month, cancel any time.',
 [svc_plan('reputation', 'Reviews &amp; reputation', 39, '/month', 'Cancel any time', ['Automatic review requests to your customers', 'Replies drafted for every Google and Facebook review', 'You approve before anything is posted', 'Reviews widget on your website', 'Monthly rating and review report'], hot=True)],
 [('reputation', 'Reviews and reputation: $39/month')],
 [('star', 'More reviews', 'After each job, customers get a friendly request with a one-tap link to your Google review page.'),
  ('chat', 'Every review answered', 'We draft a thoughtful reply to each new review within 2 business days. You approve it, we post it.'),
  ('eye', 'Know where you stand', 'A monthly report shows your rating, new reviews and how you compare to last month.'),
  ('design', 'Show them off', 'A reviews section on your website pulls in your best real reviews automatically.')],
 [('Do you write fake reviews?', 'Never. Fake reviews break Google&rsquo;s rules and the law. We only help real customers share real experiences.'),
  ('Do you filter out unhappy customers?', 'No. Everyone gets the same request. If a customer had a problem, the reply we draft helps you make it right in public.'),
  ('How do you get my customer list?', 'Paste or upload customers in your client portal after each job, or send us a weekly export from your booking or invoicing tool.'),
  ('Can I cancel?', 'Yes, any time, effective at the end of the month you have paid for.')])

# ---- Social media posts ----
svc_page('social-media-management', 'Social media', 'Stay active on social <span class="grad-text">without the work.</span>',
 'Twelve posts a month for Facebook, Instagram and your Google profile, written and designed for your business. You approve, we post. $99 a month.',
 'Social Media Management for Small Businesses: $99/month | DataSpark Tech',
 'Social media posts for small businesses: 12 posts a month for Facebook, Instagram and Google, designed and scheduled for you. $99/month.',
 [svc_plan('social', 'Social posts', 99, '/month', 'Cancel any time', ['12 posts a month', 'Facebook, Instagram and Google profile', 'Branded graphics with your colors and logo', 'You approve every post first', 'Scheduled at the best times', 'Monthly summary'], hot=True)],
 [('social', 'Social media posts: $99/month')],
 [('design', 'On-brand posts', 'Tips, offers, before-and-afters, seasonal reminders and behind-the-scenes posts that sound like you.'),
  ('eye', 'You stay in control', 'Each month you get the drafts first. Change anything, then we schedule them.'),
  ('cal', 'Posted for you', 'Approved posts go out on a steady schedule across your Facebook Page, Instagram and Google profile.'),
  ('chart', 'See what works', 'A short monthly summary shows reach and which posts people liked most.')],
 [('Do I have to give you my password?', 'No. You add us as a manager on your Facebook Page and Instagram, and as a manager on your Google profile. You can remove us any time.'),
  ('Do you reply to comments and messages?', 'We flag questions and comments to you and can draft replies. Ongoing inbox management is quoted separately.'),
  ('Can I send my own photos?', 'Yes, please. Real photos of your work perform best. We&rsquo;ll use them in your posts.'),
  ('Can I cancel?', 'Yes, any time, effective at the end of the month you have paid for.')])

# ---- Blog & content ----
svc_page('blog-content', 'Blog &amp; content', 'Fresh content that <span class="grad-text">brings in searches.</span>',
 'Two helpful articles a month, written for the questions your customers search, and published on your website. $99 a month.',
 'Blog Writing for Small Business Websites: $99/month | DataSpark Tech',
 'Two SEO-friendly blog articles a month for your small business website, researched, written, and published for you. $99/month.',
 [svc_plan('content', 'Blog &amp; content', 99, '/month', 'Cancel any time', ['2 articles a month (about 800 words each)', 'Topics picked from real local searches', 'You approve before publishing', 'Published on your site with SEO titles', 'Linked to your service pages', 'Shared to your Google profile'], hot=True)],
 [('content', 'Blog and content: $99/month')],
 [('search', 'Topics people search', 'We pick questions your customers actually type into Google, like costs, how-tos and local guides.'),
  ('doc', 'Written for humans', 'Clear, useful articles in plain language that build trust and lead readers to call you.'),
  ('tool', 'Published for you', 'We add them to your DataSpark website (or WordPress) with titles, descriptions and links to your services.'),
  ('chart', 'Builds over time', 'Each article is another way to be found. Most sites see the effect grow over 3 to 6 months.')],
 [('Is the content written by AI?', 'We use AI tools to research and draft, and every article is edited for accuracy and your voice before you see it. Nothing is published without your approval.'),
  ('Who owns the articles?', 'You do, even if you cancel.'),
  ('Does this replace Local SEO?', 'It is a lighter option. Our <a href="local-seo.html">Local SEO plan</a> adds technical fixes, listings and rank tracking.'),
  ('Can I cancel?', 'Yes, any time, effective at the end of the month you have paid for.')])

# ---- Business listings ----
svc_page('business-listings', 'Business listings', 'The same correct details, <span class="grad-text">everywhere.</span>',
 'We keep your name, address, phone and hours correct on Yelp, Apple Maps, Bing, Facebook and other major directories. $29 a month.',
 'Business Listings Management (Yelp, Apple Maps, Bing): $29/month | DataSpark Tech',
 'Business listings management for $29/month: we claim and update your Yelp, Apple Maps, Bing, Facebook, Nextdoor and other directory listings and keep them consistent.',
 [svc_plan('listings', 'Listings sync', 29, '/month', 'Cancel any time. Billed after we confirm.', ['Yelp, Apple Business Connect, Bing Places', 'Facebook, Nextdoor, Yellow Pages, BBB', 'Duplicates found and cleaned up', 'Hours and holiday updates', 'Monthly consistency check'], hot=True, cta='Request it')],
 [('listings', 'Business listings sync: $29/month')],
 [('pin', 'Claimed and correct', 'We claim or update your listings so your name, address, phone, hours and categories match your website.'),
  ('search', 'Trusted by Google', 'Consistent details across the web help Google trust your business and show it in local results.'),
  ('tool', 'Duplicates removed', 'Old addresses and duplicate listings confuse customers. We find them and request fixes or removal.'),
  ('cal', 'Kept up to date', 'New hours, a new phone number or holiday closures: tell us once and we update everywhere.')],
 [('Which sites do you cover?', 'The major ones customers and search engines use: Google (matched to your profile), Yelp, Apple Business Connect, Bing Places, Facebook, Nextdoor, Yellow Pages and BBB, plus others relevant to your trade.'),
  ('Do I need to verify anything?', 'Some sites send a code by phone, text or mail to the business. We tell you when one is on its way.'),
  ('What if I cancel?', 'Your listings stay as they are, and they remain yours.')], request='business listings sync')

# ---- Ads management ----
svc_page('ads-management', 'Ads management', 'Ads that bring <span class="grad-text">calls, not just clicks.</span>',
 'We set up and run Google and Facebook ads for your services and area, track calls and forms, and report in plain English. $199 a month plus your ad budget.',
 'Google &amp; Facebook Ads Management for Small Businesses: $199/month | DataSpark Tech',
 'Google Ads and Facebook ads management for local businesses: setup, call and form tracking, weekly tuning and monthly reports for $199/month plus ad spend.',
 [svc_plan('ads_mgmt', 'Ads management', 199, '/month', 'Plus your ad budget, paid directly to Google or Meta. Billed after we confirm.', ['Setup and tracking included', 'Google Search and Local ads', 'Facebook and Instagram ads', 'Call and form tracking', 'Weekly tuning', 'Monthly report: spend, calls, cost per lead'], hot=True, cta='Request it')],
 [('ads_mgmt', 'Ads management: $199/month plus ad budget')],
 [('search', 'Show up when they search', 'Google ads for the services people search in your area, like &ldquo;emergency plumber near me&rdquo;.'),
  ('mega', 'Reach locals on social', 'Facebook and Instagram ads with offers and real photos, aimed at your service area.'),
  ('phone', 'Count what matters', 'We track calls and form leads, so you see what each lead costs, not just clicks.'),
  ('chart', 'Clear reports', 'A monthly report in plain English: what you spent, what came in, and what we&rsquo;re changing.')],
 [('How much should I spend on ads?', 'We suggest starting with at least $300/month in ad spend for most local services. You set the budget and can change it any time.'),
  ('Who pays Google and Facebook?', 'You do, directly, with your own card on your own ad accounts. That way the accounts and their history are always yours.'),
  ('Is there a contract?', 'No long contract. Cancel with 30 days&rsquo; notice. We recommend giving new campaigns at least 2 to 3 months.'),
  ('Do you guarantee results?', 'No one can honestly guarantee ad results. We guarantee careful work and clear, honest reporting.')], request='ads management')

# ---- Website accessibility ----
svc_page('website-accessibility', 'Accessibility', 'A website <span class="grad-text">everyone can use.</span>',
 'We check your site against the WCAG 2.1 AA accessibility guidelines, fix what we find, and keep an eye on it. Audit from $149.',
 'Website Accessibility (ADA) Audit &amp; Fixes from $149 | DataSpark Tech',
 'Website accessibility audit against WCAG 2.1 AA with fixes on DataSpark-hosted sites for $149, plus monthly monitoring for $19/month.',
 [svc_plan('ada_audit', 'Audit &amp; fixes', 149, ' one-time', 'Fixes included for DataSpark-hosted sites', ['Automated and manual WCAG 2.1 AA check', 'Keyboard and screen-reader testing', 'Fixes: alt text, contrast, labels, headings', 'Written report you can keep', 'Accessibility statement for your site'], hot=True),
  svc_plan('ada_monitor', 'Monitoring', 19, '/month', 'Cancel any time', ['Monthly accessibility scan', 'New issues fixed on DataSpark-hosted sites', 'Short monthly report'])],
 [('ada_audit', 'Accessibility audit and fixes: $149 one-time'), ('ada_monitor', 'Accessibility monitoring: $19/month')],
 [('access', 'Usable by everyone', 'People with low vision, color blindness or who use a keyboard or screen reader can use your site and contact you.'),
  ('eye', 'Checked properly', 'Automated scans catch some issues. We also test by hand with a keyboard and a screen reader.'),
  ('tool', 'Fixed, not just reported', 'On DataSpark-hosted sites we fix the issues ourselves. For other sites, you get a clear list for your developer.'),
  ('doc', 'Paper trail', 'A written report and an accessibility statement show the work you have done.')],
 [('Does this make my site ADA compliant?', 'It brings your site in line with the WCAG 2.1 AA guidelines most courts and agencies point to, but we can&rsquo;t give legal advice or guarantee you won&rsquo;t receive a claim. Talk to a lawyer about your specific situation.'),
  ('My site isn&rsquo;t hosted with you. Can you still help?', 'Yes. You get the full audit and report. Fixes on other platforms are quoted separately.'),
  ('How long does the audit take?', 'Usually 3 to 5 business days for a small business site.')])

# ---- Google Workspace / Microsoft 365 setup ----
svc_page('google-workspace-microsoft-365', 'Business email suites', 'Google Workspace or Microsoft 365, <span class="grad-text">set up right.</span>',
 'Email, calendar and documents on your own domain. You pay Google or Microsoft directly; we handle the setup for a one-time $49.',
 'Google Workspace &amp; Microsoft 365 Setup for Small Businesses: $49 | DataSpark Tech',
 'Professional Google Workspace or Microsoft 365 setup for your domain: verification, MX, SPF, DKIM and DMARC records, up to 5 users. One-time $49.',
 [svc_plan('workspace_setup', 'Google Workspace setup', 49, ' one-time', 'Google bills you directly (from about $7/user/month)', ['Domain verified with Google', 'MX, SPF, DKIM and DMARC set up', 'Up to 5 users and aliases', 'Gmail, Calendar and Drive ready', 'Tested before handover'], hot=True),
  svc_plan('m365_setup', 'Microsoft 365 setup', 49, ' one-time', 'Microsoft bills you directly (from about $6/user/month)', ['Domain verified with Microsoft', 'MX, SPF, DKIM, DMARC and autodiscover', 'Up to 5 users and aliases', 'Outlook, Teams and OneDrive ready', 'Tested before handover'])],
 [('workspace_setup', 'Google Workspace setup: $49 one-time'), ('m365_setup', 'Microsoft 365 setup: $49 one-time')],
 [('mail', 'Email that lands', 'The security records (SPF, DKIM, DMARC) are set correctly, so your mail reaches inboxes, not spam.'),
  ('tool', 'Done for you', 'We verify your domain, create your users and aliases like info@ and billing@, and test everything.'),
  ('card', 'You own the account', 'The subscription is in your name and billed by Google or Microsoft, so you&rsquo;re never locked in with us.'),
  ('chat', 'Simple handover', 'You get clear sign-in steps for each person, on computer and phone.')],
 [('Which should I choose?', 'Google Workspace if your team likes Gmail and Google Docs; Microsoft 365 if you use Outlook, Word and Excel. Not sure? <a href="https://domain.datasparktech.com/contact.html">Ask us</a>.'),
  ('What about a cheaper option?', 'Our Zoho business email starts at $5/user/month and is set up for free with a domain. See <a href="https://domain.datasparktech.com/email.html">business email</a>.'),
  ('Can you move my old email?', 'Yes. Moving existing mailboxes is part of our <a href="website-migration.html">site and email move</a> service.'),
  ('Do I need a domain from you?', 'No, any domain works. You will need access to its DNS settings, or we can manage that for you.')])

# ---- Partner services: printing, photography, LLC setup (quote requests) ----
PARTNER_FORM = '''<section class="sec" id="quote" style="padding-top:0"><div class="wrap narrow">
  <form class="form svc-ticket" data-topic="Other" data-kind="Quote request" novalidate>
    <h2>Request a quote</h2>
    <input type="text" name="_hp" tabindex="-1" autocomplete="off" class="sr-only" aria-hidden="true">
    <div class="f"><label>What do you need?<select name="need" required>
      <option value="">Choose one</option><option>Printing (cards, signs, magnets, flyers)</option><option>Photography</option><option>LLC setup</option><option>Something else</option></select></label></div>
    <div class="row">
      <div class="f"><label>Your name<input name="name" required autocomplete="name"></label></div>
      <div class="f"><label>Email<input name="email" type="email" required autocomplete="email"></label></div>
      <div class="f"><label>Business name<input name="domain" autocomplete="organization"></label></div>
      <div class="f"><label>Phone (optional)<input name="phone" type="tel" autocomplete="tel"></label></div>
    </div>
    <div class="f"><label>Details<textarea name="message" rows="4" required placeholder="Quantities, sizes, dates, city, or anything else that helps us quote."></textarea></label></div>
    <button class="btn btn-primary" type="submit" style="margin-top:14px">Send request {ARROW}</button>
    <p class="form-msg" role="status" aria-live="polite"></p>
    <p class="small muted">We reply with a price within 1 business day. Nothing is ordered until you approve the quote.</p>
  </form>
</div></section>'''.replace('{ARROW}', ARROW)
PAGES['business-extras.html'] = ('Printing, Photography &amp; LLC Setup for Small Businesses | DataSpark Tech',
 'Business cards, yard signs, vehicle magnets, local photography and Texas LLC setup help, quoted and handled by DataSpark Tech.',
 page_hero('Business extras', 'Printing, photos and <span class="grad-text">LLC setup.</span>',
  'The other things a small business needs, handled by the same team as your website. Tell us what you need and we&rsquo;ll send a price.',
  f'<p class="reveal" style="--d:.45s;margin-top:22px"><a href="#quote" class="btn btn-primary">Request a quote {ARROW}</a></p>') + f'''
<section class="sec"><div class="wrap">
  <div class="svc-grid">
    <div class="svc-incl reveal"><span class="svc-ico">{icon('print')}</span><div><h3>Printing</h3><p>Business cards with your website QR code, yard signs, vehicle magnets, door hangers and flyers, matched to your logo and colors and shipped to you.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('camera')}</span><div><h3>Photography</h3><p>Real photos of you, your team and your work for your website and Google profile, from a local photographer in the Dallas-Fort Worth area.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('doc')}</span><div><h3>LLC setup</h3><p>Help forming a Texas LLC: we prepare and file the Certificate of Formation, help you get your EIN, and set up your domain, email and website. The Texas filing fee ($300) is paid to the state. We are not a law firm and don&rsquo;t give legal or tax advice.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('star')}</span><div><h3>One team</h3><p>Your designs, files and logins stay in one place, with one person to talk to.</p></div></div>
  </div>
</div></section>
{PARTNER_FORM}
<section class="sec" style="padding-top:0"><div class="wrap narrow"><div class="sec-head center"><h2>Questions</h2></div>{faq([
  ('How fast is printing?', 'Most print orders ship within 5 to 7 business days after you approve the proof.'),
  ('Do you do photography outside Dallas-Fort Worth?', 'We can usually arrange it. Tell us your city in the request.'),
  ('Can you form an LLC in another state?', 'Yes, in most states. State fees vary and are paid to the state.'),
])}</div></section>
{MORE_SERVICES}
<script src="assets/js/svc.js?v={ver('assets/js/svc.js')}" defer></script>''')
