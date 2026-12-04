/* AI support assistant widget for client websites (by DataSpark Tech).
   Embed: <script src="https://websites.datasparktech.com/assets/js/assistant.js" data-assistant="ASSISTANT_ID" defer></script>
   Self-contained (Shadow DOM), so it never clashes with the site's own styles. Keeps the conversation across pages,
   and when a team member takes over, their replies appear live. */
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
  var store = (function () { try { localStorage.setItem('__t', '1'); localStorage.removeItem('__t'); return localStorage; } catch (e) { return null; } })();
  var sid = (function () {
    var k = 'ds_as_' + ID;
    try {
      var raw = store && store.getItem(k), v = null;
      if (raw) { var o = JSON.parse(raw); if (o && o.id && Date.now() - o.t < 24 * 3600 * 1000) v = o.id; }
      if (!v) v = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(16) + Math.random().toString(16).slice(2)).replace(/[^a-z0-9-]/gi, '');
      if (store) store.setItem(k, JSON.stringify({ id: v, t: Date.now() }));
      return v;
    } catch (e) { return 'tmp-' + Date.now().toString(16) + Math.random().toString(16).slice(2); }
  })();
  function touch() { try { store && store.setItem('ds_as_' + ID, JSON.stringify({ id: sid, t: Date.now() })); } catch (e) { } }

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
      '.b{position:relative;display:flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:12px 18px;background:' + color + ';color:#fff;font-weight:600;font-size:15px;cursor:pointer;box-shadow:0 12px 30px rgba(0,0,0,.25)}' +
      '.b svg{width:20px;height:20px}.dot{position:absolute;top:-3px;right:-3px;width:14px;height:14px;border-radius:50%;background:#ef4444;border:2px solid #fff}.dot[hidden]{display:none}' +
      '.p{position:absolute;right:0;bottom:62px;width:min(370px,calc(100vw - 28px));height:min(580px,calc(100vh - 110px));display:flex;flex-direction:column;background:#fff;border-radius:18px;box-shadow:0 26px 60px rgba(0,0,0,.3);overflow:hidden;border:1px solid #e7e4ef}' +
      '.p[hidden]{display:none}' +
      '.h{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 14px;background:' + color + ';color:#fff}' +
      '.h b{display:block;font-size:15px}.h small{display:block;font-size:12px;opacity:.85}' +
      '.x{background:none;border:0;color:#fff;font-size:24px;line-height:1;cursor:pointer}' +
      '.bar{font-size:12.5px;padding:8px 12px;background:#fff7e6;color:#7a4b00;border-bottom:1px solid #f3e2bf}.bar[hidden]{display:none}.bar.live{background:#e9fbef;color:#14532d;border-color:#c6f0d3}' +
      '.l{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;background:#fff}' +
      '.m{max-width:86%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.45;word-wrap:break-word;white-space:pre-wrap}' +
      '.bot{align-self:flex-start;background:#f2f0f7;color:#16131f;border-radius:14px 14px 14px 4px}' +
      '.agent{align-self:flex-start;background:#e9fbef;color:#14301f;border:1px solid #c6f0d3;border-radius:14px 14px 14px 4px}.agent i{display:block;font-style:normal;font-size:11px;font-weight:700;color:#15803d;margin-bottom:2px}' +
      '.note{align-self:center;font-size:12px;color:#77738a;background:none;padding:2px 8px}' +
      '.bot a,.agent a{color:' + color + ';font-weight:600;word-break:break-all}' +
      '.me{align-self:flex-end;background:' + color + ';color:#fff;border-radius:14px 14px 4px 14px}' +
      '.t{display:flex;gap:4px;padding:12px 14px}.t i{width:7px;height:7px;border-radius:50%;background:#a49cc4;animation:d 1s infinite}.t i:nth-child(2){animation-delay:.15s}.t i:nth-child(3){animation-delay:.3s}' +
      '@keyframes d{0%,80%,100%{opacity:.3}40%{opacity:1}}@media (prefers-reduced-motion:reduce){.t i{animation:none}}' +
      '.chips{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 8px}.chips button{border:1px solid ' + color + ';color:' + color + ';background:#fff;border-radius:999px;padding:6px 11px;font-size:13px;font-weight:600;cursor:pointer}' +
      'form{display:flex;gap:8px;align-items:flex-end;padding:10px;border-top:1px solid #eee;background:#fff}' +
      'textarea{flex:1;resize:none;border:1px solid #dcd8e6;border-radius:12px;padding:9px 11px;font-size:15px;color:#16131f;background:#fff;max-height:110px}' +
      '.s{flex:none;width:40px;height:40px;border:0;border-radius:50%;background:' + color + ';color:#fff;display:grid;place-items:center;cursor:pointer}.s svg{width:18px;height:18px}' +
      '.f{font-size:11px;color:#77738a;text-align:center;padding:0 10px 9px;background:#fff}.f a{color:#77738a}' +
      'button:focus-visible,textarea:focus-visible{outline:3px solid #ffbf47;outline-offset:2px}' +
      '@media(max-width:600px){.w{right:12px;bottom:84px}.b span{display:none}.b{padding:14px}.p{position:fixed;inset:auto 8px 8px 8px;width:auto;height:min(620px,calc(100vh - 16px));bottom:8px}}' +
      '</style>' +
      '<div class="w"><button class="b" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg><span></span><i class="dot" hidden></i></button>' +
      '<div class="p" role="dialog" hidden><div class="h"><div><b></b><small>AI assistant · replies instantly</small></div><button class="x" aria-label="Close">&times;</button></div>' +
      '<div class="bar" hidden></div><div class="l" aria-live="polite"></div><div class="chips"></div>' +
      '<form><textarea rows="1" maxlength="1500" placeholder="Type your message..." aria-label="Your message"></textarea><button class="s" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg></button></form>' +
      '<div class="f">AI answers can make mistakes. <a href="https://websites.datasparktech.com/?ref=assistant" target="_blank" rel="noopener">Powered by DataSpark</a></div></div></div>';
    var q = function (s) { return root.querySelector(s); };
    var btn = q('.b'), panel = q('.p'), log = q('.l'), form = q('form'), ta = q('textarea'), bar = q('.bar'), chips = q('.chips'), dot = q('.dot'), busy = false;
    var status = 'bot', shown = 0, pollT = null, handoffAt = null, started = false;
    q('.b span').textContent = 'Ask ' + cfg.name;
    q('.h b').textContent = cfg.name + ' · ' + cfg.business;
    panel.setAttribute('aria-label', 'Chat with ' + cfg.name);
    function linkify(t) { var d = document.createElement('div'); d.textContent = t; return d.innerHTML.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>'); }
    function add(cls, text, author) {
      var m = document.createElement('div'); m.className = 'm ' + cls;
      if (cls === 'bot' || cls === 'agent') m.innerHTML = (author ? '<i></i>' : '') + linkify(text); else m.textContent = text;
      if (author) m.querySelector('i').textContent = author + ' (team)';
      log.appendChild(m); log.scrollTop = log.scrollHeight; return m;
    }
    function render(msg) { if (msg.role === 'user') add('me', msg.content); else if (msg.role === 'agent') add('agent', msg.content, msg.author || 'Team'); else if (msg.role === 'note') add('note', msg.content); else add('bot', msg.content); }
    function setStatus(s, hAt) {
      status = s || 'bot'; if (hAt) handoffAt = hAt;
      if (status === 'waiting') { bar.hidden = false; bar.className = 'bar'; bar.textContent = 'A team member has been notified and will join shortly. You can keep typing.'; }
      else if (status === 'live') { bar.hidden = false; bar.className = 'bar live'; bar.textContent = 'You\'re chatting with the team.'; }
      else bar.hidden = true;
      clearTimeout(pollT); if (status === 'waiting' || status === 'live') pollT = setTimeout(poll, panel.hidden ? 15000 : 4000);
    }
    function poll() {
      post({ action: 'poll', assistant_id: ID, session: sid }).then(function (res) {
        var j = res.j || {}, all = j.messages || [];
        all.slice(shown).forEach(function (m) { if (m.role !== 'user') { render(m); if (panel.hidden) dot.hidden = false; } });
        shown = Math.max(shown, all.length);
        setStatus(j.status, j.handoff_at);
      }).catch(function () { setStatus(status); });
    }
    // restore the conversation when the visitor moves to another page
    post({ action: 'history', assistant_id: ID, session: sid }).then(function (res) {
      var j = res.j || {}, msgs = j.messages || [];
      add('bot', cfg.greeting);
      if (msgs.length) { started = true; msgs.forEach(render); shown = msgs.length; chips.innerHTML = ''; }
      else showChips();
      setStatus(j.status, j.handoff_at);
    }).catch(function () { add('bot', cfg.greeting); showChips(); });
    function showChips() {
      var list = ['What services do you offer?', 'What are your hours?'].concat(cfg.booking ? ['Book an appointment'] : []).concat(['Talk to a person']);
      chips.innerHTML = '';
      list.forEach(function (t) { var b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', function () { ta.value = t; send(); }); chips.appendChild(b); });
    }
    function toggle(open) { panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) { dot.hidden = true; ta.focus(); log.scrollTop = log.scrollHeight; if (status !== 'bot') { clearTimeout(pollT); poll(); } } else btn.focus(); }
    btn.addEventListener('click', function () { toggle(panel.hidden); });
    q('.x').addEventListener('click', function () { toggle(false); });
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') toggle(false); });
    function send() {
      var text = ta.value.trim(); if (!text || busy) return;
      busy = true; chips.innerHTML = ''; started = true; add('me', text); ta.value = ''; ta.style.height = ''; touch();
      var dots = status === 'bot' ? add('bot t', '') : null; if (dots) dots.innerHTML = '<i></i><i></i><i></i>';
      post({ action: 'chat', assistant_id: ID, session: sid, message: text, page: location.pathname })
        .then(function (res) {
          if (dots) dots.remove();
          var j = res.j || {};
          if (j.reply) add('bot', j.reply); else if (!j.status && j.error) add('bot', 'Sorry, something went wrong. Please try again.');
          shown += j.reply ? 2 : 1;
          setStatus(j.status || status);
        })
        .catch(function () { if (dots) dots.remove(); add('bot', 'Sorry, I could not connect. Please try again or use the contact form.'); })
        .then(function () { busy = false; ta.focus(); });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); send(); });
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
    ta.addEventListener('input', function () { ta.style.height = ''; ta.style.height = Math.min(ta.scrollHeight, 110) + 'px'; });
  }
})();
