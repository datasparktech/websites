# Legal pages (overrides terms/terms-of-use/privacy and adds the rest). Content: legal_lib.py
exec(open(os.path.join(SRC, 'legal_lib.py')).read())
def _hero(t, lead):
    return page_hero(t, t, lead)
for _slug, _file in [('website-terms','terms.html'),('terms-of-use','terms-of-use.html'),('privacy','privacy.html'),('cookies','cookies.html'),
                     ('acceptable-use','acceptable-use.html'),('dmca','dmca.html'),('sla','sla.html'),('dpa','dpa.html'),('sms-terms','sms-terms.html'),('ai-terms','ai-terms.html')]:
    _t, _d, _lead, _secs = DOCS[_slug]
    PAGES[_file] = (f'{_t} | DataSpark Tech LLC', _d, _hero(_t, _lead) + legal_page(_secs))
_items = ''.join(f'<li><a href="{(u+"/"+p) if u!=W else p}">{n}</a></li>' for n, p, u in LEGAL_CENTER)
PAGES['legal.html'] = ('Legal Center | DataSpark Tech LLC', 'All DataSpark Tech LLC terms, policies and agreements in one place.',
  page_hero('Legal center', 'Legal center', 'Every DataSpark Tech LLC term, policy and agreement in one place.') +
  f'<section class="sec legal-wrap"><div class="wrap"><article class="legal"><p class="eff">Last updated: {LEGAL_EFFECTIVE}</p><ul>{_items}</ul>'
  f'<p>Questions or legal notices: <a href="mailto:{MAIL}">{MAIL}</a>. To opt out of arbitration, see Section 18 of the Website Services Terms.</p></article></div></section>')
