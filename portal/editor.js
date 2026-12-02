/* DataSpark Tech LLC — website content editor (used by client and admin portals) */
window.DSEditor = (function () {
  var h = DS.h, field = DS.field;

  function listEditor(title, items, make, blank, max) {
    var wrap = h('div');
    var box = h('div');
    function row(item) {
      var el = h('div', { class: 'list-item' }, make(item || {}), h('button', { type: 'button', class: 'btn ghost sm rm', text: 'Remove', onclick: function () { el.remove(); } }));
      box.appendChild(el);
    }
    (items || []).forEach(row);
    wrap.append(h('h3', { style: 'font-size:15px;margin:14px 0 8px', text: title }), box,
      h('button', { type: 'button', class: 'btn ghost sm', text: '+ Add', onclick: function () { if (box.children.length < max) row(blank); else DS.toast('Limit reached'); } }));
    wrap.read = function (read) { return Array.prototype.map.call(box.children, read); };
    return wrap;
  }
  var inp = function (name, value, ph, type) { return h('input', { 'data-k': name, value: value || '', placeholder: ph || '', type: type || 'text' }); };
  var ta = function (name, value, ph) { var t = h('textarea', { 'data-k': name, placeholder: ph || '' }); t.value = value || ''; return t; };
  var val = function (el, k) { var x = el.querySelector('[data-k="' + k + '"]'); return x ? x.value.trim() : ''; };

  async function upload(siteId, file) {
    if (!/^image\//.test(file.type)) throw new Error('Please choose an image file.');
    if (file.size > 5 * 1024 * 1024) throw new Error('Images must be under 5 MB.');
    var ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    var path = siteId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
    var r = await DS.sb.storage.from('site-media').upload(path, file, { contentType: file.type, upsert: false });
    if (r.error) throw r.error;
    return DS.sb.storage.from('site-media').getPublicUrl(path).data.publicUrl;
  }
  function imageField(label, siteId, current) {
    var url = h('input', { type: 'hidden', value: current || '' });
    var prev = h('div', { class: 'thumbs' });
    function show() { setTimeout(function () { prev.dispatchEvent(new Event('change', { bubbles: true })); }, 0); prev.replaceChildren(url.value ? h('figure', {}, h('img', { src: url.value, alt: '' }), h('button', { type: 'button', class: 'btn ghost sm', text: 'Remove', onclick: function () { url.value = ''; show(); } })) : h('span', { class: 'small muted', text: 'No image' })); }
    var file = h('input', { type: 'file', accept: 'image/*', onchange: async function () {
      if (!file.files[0]) return;
      try { DS.toast('Uploading...'); url.value = await upload(siteId, file.files[0]); show(); DS.toast('Image uploaded'); } catch (e) { DS.err(e); }
      file.value = '';
    } });
    show();
    var el = field(label, h('div', {}, prev, file));
    el.get = function () { return url.value; };
    return el;
  }


  var STYLE_LIST = [['motion', 'Motion: bold type that moves'], ['aurora', 'Aurora: dark with glowing tiles'], ['luxe', 'Luxe: elegant serif, soft colors'], ['fresh', 'Fresh: bright and rounded'],
    ['rapid', 'Rapid: emergency-first, big phone number'], ['climate', 'Climate: cool-to-warm gradients'], ['garage', 'Garage: charcoal and hazard yellow'], ['pulse', 'Pulse: black and neon'],
    ['grove', 'Grove: cream and forest green'], ['playful', 'Playful: pastels and bubbly cards'], ['artisan', 'Artisan: kraft paper and menu board'], ['bistro', 'Bistro: dark wine and gold'],
    ['clinic', 'Clinic: clean white and mint'], ['ledger', 'Ledger: navy, table-style services'], ['estate', 'Estate: editorial magazine'], ['gallery', 'Gallery: black and white mosaic']];
  var SECTION_LIST = [['about', 'About'], ['gallery', 'Photo gallery'], ['reviews', 'Reviews'], ['areas', 'Service areas and map'], ['faq', 'Questions (FAQ)']];
  // Design panel: style, brand colors, sections to show, and a live preview that updates as you type.
  function designPanel(site, getText) {
    var theme = site.theme || {}, hidden = site.hide || [];
    var style = h('select', { 'data-k': 'style' }, STYLE_LIST.map(function (x) { return h('option', { value: x[0], text: x[1], selected: (site.style || 'motion') === x[0] }); }));
    var useColors = h('input', { type: 'checkbox', checked: !!(theme.primary || theme.accent) });
    var prim = h('input', { type: 'color', value: theme.primary || '#1f4d7a', 'aria-label': 'Main color' });
    var acc = h('input', { type: 'color', value: theme.accent || '#f5b301', 'aria-label': 'Button color' });
    var colorRow = h('div', { class: 'row', style: 'gap:18px;align-items:center;margin-top:8px' }, h('label', { class: 'small', style: 'display:flex;align-items:center;gap:8px' }, prim, 'Main color'), h('label', { class: 'small', style: 'display:flex;align-items:center;gap:8px' }, acc, 'Button color'));
    var secs = SECTION_LIST.map(function (x) { var cb = h('input', { type: 'checkbox', checked: hidden.indexOf(x[0]) < 0 }); cb.dataset.sec = x[0]; return h('label', { class: 'f', style: 'display:flex;gap:8px;align-items:center;margin:4px 0' }, cb, x[1]); });
    var pv = h('div', { class: 'ed-preview', 'aria-label': 'Live preview' });
    function paint() {
      var t = getText(), p = useColors.checked ? prim.value : '#1f4d7a', a = useColors.checked ? acc.value : '#f5b301';
      colorRow.style.opacity = useColors.checked ? 1 : .45; prim.disabled = acc.disabled = !useColors.checked;
      pv.style.setProperty('--pp', p); pv.style.setProperty('--pa', a);
      pv.style.backgroundImage = t.hero ? 'linear-gradient(90deg,rgba(10,14,24,.82),rgba(10,14,24,.35)),url("' + t.hero.replace(/"/g, '') + '")' : '';
      pv.replaceChildren(
        h('div', { class: 'ed-pv-top' }, t.logo ? h('img', { src: t.logo, alt: '' }) : null, h('b', { text: t.name || 'Your business' }), h('span', { text: 'Services · About · Contact' })),
        h('div', { class: 'ed-pv-hero' }, h('small', { text: (STYLE_LIST.find(function (x) { return x[0] === style.value; }) || [, ''])[1].split(':')[0] + ' style' }),
          h('h3', { text: t.tagline || 'One line that says what you do' }), h('p', { text: t.desc || 'Two sentences about your business appear here.' }),
          h('div', { class: 'row', style: 'gap:8px' }, h('span', { class: 'ed-pv-btn', text: t.cta || 'Get a free quote' }), h('span', { class: 'ed-pv-btn alt', text: t.phone || 'Call us' }))),
        h('div', { class: 'ed-pv-secs' }, secs.map(function (l) { var cb = l.querySelector('input'); return h('span', { class: cb.checked ? 'on' : 'off', text: l.textContent }); })));
    }
    var wrap = h('div', {},
      h('div', { class: 'grid g2' }, h('div', {}, field('Design style', style), h('label', { class: 'f', style: 'display:flex;gap:8px;align-items:center' }, useColors, 'Use my own brand colors'), colorRow,
        h('h3', { style: 'font-size:15px;margin:16px 0 6px', text: 'Sections to show' }), h('div', {}, secs),
        h('p', { class: 'small muted', text: 'Sections with nothing in them (no photos, no reviews) stay hidden automatically.' })),
        h('div', {}, h('div', { class: 'small muted', style: 'margin-bottom:6px', text: 'Live preview (a simplified look at your top section)' }), pv)));
    [style, useColors, prim, acc].forEach(function (x) { x.addEventListener('input', paint); x.addEventListener('change', paint); });
    secs.forEach(function (l) { l.querySelector('input').addEventListener('change', paint); });
    wrap.paint = paint;
    wrap.read = function () {
      var o = { style: style.value, hide: secs.map(function (l) { return l.querySelector('input'); }).filter(function (c) { return !c.checked; }).map(function (c) { return c.dataset.sec; }) };
      if (useColors.checked) o.theme = { primary: prim.value, accent: acc.value };
      return o;
    };
    return wrap;
  }

  // Renders an editor for `content` (site.config.json shape). Returns { el, read() }.
  function build(siteId, content) {
    var c = content || {}, b = c.business || {}, addr = b.address || {}, about = c.about || {}, site = c.site || {}, social = b.social || {};
    var basics = h('div', { class: 'grid g2' },
      field('Business name', inp('name', b.name)), field('Phone', inp('phone', b.phone, '(214) 555-0100', 'tel')),
      field('Email', inp('email', b.email, 'hello@yourbusiness.com', 'email')), field('Button text', inp('ctaText', site.ctaText, 'Get a free quote')),
      field('Tagline', inp('tagline', b.tagline, 'One line that says what you do')), field('Badges', inp('badges', (b.badges || []).join(', '), 'Licensed & insured, Free estimates'), '(comma separated)'));
    var desc = field('Short description', ta('description', b.description, 'Two sentences about your business'));
    var address = h('div', { class: 'grid g4' }, field('Street', inp('street', addr.street)), field('City', inp('city', addr.city)), field('State', inp('state', addr.state)), field('ZIP', inp('zip', addr.zip)));
    var showAddr = h('label', { class: 'f' }, h('input', { type: 'checkbox', 'data-k': 'showAddress', checked: !!b.showAddress }), 'Show my street address on the website');
    var socials = h('div', { class: 'grid g2' }, field('Google profile link', inp('google', social.google, 'https://')), field('Facebook', inp('facebook', social.facebook, 'https://')),
      field('Instagram', inp('instagram', social.instagram, 'https://')), field('Yelp', inp('yelp', social.yelp, 'https://')));
    var hours = listEditor('Business hours', b.hours, function (x) { return h('div', { class: 'grid g2' }, field('Days', inp('days', x.days, 'Mon - Fri')), field('Hours', inp('time', x.time, '8:00 AM - 5:00 PM'))); }, {}, 10);
    var services = listEditor('Services', c.services, function (x) {
      return h('div', {}, h('div', { class: 'grid g2' }, field('Service name', inp('name', x.name)), field('Price', inp('price', x.price, 'From $99 or Free estimate'))),
        field('Short description', inp('short', x.short)), field('Details', ta('details', x.details)), h('input', { type: 'hidden', 'data-k': 'slug', value: x.slug || '' }));
    }, {}, 12);
    var aboutH = field('About heading', inp('aboutHeading', about.heading));
    var aboutT = field('About text', ta('aboutText', about.text));
    var heroImg = imageField('Main (hero) photo', siteId, site.heroImage);
    var aboutImg = imageField('About photo', siteId, about.image);
    var logoImg = imageField('Logo', siteId, site.logo);
    var areas = field('Service areas', ta('areas', (c.serviceAreas || []).join(', '), 'Dallas, Irving, Plano'), '(comma separated)');
    var faq = listEditor('Frequently asked questions', c.faq, function (x) { return h('div', {}, field('Question', inp('q', x.q)), field('Answer', ta('a', x.a))); }, {}, 15);
    var galleryBox = h('div', { class: 'thumbs' });
    var gallery = (c.gallery || []).slice();
    function drawGallery() {
      galleryBox.replaceChildren.apply(galleryBox, gallery.map(function (g, i) {
        return h('figure', {}, h('img', { src: g.src, alt: g.alt || '' }), h('button', { type: 'button', class: 'btn ghost sm', text: 'Remove', onclick: function () { gallery.splice(i, 1); drawGallery(); } }));
      }));
    }
    drawGallery();
    var gFile = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async function () {
      for (var i = 0; i < gFile.files.length && gallery.length < 24; i++) {
        try { gallery.push({ src: await upload(siteId, gFile.files[i]), alt: '' }); } catch (e) { DS.err(e); }
      }
      gFile.value = ''; drawGallery();
    } });

    var sec = function (t, d) { return h('div', { class: 'card' }, h('h2', { text: t }), d); };
    var el;
    var design = designPanel(site, function () {
      var g = function (k) { return el ? val(el, k) : ''; };
      return { name: g('name'), tagline: g('tagline'), desc: g('description'), cta: g('ctaText'), phone: g('phone'), hero: heroImg.get(), logo: logoImg.get() };
    });
    el = h('div', {},
      sec('Design', design),
      sec('Business info', [basics, desc, address, showAddr]),
      sec('Hours', hours),
      sec('Services', services),
      sec('About', [aboutH, aboutT, aboutImg]),
      sec('Photos & logo', [logoImg, heroImg, h('h3', { style: 'font-size:15px;margin:14px 0 8px', text: 'Gallery' }), galleryBox, field('Add photos', gFile, '(up to 24, 5 MB each)')]),
      sec('Service areas & FAQ', [areas, faq]),
      sec('Social links', socials));

    el.addEventListener('input', function () { design.paint(); });
    el.addEventListener('change', function () { design.paint(); });
    setTimeout(design.paint, 0);

    function read() {
      var g = function (k) { return val(el, k); };
      var split = function (s) { return s.split(',').map(function (x) { return x.trim(); }).filter(Boolean); };
      return {
        business: {
          name: g('name'), tagline: g('tagline'), description: g('description'), phone: g('phone'), email: g('email'),
          address: { street: g('street'), city: g('city'), state: g('state'), zip: g('zip') },
          showAddress: el.querySelector('[data-k=showAddress]').checked,
          badges: split(g('badges')),
          hours: hours.read(function (r) { return { days: val(r, 'days'), time: val(r, 'time') }; }).filter(function (x) { return x.days; }),
          social: { google: g('google'), facebook: g('facebook'), instagram: g('instagram'), yelp: g('yelp') }
        },
        site: Object.assign({ ctaText: g('ctaText'), heroImage: heroImg.get(), logo: logoImg.get() }, design.read()),
        services: services.read(function (r) { return { name: val(r, 'name'), slug: val(r, 'slug'), price: val(r, 'price'), short: val(r, 'short'), details: val(r, 'details') }; }).filter(function (x) { return x.name; }),
        about: { heading: g('aboutHeading'), text: g('aboutText'), image: aboutImg.get() },
        serviceAreas: split(g('areas')),
        gallery: gallery,
        faq: faq.read(function (r) { return { q: val(r, 'q'), a: val(r, 'a') }; }).filter(function (x) { return x.q; })
      };
    }
    return { el: el, read: read };
  }
  return { build: build };
})();
