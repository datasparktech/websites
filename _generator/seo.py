import os
# SEO helpers, static blog pages, sitemap and ads.txt. Executed by build.py just before the pages are written.
import json, re, datetime, urllib.request

ORG_ID, SITE_ID = DOMAIN + '/#org', DOMAIN + '/#website'
AREAS = ['Dallas', 'Fort Worth', 'Plano', 'Frisco', 'Irving', 'Arlington', 'Garland', 'McKinney', 'Richardson', 'Carrollton']

def strip(x): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', x))).strip()
def vis(t): return len(html.unescape(t))

def tidy_title(t):
    # keep titles inside ~62 visible characters so Google shows them whole
    if vis(t) > 62: t = t.replace(' | DataSpark Tech LLC', ' | DataSpark Tech')
    if vis(t) > 62: t = t.replace(' | From $350', '')
    if vis(t) > 62 and t.endswith(' | DataSpark Tech'): t = t[:-len(' | DataSpark Tech')]
    return t

def tidy_desc(d):
    # Google shows ~155-160 characters: end on a whole sentence (or word) inside that
    d = html.unescape(d).strip()
    if len(d) <= 160: return d
    cut = d[:160]
    end = max(cut.rfind('. '), cut.rfind('! '), cut.rfind('? '))
    return cut[:end + 1] if end >= 90 else cut[:cut.rfind(' ')].rstrip(',;:') + '.'

def crumb_name(page, title):
    return strip(title.split(' | ')[0]) if page != 'index.html' else 'Home'

def schema(page, title, desc, body, M):
    url = DOMAIN + ('/' if page == 'index.html' else '/' + page)
    org = {'@type': ['Organization', 'ProfessionalService'], '@id': ORG_ID, 'name': 'DataSpark Tech LLC', 'alternateName': 'DataSpark Tech',
           'url': DOMAIN + '/', 'email': EMAIL, 'logo': {'@type': 'ImageObject', 'url': DOMAIN + '/assets/img/favicon.png'}, 'image': 'https://websites.datasparktech.com/assets/img/og-designs.jpg',
           'description': 'Website design and local SEO for small and local service businesses. Free preview before you pay.',
           'priceRange': '$39-$350', 'address': {'@type': 'PostalAddress', 'addressLocality': 'Dallas', 'addressRegion': 'TX', 'addressCountry': 'US'},
           'areaServed': [{'@type': 'City', 'name': c + ', TX'} for c in AREAS] + [{'@type': 'Country', 'name': 'United States'}],
           'sameAs': ['https://datasparktech.com/'], 'parentOrganization': {'@type': 'Organization', 'name': 'DataSpark Tech LLC', 'url': 'https://datasparktech.com/'},
           'knowsAbout': ['Website design', 'Local SEO', 'Google Business Profile', 'Small business websites']}
    if page in ('index.html', 'pricing.html', 'services.html'):
        org['hasOfferCatalog'] = {'@type': 'OfferCatalog', 'name': 'Website plans', 'itemListElement': [
            {'@type': 'Offer', 'name': 'Starter website', 'price': '350', 'priceCurrency': 'USD', 'description': 'One-time website build, yours to keep.'},
            {'@type': 'Offer', 'name': 'Care plan', 'price': '39', 'priceCurrency': 'USD', 'description': 'Monthly: hosting, updates and 30 minutes of edits.',
             'priceSpecification': {'@type': 'UnitPriceSpecification', 'price': '39', 'priceCurrency': 'USD', 'unitCode': 'MON'}},
            {'@type': 'Offer', 'name': 'Pro plan', 'price': '59', 'priceCurrency': 'USD', 'description': 'Monthly: everything in Care plus online payments and bookings.',
             'priceSpecification': {'@type': 'UnitPriceSpecification', 'price': '59', 'priceCurrency': 'USD', 'unitCode': 'MON'}}]}
    g = [org, {'@type': 'WebSite', '@id': SITE_ID, 'url': DOMAIN + '/', 'name': 'DataSpark Tech', 'publisher': {'@id': ORG_ID}, 'inLanguage': 'en-US'}]
    wp = {'@type': M.get('page_type', 'WebPage'), '@id': url + '#page', 'url': url, 'name': strip(title), 'description': strip(desc),
          'isPartOf': {'@id': SITE_ID}, 'about': {'@id': ORG_ID}, 'inLanguage': 'en-US'}
    if page != 'index.html':
        items = [('Home', DOMAIN + '/')] + M.get('crumbs', []) + [(crumb_name(page, title), url)]
        g.append({'@type': 'BreadcrumbList', '@id': url + '#crumbs', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'name': n, 'item': u} for i, (n, u) in enumerate(items)]})
        wp['breadcrumb'] = {'@id': url + '#crumbs'}
    g.append(wp)
    qa = re.findall(r'<details[^>]*><summary>(.*?)</summary><p>(.*?)</p></details>', body, re.S)
    if qa:
        g.append({'@type': 'FAQPage', '@id': url + '#faq', 'mainEntity': [{'@type': 'Question', 'name': strip(q), 'acceptedAnswer': {'@type': 'Answer', 'text': strip(a)}} for q, a in qa]})
    if M.get('service'):
        sv = M['service']
        g.append({'@type': 'Service', '@id': url + '#service', 'name': sv['name'], 'serviceType': 'Website design', 'provider': {'@id': ORG_ID},
                  'areaServed': sv.get('area') or [{'@type': 'City', 'name': c + ', TX'} for c in AREAS], 'audience': {'@type': 'BusinessAudience', 'name': sv.get('audience', 'Small businesses')},
                  'offers': {'@type': 'Offer', 'price': '350', 'priceCurrency': 'USD', 'url': DOMAIN + '/pricing.html'}})
    if M.get('article'):
        a = M['article']
        g.append({'@type': 'BlogPosting', '@id': url + '#article', 'headline': a['title'][:110], 'description': strip(desc), 'mainEntityOfPage': {'@id': url + '#page'},
                  'datePublished': a['published'], 'dateModified': a['modified'], 'image': M.get('image') or 'https://websites.datasparktech.com/assets/img/og-designs.jpg', 'inLanguage': 'en-US',
                  'author': {'@type': 'Organization', '@id': ORG_ID, 'name': 'DataSpark Tech LLC', 'url': DOMAIN + '/about.html'}, 'publisher': {'@id': ORG_ID},
                  'wordCount': len(a['text'].split())})
    if M.get('itemlist'):
        g.append({'@type': 'ItemList', 'itemListElement': [{'@type': 'ListItem', 'position': i + 1, 'url': u, 'name': n} for i, (n, u) in enumerate(M['itemlist'])]})
    return json.dumps({'@context': 'https://schema.org', '@graph': g}, separators=(',', ':')).replace('</', '<\\/')

META = {}
for _i in INDUSTRIES:
    META[f'websites-for-{_i[0]}.html'] = {'crumbs': [('Industries', DOMAIN + '/industries.html')], 'service': {'name': f'Website design for {_i[1].lower()}', 'audience': _i[1]}}
for _c in CITIES:
    META[f'web-design-{_c[0]}-tx.html'] = {'crumbs': [('Areas we serve', DOMAIN + '/areas.html')], 'service': {'name': f'Website design in {_c[1]}, TX', 'area': {'@type': 'City', 'name': f'{_c[1]}, TX'}}}
META['services.html'] = {'service': {'name': 'Small business website design and local SEO'}}
META['contact.html'] = {'page_type': 'ContactPage'}
META['about.html'] = {'page_type': 'AboutPage'}

# ---------------- blog: static, crawlable article pages ----------------
SUPA_REST = 'https://toptsrkvtjckqjeiplfa.supabase.co/rest/v1/posts?select=slug,title,excerpt,body,cover_url,published_at,updated_at&published=eq.true&order=published_at.desc'
SUPA_KEY = 'sb_publishable_lBhvNR5RXAWnSq1cJAeiFQ_TJJDtO-u'
POSTS_FILE = os.path.join(SRC, 'posts.json')
def load_posts():
    try:
        req = urllib.request.Request(SUPA_REST, headers={'apikey': SUPA_KEY, 'Authorization': 'Bearer ' + SUPA_KEY})
        posts = json.load(urllib.request.urlopen(req, timeout=15))
        if isinstance(posts, list):
            json.dump(posts, open(POSTS_FILE, 'w'), ensure_ascii=False)
            print('Blog: fetched', len(posts), 'published posts')
            return posts
    except Exception as e:
        print('Blog: using saved posts.json (' + type(e).__name__ + ')')
    try: return json.load(open(POSTS_FILE))
    except Exception: return []

def md(src_):
    out, lst = [], None
    for line in html.escape(src_, quote=False).split('\n'):
        l = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', line)
        l = re.sub(r'\*(.+?)\*', r'<em>\1</em>', l)
        l = re.sub(r'\[([^\]]+)\]\((https?://[^\s)]+|[a-z0-9\-]+\.html)\)', lambda m_: '<a href="%s">%s</a>' % (('blog/'+m_.group(2)) if (not m_.group(2).startswith('http') and not os.path.exists(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), m_.group(2)))) else m_.group(2), m_.group(1)), l)
        m = re.match(r'^\s*[-*] (.*)', l) or None
        n = re.match(r'^\s*\d+\. (.*)', l)
        if m or n:
            kind = 'ul' if m else 'ol'
            if lst != kind:
                if lst: out.append(f'</{lst}>')
                out.append(f'<{kind}>'); lst = kind
            out.append(f'<li>{(m or n).group(1)}</li>'); continue
        if lst: out.append(f'</{lst}>'); lst = None
        if l.startswith('### '): out.append(f'<h3>{l[4:]}</h3>')
        elif l.startswith('## '): out.append(f'<h2>{l[3:]}</h2>')
        elif l.strip(): out.append(f'<p>{l}</p>')
    if lst: out.append(f'</{lst}>')
    return '\n'.join(out)

def nice_date(iso): return datetime.datetime.fromisoformat(iso.replace('Z', '+00:00')).strftime('%B %-d, %Y')
# House ads: our own offers fill the ad spots until AdSense is switched on (ADSENSE_CLIENT set).
def _house_ads():
    sale_on = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-6))) <= datetime.datetime(2026, 12, 31, 23, 59, 59, tzinfo=datetime.timezone(datetime.timedelta(hours=-6)))
    first = (('flash-sale.html', 'Flash sale: ends Dec 31', 'Website, domain &amp; hosting for $99', 'Custom website plus your domain, hosting and SSL for the first year. Free preview first.', 'See the deal')
             if sale_on else
             ('preview.html', 'Free preview', 'See your new website before you pay', 'We design a preview of your site for free. Only pay if you love it.', 'Get my free preview'))
    return {'in-article': first,
            'after-article': ('free-website.html', 'Dallas&ndash;Fort Worth businesses', 'A free custom website for local businesses', 'Up to 5 pages, designed from scratch, free hosting, no contract and no card. Limited spots.', 'Apply for a free site'),
            'blog-index': ('https://domain.datasparktech.com/domains.html', 'DataSpark Domains', '.com domains for $17.99 a year', 'Same price to renew, free WHOIS privacy, and business email on your domain from $5 a month.', 'Find your domain')}
def house_ad(where):
    href, tag, title, text, cta = _house_ads().get(where, _house_ads()['in-article'])
    return (f'<aside class="house-ad" aria-label="From DataSpark"><a href="{href}"><span class="ha-tag">{tag}</span>'
            f'<b>{title}</b><span class="ha-text">{text}</span><span class="ha-cta">{cta} &rarr;</span></a></aside>')
def ad_slot(where):
    if not ADSENSE_CLIENT: return house_ad(where)
    unit = f' data-ad-slot="{ADSENSE_SLOT}"' if ADSENSE_SLOT else ''
    return f'<aside class="ad-slot" aria-label="Advertisement"><span>Advertisement</span><ins class="adsbygoogle" style="display:block" data-ad-client="{ADSENSE_CLIENT}"{unit} data-ad-format="auto" data-full-width-responsive="true" data-where="{where}"></ins></aside>'

POSTS = [p for p in load_posts() if p.get('slug') and re.match(r'^[a-z0-9-]+$', p['slug'])]
BLOG_CARDS = ''.join(f'''<a class="card reveal link-card" href="blog/{p['slug']}.html">{f'<img src="{html.escape(p["cover_url"])}" alt="" loading="lazy" class="post-cover">' if p.get('cover_url') else ''}<small class="muted"><time datetime="{p['published_at'][:10]}">{nice_date(p['published_at'])}</time></small><h2 class="h3">{html.escape(p['title'])}</h2><p>{html.escape(p.get('excerpt') or '')}</p><span class="go">Read article &rarr;</span></a>''' for p in POSTS) or '<p class="muted">New articles coming soon.</p>'
_t, _d, _b = PAGES['blog.html']
PAGES['blog.html'] = (_t, _d, _b.replace('<div id="blog-list" class="grid-3" data-supa="posts"><p class="muted">Loading articles&hellip;</p></div>', f'<div class="grid-3 blog-grid">{BLOG_CARDS}</div>' + ad_slot('blog-index')))
META['blog.html'] = {'ads': True, 'page_type': 'CollectionPage', 'itemlist': [(p['title'], f"{DOMAIN}/blog/{p['slug']}.html") for p in POSTS]}

for i, p in enumerate(POSTS):
    name = f"blog/{p['slug']}.html"
    article = md(p.get('body') or '')
    paras = [m.end() for m in re.finditer(r'</p>', article)]
    if len(paras) > 3:  # one ad (or house ad) after the opening paragraphs, never above the fold
        k = paras[1]; article = article[:k] + ad_slot('in-article') + article[k:]
    others = [q for q in POSTS if q is not p][:3]
    more = ''.join(f'<li><a href="blog/{q["slug"]}.html">{html.escape(q["title"])}</a></li>' for q in others)
    body = (f'''<section class="dark page-hero"><div class="aurora" aria-hidden="true"><i></i><i></i><i></i></div><div class="wrap"><p class="crumb"><a href="index.html">Home</a> &nbsp;/&nbsp; <a href="blog.html">Blog</a></p><h1>{html.escape(p['title'])}</h1><p class="lead"><time datetime="{p['published_at'][:10]}">{nice_date(p['published_at'])}</time> &middot; DataSpark Tech LLC</p></div></section>
<section class="sec"><div class="wrap narrow"><article class="legal post-body">{f'<img src="{html.escape(p["cover_url"])}" alt="" class="post-cover" width="1200" height="630">' if p.get('cover_url') else ''}{article}</article>
{ad_slot('after-article')}
{f'<nav class="card" aria-label="More articles" style="margin-top:32px"><h2 class="h3">Keep reading</h2><ul>{more}</ul></nav>' if more else ''}
<div class="card" style="margin-top:24px"><h2 class="h3">Want a website that does this for you?</h2><p>See a free preview of your new site before you pay anything.</p><a class="btn btn-primary" href="preview.html">Get my free preview {ARROW}</a></div></div></section>''')
    PAGES[name] = (f"{p['title']} | DataSpark Tech", (p.get('excerpt') or strip(article)[:155]), body)
    META[name] = {'type': 'article', 'ads': True, 'crumbs': [('Blog', DOMAIN + '/blog.html')], 'image': p.get('cover_url') or None,
                  'article': {'title': p['title'], 'published': p['published_at'], 'modified': p.get('updated_at') or p['published_at'], 'text': strip(article)},
                  'head': f'\n<meta property="article:published_time" content="{p["published_at"]}">\n<meta property="article:modified_time" content="{p.get("updated_at") or p["published_at"]}">'}
os.makedirs(os.path.join(OUT, 'blog'), exist_ok=True)
for f_ in os.listdir(os.path.join(OUT, 'blog')):  # remove pages for posts that were unpublished
    if f_.endswith('.html') and f'blog/{f_}' not in PAGES: os.remove(os.path.join(OUT, 'blog', f_))

# old links (post.html?slug=...) forward to the static article
PAGES['post.html'] = ('Article | DataSpark Tech', 'Website and local SEO tips from DataSpark Tech LLC.',
  '<section class="sec"><div class="wrap narrow"><p>Opening the article&hellip; <a href="blog.html">See all articles</a></p></div></section><script>(function(){var s=new URLSearchParams(location.search).get("slug")||"";location.replace(/^[a-z0-9-]+$/.test(s)?"blog/"+s+".html":"blog.html");})();</script>')

# ---------------- sitemap: lastmod only changes when a page's content changes ----------------
LASTMOD_FILE = os.path.join(SRC, 'lastmod.json')
def write_sitemap(pages, skip):
    try: known = json.load(open(LASTMOD_FILE))
    except Exception: known = {}
    today = datetime.date.today().isoformat(); out = {}
    for n, (t, d, b) in pages.items():
        if n in skip: continue
        h = hashlib.md5((t + d + b).encode()).hexdigest()[:12]
        prev = known.get(n, {})
        out[n] = {'h': h, 'd': prev.get('d') if prev.get('h') == h else today}
        if n in META and META[n].get('article'): out[n]['d'] = META[n]['article']['modified'][:10]
    json.dump(out, open(LASTMOD_FILE, 'w'), indent=0, sort_keys=True)
    def pr(n): return '1.0' if n == 'index.html' else '0.9' if n in ('pricing.html', 'services.html', 'preview.html') else '0.8' if n.startswith(('websites-for-', 'web-design-', 'blog/')) else '0.3' if n in ('terms.html', 'terms-of-use.html', 'privacy.html') else '0.6'
    with open(os.path.join(OUT, 'sitemap.xml'), 'w') as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
                ''.join(f'  <url><loc>{DOMAIN}/{"" if n == "index.html" else n}</loc><lastmod>{v["d"]}</lastmod><priority>{pr(n)}</priority></url>\n' for n, v in out.items()) + '</urlset>\n')

def write_ads_txt():
    p_ = os.path.join(OUT, 'ads.txt')
    pub = ADSENSE_CLIENT or globals().get('ADSENSE_PUB', '')
    if pub:
        with open(p_, 'w') as f: f.write(f'google.com, {pub.replace("ca-", "")}, DIRECT, f08c47fec0942fa0\n')
    elif os.path.exists(p_): os.remove(p_)
