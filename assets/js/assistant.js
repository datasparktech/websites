/* AI chat assistant widget for client websites (by DataSpark Tech).
   Embed: <script src="https://websites.datasparktech.com/assets/js/assistant.js" data-assistant="ASSISTANT_ID" defer></script>
   Self-contained (Shadow DOM), so it never clashes with the site's own styles. */
(function () {
  var me = document.currentScript || document.querySelector('script[data-assistant]');
  if (!me || window.__dsAssistant) return;
  window.__dsAssistant = true;
  var ID = me.getAttribute('data-assistant');
  var API = 'https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/client-chat';
  if (!ID) return;

  function post(body) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); });
  }
  var sid = (function () {
    var k = 'ds_as_' + ID;
    try { var v = sessionStorage.getItem(k); if (v) return v; v = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(16) + Math.random().toString(16).slice(2)).replace(/[^a-z0-9-]/gi, ''); sessionStorage.setItem(k, v); return v; }
    catch (e) { return 'tmp-' + Date.now().toString(16) + Math.random().toString(16).slice(2); }
  })();

  post({ action: 'config', assistant_id: ID }).then(function (res) {
    if (!res.ok || !res.j || !res.j.name) return; // turned off or not allowed on this domain
    build(res.j);
  }).catch(function () {});

  function build(cfg) {
    var color = /^#[0-9a-f]{6}$/i.test(cfg.color) ? cfg.color : '#5b2bd6';
    var host = document.createElement('div');
    host.setAttribute('data-ds-assistant', '');
    document.body.appendChild(host);
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    root.innerHTML = '<style>' +
      ':host{all:initial}*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}' +
      '.w{position:fixed;right:18px;bottom:18px;z-index:2147483000;font-size:15px;color:#16131f}' +
      '.b{display:flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:12px 18px;background:' + color + ';color:#fff;font-weight:600;font-size:15px;cursor:pointer;box-shadow:0 12px 30px rgba(0,0,0,.25)}' +
      '.b svg{width:20px;height:20px}' +
      '.p{position:absolute;right:0;bottom:62px;width:min(360px,calc(100vw - 28px));max-height:min(560px,calc(100vh - 110px));display:flex;flex-direction:column;background:#fff;border-radius:18px;box-shadow:0 26px 60px rgba(0,0,0,.3);overflow:hidden;border:1px solid #e7e4ef}' +
      '.p[hidden]{display:none}' +
      '.h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 14px;background:' + color + ';color:#fff}' +
      '.h b{display:block;font-size:15px}.h small{display:block;font-size:12px;opacity:.85}' +
      '.x{background:none;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer}' +
      '.l{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;min-height:160px;background:#fff}' +
      '.m{max-width:86%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.45;word-wrap:break-word;white-space:pre-wrap}' +
      '.bot{align-self:flex-start;background:#f2f0f7;color:#16131f;border-radius:14px 14px 14px 4px}' +
      '.bot a{color:' + color + ';font-weight:600;word-break:break-all}' +
      '.me{align-self:flex-end;background:' + color + ';color:#fff;border-radius:14px 14px 4px 14px}' +
      '.t{display:flex;gap:4px;padding:12px 14px}.t i{width:7px;height:7px;border-radius:50%;background:#a49cc4;animation:d 1s infinite}.t i:nth-child(2){animation-delay:.15s}.t i:nth-child(3){animation-delay:.3s}' +
      '@keyframes d{0%,80%,100%{opacity:.3}40%{opacity:1}}@media (prefers-reduced-motion:reduce){.t i{animation:none}}' +
      'form{display:flex;gap:8px;align-items:flex-end;padding:10px;border-top:1px solid #eee;background:#fff}' +
      'textarea{flex:1;resize:none;border:1px solid #dcd8e6;border-radius:12px;padding:9px 11px;font-size:15px;color:#16131f;background:#fff;max-height:110px}' +
      '.s{flex:none;width:40px;height:40px;border:0;border-radius:50%;background:' + color + ';color:#fff;display:grid;place-items:center;cursor:pointer}.s svg{width:18px;height:18px}' +
      '.f{font-size:11px;color:#77738a;text-align:center;padding:0 10px 9px;background:#fff}.f a{color:#77738a}' +
      'button:focus-visible,textarea:focus-visible{outline:3px solid #ffbf47;outline-offset:2px}' +
      '@media(max-width:600px){.w{right:12px;bottom:84px}.b span{display:none}.b{padding:14px}}' +
      '</style>' +
      '<div class="w"><button class="b" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span></span></button>' +
      '<div class="p" role="dialog" hidden><div class="h"><div><b></b><small>AI assistant · replies instantly</small></div><button class="x" aria-label="Close">&times;</button></div>' +
      '<div class="l" aria-live="polite"></div>' +
      '<form><textarea rows="1" maxlength="800" placeholder="Type your question..." aria-label="Your message"></textarea><button class="s" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg></button></form>' +
      '<div class="f">AI answers can make mistakes. <a href="https://websites.datasparktech.com/?ref=assistant" target="_blank" rel="noopener">Powered by DataSpark</a></div></div></div>';
    var q = function (s) { return root.querySelector(s); };
    var btn = q('.b'), panel = q('.p'), log = q('.l'), form = q('form'), ta = q('textarea'), busy = false;
    q('.b span').textContent = 'Ask ' + cfg.name;
    q('.h b').textContent = cfg.name + ' · ' + cfg.business;
    panel.setAttribute('aria-label', 'Chat with ' + cfg.name);
    function linkify(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'); }
    function add(cls, text) { var m = document.createElement('div'); m.className = 'm ' + cls; if (cls === 'bot') m.innerHTML = linkify(text); else m.textContent = text; log.appendChild(m); log.scrollTop = log.scrollHeight; return m; }
    add('bot', cfg.greeting);
    function toggle(open) { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) ta.focus(); else btn.focus(); }
    btn.addEventListener('click', function () { toggle(panel.hidden); });
    q('.x').addEventListener('click', function () { toggle(false); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
    function send() {
      var text = ta.value.trim(); if (!text || busy) return;
      busy = true; add('me', text); ta.value = ''; ta.style.height = '';
      var dots = add('bot t', ''); dots.innerHTML = '<i></i><i></i><i></i>';
      post({ action: 'chat', assistant_id: ID, session: sid, message: text, page: location.pathname })
        .then(function (res) { dots.remove(); add('bot', (res.j && (res.j.reply || res.j.error)) || 'Sorry, something went wrong. Please try again.'); })
        .catch(function () { dots.remove(); add('bot', 'Sorry, I could not connect. Please try again or use the contact form.'); })
        .then(function () { busy = false; ta.focus(); });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); send(); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    ta.addEventListener('input', function () { ta.style.height = ''; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; });
  }
})();
