#!/usr/bin/env python3
"""Premium template generator (DataSpark Tech).
Each spec in specs/*.py describes a whole multi-page site: pages, sections, palette, fonts, hero and its
3D/interactive centerpiece. This turns a spec into a normal client site.config.json (everything in the
`custom` block, so it stays editable in the portal and Preview Studio) and builds it with the client
template's build.js into websites/templates/premium/<slug>/.
Usage: python3 gen.py [slug ...]   (no args = all)
"""
import json, os, re, shutil, subprocess, sys, tempfile, html, importlib.util, glob, inspect

HERE = os.path.dirname(os.path.abspath(__file__))
CT = os.path.dirname(HERE)                         # websites/_client-template
SITE = os.path.dirname(CT)                         # websites
OUT = os.path.join(SITE, 'templates', 'premium')
ENGINE = os.path.join(HERE, 'engine')
CONFIGS = os.path.join(HERE, 'configs')
E = html.escape

def px(pid, w=1600):
    return f'https://images.pexels.com/photos/{pid}/pexels-photo-{pid}.jpeg?auto=compress&cs=tinysrgb&w={w}'

def img(p, w=1200, cls='', eager=False, sizes='(max-width: 900px) 92vw, 50vw', extra=''):
    pid, alt = p
    ss = ', '.join(f'{px(pid, x)} {x}w' for x in (600, 1000, 1600))
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    c = f' class="{cls}"' if cls else ''
    return f'<img{c} src="{px(pid, w)}" srcset="{ss}" sizes="{sizes}" alt="{E(alt)}" {load} decoding="async"{extra}>'

def lines(t):  # "A|B|C" or list -> spans
    parts = t if isinstance(t, list) else t.split('|')
    return ''.join(f'<span>{p}</span>' for p in parts)

# ---------------------------------------------------------------- blocks
def b_marquee(S, words):
    run = ''.join(f'<span>{E(w)}</span><i aria-hidden="true"></i>' for w in words)
    return f'<section class="p-marquee" aria-label="What we offer"><div class="p-marquee__track"><div class="p-marquee__run">{run}</div><div class="p-marquee__run" aria-hidden="true">{run}</div></div></section>'

def head(h2, lede='', more=None, center=False, kick=''):
    k = f'<p class="p-kick">{kick}</p>' if kick else ''
    l = f'<p class="p-lede">{lede}</p>' if lede else ''
    if more:
        return f'<header class="p-head p-head--row" data-reveal><div>{k}<h2 class="p-h2">{h2}</h2>{l}</div><a class="p-more" href="{more[1]}">{more[0]}</a></header>'
    return f'<header class="p-head{" p-head--center" if center else ""}" data-reveal>{k}<h2 class="p-h2">{h2}</h2>{l}</header>'

def sec(inner, cls='', id='', label=''):
    i = f' id="{id}"' if id else ''
    return f'<section class="p-sec {cls}"{i}><div class="p-wrap">{inner}</div></section>'

def b_bento(S, h2, lede, items, more=None, cls=''):
    sizes = ['p-bento__card--big', 'p-bento__card--wide', '', '']
    cards = ''
    for i, it in enumerate(items[:4]):
        media = it.get('video') or img(it['img'], 1200, sizes='(max-width: 900px) 92vw, 50vw')
        cards += (f'<a class="p-bento__card {sizes[i]}" href="{it["href"]}" data-reveal>{media}'
                  f'<span class="p-bento__body"><span class="p-bento__title">{E(it["title"])}</span><span class="p-bento__desc">{it["desc"]}</span></span><span class="p-bento__go" aria-hidden="true"></span></a>')
    return sec(head(h2, lede, more) + f'<div class="p-bento">{cards}</div>', cls)

def b_cards(S, h2, lede, items, cols=3, cls='', more=None, center=False):
    out = ''
    for it in items:
        tag = 'a' if it.get('href') else 'div'
        href = f' href="{it["href"]}"' if it.get('href') else ''
        top = f'<div class="p-card__img">{img(it["img"], 800, sizes="(max-width: 900px) 92vw, 33vw")}</div>' if it.get('img') else (f'<span class="p-card__ico" aria-hidden="true">{it["ico"]}</span>' if it.get('ico') else '')
        price = f'<span class="p-card__price">{it["price"]}</span>' if it.get('price') else ''
        out += f'<{tag} class="p-card{" p-card--lift" if not href else ""}"{href}>{top}<h3 class="p-h3">{E(it["title"])}</h3><p>{it["text"]}</p>{price}</{tag}>'
    return sec((head(h2, lede, more, center) if h2 else '') + f'<div class="p-cards" style="--cols:{cols}" data-stagger>{out}</div>', cls)

def b_rows(S, h2, lede, items, cls=''):
    out = ''
    for i, it in enumerate(items):
        media = it.get('video') or img(it['img'], 1200)
        ticks = ''.join(f'<li>{E(t)}</li>' for t in it.get('ticks', []))
        more = f'<a class="p-more" href="{it["href"]}">{it.get("more", "Learn more")}</a>' if it.get('href') else ''
        price = f'<p style="font-weight:800;color:var(--brand)">{it["price"]}</p>' if it.get('price') else ''
        out += (f'<article class="p-row{" p-row--flip" if i % 2 else ""}" data-reveal><div class="p-row__media" data-wipe>{media}</div>'
                f'<div><h3 class="p-h3" style="font-size:clamp(26px,2.6vw,36px);margin-bottom:14px">{E(it["title"])}</h3><p>{it["text"]}</p>{price}{"<ul class=p-ticks>" + ticks + "</ul>" if ticks else ""}{more}</div></article>')
    return sec((head(h2, lede) if h2 else '') + out, cls)

def b_steps(S, h2, lede, items, cls='p-sec--dark'):
    lis = ''.join(f'<li data-reveal><span class="p-steps__n">{i + 1}</span><h3>{E(t)}</h3><p>{d}</p></li>' for i, (t, d) in enumerate(items))
    return sec(head(h2, lede) + f'<div class="p-steps" style="--n:{len(items)}"><div class="p-steps__line" aria-hidden="true"><span></span></div><ol>{lis}</ol></div>', cls)

def b_gallery(S, h2, lede, items, more=None, cls=''):
    figs = ''.join(f'<figure data-wipe>{img(p, 1000, sizes="(max-width: 900px) 50vw, 25vw")}{f"<figcaption>{E(cap)}</figcaption>" if cap else ""}</figure>' for p, cap in items)
    return sec((head(h2, lede, more) if h2 else '') + f'<div class="p-gallery">{figs}</div>', cls)

def b_hscroll(S, h2, lede, items):
    figs = ''.join(f'<figure class="p-hscroll__item">{img(p, 1000, sizes="72vw")}<figcaption>{E(cap)}</figcaption></figure>' for p, cap in items)
    return (sec(head(h2, lede), 'p-sec--dark', '') .replace('</section>', '') +
            f'<div class="p-hscroll" data-hscroll><div class="p-hscroll__pin"><div class="p-hscroll__track">{figs}</div></div></div></section>')

def b_split(S, h2, text, p, ticks=None, btn=None, rev=False, cls='', kick='', extra=''):
    t = ''.join(f'<li>{E(x)}</li>' for x in (ticks or []))
    b = f'<div class="p-btns"><a class="p-btn p-btn--solid" href="{btn[1]}">{btn[0]}</a></div>' if btn else ''
    k = f'<p class="p-kick">{kick}</p>' if kick else ''
    paras = ''.join(f'<p>{x}</p>' for x in (text if isinstance(text, list) else [text]))
    media = p if isinstance(p, str) else img(p, 1200)
    return sec(f'<div class="p-split{" p-split--rev" if rev else ""}"><div class="p-split__media" data-wipe>{media}</div><div data-reveal>{k}<h2 class="p-h2" style="margin-bottom:18px">{h2}</h2>{paras}{"<ul class=p-ticks>" + t + "</ul>" if t else ""}{extra}{b}</div></div>', cls)

def b_quotes(S, h2, items, cls='p-sec--soft'):
    qs = ''.join(f'<figure class="p-quote" data-reveal><span class="p-stars" aria-label="5 out of 5">&#9733;&#9733;&#9733;&#9733;&#9733;</span><blockquote>{E(q)}</blockquote><figcaption>{E(n)}<small>{E(w)}</small></figcaption></figure>' for q, n, w in items)
    return sec(head(h2) + f'<div class="p-quotes">{qs}</div><p class="p-sample">Sample reviews for this template. Your real Google reviews go here.</p>', cls)

def b_menu(S, h2, lede, tabs, pick=False, cls='', booking=None):
    tid = 'm' + str(abs(hash(h2)) % 9999)
    btns = ''.join(f'<button type="button" role="tab" aria-selected="{"true" if i == 0 else "false"}" aria-controls="{tid}-{i}">{E(name)}</button>' for i, name in enumerate(tabs))
    panels = ''
    for i, (name, items) in enumerate(tabs.items()):
        rows = ''
        for it in items:
            nm, price, desc = it[0], it[1], it[2] if len(it) > 2 else ''
            pk = f' data-pick="{E(nm)}" data-price="{E(price)}"' if pick else ''
            rows += f'<div class="p-menu__item"{pk}><b>{E(nm)}</b><span>{E(price)}</span>{f"<p>{desc}</p>" if desc else ""}</div>'
        panels += f'<div class="p-panel{" is-on" if i == 0 else ""}" id="{tid}-{i}" role="tabpanel"{"" if i == 0 else " hidden"}><div class="p-menu">{rows}</div></div>'
    bar = ''
    if pick and booking:
        bar = f'<div class="p-pickbar" data-pickbar data-noun="{E(S.get('pick_noun', 'service'))}" hidden style="position:sticky;bottom:16px;margin-top:24px;justify-content:space-between;align-items:center;gap:16px;padding:14px 18px;border-radius:14px;background:var(--dark);color:var(--dark-ink);box-shadow:0 20px 40px -20px rgba(0,0,0,.5)"><b data-pickcount></b><a class="p-btn p-btn--solid" href="{booking}">{E(S.get('pick_cta', 'Book these'))}</a></div>'
    return sec(head(h2, lede) + f'<div data-tabs><div class="p-tabs" role="tablist">{btns}</div>{panels}</div>{bar}', cls)

def b_flips(S, h2, lede, items, cls=''):
    cards = ''.join(f'<div class="p-flip" tabindex="0" data-reveal><div class="p-flip__in"><div class="p-flip__f">{img(p, 800, sizes="(max-width: 900px) 92vw, 33vw")}<span>{E(t)}</span></div><div class="p-flip__b"><h3 class="p-h3">{E(t)}</h3><p>{d}</p>{f"<b>{E(pr)}</b>" if pr else ""}</div></div></div>' for p, t, d, pr in items)
    return sec(head(h2, lede) + f'<div class="p-cards" style="--cols:3">{cards}</div>', cls)

def b_compare(S, h2, text, p, tags=('Before', 'After'), filt='', cls='', rev=False, ticks=None):
    st = f' style="--before-filter:{filt}"' if filt else ''
    box = f'<div class="p-compare" data-compare data-label="Drag to compare before and after"{st}>{img(p, 1400)}{img(p, 1400, cls="p-compare__before")}<span class="p-compare__knob" aria-hidden="true"></span><span class="p-compare__tag p-compare__tag--l">{tags[0]}</span><span class="p-compare__tag p-compare__tag--r">{tags[1]}</span></div>'
    t = ''.join(f'<li>{E(x)}</li>' for x in (ticks or []))
    return sec(f'<div class="p-split{" p-split--rev" if rev else ""}"><div data-reveal="zoom">{box}</div><div data-reveal><h2 class="p-h2" style="margin-bottom:18px">{h2}</h2><p>{text}</p>{"<ul class=p-ticks>" + t + "</ul>" if t else ""}<p style="font-size:14px;opacity:.7">Drag the handle to compare. Illustration made from one photo.</p></div></div>', cls)

def b_mortgage(S, h2, lede, cls='p-sec--soft'):
    return sec(head(h2, lede) + '''<div class="p-calc" data-calc="mortgage" data-reveal><div class="p-calc__in">
 <label>Home price <output for="price"></output><input type="range" name="price" min="150000" max="1500000" step="5000" value="450000"></label>
 <label>Down payment <output for="down"></output><input type="range" name="down" min="0" max="50" step="1" value="20" data-fmt="pct"></label>
 <label>Interest rate <output for="rate"></output><input type="range" name="rate" min="3" max="9" step=".125" value="6.5" data-fmt="pct"></label>
 <label>Loan term <output for="years"></output><input type="range" name="years" min="10" max="30" step="5" value="30" data-fmt="yr"></label>
</div><div class="p-calc__out"><small>Estimated monthly principal and interest</small><b data-out>$0</b><small>An estimate only. Taxes, insurance and HOA dues are extra. Ask your lender for exact numbers.</small></div></div>''', cls)

def b_schedule(S, h2, lede, days, rows, cls=''):
    th = ''.join(f'<th scope="col">{d}</th>' for d in [''] + days)
    tr = ''.join(f'<tr><th scope="row">{t}</th>' + ''.join(f'<td>{c}</td>' for c in cells) + '</tr>' for t, cells in rows)
    return sec(head(h2, lede) + f'<div style="overflow-x:auto" data-reveal><table class="p-sched"><thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table></div>', cls)

def b_faq(S, items, h2='Questions we get', cls=''):
    ds = ''.join(f'<details><summary>{E(q)}</summary><p>{a}</p></details>' for q, a in items)
    return sec(f'<div class="p-faq"><h2 class="p-h2" data-reveal>{h2}</h2><div data-reveal>{ds}</div></div>', cls)

def b_towns(S, h2, towns, text='And the surrounding communities. Not sure if we cover your area? Just ask.', cls='p-sec--soft'):
    li = ''.join(f'<li>{E(t)}</li>' for t in towns)
    return sec(f'<h2 class="p-h2" data-reveal>{h2}</h2><ul class="p-towns" data-stagger>{li}</ul><p class="p-lede" data-reveal style="margin-top:0">{text}</p>', cls)

def b_cta(S, h2, text, p, btn=None, btn2=True):
    b = btn or S['cta']
    second = f'<a class="p-btn p-btn--line" href="{{{{phone_link}}}}">Call {{{{phone}}}}</a>' if btn2 else ''
    return f'<section class="p-cta">{img(p, 1600, cls="p-cta__bg", sizes="100vw")}<div class="p-wrap" data-reveal><h2 class="p-h2">{h2}</h2><p class="p-lede">{text}</p><div class="p-btns"><a class="p-btn p-btn--solid" href="{b[1]}">{b[0]}</a>{second}</div></div></section>'

def b_hours(S, h2, text, extra='', cls='p-sec--soft', p=None):
    hrs = ''.join(f'<li><b>{E(d)}</b><span>{E(t)}</span></li>' for d, t in S['hours'])
    addr = S.get('address', '')
    media = img(p, 1200) if p else ''
    return sec(f'<div class="p-split"><div data-reveal><h2 class="p-h2" style="margin-bottom:18px">{h2}</h2><p>{text}</p>{f"<p><b>{E(addr)}</b></p>" if addr else ""}<ul class="p-hours">{hrs}</ul>{extra}</div><div class="p-split__media" data-wipe>{media}</div></div>', cls)

def b_raw(S, html_):
    return html_

def b_fx(S, h2, lede, fx, attrs='', height='560px', cls='', note=''):
    return sec(head(h2, lede, center=True) + f'<div class="p-fxbox" data-fx="{fx}" {attrs} style="position:relative;height:{height};border-radius:var(--r-lg);overflow:hidden" data-reveal="zoom"></div>' + (f'<p class="p-sample" style="text-align:center">{note}</p>' if note else ''), cls)

def b_blogcards(S, h2, posts=None, more=True, cls='p-sec--soft'):
    posts = posts or S.get('posts', [])
    cards = ''.join(f'<a class="p-bcard" href="{p["slug"]}.html" data-reveal><span class="p-bcard__img">{img(p["img"], 800, sizes="(max-width: 900px) 92vw, 33vw")}</span><small>{p["tag"]}, {p["mins"]} min read</small><b>{E(p["title"])}</b><span>{p["lede"]}</span></a>' for p in posts)
    return sec(head(h2, '', ('All articles', S['blog_href']) if more else None) + f'<div class="p-bgrid" style="--cols:{min(3, max(2, len(posts)))}">{cards}</div>', cls)

BLOCKS = {k[2:]: v for k, v in globals().items() if k.startswith('b_')}

# ---------------------------------------------------------------- hero
def hero(S):
    H = S['hero']; kind = H.get('kind', 'split')
    chip = f'<p class="p-chip"><i aria-hidden="true"></i>{H["chip"]}</p>' if H.get('chip') else ''
    trust = ''.join(f'<li>{E(t)}</li>' for t in H.get('trust', []))
    b1 = H.get('btn', S['cta']); b2 = H.get('btn2', ('Call {{phone}}', '{{phone_link}}'))
    btns = f'<div class="p-btns"><a class="p-btn p-btn--solid" href="{b1[1]}">{b1[0]}</a>' + (f'<a class="p-btn p-btn--line" href="{b2[1]}">{b2[0]}</a>' if b2 else '') + '</div>'
    copy = f'<div class="p-hero__copy">{chip}<h1 class="p-h1 p-hero__title">{lines(H["title"])}</h1><p class="p-lede">{H["lede"]}</p>{btns}{"<ul class=p-trust>" + trust + "</ul>" if trust else ""}</div>'
    fx = H.get('fx'); fxa = H.get('fxattr', '')
    badge = ''
    if H.get('badge'):
        ic, bb, sm = H['badge']; badge = f'<div class="p-badge" aria-hidden="true"><span>{ic}</span><span><b>{bb}</b><small>{sm}</small></span></div>'
    cap = f'<figcaption>{H["caption"]}</figcaption>' if H.get('caption') else ''
    if kind == 'full':
        bg = H.get('video') or img(H['img'], 1600, eager=True, sizes='100vw')
        fxlayer = f'<div class="p-hero__fx" data-fx="{fx}" {fxa} style="position:absolute;inset:0;z-index:-1"></div>' if fx else ''
        return f'<section class="p-hero p-hero--full" data-home><div class="p-hero__bg">{bg}</div>{fxlayer}<div class="p-wrap p-hero__inner">{copy}</div></section>'
    stage_inner = H.get('stage_html') or img(H['img'], 1400, eager=True)
    if H.get('stack'): stage_inner = ''.join(img(p, 1000, eager=(i == 0)) for i, p in enumerate(H['stack']))
    if H.get('compare'):
        filt, tags = H['compare']
        return f'<section class="p-hero p-hero--{kind}" data-home><div class="p-wrap p-hero__inner">{copy}<figure class="p-stage" data-reveal="zoom"><div class="p-compare" data-compare data-label="Drag to compare" style="--before-filter:{filt};--stage-ar:{H.get("ar", "16 / 7")}">{img(H["img"], 1600, eager=True)}{img(H["img"], 1600, cls="p-compare__before")}<span class="p-compare__knob" aria-hidden="true"></span><span class="p-compare__tag p-compare__tag--l">{tags[0]}</span><span class="p-compare__tag p-compare__tag--r">{tags[1]}</span></div>{cap}</figure></div></section>'
    fxattr = f' data-fx="{fx}" {fxa}' if fx else ''
    ar = f' style="--stage-ar:{H["ar"]}"' if H.get('ar') else ''
    stage = f'<figure class="p-stage" data-reveal="zoom"><div class="p-stage__frame"{fxattr}{ar}>{stage_inner}</div>{badge}{cap}</figure>'
    return f'<section class="p-hero p-hero--{kind}" data-home><div class="p-wrap p-hero__inner">{copy}{stage}</div></section>'

# ---------------------------------------------------------------- pages
def phead(S, h1, lede, p=None, crumbs=None, rel=''):
    cr = f'<nav class="p-crumbs" aria-label="Breadcrumb"><a href="{rel}index.html">Home</a>' + ''.join(f' / <a href="{rel}{h}">{E(t)}</a>' if h else f' / <span>{E(t)}</span>' for t, h in (crumbs or [])) + '</nav>'
    bg = img(p, 1600, cls='p-phead__bg', sizes='100vw', eager=True) if p else ''
    return f'<section class="p-phead">{bg}<div class="p-wrap">{cr}<h1 class="p-h1">{h1}</h1><p class="p-lede">{lede}</p></div></section>'

def render(S, blocks):
    out = []
    for b in blocks:
        if isinstance(b, str): out.append(b); continue
        name, *args = b
        fn = BLOCKS[name]; params = set(inspect.signature(fn).parameters)
        kw = args.pop() if args and isinstance(args[-1], dict) and args[-1] and set(args[-1]) <= params else {}
        out.append(BLOCKS[name](S, *args, **kw))
    return '\n'.join(out)

def quote_form(S, F, rel=''):
    """Multi-step request form. F = dict(kind, title, panes=[dict(legend, hint, type: opts|pills|fields, name, items, require, label)], sum=[(label, names)])."""
    panes = ''
    for i, p in enumerate(F['panes']):
        body = ''
        for row in p['rows']:
            t = row['type']
            if t == 'opts':
                inp = 'checkbox' if row.get('multi', True) else 'radio'
                body += '<div class="p-opts">' + ''.join(f'<label class="p-opt"><input type="{inp}" name="{row["name"]}" value="{E(v)}" data-label="{E(row.get("label", p["legend"]))}"{f" data-slug={sl}" if sl else ""}><span>{E(v)}</span></label>' for v, sl in [(x, None) if isinstance(x, str) else x for x in row['items']]) + '</div>'
            elif t == 'pills':
                body += f'<div class="p-qrow"><span class="p-qlabel">{row["label"]}</span><div class="p-pills">' + ''.join(f'<label><input type="radio" name="{row["name"]}" value="{E(v)}" data-label="{E(row["label"])}"><span>{E(v)}</span></label>' for v in row['items']) + '</div></div>'
            elif t == 'text':
                tag = f'<textarea name="{row["name"]}" rows="4" placeholder="{E(row.get("ph", ""))}" data-label="{E(row["label"])}"></textarea>' if row.get('area') else f'<input name="{row["name"]}" type="{row.get("itype", "text")}" placeholder="{E(row.get("ph", ""))}" data-label="{E(row["label"])}">'
                body += f'<label class="p-field">{row["label"]}{tag}</label>'
        req = f' data-require="{p["require"]}" data-msg="{E(p.get("msg", "Pick at least one option."))}"' if p.get('require') else ''
        hint = f'<p class="p-qhint">{p["hint"]}</p>' if p.get('hint') else ''
        panes += f'<fieldset class="p-qpane{" is-on" if i == 0 else ""}"{req}><legend>{p["legend"]}</legend>{hint}{body}</fieldset>'
    contact = ('<fieldset class="p-qpane"><legend>How do we reach you?</legend><label class="p-field">Name<input name="name" autocomplete="name"></label>'
               '<div class="p-two"><label class="p-field">Phone<input name="phone" type="tel" autocomplete="tel" inputmode="tel"></label><label class="p-field">Email<input name="email" type="email" autocomplete="email"></label></div>'
               '<p class="p-qhint">A phone number or email is enough. We never share your details.</p></fieldset>')
    steps = ''.join(f'<li{" class=is-on" if i == 0 else ""}>{E(p.get("step", p["legend"].split()[0]))}</li>' for i, p in enumerate(F['panes'])) + '<li>Contact</li>'
    dl = ''.join(f'<div><dt>{E(l)}</dt><dd data-sum="{n}" data-empty="{E(e)}">{E(e)}</dd></div>' for l, n, e in F['sum'])
    return (f'<div class="p-qwrap"><form class="p-qform" data-quote data-pk="{{{{portal_key}}}}" data-thanks="{rel}thanks.html" data-kind="{F["kind"]}" data-title="{E(F["title"])}" data-main="{F.get("main", "svc")}" novalidate>'
            f'<input type="text" name="_hp" class="hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px">'
            f'<div class="p-qbar" aria-hidden="true"><span></span></div><ol class="p-qsteps" style="--qn:{len(F["panes"]) + 1}">{steps}</ol>{panes}{contact}'
            f'<p class="p-qerr" role="status" aria-live="polite"></p><div class="p-qnav"><button type="button" class="p-btn p-back" data-back hidden>Back</button><button type="button" class="p-btn p-btn--solid" data-next>Next</button><button type="submit" class="p-btn p-btn--solid" data-send hidden>{F.get("send", "Send my request")}</button></div></form>'
            f'<aside class="p-qsum"><div class="p-qsum__card"><h3>{F.get("sumtitle", "Your request")}</h3><dl>{dl}</dl><p style="margin:16px 0 0;font-size:14px;opacity:.75">{F.get("note", "Free, with no obligation.")}</p></div><div class="p-qsum__call"><span>Rather talk?</span><a href="{{{{phone_link}}}}">{{{{phone}}}}</a></div></aside></div>')

def post_page(S, p):
    others = [o for o in S['posts'] if o is not p]
    body = ''.join(f'<h2>{x[3:]}</h2>' if x.startswith('## ') else (f'<ul>{"".join(f"<li>{i}</li>" for i in x[2:].split(" || "))}</ul>' if x.startswith('- ') else f'<p>{x}</p>') for x in p['body'])
    return (phead(S, E(p['title']), p['lede'], p['img'], [(S['blog_label'], S['blog_href']), (p['title'], None)]) +
            sec(f'<div class="p-post"><div class="p-prose">{body}</div><aside><div class="p-aside"><h2>{S["aside_title"]}</h2><p>{S["aside_text"]}</p><a class="p-btn p-btn--solid" href="{S["cta"][1]}">{S["cta"][0]}</a></div></aside></div>') +
            (b_blogcards(S, 'Keep reading', others, more=False) if others else ''))

def service_page(S, sv):
    rel = '../'
    others = [o for o in S['services'] if o is not sv]
    incl = ''.join(f'<div class="p-card"><span class="p-card__ico" aria-hidden="true">{S.get("tick", "&#10003;")}</span><h3 class="p-h3">{E(a)}</h3><p>{b}</p></div>' for a, b in sv['incl'])
    cards = [dict(title=o['name'], text=o['short'], img=o['img'], href=f'{o["slug"]}.html') for o in others]
    cta = (S['cta'][0], rel + S['cta'][1] + f'?service={sv["slug"]}')
    fq = sv.get('faq')
    html_ = (f'<section class="p-hero p-hero--split"><div class="p-wrap p-hero__inner" style="min-height:0"><div class="p-hero__copy"><nav class="p-crumbs"><a href="{rel}index.html">Home</a> / <a href="{rel}{S["svc_href"]}">{S["svc_label"]}</a> / <span>{E(sv["name"])}</span></nav>'
             f'<h1 class="p-h1" style="font-size:clamp(38px,4.8vw,66px)">{E(sv["name"])}{(" in " + S["city"]) if S.get("svc_city", True) else ""}</h1><p class="p-lede">{sv["short"]}</p>'
             f'<div class="p-btns"><a class="p-btn p-btn--solid" href="{cta[1]}">{cta[0]}</a><a class="p-btn p-btn--line" href="{{{{phone_link}}}}">Call {{{{phone}}}}</a></div>{f"<p style=margin-top:18px;font-weight:700>{E(sv[chr(112)+chr(114)+chr(105)+chr(99)+chr(101)])}</p>" if sv.get("price") else ""}</div>'
             f'<figure class="p-stage" data-reveal="zoom"><div class="p-stage__frame">{img(sv["img"], 1400, eager=True)}</div></figure></div></section>' +
             sec(head('What is included', sv['details']) + f'<div class="p-cards" style="--cols:3" data-stagger>{incl}</div>', 'p-sec--soft') +
             (b_steps(S, 'How it works', '', sv['steps']) if sv.get('steps') else '') +
             (b_faq(S, fq, 'Common questions') if fq else '') +
             b_cards(S, S.get('other_label', 'Other services'), '', cards, cols=min(3, len(cards))) +
             b_cta(S, S['cta_title'], S['cta_text'], S['cta_img'], (cta[0], rel + S['cta'][1])))
    return html_.replace('href="get-a-quote', f'href="{rel}get-a-quote')

# ---------------------------------------------------------------- build one
def build(S):
    S.setdefault('blog_href', 'blog.html'); S.setdefault('blog_label', 'Blog')
    S.setdefault('svc_href', 'services.html'); S.setdefault('svc_label', 'Services')
    S.setdefault('aside_title', 'Planning a project?'); S.setdefault('aside_text', f'Get a free estimate from {S["name"]}.')
    pages = []
    for P in S['pages']:
        if P.get('kind') == 'form':
            body = phead(S, P['h1'], P['lede'], P.get('img'), [(P['nav'], None)]) + sec(quote_form(S, P['form']), 'p-sec--soft') + render(S, P.get('after', []))
        else:
            body = phead(S, P['h1'], P['lede'], P.get('img'), [(P['nav'], None)]) + render(S, P['blocks'])
        pages.append(dict(slug=P['slug'], title=P['title'], description=P['desc'], nav=False, html=body))
    for p in S.get('posts', []):
        pages.append(dict(slug=p['slug'], title=p['title'], description=p['lede'][:280], nav=False, html=post_page(S, p)))
    home = hero(S) + '\n' + render(S, S['home']) + f'\n<span data-sticky-cta data-href="{S["cta"][1]}" data-label="{E(S["cta"][0])}" hidden></span>'
    cfg = dict(
        business=dict(name=S['name'], tagline=S['tagline'], description=S['desc'], phone=S['phone'], email=S.get('email', 'hello@example.com'),
                      address=dict(street='', city=S['city'], state=S['state'], zip=''), showAddress=False,
                      hours=[dict(days=d, time=t) for d, t in S.get('hours', [])], yearFounded=None, badges=[], social=dict(google='', facebook='', instagram='', yelp='')),
        site=dict(domain='', primaryCta='quote', ctaText=S['cta'][0], logo='', heroImage=px(S['hero']['img'][0]) if S['hero'].get('img') else '', theme=dict(primary=S['vars'].get('--brand', '#222'), accent=S['vars'].get('--brand-2', '#f5b301'), dark=S['vars'].get('--dark', '#111'), light=S['vars'].get('--bg', '#fff'), font='Inter'), style='clinic', motion='rich'),
        services=[dict(name=s['name'], slug=s['slug'], short=s['short'], details=s['details'], image=px(s['img'][0], 1000)) for s in S.get('services', [])] if S.get('svcpages') else [],
        about=dict(heading='', text='', image=''), serviceAreas=S.get('areas', []), reviews=[], reviewSummary=dict(rating=0, count=0, source='Google'),
        gallery=[], faq=[], contactForm=dict(web3formsKey='', portalKey='', fields=['name', 'phone', 'email', 'service', 'message']),
        pro=dict(_note='Pro plan only.', paymentLink='', paymentLabel='', bookingLink='', bookingLabel=''), analytics=dict(googleAnalyticsId=''),
        credit=dict(text='Premium template by DataSpark Tech', url='https://websites.datasparktech.com/templates.html#premium'), demo=True,
        seo=dict(title=S.get('seo_title', f'{S["name"]} | {S["city"]}, {S["state"]}'), description=S['desc'], businessType=S.get('btype', 'LocalBusiness'), heroAlt=S['hero'].get('img', ('', ''))[1]),
        template=True, templateTier='premium', templateLabel=S['label'], templateIndustry=S['industry'], templateSlug=S['slug'], templateBlurb=S['blurb'], templateFx=S.get('fx_label', ''),
        custom=dict(fonts=S['fonts'], servicesLabel=S['svc_label'], nav=[dict(label=a, href=b) for a, b in S['nav']], home=home, pages=pages,
                    servicePages={s['slug']: service_page(S, s) for s in S.get('services', [])} if S.get('svcpages') else {}),
    )
    if S.get('svcpages'): cfg['business']['badges'] = []
    css = open(os.path.join(ENGINE, 'premium.css')).read()
    theme = ':root {\n' + ''.join(f'  {k}: {v};\n' for k, v in S['vars'].items()) + '}\n'
    custom_css = f'{css}\n/* {S["label"]} theme: change these variables to rebrand the whole site. */\n{theme}\n/* template-specific */\n{S.get("css", "")}\n'
    os.makedirs(CONFIGS, exist_ok=True)
    json.dump(cfg, open(os.path.join(CONFIGS, S['slug'] + '.json'), 'w'), indent=1, ensure_ascii=False)
    tmp = tempfile.mkdtemp(prefix='ds-prem-')
    try:
        shutil.copy(os.path.join(CT, 'build.js'), tmp)
        json.dump(cfg, open(os.path.join(tmp, 'site.config.json'), 'w'), ensure_ascii=False)
        os.makedirs(os.path.join(tmp, 'assets'))
        open(os.path.join(tmp, 'assets', 'custom.css'), 'w').write(custom_css)
        open(os.path.join(tmp, 'assets', 'custom.js'), 'w').write("// Shared premium engine (one copy for all template previews).\nimport '../../_engine/premium.js';\n")
        r = subprocess.run(['node', 'build.js'], cwd=tmp, capture_output=True, text=True)
        if r.returncode: print(r.stdout, r.stderr); raise SystemExit(f'build failed: {S["slug"]}')
        warn = [l for l in r.stdout.splitlines() if 'arn' in l]
        dest = os.path.join(OUT, S['slug'])
        shutil.rmtree(dest, ignore_errors=True); shutil.copytree(os.path.join(tmp, 'dist'), dest)
        print(f'built {S["slug"]}: {len(pages)} pages + {len(cfg["custom"]["servicePages"])} service pages', *warn)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

def sync_engine():
    dst = os.path.join(OUT, '_engine'); shutil.rmtree(dst, ignore_errors=True)
    shutil.copytree(ENGINE, dst, ignore=shutil.ignore_patterns('premium.css'))

def load_specs():
    specs = []
    sys.path.insert(0, os.path.join(HERE, 'specs'))
    for f in sorted(glob.glob(os.path.join(HERE, 'specs', '*.py'))):
        if os.path.basename(f).startswith('_'): continue
        spec = importlib.util.spec_from_file_location(os.path.basename(f)[:-3], f); m = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = m; spec.loader.exec_module(m)
        specs += getattr(m, 'SPECS', [])
    return specs

if __name__ == '__main__':
    sys.path.insert(0, HERE)
    want = set(sys.argv[1:])
    os.makedirs(OUT, exist_ok=True); sync_engine()
    allspecs = load_specs()
    for S in allspecs:
        if not want or S['slug'] in want: build(S)
    json.dump([dict(slug=S['slug'], label=S['label'], industry=S['industry'], name=S['name'], blurb=S['blurb'], fx=S.get('fx_label', ''), pages=[a for a, _ in S['nav']], colors=[S['vars'].get('--brand'), S['vars'].get('--brand-2'), S['vars'].get('--dark')], hero=px(S['hero']['img'][0], 900) if S['hero'].get('img') else '') for S in allspecs],
              open(os.path.join(OUT, 'catalog.json'), 'w'), indent=1)
