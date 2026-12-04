"""Shorthands for writing premium template specs."""
def P(i, a): return (i, a)
def svc(slug, name, img, short, details, incl, steps=None, faq=None, price=None):
    d = dict(slug=slug, name=name, img=img, short=short, details=details, incl=incl)
    if steps: d['steps'] = steps
    if faq: d['faq'] = faq
    if price: d['price'] = price
    return d
def opts(name, label, items, multi=True): return dict(type='opts', name=name, label=label, items=items, multi=multi)
def pills(name, label, items): return dict(type='pills', name=name, label=label, items=items)
def text(name, label, area=False, ph='', itype='text'): return dict(type='text', name=name, label=label, area=area, ph=ph, itype=itype)
def pane(legend, step, rows, hint='', require=None, msg=None):
    d = dict(legend=legend, step=step, rows=rows)
    if hint: d['hint'] = hint
    if require: d['require'] = require
    if msg: d['msg'] = msg
    return d
def form(kind, title, panes, sum, send='Send my request', main='svc', note='Free, with no obligation.', sumtitle='Your request'):
    return dict(kind=kind, title=title, panes=panes, sum=sum, send=send, main=main, note=note, sumtitle=sumtitle)
def form_page(slug, nav, title, desc, h1, lede, img, f, after=None):
    return dict(slug=slug, nav=nav, kind='form', title=title, desc=desc, h1=h1, lede=lede, img=img, form=f, after=after or [])
def page(slug, nav, title, desc, h1, lede, img, blocks):
    return dict(slug=slug, nav=nav, title=title, desc=desc, h1=h1, lede=lede, img=img, blocks=blocks)
def post(slug, title, tag, img, lede, body, mins=3):
    return dict(slug=slug, title=title, tag=tag, mins=mins, img=img, lede=lede, body=body)
def bento_from(services, n=4):
    return [dict(href=f'services/{s["slug"]}.html', title=s['name'], desc=s['short'].split('. ')[0].rstrip('.') + '.', img=s['img']) for s in services[:n]]
def rows_from(services, more='Details'):
    return [dict(title=s['name'], text=s['short'], img=s['img'], ticks=[a for a, _ in s['incl']][:4], href=f'services/{s["slug"]}.html', more=f'{s["name"]} {more.lower()}', price=s.get('price')) for s in services]
def fonts(display, body='Inter:wght@400;500;600;700'):
    return f'family={display}&family={body}'
