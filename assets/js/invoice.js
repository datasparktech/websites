/* Invoice pay page: invoice.html?t=<pay_token>. Shows one invoice and pays it through Stripe Checkout
   (stripe-pay invoice_view / invoice_pay). The PDF comes from the billing function. No sign-in: the token is the key.
   After paying, Stripe sends the client back with &paid=1 and the page waits for the payment to be confirmed. */
(function () {
  var FN = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/';
  var q = new URLSearchParams(location.search), t = q.get('t') || '';
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return '$' + Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
  var day = function (d) { return d ? new Date(String(d).length <= 10 ? d + 'T12:00:00' : d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) : ''; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function say(m, err) { var e = $('iv-msg'); e.className = 'form-msg' + (err ? ' err' : ' ok'); e.textContent = m || ''; }
  function call(fn, body) {
    return fetch(FN + fn, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  if (!/^[a-f0-9]{32}$/.test(t)) { $('iv-title').textContent = 'Invoice not found'; return say('This link looks incomplete. Please use the button in your invoice email, or email connect@datasparktech.com.', true); }

  function show(v) {
    var paid = v.status === 'paid', voided = v.status === 'void';
    $('iv-title').textContent = 'Invoice ' + (v.number || '');
    $('iv-biz').textContent = v.bill_to ? 'For ' + v.bill_to : '';
    var st = $('iv-status');
    st.className = 'inv-status' + (paid ? ' paid' : v.overdue ? ' late' : '');
    st.textContent = paid ? 'Paid ' + fmt(v.total) + (v.paid_at ? ' on ' + day(v.paid_at) : '') : voided ? 'Cancelled' : v.overdue ? 'Overdue: ' + fmt(v.total) + ' was due ' + day(v.due_date) : fmt(v.total) + ' due' + (v.due_date ? ' ' + day(v.due_date) : '');
    var meta = [['Invoice date', day(v.issued)]];
    if (!paid && v.due_date) meta.push(['Due', day(v.due_date)]);
    if (paid && v.receipt_number) meta.push(['Receipt', v.receipt_number]);
    if (paid && v.payment_method) meta.push(['Paid with', v.payment_method]);
    $('iv-meta').innerHTML = meta.map(function (m) { return '<dt>' + esc(m[0]) + '</dt><dd>' + esc(m[1]) + '</dd>'; }).join('');
    var rows = v.items.map(function (i) {
      return '<tr><td>' + esc(i.desc) + (i.qty > 1 ? ' × ' + i.qty : '') + (i.period ? '<small>' + esc(i.period) + '</small>' : '') + '</td><td>' + fmt(i.amount) + '</td></tr>';
    });
    if (v.discount > 0) rows.push('<tr><td>Discount</td><td>-' + fmt(v.discount) + '</td></tr>');
    if (v.tax > 0) rows.push('<tr><td>Texas sales tax (6.6%)</td><td>' + fmt(v.tax) + '</td></tr>');
    rows.push('<tr class="tot"><td>' + (paid ? 'Amount paid' : 'Total due') + '</td><td>' + fmt(v.total) + '</td></tr>');
    $('iv-items').innerHTML = rows.join('');
    $('iv-desc').textContent = v.items.length === 1 && v.items[0].desc === v.description ? '' : (v.description || '');
    var canPay = v.status === 'due';
    $('iv-pay').hidden = !canPay; $('iv-methods').hidden = !canPay;
    if (canPay) $('iv-pay').textContent = 'Pay ' + fmt(v.total) + ' securely';
    $('iv-pdf').textContent = paid ? 'Download receipt (PDF)' : 'Download invoice (PDF)';
    $('iv-pdf').hidden = voided;
    $('iv-body').hidden = false;
    if (voided) say('This invoice was cancelled, so there is nothing to pay.');
  }

  function load(check) {
    return call('stripe-pay', { action: 'invoice_view', t: t, check: !!check }).then(function (j) {
      if (!j.ok) { $('iv-title').textContent = 'Invoice not found'; say(j.error || 'This link is not valid.', true); return null; }
      show(j.invoice); return j.invoice;
    });
  }

  if (q.get('paid') === '1') {
    $('iv-title').textContent = 'Confirming your payment…';
    var tries = 0;
    (function poll() {
      load(true).then(function (v) {
        if (v && v.status === 'paid') return say('Thank you! Your payment went through. Your receipt is on its way to your inbox, and you can download it here any time.');
        if (++tries < 8) return setTimeout(poll, 2500);
        say('Thanks! Your payment is being confirmed. You’ll get a receipt by email shortly.');
      }).catch(function () { if (++tries < 8) setTimeout(poll, 2500); });
    })();
  } else {
    load(false).then(function (v) {
      if (v && v.status === 'paid') say('This invoice is paid. Thank you!');
      else if (v && document.referrer.indexOf('checkout.stripe.com') >= 0) say('Checkout was closed. No money was taken.');
    }).catch(function () { $('iv-title').textContent = 'Could not load the invoice'; say('Please refresh the page. If it keeps happening, email connect@datasparktech.com.', true); });
  }

  $('iv-pay').addEventListener('click', function () {
    var b = this, old = b.textContent; b.disabled = true; b.textContent = 'Opening secure checkout…'; say('');
    call('stripe-pay', { action: 'invoice_pay', t: t }).then(function (j) {
      if (j.url) { location.href = j.url; return; }
      if (j.paid) { load(true); return say(j.error || 'This invoice is already paid.'); }
      throw new Error(j.error || 'Checkout could not be started.');
    }).catch(function (e) { b.disabled = false; b.textContent = old; say(e.message + ' No money was taken.', true); });
  });

  $('iv-pdf').addEventListener('click', function () {
    var b = this, old = b.textContent; b.disabled = true; b.textContent = 'Preparing PDF…';
    var w = window.open('', '_blank');
    fetch(FN + 'billing', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'pdf', t: t }) })
      .then(function (r) { if (!r.ok) throw new Error('The PDF could not be made right now.'); return r.blob(); })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        if (w) w.location.href = url; else location.href = url;
        setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      })
      .catch(function (e) { if (w) w.close(); say(e.message + ' Please try again.', true); })
      .then(function () { b.disabled = false; b.textContent = old; });
  });
})();
