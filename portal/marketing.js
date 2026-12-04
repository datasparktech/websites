/* DataSpark "Bring customers back": shared by the ordering and store owner apps.
   DSMarketing(view, kind, store) draws automatic emails (abandoned cart, review request, we-miss-you) and the campaign composer.
   Emails only go to customers who ticked "Email me offers" at checkout. */
window.DSMarketing = function (view, kind, store) {
  var h = DS.h, toast = DS.toast, field = DS.field;
  async function fn(body) {
    var s = (await DS.sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/winback', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(Object.assign({ kind: kind, store_id: store.id }, body)) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) throw new Error(j.error || 'Request failed (' + r.status + ')');
    return j;
  }
  var ro = kind === 'ro';
  view.replaceChildren(h('p', { class: 'muted', text: 'Loading…' }));
  return fn({ action: 'overview' }).then(function (o) {
    var st = o.settings, n = o.sent_30d || {};
    var cb = function (on) { var x = h('input', { type: 'checkbox', style: 'width:auto' }); x.checked = !!on; return x; };
    var ab = cb(st.abandoned), rv = cb(st.review), wb = cb(st.winback);
    var days = h('input', { type: 'number', min: 14, max: 180, value: st.winback_days, style: 'max-width:110px' });
    var promo = h('input', { value: st.winback_promo, placeholder: 'e.g. COMEBACK10', style: 'text-transform:uppercase;max-width:220px' });
    var msg = h('textarea', { rows: 3, maxlength: 600, placeholder: 'It’s been a little while since your last order. Your favorites are ready when you are.' }); msg.value = st.winback_message || '';
    var addr = h('input', { value: st.address, maxlength: 200, placeholder: '123 Main St, Dallas, TX 75201' });
    var row = function (box, title, sub) { return h('label', { style: 'display:flex;gap:10px;align-items:flex-start;margin:0 0 14px;cursor:pointer' }, box, h('span', {}, h('b', { text: title }), h('div', { class: 'small muted', text: sub }))); };

    var auto = h('div', { class: 'card' }, h('h2', { text: 'Automatic emails' }),
      h('p', { class: 'small muted', text: 'These go out by themselves, once per customer, only to people who ticked “Email me offers” at checkout. Every email has an unsubscribe link.' }),
      row(ab, (ro ? 'Unfinished order' : 'Abandoned cart') + ' reminder', 'About an hour after someone starts checking out but doesn’t pay, they get one reminder with what they picked. Sent in the last 30 days: ' + (n.abandoned || 0) + '.'),
      row(rv, 'Review request', (o.review_url ? 'The day after an order is ' + (ro ? 'ready or completed' : 'completed') + ', customers get your Google review link. ' : 'Add your Google review link in Review booster (main portal) to turn this on. ') + 'Sent in the last 30 days: ' + (n.review || 0) + '.'),
      ro ? row(wb, '“We miss you” email', 'When a regular hasn’t ordered for a while, invite them back. Sent in the last 30 days: ' + (n.winback || 0) + '.') : null,
      ro ? h('div', { style: 'margin:0 0 14px 28px' }, field('Send after this many days without an order', days), field('Promo code to include (optional)', promo, 'Create the code under Promo codes first.'), field('Message (optional)', msg)) : null,
      field('Business mailing address (shown at the bottom of emails)', addr, 'Required by law in marketing emails. A PO box is fine.'),
      h('button', { class: 'btn', text: 'Save', onclick: async function (e) {
        e.target.disabled = true;
        try { await fn({ action: 'settings', marketing: { abandoned: ab.checked, review: rv.checked, winback: wb.checked, winback_days: days.value, winback_promo: promo.value, winback_message: msg.value, address: addr.value } }); toast('Saved'); }
        catch (x) { toast(x.message, true); } e.target.disabled = false; } }));

    var subj = h('input', { maxlength: 120, placeholder: ro ? 'Taco Tuesday is back' : 'New arrivals are here' });
    var body = h('textarea', { rows: 7, maxlength: 5000, placeholder: ro ? 'This week only: buy any 2 tacos, get a third free. Order online for pickup or delivery.' : 'Our spring collection just landed. Shop early for the best sizes.' });
    var code = h('input', { placeholder: 'Promo code (optional)', style: 'text-transform:uppercase;max-width:220px' });
    async function send(test, btn) {
      btn.disabled = true;
      try {
        var r = await fn({ action: 'campaign', subject: subj.value, body: body.value, promo_code: code.value, test: test });
        if (test) toast('Test sent to ' + r.to); else { toast('Sent to ' + r.sent + ' customers'); DSMarketing(view, kind, store); return; }
      } catch (x) { toast(x.message, true); }
      btn.disabled = false;
    }
    var sendBtn = h('button', { class: 'btn', text: 'Send to ' + o.audience + ' customer' + (o.audience === 1 ? '' : 's'), disabled: !o.audience || o.demo, onclick: function (e) {
      if (!subj.value.trim() || !body.value.trim()) return toast('Add a subject and a message.', true);
      if (confirm('Send “' + subj.value.trim() + '” to ' + o.audience + ' customers now? This can’t be undone.')) send(false, e.target); } });
    var compose = h('div', { class: 'card' }, h('h2', { text: 'Email your customers' }),
      h('p', { class: 'small muted', text: o.audience + ' customer' + (o.audience === 1 ? ' has' : 's have') + ' opted in to emails' + (o.unsubscribed ? ' · ' + o.unsubscribed + ' unsubscribed' : '') + '. One campaign a day at most, so nobody gets too many.' + (o.demo ? ' This is a demo store, so only test emails send.' : '') }),
      field('Subject', subj), field('Message', body, 'Plain text. Leave a blank line between paragraphs. We add your logo color, an “Order now” button and the unsubscribe link.'), field('Promo code', code),
      h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap' }, h('button', { class: 'btn ghost', text: 'Send me a test', onclick: function (e) { send(true, e.target); } }), sendBtn));

    var past = (o.campaigns || []).length ? h('div', { class: 'card' }, h('h2', { text: 'Past campaigns' }), h('table', {}, h('thead', {}, h('tr', {}, ['Sent', 'Subject', 'Code', 'Recipients'].map(function (x) { return h('th', { text: x }); }))),
      h('tbody', {}, o.campaigns.map(function (c) { return h('tr', {}, h('td', { text: new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) }), h('td', { text: c.subject }), h('td', { text: c.promo_code || '-' }), h('td', { text: String(c.recipients) })); })))) : null;

    view.replaceChildren(h('h1', { text: 'Bring customers back' }), h('p', { class: 'muted', text: 'Customers choose “Email me offers” at checkout. Use it to remind, thank and win them back.' }), compose, auto, past);
  }).catch(function (e) { view.replaceChildren(h('p', { class: 'muted', text: e.message })); });
};
