# Legal pages (overrides terms/terms-of-use/privacy and adds the rest). Content: legal_lib.py
exec(open(os.path.join(SRC, 'legal_lib.py')).read())
for _slug, _file in WEB_FILES.items():
    _t, _d, _lead, _secs = DOCS[_slug]
    PAGES[_file] = (f'{_t} | DataSpark Tech LLC', _d, page_hero(_t, _t, _lead) + legal_page(_secs))
PAGES['legal.html'] = ('Legal Center | DataSpark Tech LLC', 'All DataSpark Tech LLC terms, policies and agreements in one place.',
  page_hero('Legal center', 'Legal center', 'Every DataSpark Tech LLC term, policy and agreement in one place.') +
  f'<section class="sec legal-wrap"><div class="wrap"><article class="legal"><p class="eff">Last updated: {LEGAL_EFFECTIVE}</p>{legal_center_html(W)}</article></div></section>')
