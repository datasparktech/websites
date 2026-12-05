# Support & response times page, and case studies built from published showcase entries.
# Executed from build.py after pages2.py. Case studies come from public.public_case_studies() (published entries the
# client gave permission for); the page only exists once at least one entry has a challenge or solution filled in.
import json as _cj, urllib.request as _cu

# ---------------- support & response times ----------------
_SUP = [
  ('Free website (DFW) and free hosting', 'Email and portal requests', '2 business days', 'Best effort', 'Billed at $40/hour, quoted first'),
  ('Starter website ($350, pay once)', 'Email and portal requests', '1 business day', 'Same business day', 'Billed at $40/hour, quoted first'),
  ('Template plan ($19/mo)', 'Email and portal requests', '1 business day', 'Same business day', 'Edit it yourself in the portal; help billed at $40/hour'),
  ('Care plan ($39/mo)', 'Email and portal requests', '1 business day', 'Same business day', '30 minutes of edits included every month'),
  ('Pro plan ($59/mo)', 'Email, portal, priority queue', '1 business day, ahead of the queue', 'Same business day', '30 minutes of edits included every month'),
  ('Hosting and domains', 'Support tickets', '1 business day', 'Same business day', 'DNS and setup help included'),
  ('Software support plans', 'Email, portal and calls', '1 business day', 'Same day (Priority: within 4 business hours)', 'Hours included in your plan'),
]
_td = 'style="padding:14px 12px;border-top:1px solid #e6e1f3;vertical-align:top"'
_rows = ''.join(f'<tr><td {_td}><b>{a}</b></td><td {_td}>{b}</td><td {_td}>{c}</td><td {_td}>{d}</td><td {_td}>{e}</td></tr>' for a, b, c, d, e in _SUP)
PAGES['support.html'] = ('Support & Response Times | DataSpark Tech', 'How fast DataSpark replies on each plan: 1 business day for requests, same business day for outages, Monday to Friday 9am to 5pm Central.',
 page_hero('Support', 'Real people, <span class="grad-text">clear response times.</span>', 'Every plan gets a reply from a real person. Here is exactly how fast, and what is included.') + f'''
<section class="sec"><div class="wrap">
  <div class="tbl-wrap reveal" style="overflow-x:auto;border:1px solid #e6e1f3;border-radius:16px;background:#fff"><table class="cmp" style="width:100%;border-collapse:collapse">
    <thead><tr><th style="text-align:left;padding:10px 12px">Plan</th><th style="text-align:left;padding:10px 12px">How to reach us</th><th style="text-align:left;padding:10px 12px">First reply</th><th style="text-align:left;padding:10px 12px">Site down or broken</th><th style="text-align:left;padding:10px 12px">Changes</th></tr></thead>
    <tbody>{_rows}</tbody></table></div>
  <div class="svc-grid" style="margin-top:34px">
    <div class="svc-incl reveal"><span class="svc-ico">{icon('cal')}</span><div><h3>Business hours</h3><p>Monday to Friday, 9am to 5pm Central, except US federal holidays. Requests sent after hours are answered the next business day.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('bolt')}</span><div><h3>Outages first</h3><p>If your site is down, mark the request <b>Site is down (urgent)</b>. We check every live site every 30 minutes and are alerted when one stops responding.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('chat')}</span><div><h3>How to reach us</h3><p>Open a request in your <a href="portal/">client portal</a>, use the <a href="contact.html">contact form</a>, or email <a href="mailto:connect@datasparktech.com">connect@datasparktech.com</a>.</p></div></div>
    <div class="svc-incl reveal"><span class="svc-ico">{icon('shield')}</span><div><h3>What "first reply" means</h3><p>A real answer or a clear next step from a person, not an automatic receipt. Bigger changes get a quote and a delivery date before we start.</p></div></div>
  </div>
  <p class="small muted reveal" style="margin-top:22px">Response times are targets we work to, not a guarantee of a fix within that time. See our <a href="terms.html">Terms</a> and <a href="status.html">service status</a>.</p>
</div></section>
''' + CTA)

# ---------------- case studies ----------------
_CASES_FILE = os.path.join(SRC, 'cases.json')
def _load_cases():
    try:
        key = 'sb_publishable_lBhvNR5RXAWnSq1cJAeiFQ_TJJDtO-u'
        req = _cu.Request('https://toptsrkvtjckqjeiplfa.supabase.co/rest/v1/rpc/public_case_studies', data=b'{}', method='POST',
                          headers={'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        rows = _cj.load(_cu.urlopen(req, timeout=15))
        if isinstance(rows, list):
            _cj.dump(rows, open(_CASES_FILE, 'w'), indent=1)
            return rows
    except Exception as e:
        print('Case studies: using saved cases.json (' + type(e).__name__ + ')')
    try: return _cj.load(open(_CASES_FILE))
    except Exception: return []
CASES = [c for c in _load_cases() if (c.get('challenge') or c.get('solution'))]
_e = lambda v: html.escape(str(v or ''))
_slug = lambda v: re.sub(r'[^a-z0-9]+', '-', str(v or '').lower()).strip('-')
def _para(v): return ''.join(f'<p>{_e(x)}</p>' for x in str(v or '').split('\n') if x.strip())
if CASES:
    _items = ''
    for c in CASES:
        _items += f'''<article class="case reveal" id="{_slug(c['business'])}" style="border:1px solid var(--line,#e6e1f3);border-radius:18px;padding:26px;margin-bottom:24px;background:#fff">
      <p class="crumb" style="margin:0 0 6px">{_e(c.get('trade'))}{' &middot; ' + _e(c.get('city')) if c.get('city') else ''}</p>
      <h2 style="margin:0 0 8px">{_e(c['business'])}</h2>
      {f'<p class="small muted">Services: {_e(c.get("services"))}</p>' if c.get('services') else ''}
      {f'<img src="{_e(c["image_url"])}" alt="{_e(c["business"])} website" loading="lazy" style="width:100%;border-radius:12px;margin:10px 0">' if c.get('image_url') else ''}
      {f'<h3>The challenge</h3>{_para(c.get("challenge"))}' if c.get('challenge') else ''}
      {f'<h3>What we did</h3>{_para(c.get("solution"))}' if c.get('solution') else ''}
      {f'<h3>Results</h3>{_para(c.get("results"))}' if c.get('results') else ''}
      {f'<blockquote style="margin:16px 0;padding:14px 18px;border-left:4px solid var(--violet,#5B2EC9);background:#faf9fd">&ldquo;{_e(c["quote"])}&rdquo;<br><span class="small muted">{_e(c.get("quote_by"))}</span></blockquote>' if c.get('quote') else ''}
      {f'<p><a class="btn btn-line" href="{_e(c["url"])}" target="_blank" rel="noopener">Visit their website</a></p>' if c.get('url') else ''}
    </article>'''
    PAGES['case-studies.html'] = ('Website Case Studies: Real Small Business Clients | DataSpark Tech', 'How we helped real small businesses with new websites, local SEO and Google profiles: the challenge, what we built and the results, shared with permission.',
      page_hero('Case studies', 'Real businesses, <span class="grad-text">real websites.</span>', 'Shared with each client&rsquo;s permission. Results are only what the client could verify.') +
      f'<section class="sec"><div class="wrap narrow">{_items}</div></section>' + CTA)
    print('Case studies:', len(CASES))
