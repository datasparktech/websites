/* DataSpark Tech LLC — PayPal checkout (one-time payments + subscriptions) */
(function () {
  var cfg = window.DS_PAY || {};
  var TAX = cfg.tax || 0;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var msg = $('#pay-msg');
  var round = function (n) { return Math.round(n * 100) / 100; };
  var fmt = function (n) { return '$' + n.toFixed(2); };

  function details() {
    var biz = ($('input[name=pay_business]').value || '').trim();
    var email = ($('input[name=pay_email]').value || '').trim();
    return { biz: biz, email: email };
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
  // Clickwrap evidence: who accepted what, when, from where. Sent with every payment record.
  var consentAt = null;
  document.addEventListener('change', function (e) { if (e.target && e.target.id === 'pay-agree') consentAt = e.target.checked ? new Date() : null; });
  function consent() {
    var at = consentAt || new Date();
    return {
      'Terms accepted': 'Yes - checkbox (clickwrap)',
      'Terms version': cfg.terms || '',
      'Accepted at (UTC)': at.toISOString(),
      'Accepted at (local)': at.toString(),
      'Page': location.href,
      'Browser': navigator.userAgent,
      'Consent ref': ref(at)
    };
  }
  function ref(at) { return 'DS-' + at.toISOString().replace(/\D/g, '').slice(0, 14); }
  function say(t, err) { msg.className = 'form-msg' + (err ? ' err' : ''); msg.textContent = t || ''; }

  function notify(subject, fields) {
    // Copy of the payment details to connect@datasparktech.com (PayPal also emails a receipt)
    try {
      var body = Object.assign({ _subject: subject, _template: 'table', _captcha: 'false' }, fields);
      fetch(cfg.notify, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' }, body: JSON.stringify(body) }).catch(function () {});
    } catch (e) {}
  }
  function done(ref) {
    try { sessionStorage.setItem('ds_pay_ref', ref || ''); } catch (e) {}
    setTimeout(function () { location.href = 'payment-thanks.html'; }, 700);
  }

  // ---------- add-ons calculator ----------
  function addonState() {
    var items = [], sub = 0;
    document.querySelectorAll('[data-addon]').forEach(function (el) {
      var price = parseFloat(el.dataset.price), qty = el.type === 'checkbox' ? (el.checked ? 1 : 0) : Math.max(0, Math.min(20, parseInt(el.value || '0', 10) || 0));
      if (qty > 0) { items.push({ name: el.dataset.addon, price: price, qty: qty }); sub += price * qty; }
    });
    sub = round(sub); var tax = round(sub * TAX);
    return { items: items, sub: sub, tax: tax, total: round(sub + tax) };
  }
  function renderAddonTotals() {
    var s = addonState();
    $('#ao-sub').textContent = fmt(s.sub); $('#ao-tax').textContent = fmt(s.tax); $('#ao-tot').textContent = fmt(s.total);
    $('#pp-addons').classList.toggle('ready', s.total > 0);
  }
  document.querySelectorAll('[data-addon]').forEach(function (el) { el.addEventListener('input', renderAddonTotals); el.addEventListener('change', renderAddonTotals); });

  // ---------- one-time orders ----------
  function orderFor(kind) {
    var d = details();
    if (kind === 'starter') {
      var p = 350, t = round(p * TAX);
      return { desc: 'Starter Website (one-time)', items: [{ name: 'Starter Website (one-time)', price: p, qty: 1 }], sub: p, tax: t, total: round(p + t) };
    }
    if (kind === 'flash') {
      var fp = cfg.flashPrice || 99, ft = round(fp * TAX);
      return { desc: 'Premium Website - Flash Sale (one-time build)', items: [{ name: 'Premium Website - Flash Sale (one-time build)', price: fp, qty: 1 }], sub: fp, tax: ft, total: round(fp + ft) };
    }
    if (kind === 'addons') { var s = addonState(); s.desc = 'Website add-ons'; return s; }
    if (kind === 'invoice') {
      var amt = round(parseFloat($('input[name=inv_amount]').value || '0'));
      var type = $('select[name=inv_type]').value || 'Invoice', ref = ($('input[name=inv_ref]').value || '').trim();
      var label = type + (ref ? ' ' + ref : '');
      return { desc: label, ref: ref, items: [{ name: label.slice(0, 120), price: amt, qty: 1 }], sub: amt, tax: 0, total: amt };
    }
  }
  function buildOrder(o) {
    var d = details();
    return {
      intent: 'CAPTURE',
      purchase_units: [{
        description: ('DataSpark Tech LLC - ' + o.desc).slice(0, 127),
        custom_id: (consent()['Consent ref'] + ' | ' + d.biz + (o.ref ? ' | ' + o.ref : '')).slice(0, 127),
        invoice_id: (consent()['Consent ref'] + '-' + Math.random().toString(36).slice(2, 6)).toUpperCase(),
        soft_descriptor: 'DATASPARK TECH',
        amount: {
          currency_code: 'USD', value: o.total.toFixed(2),
          breakdown: { item_total: { currency_code: 'USD', value: o.sub.toFixed(2) }, tax_total: { currency_code: 'USD', value: o.tax.toFixed(2) } }
        },
        items: o.items.map(function (i) {
          return { name: i.name.slice(0, 127), quantity: String(i.qty), category: 'DIGITAL_GOODS',
            unit_amount: { currency_code: 'USD', value: i.price.toFixed(2) },
            tax: { currency_code: 'USD', value: round(i.price * (o.tax ? TAX : 0)).toFixed(2) } };
        })
      }],
      application_context: { brand_name: 'DataSpark Tech LLC', shipping_preference: 'NO_SHIPPING', user_action: 'PAY_NOW' }
    };
  }
  function fixTaxRounding(order, o) {
    // Make sure per-item tax adds up exactly to tax_total (PayPal validates this)
    var pu = order.purchase_units[0], sum = 0;
    pu.items.forEach(function (it) { sum += parseFloat(it.tax.value) * parseInt(it.quantity, 10); });
    if (round(sum) !== o.tax) { pu.items.forEach(function (it) { delete it.tax; }); }
    return order;
  }
  function onetime(kind) {
    var slot = $('#pp-' + kind);
    window.paypal_pay.Buttons({
      style: { layout: 'vertical', shape: 'pill', color: 'gold', label: 'pay', height: 48 },
      onClick: function (data, actions) {
        if (!valid(true)) return actions.reject();
        var o = orderFor(kind);
        if (!o || !(o.total > 0)) { say(kind === 'addons' ? 'Choose at least one add-on.' : 'Enter the amount due.', true); return actions.reject(); }
        say(''); return actions.resolve();
      },
      createOrder: function (data, actions) { var o = orderFor(kind); return actions.order.create(fixTaxRounding(buildOrder(o), o)); },
      onApprove: function (data, actions) {
        say('Finalizing your payment...');
        return actions.order.capture().then(function (res) {
          var o = orderFor(kind), d = details(), cap = (((res.purchase_units || [])[0] || {}).payments || {}).captures || [];
          notify('Payment received - ' + d.biz + ' - ' + fmt(o.total), Object.assign({ 'Business': d.biz, 'Email': d.email, 'Paid for': o.desc, 'Subtotal': fmt(o.sub), 'Sales tax': fmt(o.tax), 'Total': fmt(o.total), 'PayPal order ID': res.id, 'Capture ID': (cap[0] || {}).id || '', 'Status': res.status, 'Payer PayPal email': ((res.payer || {}).email_address) || '', 'Payer name': (((res.payer || {}).name || {}).given_name || '') + ' ' + (((res.payer || {}).name || {}).surname || '') }, consent()));
          done(res.id);
        });
      },
      onError: function () { say('Your payment could not be completed. No money was taken. Please try again or email connect@datasparktech.com.', true); }
    }).render(slot).then(function () { slot.classList.add('loaded'); });
  }

  // ---------- subscriptions ----------
  function subscription(kind, planId) {
    var slot = $('#pp-' + kind), name = kind === 'care' ? 'Care Plan ($39/month + tax)' : 'Pro Plan ($59/month + tax)';
    window.paypal_sub.Buttons({
      style: { layout: 'vertical', shape: 'pill', color: kind === 'care' ? 'gold' : 'blue', label: 'subscribe', height: 48 },
      onClick: function (data, actions) { if (!valid(true)) return actions.reject(); say(''); return actions.resolve(); },
      createSubscription: function (data, actions) {
        var d = details();
        return actions.subscription.create({ plan_id: planId, custom_id: (consent()['Consent ref'] + ' | ' + d.biz).slice(0, 127),
          application_context: { brand_name: 'DataSpark Tech LLC', shipping_preference: 'NO_SHIPPING', user_action: 'SUBSCRIBE_NOW' } });
      },
      onApprove: function (data) {
        var d = details();
        notify('New subscription - ' + d.biz + ' - ' + name, Object.assign({ 'Business': d.biz, 'Email': d.email, 'Plan': name, 'PayPal subscription ID': data.subscriptionID, 'Order ID': data.orderID || '', 'Minimum term': '12 months' }, consent()));
        done(data.subscriptionID);
      },
      onError: function () { say('Your subscription could not be started. No money was taken. Please try again or email connect@datasparktech.com.', true); }
    }).render(slot).then(function () { slot.classList.add('loaded'); });
  }

  // Prefill from the client portal: ?biz=&email=&plan=&inv=&amt=&type=
  function prefill() {
    try {
      var u = new URLSearchParams(location.search), set = function (sel, v) { var el = $(sel); if (el && v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } };
      set('input[name=pay_business]', u.get('biz')); set('input[name=pay_email]', u.get('email'));
      var target = null;
      if (u.get('amt') || u.get('inv')) {
        set('input[name=inv_amount]', u.get('amt')); set('input[name=inv_ref]', u.get('inv'));
        var t = u.get('type'); if (t) { var s = $('select[name=inv_type]'); Array.prototype.forEach.call(s.options, function (o) { if (o.value === t || o.text === t) s.value = o.value; }); }
        target = $('#pp-invoice');
      } else if (u.get('plan')) { target = $('#pp-' + u.get('plan')); }
      if (target) setTimeout(function () { (target.closest('.paycard') || target).scrollIntoView({ behavior: 'smooth', block: 'center' }); (target.closest('.paycard') || target).classList.add('flash'); }, 600);
    } catch (e) {}
  }
  prefill();

  function init() {
    if (!window.paypal_pay || (!window.paypal_sub && !cfg.oneTimeOnly)) return setTimeout(init, 150);
    ['starter', 'addons', 'invoice', 'flash'].forEach(function (k) { if ($('#pp-' + k)) onetime(k); });
    if ($('#pp-care')) subscription('care', cfg.care);
    if ($('#pp-pro')) subscription('pro', cfg.pro);
    if ($('#ao-sub')) renderAddonTotals();
  }
  var tries = 0;
  (function wait() {
    if (window.paypal_pay && (window.paypal_sub || cfg.oneTimeOnly)) return init();
    if (++tries > 120) { document.querySelectorAll('.pp-wait').forEach(function (w) { w.textContent = 'Payment buttons could not load. Please disable ad blockers or email connect@datasparktech.com.'; }); return; }
    setTimeout(wait, 150);
  })();
})();
