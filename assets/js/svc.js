/* Service pages: order form -> Stripe checkout (stripe-pay pay_checkout); reseller form -> support ticket (intake). */
(function () {
  var PAY = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/stripe-pay';
  var INTAKE = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/intake';
  function say(f, t, err) { var m = f.querySelector('.form-msg'); m.className = 'form-msg' + (err ? ' err' : ''); m.textContent = t || ''; }
  var buy = document.querySelector('.svc-buy');
  document.querySelectorAll('[data-pick]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!buy) { var tk = document.querySelector('.svc-ticket'); if (!tk) return; document.getElementById('order').scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(function () { tk.querySelector('input[name=name]').focus({ preventScroll: true }); }, 500); return; }
      var r = buy.querySelector('input[name=svc_item][value="' + b.dataset.pick + '"]'); if (r) r.checked = true;
      document.getElementById('order').scrollIntoView({ behavior: 'smooth', block: 'start' });
      setTimeout(function () { buy.querySelector('input[name=biz]').focus({ preventScroll: true }); }, 500);
    });
  });
  var consentAt = null;
  if (buy) {
    buy.agree.addEventListener('change', function () { consentAt = buy.agree.checked ? new Date() : null; });
    buy.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!buy.reportValidity()) return;
      var picked = buy.querySelector('input[name=svc_item]:checked') || {}, item = picked.value;
      var shown = picked.dataset && picked.dataset.price ? parseFloat(picked.dataset.price) : undefined;
      var at = consentAt || new Date(), btn = buy.querySelector('button[type=submit]'), old = btn.innerHTML;
      btn.disabled = true; btn.textContent = 'Opening secure checkout...'; say(buy, '');
      fetch(PAY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pay_checkout', item: item, biz: buy.biz.value.trim(), email: buy.email.value.trim(), agree: true, from: buy.dataset.from, shown_price: shown, template: buy.template ? buy.template.value : undefined,
        consent: { ref: 'DS-' + at.toISOString().replace(/\D/g, '').slice(0, 14), terms: 'DataSpark Terms & Conditions', at: at.toISOString(), page: location.href.split('?')[0] } }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j.price_changed) { var e = new Error(j.error); e.changed = true; throw e; } if (!j.url) throw new Error(j.error || 'Checkout could not be started.'); location.href = j.url; })
        .catch(function (err) { btn.disabled = false; btn.innerHTML = old; say(buy, err.changed ? err.message : err.message + ' No money was taken. Email connect@datasparktech.com if this keeps happening.', true); });
    });
    if (/[?&]cancelled=1/.test(location.search)) say(buy, 'Checkout was cancelled. No money was taken.', false);
  }
  var t = document.querySelector('.svc-ticket');
  if (t) t.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!t.reportValidity()) return;
    var btn = t.querySelector('button[type=submit]'); btn.disabled = true; say(t, 'Sending...');
    var need = t.need ? t.need.value : '', kind = t.dataset.kind || '';
    fetch(INTAKE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ticket', site: 'websites', topic: t.dataset.topic || 'Reseller program', _hp: t._hp.value,
      name: t.name.value, email: t.email.value, phone: t.phone.value, domain: t.domain.value, message: (kind ? '[' + kind + (need ? ': ' + need : '') + '] ' : '') + t.message.value }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (!j.ok) throw new Error(j.error || 'Could not send.'); t.innerHTML = '<h2>' + (kind ? 'Request received' : 'Application received') + '</h2><p>Your reference is <b>' + j.ref + '</b>. We&rsquo;ll reply within 1 business day.</p>'; })
      .catch(function (err) { btn.disabled = false; say(t, err.message, true); });
  });
})();
