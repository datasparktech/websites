/* Special offer page: offer.html?o=<token>. Shows the client's special price and opens Stripe checkout at that price
   (portal-shop offer_get / offer_checkout). After paying, ?paid=1 confirms the payment and shows a thank-you. */
(function () {
  var API = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/portal-shop';
  var q = new URLSearchParams(location.search), token = q.get('o') || '';
  var $ = function (id) { return document.getElementById(id); };
  var fmt = function (n) { return '$' + Number(n).toFixed(2); };
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  function say(t, err) { var m = $('of-msg'); m.className = 'form-msg' + (err ? ' err' : ' ok'); m.textContent = t || ''; }
  function call(body) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  if (!/^[a-f0-9]{16,64}$/.test(token)) { $('of-title').textContent = 'Offer not found'; say('This link looks incomplete. Please use the link from your email, or contact us.', true); return; }

  function thanks() {
    $('of-title').textContent = 'Thank you, you’re all set!';
    $('of-body').hidden = true;
    say('Your payment went through. A receipt is on its way to your inbox, and we’ll be in touch within 1 business day to get started.');
  }
  if (q.get('paid') === '1') {
    var tries = 0;
    (function poll() {
      call({ action: 'offer_status', token: token }).then(function (j) {
        if (j.status === 'paid') return thanks();
        if (++tries < 6) return setTimeout(poll, 2500);
        $('of-title').textContent = 'Payment received';
        say('Thanks! Your payment is being confirmed. You’ll get an email shortly.');
      }).catch(function () { if (++tries < 6) setTimeout(poll, 2500); });
    })();
    return;
  }

  call({ action: 'offer_get', token: token }).then(function (j) {
    if (!j.ok) { $('of-title').textContent = 'Offer not available'; return say(j.error || 'This offer link is not valid.', true); }
    var o = j.offer, tax = typeof o.tax === 'number' ? o.tax : 0.066, per = o.every ? '/' + o.every : ' one-time';
    $('of-title').textContent = o.title;
    $('of-biz').textContent = o.business ? 'Prepared for ' + o.business : '';
    if (o.status === 'paid') return thanks();
    if (o.status === 'expired') return say('This offer expired on ' + o.valid_until + '. Email us and we’ll be glad to help.', true);
    $('of-price').textContent = fmt(o.price).replace('.00', '');
    $('of-per').textContent = per;
    var terms = [];
    var promo = o.every && o.special_months && o.list_price && o.list_price > o.price;
    if (!promo && o.list_price && o.list_price > o.price) terms.push('Regular price ' + fmt(o.list_price).replace('.00', '') + per + '.');
    if (promo) terms.push('Special price for the first ' + o.special_months + ' month' + (o.special_months > 1 ? 's' : '') + ', then ' + fmt(o.list_price).replace('.00', '') + per + (tax ? ' plus tax' : '') + '. Cancel any time.');
    else if (o.every) terms.push('Billed every ' + o.every + ' at this price. Cancel any time.');
    if (o.valid_until) terms.push('Offer valid until ' + o.valid_until + '.');
    $('of-terms').textContent = terms.join(' ');
    var t = r2(o.price * tax);
    $('of-line').textContent = o.title; $('of-sub').textContent = fmt(o.price); $('of-tax').textContent = fmt(t);
    if (!tax) $('of-tax').parentNode.hidden = true;
    if (o.email_addon_price) {
      var lab = document.createElement('label'); lab.className = 'agree'; lab.style.marginBottom = '6px';
      lab.innerHTML = '<input type="checkbox" id="of-email"><span><b>Add a business email</b> (you@yourbusiness.com) for ' + fmt(o.email_addon_price).replace('.00', '') + '/month. Billed monthly from today; cancel any time.</span>';
      $('of-agree').parentNode.parentNode.insertBefore(lab, $('of-agree').parentNode);
    }
    $('of-totlab').textContent = o.every ? 'Total per ' + o.every : 'Total today'; $('of-tot').textContent = fmt(r2(o.price + t));
    $('of-desc').textContent = o.description || '';
    $('of-pay').textContent = 'Pay ' + fmt(r2(o.price + t)) + ' securely';
    $('of-body').hidden = false;
    if (q.get('cancelled') !== null || document.referrer.indexOf('checkout.stripe.com') >= 0) say('Checkout was cancelled. No money was taken.');
  }).catch(function () { $('of-title').textContent = 'Could not load the offer'; say('Please refresh the page. If it keeps happening, email us.', true); });

  $('of-pay').addEventListener('click', function () {
    if (!$('of-agree').checked) return say('Please accept the terms first.', true);
    var b = this, old = b.textContent; b.disabled = true; b.textContent = 'Opening secure checkout…'; say('');
    call({ action: 'offer_checkout', token: token, agree: true, email_addon: !!($('of-email') && $('of-email').checked) }).then(function (j) {
      if (!j.url) throw new Error(j.error || 'Checkout could not be started.');
      location.href = j.url;
    }).catch(function (e) { b.disabled = false; b.textContent = old; say(e.message + ' No money was taken.', true); });
  });
})();
