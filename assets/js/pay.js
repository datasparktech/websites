/* DataSpark Tech LLC — Stripe checkout (one-time payments + subscriptions). Prices are recomputed on the server. */
(function () {
  var cfg = window.DS_PAY || {};
  var API = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/stripe-pay';
  var TAX = cfg.tax || 0;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var msg = $('#pay-msg');
  var round = function (n) { return Math.round(n * 100) / 100; };
  var fmt = function (n) { return '$' + n.toFixed(2); };

  function details() {
    return { biz: ($('input[name=pay_business]').value || '').trim(), email: ($('input[name=pay_email]').value || '').trim() };
  }
  function valid(showErrors) {
    var b = $('input[name=pay_business]'), e = $('input[name=pay_email]'), a = $('#pay-agree');
    var ok = b.value.trim() && e.checkValidity() && e.value.trim() && a.checked;
    if (showErrors) {
      b.classList.toggle('invalid', !b.value.trim());
      e.classList.toggle('invalid', !(e.value.trim() && e.checkValidity()));
      a.closest('.agree').classList.toggle('invalid', !a.checked);
      if (!ok) { $('.pay-details').scrollIntoView({ behavior: 'smooth', block: 'center' }); say('Please add your business name and email and accept the terms before paying.', true); }
    }
    return !!ok;
  }
  // Clickwrap evidence: who accepted what, when, from where. Stored with the Stripe payment.
  var consentAt = null;
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'pay-agree') consentAt = e.target.checked ? new Date() : null; });
  function consent() {
    var at = consentAt || new Date();
    return { ref: 'DS-' + at.toISOString().replace(/\D/g, '').slice(0, 14), terms: cfg.terms || '', at: at.toISOString(), page: location.href.split('?')[0] };
  }
  function say(t, err) { if (!msg) return; msg.className = 'form-msg' + (err ? ' err' : ''); msg.textContent = t || ''; }

  // ---------- add-ons calculator (display only; the server recalculates) ----------
  function addonState() {
    var items = {}, sub = 0;
    document.querySelectorAll('[data-addon]').forEach(function (el) {
      var price = parseFloat(el.dataset.price), qty = el.type === 'checkbox' ? (el.checked ? 1 : 0) : Math.max(0, Math.min(20, parseInt(el.value || '0', 10) || 0));
      if (qty > 0) { items[el.dataset.key] = qty; sub += price * qty; }
    });
    sub = round(sub); var tax = round(sub * TAX);
    return { items: items, sub: sub, tax: tax, total: round(sub + tax) };
  }
  function renderAddonTotals() {
    var s = addonState();
    $('#ao-sub').textContent = fmt(s.sub); $('#ao-tax').textContent = fmt(s.tax); $('#ao-tot').textContent = fmt(s.total);
    var b = $('#pp-addons .pay-btn'); if (b) b.textContent = s.total > 0 ? 'Pay ' + fmt(s.total) + ' securely' : 'Choose at least one add-on';
  }
  document.querySelectorAll('[data-addon]').forEach(function (el) { el.addEventListener('input', renderAddonTotals); el.addEventListener('change', renderAddonTotals); });

  function payload(kind) {
    var yr = $('#pp-' + kind) && $('#pp-' + kind).closest('.paycard') && $('#pp-' + kind).closest('.paycard').querySelector('[data-yearly]');
    var d = details(), p = { action: 'pay_checkout', item: yr && yr.checked ? kind + '_year' : kind, biz: d.biz, email: d.email, agree: true, consent: consent(), from: cfg.from || 'pay' };
    // the price the customer is looking at; the server refuses the checkout if the price list has changed since
    var card = $('#pp-' + kind) && $('#pp-' + kind).closest('.paycard');
    if (yr && yr.checked) p.shown_price = parseFloat(yr.dataset.yearly);
    else if (kind === 'flash') p.shown_price = cfg.flashPrice;
    else if (card && card.dataset.price) p.shown_price = parseFloat(card.dataset.price);
    if (kind === 'addons') {
      p.addons = addonState().items; p.shown_addons = {};
      document.querySelectorAll('[data-addon]').forEach(function (el) { p.shown_addons[el.dataset.key] = parseFloat(el.dataset.price); });
    }
    if (kind === 'invoice') { p.inv_amount = $('input[name=inv_amount]').value; p.inv_ref = ($('input[name=inv_ref]').value || '').trim(); p.inv_type = $('select[name=inv_type]').value; }
    return p;
  }
  function label(kind) {
    var card = $('#pp-' + kind).closest('.paycard'), price = card && parseFloat(card.dataset.price);
    var yr = card && card.querySelector('[data-yearly]');
    if (yr && yr.checked) return 'Subscribe: ' + fmt(round(parseFloat(yr.dataset.yearly) * (1 + TAX))) + '/year';
    if (kind === 'care' || kind === 'pro' || kind === 'template') return 'Subscribe: ' + fmt(round(price * (1 + TAX))) + '/month';
    if (kind === 'starter' || kind === 'flash') return 'Pay ' + fmt(round((price || cfg.flashPrice || 99) * (1 + TAX))) + ' securely';
    if (kind === 'invoice') return 'Pay invoice securely';
    return 'Choose at least one add-on';
  }
  function mount(kind) {
    var slot = $('#pp-' + kind); if (!slot) return;
    slot.innerHTML = '';
    var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-primary pay-btn'; b.style.width = '100%'; b.textContent = label(kind);
    var note = document.createElement('p'); note.className = 'pay-methods'; note.textContent = 'Card, Apple Pay or Google Pay · secured by Stripe';
    slot.appendChild(b); slot.appendChild(note); slot.classList.add('loaded');
    b.addEventListener('click', function () {
      if (!valid(true)) return;
      if (kind === 'addons' && !(addonState().total > 0)) return say('Choose at least one add-on.', true);
      if (kind === 'invoice' && !(parseFloat($('input[name=inv_amount]').value) > 0) && !/^DS-\d{4}-\d+$/i.test(($('input[name=inv_ref]').value || '').trim())) return say('Enter the amount due.', true);
      say(''); var old = b.textContent; b.disabled = true; b.textContent = 'Opening secure checkout…';
      fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload(kind)) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j.price_changed) { var x = new Error(j.error); x.changed = true; throw x; } if (!j.url) throw new Error(j.error || 'Checkout could not be started.'); location.href = j.url; })
        .catch(function (e) { b.disabled = false; b.textContent = old; say(e.changed ? e.message : e.message + ' No money was taken. Email connect@datasparktech.com if this keeps happening.', true); });
    });
  }

  // Prefill from the client portal: ?biz=&email=&plan=&inv=&amt=&type=
  try {
    var u = new URLSearchParams(location.search), set = function (sel, v) { var el = $(sel); if (el && v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } };
    set('input[name=pay_business]', u.get('biz')); set('input[name=pay_email]', u.get('email'));
    var target = null;
    if (u.get('amt') || u.get('inv')) {
      set('input[name=inv_amount]', u.get('amt')); set('input[name=inv_ref]', u.get('inv'));
      var t = u.get('type'); if (t) { var s = $('select[name=inv_type]'); Array.prototype.forEach.call(s.options, function (o) { if (o.value === t || o.text === t) s.value = o.value; }); }
      target = $('#pp-invoice');
    } else if (u.get('plan')) { target = $('#pp-' + u.get('plan')); }
    if (u.get('cancelled')) say('Checkout cancelled. No money was taken.', false);
    if (target) setTimeout(function () { var c = target.closest('.paycard') || target; c.scrollIntoView({ behavior: 'smooth', block: 'center' }); c.classList.add('flash'); }, 600);
  } catch (e) {}

  ['starter', 'flash', 'care', 'pro', 'template', 'addons', 'invoice'].forEach(mount);
  document.querySelectorAll('[data-yearly]').forEach(function (cb) { cb.addEventListener('change', function () { var card = cb.closest('.paycard'), b = card && card.querySelector('.pay-btn'); if (b) b.textContent = label(card.dataset.kind); }); });
  if ($('#ao-sub')) renderAddonTotals();
})();
