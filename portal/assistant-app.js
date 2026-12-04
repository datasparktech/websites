/* DataSpark AI support agent: client app (inbox with live hand-off, appointments, knowledge, settings, usage, try it) */
(function () {
  var sb = DS.sb, h = DS.h, toast = DS.toast, q = DS.q, field = DS.field, modal = DS.modal;
  var a = null, nav = null, timers = [], me = null;
  var DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
  var INBOUND = 'reply.datasparktech.com';
  var dt = function (d) { return d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''; };
  var ago = function (d) { var m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm' : m < 1440 ? Math.round(m / 60) + 'h' : Math.round(m / 1440) + 'd'; };
  async function fn(body) {
    var s = (await sb.auth.getSession()).data.session;
    var r = await fetch(DS.url + '/functions/v1/client-chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(Object.assign({ assistant_id: a && a.id }, body)) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || j.error) throw new Error(j.error || 'Request failed (' + r.status + ')');
    return j;
  }
  async function reload() { a = await q(sb.from('site_assistants').select('*').eq('id', a.id).single()); }
  function title(t, sub, right) { return h('div', { class: 'row', style: 'justify-content:space-between;margin-bottom:14px;align-items:flex-start' }, h('div', {}, h('h1', { text: t, style: 'margin:0' }), sub ? h('p', { class: 'muted', style: 'margin:4px 0 0', text: sub }) : null), right ? h('div', { class: 'row' }, right) : null); }
  function go(id) { return function (e) { e && e.preventDefault(); nav.select(id); }; }

  DS.start({ title: 'AI support', note: 'Sign in with the email on your DataSpark account to manage your AI support assistant.', requireMfa: true, ready: async function (root, session, prof) {
    me = session.user;
    var list = await q(sb.from('site_assistants').select('*, sites(name)').order('created_at'));
    if (!list.length) {
      root.replaceChildren(h('div', { class: 'login' }, h('div', { class: 'box' }, h('h1', { text: 'Your AI support assistant isn\'t set up yet' }),
        h('p', { class: 'muted', text: 'An AI assistant that answers your customers 24/7 on your website and by email, books appointments, checks orders, captures leads, and hands off to you when needed.' }),
        h('p', {}, h('a', { class: 'btn', href: 'index.html#services', text: 'Add it to my website' }), ' ', h('a', { class: 'btn ghost', href: 'index.html', text: 'Back to portal' })))));
      return;
    }
    var want = localStorage.getItem('as_id'); a = list.filter(function (x) { return x.id === want; })[0] || list[0];
    var picker = list.length > 1 ? h('select', { style: 'margin-left:14px;max-width:240px', onchange: function () { localStorage.setItem('as_id', picker.value); location.reload(); } }, list.map(function (x) { var o = h('option', { value: x.id, text: (x.sites && x.sites.name) || x.name }); if (x.id === a.id) o.selected = true; return o; })) : h('span', { style: 'margin-left:14px;font-weight:600', text: a.name });
    nav = DS.shell(root, prof, [{ group: 'Support' }, { id: 'inbox', label: 'Inbox' }, { id: 'appointments', label: 'Appointments' }, { id: 'try', label: 'Try it' },
      { group: 'Teach it' }, { id: 'knowledge', label: 'Knowledge' }, { id: 'rules', label: 'Tone & rules' },
      { group: 'Setup' }, { id: 'settings', label: 'Settings' }, { id: 'booking', label: 'Booking' }, { id: 'email', label: 'Email replies' }, { id: 'usage', label: 'Usage' }],
      function (id, view) { timers.forEach(clearInterval); timers = []; return VIEWS[id](view); }, h('span', {}, picker, h('a', { href: 'index.html', class: 'small', style: 'margin-left:14px', text: 'Back to portal' })));
    counts(); setInterval(counts, 30000);
  } });
  async function counts() {
    try {
      var n = (await sb.from('chat_sessions').select('id', { count: 'exact', head: true }).eq('assistant_id', a.id).eq('needs_attention', true)).count || 0; nav.count('inbox', n);
      var r = (await sb.from('appointments').select('id', { count: 'exact', head: true }).eq('assistant_id', a.id).eq('status', 'requested')).count || 0; nav.count('appointments', r);
    } catch (e) { }
  }

  var VIEWS = {};
  // ---------- inbox ----------
  VIEWS.inbox = async function (view) {
    var filter = 'attention', sel = null, listEl = h('div', { class: 'as-list' }), threadEl = h('div', { class: 'as-thread' }, h('div', { class: 'as-msgs' }, h('p', { class: 'muted', text: 'Pick a conversation.' })));
    var tabs = h('div', { class: 'st-filter row', style: 'margin-bottom:10px;gap:6px' });
    var F = [['attention', 'Needs you'], ['all', 'All'], ['web', 'Website chat'], ['email', 'Email'], ['leads', 'Leads']];
    function drawTabs() { tabs.replaceChildren(F.map(function (x) { return h('button', { class: 'btn sm ' + (filter === x[0] ? '' : 'ghost'), text: x[1], onclick: function () { filter = x[0]; drawTabs(); loadList(); } }); })); }
    view.replaceChildren(title('Inbox', a.enabled ? 'Every conversation your assistant has, on your website and by email. Step in any time.' : 'Your assistant is turned off. Turn it on in Settings.'), tabs, h('div', { class: 'as-inbox' }, listEl, threadEl));
    drawTabs();
    async function loadList() {
      var qq = sb.from('chat_sessions').select('*').eq('assistant_id', a.id).neq('ip_hash', 'test').order('last_at', { ascending: false, nullsFirst: false }).limit(100);
      if (filter === 'attention') qq = qq.eq('needs_attention', true); else if (filter === 'web' || filter === 'email') qq = qq.eq('channel', filter); else if (filter === 'leads') qq = qq.not('lead_id', 'is', null);
      var rows = await q(qq);
      if (filter === 'attention' && !rows.length) { listEl.replaceChildren(h('p', { class: 'muted', style: 'padding:14px', text: 'Nothing needs you right now. Your assistant is handling it.' })); return; }
      listEl.replaceChildren.apply(listEl, rows.length ? rows.map(function (s) {
        var v = s.visitor || {};
        return h('button', { class: 'as-item' + (sel && sel.id === s.id ? ' on' : ''), onclick: function () { sel = s; loadList(); openThread(s.id); } },
          h('b', {}, h('span', {}, s.needs_attention ? h('i', { class: 'as-flag' }) : null, v.name || v.email || (s.channel === 'email' ? 'Email' : 'Website visitor')), h('span', { class: 'small muted', text: ago(s.last_at || s.created_at) })),
          h('small', {}, h('span', { class: 'as-chip ' + (s.channel === 'email' ? 'email' : ''), text: s.channel === 'email' ? 'Email' : 'Chat' }), ' ', s.status !== 'bot' ? h('span', { class: 'as-chip ' + s.status, text: s.status === 'waiting' ? 'Waiting for you' : s.status === 'live' ? 'You\'re handling' : 'Closed' }) : null, ' ', s.email_subject || s.page || '', s.lead_id ? ' · lead' : ''));
      }) : [h('p', { class: 'muted', style: 'padding:14px', text: 'No conversations yet.' })]);
    }
    async function openThread(id) {
      var s = await q(sb.from('chat_sessions').select('*').eq('id', id).single());
      var msgs = await q(sb.from('chat_messages').select('*').eq('session_id', id).order('created_at').limit(300));
      var v = s.visitor || {};
      var box = h('div', { class: 'as-msgs' }, msgs.map(function (m) {
        var cls = m.role === 'user' ? 'as-user' : m.role === 'agent' ? 'as-agent' : m.role === 'note' ? 'as-note' : 'as-bot';
        return h('div', { class: 'as-m ' + cls }, m.content, m.role !== 'note' ? h('small', { text: (m.role === 'user' ? (v.name || 'Customer') : m.role === 'agent' ? (m.author || 'You') : a.name + ' (AI)') + ' · ' + dt(m.created_at) }) : null);
      }));
      var ta = h('textarea', { placeholder: s.channel === 'email' ? 'Write your email reply…' : 'Reply to the customer…', maxlength: 4000 });
      var sendBtn = h('button', { class: 'btn', text: 'Send', onclick: async function () { var t = ta.value.trim(); if (!t) return; sendBtn.disabled = true; try { var r = await fn({ action: 'agent_reply', session_id: id, text: t, author: (me.user_metadata && me.user_metadata.full_name) || '' }); ta.value = ''; toast(r.emailed ? 'Sent and emailed to the customer' : 'Sent'); openThread(id); loadList(); counts(); } catch (e) { DS.err(e); } sendBtn.disabled = false; } });
      ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) sendBtn.click(); });
      var st = function (status, label, cls) { return h('button', { class: 'btn sm ' + (cls || 'ghost'), text: label, onclick: async function () { try { await fn({ action: 'set_status', session_id: id, status: status }); openThread(id); loadList(); counts(); } catch (e) { DS.err(e); } } }); };
      threadEl.replaceChildren(
        h('div', { class: 'as-head' }, h('div', {}, h('b', { text: v.name || v.email || 'Website visitor' }), h('div', { class: 'small muted' }, [v.email ? h('a', { href: 'mailto:' + v.email, text: v.email }) : null, v.phone ? ' · ' : '', v.phone ? h('a', { href: 'tel:' + v.phone, text: v.phone }) : null, s.page && s.channel === 'web' ? ' · on ' + s.page : ''])),
          h('div', { class: 'row', style: 'gap:6px' }, h('span', { class: 'as-chip ' + s.status, text: { bot: 'AI is handling', waiting: 'Waiting for you', live: 'You\'re handling', closed: 'Closed' }[s.status] }),
            s.status === 'bot' ? st('live', 'Take over') : null, s.status !== 'bot' ? st('bot', 'Hand back to AI') : null, s.status !== 'closed' ? st('closed', 'Close') : null)),
        box, s.status === 'closed' ? h('p', { class: 'small muted', style: 'padding:10px', text: 'Closed. If the customer writes again, the AI picks it back up.' }) : h('div', { class: 'as-reply' }, ta, sendBtn));
      box.scrollTop = box.scrollHeight;
    }
    await loadList();
    timers.push(setInterval(function () { loadList().catch(function () { }); if (sel) openThread(sel.id).catch(function () { }); }, 10000));
  };

  // ---------- appointments ----------
  VIEWS.appointments = async function (view) {
    var rows = await q(sb.from('appointments').select('*').eq('assistant_id', a.id).gte('starts_at', new Date(Date.now() - 7 * 864e5).toISOString()).order('starts_at').limit(200));
    var tz = (a.booking && a.booking.timezone) || 'America/Chicago';
    var when = function (d) { return new Date(d).toLocaleString('en-US', { timeZone: tz, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };
    var upd = function (ap, status) { return async function (e) { e.target.disabled = true; try { await fn({ action: 'appointment_update', appointment_id: ap.id, status: status }); toast(status === 'confirmed' ? 'Confirmed. The customer was emailed.' : status === 'cancelled' ? 'Cancelled. The customer was emailed.' : 'Saved'); nav.select('appointments'); counts(); } catch (er) { e.target.disabled = false; DS.err(er); } }; };
    function moveIt(ap) {
      var d = h('input', { type: 'datetime-local' }), msg = h('textarea', { rows: 2, placeholder: 'Optional message to the customer' });
      var m = modal('Change time: ' + ap.name, h('div', {}, field('New date and time', d), field('Message', msg)), h('button', { class: 'btn', text: 'Save & email customer', onclick: async function () { if (!d.value) return toast('Pick a time', true); try { await fn({ action: 'appointment_update', appointment_id: ap.id, starts_at: new Date(d.value).toISOString(), status: 'confirmed', message: msg.value.trim() }); m.remove(); nav.select('appointments'); } catch (e) { DS.err(e); } } }));
    }
    var mode = (a.booking && a.booking.mode) || 'off';
    view.replaceChildren(title('Appointments', 'Booked by your assistant. Confirm, move or cancel; the customer gets an email each time.'),
      mode !== 'calendar' ? h('div', { class: 'card', style: 'border-color:#f59e0b' }, mode === 'link' ? 'Your assistant shares your booking link instead of booking here. ' : 'Booking is off. ', h('a', { href: '#booking', onclick: go('booking'), text: 'Set up booking' })) : null,
      rows.length ? h('div', { class: 'card', style: 'overflow:auto' }, h('table', {}, h('thead', {}, h('tr', {}, ['When', 'Customer', 'Service', 'Status', ''].map(function (x) { return h('th', { text: x }); }))), h('tbody', {}, rows.map(function (ap) {
        return h('tr', {}, h('td', {}, h('b', { text: when(ap.starts_at) }), h('div', { class: 'small muted', text: ap.minutes + ' min' })), h('td', {}, ap.name, h('div', { class: 'small' }, [ap.phone ? h('a', { href: 'tel:' + ap.phone, text: ap.phone }) : null, ap.phone && ap.email ? ' · ' : '', ap.email ? h('a', { href: 'mailto:' + ap.email, text: ap.email }) : null])),
          h('td', {}, ap.service || '-', ap.notes ? h('div', { class: 'small muted', text: ap.notes }) : null), h('td', {}, h('span', { class: 'badge ' + (ap.status === 'requested' ? 'warn' : ap.status === 'confirmed' ? 'ok' : ap.status === 'cancelled' ? 'bad' : ''), text: ap.status })),
          h('td', {}, h('div', { class: 'row', style: 'gap:6px' }, ap.status === 'requested' ? h('button', { class: 'btn sm ok', text: 'Confirm', onclick: upd(ap, 'confirmed') }) : null, ap.status !== 'cancelled' && ap.status !== 'done' ? h('button', { class: 'btn sm ghost', text: 'Change time', onclick: function () { moveIt(ap); } }) : null, ap.status === 'confirmed' ? h('button', { class: 'btn sm ghost', text: 'Done', onclick: upd(ap, 'done') }) : null, ap.status !== 'cancelled' && ap.status !== 'done' ? h('button', { class: 'btn sm ghost bad', text: 'Cancel', onclick: upd(ap, 'cancelled') }) : null)));
      })))) : h('p', { class: 'muted', text: 'No appointments yet.' }));
  };

  // ---------- try it ----------
  VIEWS.try = async function (view) {
    var sid = 'try-' + Date.now().toString(16) + Math.random().toString(16).slice(2, 12);
    var log = h('div', { class: 'as-msgs', style: 'height:420px' }, h('div', { class: 'as-m as-bot', text: a.greeting || ('Hi! I\'m ' + a.name + '. How can I help you today?') }));
    var inp = h('input', { placeholder: 'Ask like a customer would, e.g. "Can I book for Saturday?"', style: 'flex:1' });
    async function send() { var t = inp.value.trim(); if (!t) return; inp.value = ''; log.appendChild(h('div', { class: 'as-m as-user', text: t })); var w = h('div', { class: 'as-m as-bot', text: '…' }); log.appendChild(w); log.scrollTop = log.scrollHeight;
      try { var j = await fn({ action: 'test', session: sid, message: t }); w.textContent = j.reply || (j.status ? '(Handed to a person)' : j.error || ''); } catch (e) { w.textContent = e.message; } log.scrollTop = log.scrollHeight; }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });
    view.replaceChildren(title('Try it', 'Chat with your assistant as a customer would. Test chats don\'t count toward your usage, and leads and bookings aren\'t saved.'),
      h('div', { class: 'as-try' }, log, h('div', { class: 'as-reply' }, inp, h('button', { class: 'btn', text: 'Send', onclick: send }))));
  };

  // ---------- knowledge ----------
  VIEWS.knowledge = async function (view) {
    await reload();
    var docs = await q(sb.from('assistant_docs').select('id,name,chars,created_at').eq('assistant_id', a.id).order('created_at'));
    var faqs = (a.faqs || []).slice(), faqBox = h('div');
    function drawFaqs() {
      faqBox.replaceChildren(faqs.map(function (f, i) {
        var qq = h('input', { value: f.q, placeholder: 'Question customers ask', oninput: function () { f.q = qq.value; } }), aa = h('textarea', { rows: 2, placeholder: 'Your answer', oninput: function () { f.a = aa.value; } }); aa.value = f.a;
        return h('div', { class: 'card', style: 'padding:12px;margin-bottom:8px' }, qq, aa, h('button', { class: 'btn sm ghost', text: 'Remove', onclick: function () { faqs.splice(i, 1); drawFaqs(); } }));
      }), h('div', { class: 'row' }, h('button', { class: 'btn sm ghost', text: 'Add a question', onclick: function () { faqs.push({ q: '', a: '' }); drawFaqs(); } }), h('button', { class: 'btn sm', text: 'Save questions', onclick: async function (e) { e.target.disabled = true; try { await fn({ action: 'client_update', faqs: faqs.filter(function (f) { return f.q.trim() && f.a.trim(); }) }); toast('Saved. Your assistant uses these right away.'); } catch (er) { DS.err(er); } e.target.disabled = false; } })));
    }
    drawFaqs();
    var fileIn = h('input', { type: 'file', accept: '.pdf,.png,.jpg,.jpeg,.webp,.txt,.md,.csv', onchange: async function () {
      var f = fileIn.files[0]; if (!f) return; if (f.size > 15 * 1048576) return toast('Keep files under 15 MB', true);
      var status = h('span', { class: 'small muted', text: ' Reading ' + f.name + '…' }); fileIn.after(status);
      try { var path = a.id + '/' + crypto.randomUUID() + '-' + f.name.replace(/[^\w.\-]+/g, '_'); var up = await sb.storage.from('assistant-docs').upload(path, f, { contentType: f.type || undefined }); if (up.error) throw up.error; await fn({ action: 'doc_add', path: path, name: f.name }); toast('Added. Your assistant now knows what\'s in ' + f.name); nav.select('knowledge'); }
      catch (e) { status.remove(); DS.err(e); }
    } });
    view.replaceChildren(title('Knowledge', 'Everything your assistant knows comes from here. It only answers from these facts and never makes things up.'),
      h('div', { class: 'card' }, h('h2', { text: 'Your website' }), h('p', { text: a.site_knowledge_at ? 'Learned from your website on ' + dt(a.site_knowledge_at) + '.' : 'Not learned yet.' }), h('p', { class: 'small muted', text: 'Changed your website? Refresh so the assistant knows the latest services, prices and hours.' }),
        h('button', { class: 'btn', text: 'Refresh from my website', onclick: async function (e) { e.target.disabled = true; e.target.textContent = 'Reading your website…'; try { var r = await fn({ action: 'learn_site' }); toast('Learned ' + r.pages + ' pages'); nav.select('knowledge'); } catch (er) { e.target.disabled = false; e.target.textContent = 'Refresh from my website'; DS.err(er); } } })),
      h('div', { class: 'card' }, h('h2', { text: 'Questions & answers' }), h('p', { class: 'small muted', text: 'Your answers win over anything else. Add the questions you get most, plus prices and policies you want quoted exactly.' }), faqBox),
      h('div', { class: 'card' }, h('h2', { text: 'Documents' }), h('p', { class: 'small muted', text: 'Upload menus, price lists, policies or brochures (PDF, photo, or text file; up to 20). The assistant reads them once and uses them in answers.' }),
        docs.length ? h('table', {}, h('tbody', {}, docs.map(function (d) { return h('tr', {}, h('td', {}, h('b', { text: d.name })), h('td', { class: 'small muted', text: Math.round(d.chars / 100) / 10 + 'k characters · ' + DS.date(d.created_at) }), h('td', {}, h('button', { class: 'btn sm ghost bad', text: 'Remove', onclick: async function () { if (!confirm('Remove ' + d.name + '? The assistant will stop using it.')) return; try { await fn({ action: 'doc_delete', doc_id: d.id }); nav.select('knowledge'); } catch (e) { DS.err(e); } } }))); }))) : null,
        h('div', { style: 'margin-top:10px' }, fileIn)));
  };

  // ---------- tone & rules ----------
  VIEWS.rules = async function (view) {
    await reload();
    var tone = h('input', { value: a.tone || '', maxlength: 300, placeholder: 'e.g. Warm and upbeat, uses simple words, a little Texan charm' });
    var ins = h('textarea', { rows: 8, maxlength: 4000, placeholder: 'One rule per line, e.g.\nNever quote prices for roof replacements; offer a free inspection instead.\nWe do not work Sundays.\nAlways mention our 10% military discount when someone asks about price.' }); ins.value = a.instructions || '';
    view.replaceChildren(title('Tone & rules', 'How your assistant talks, and the rules it always follows.'),
      h('div', { class: 'card' }, field('Tone of voice', tone), field('Rules', ins, '(the assistant always follows these)'),
        h('button', { class: 'btn', text: 'Save', onclick: async function (e) { e.target.disabled = true; try { await fn({ action: 'client_update', tone: tone.value.trim(), instructions: ins.value.trim() }); toast('Saved. Changes are live right away.'); } catch (er) { DS.err(er); } e.target.disabled = false; } })));
  };

  // ---------- settings ----------
  VIEWS.settings = async function (view) {
    await reload();
    var en = h('input', { type: 'checkbox', checked: a.enabled }), nm = h('input', { value: a.name, maxlength: 40 }), gr = h('textarea', { rows: 2, maxlength: 300 }); gr.value = a.greeting || '';
    var col = h('input', { type: 'color', value: a.color || '#5b2bd6' }), le = h('input', { type: 'email', value: a.lead_email || '', placeholder: 'where leads and alerts go' });
    var ho = h('input', { type: 'checkbox', checked: !a.handoff || a.handoff.enabled !== false }), hem = h('input', { value: ((a.handoff && a.handoff.emails) || []).join(', '), placeholder: 'extra people to alert (optional)' });
    var ol = h('input', { type: 'checkbox', checked: a.order_lookup !== false });
    view.replaceChildren(title('Settings'),
      h('div', { class: 'card' }, h('label', { class: 'row small' }, en, ' Show the assistant on my website'), h('div', { class: 'grid g2', style: 'margin-top:10px' }, field('Assistant name', nm), field('Button color', col)), field('Greeting', gr, '(first message visitors see)')),
      h('div', { class: 'card' }, h('h2', { text: 'Leads & hand-off' }), field('Email leads and alerts to', le), h('label', { class: 'row small' }, ho, ' Let customers reach a person (you get an alert and can reply from the Inbox)'), field('Also alert', hem, '(separate with commas)')),
      h('div', { class: 'card' }, h('h2', { text: 'Orders' }), h('label', { class: 'row small' }, ol, ' Let customers check their online order status (needs the online ordering or online store add-on)')),
      h('button', { class: 'btn', text: 'Save settings', onclick: async function (e) { e.target.disabled = true; try { await fn({ action: 'client_update', enabled: en.checked, name: nm.value.trim() || a.name, greeting: gr.value.trim(), color: col.value, lead_email: le.value.trim(), order_lookup: ol.checked, handoff: { enabled: ho.checked, emails: hem.value.split(/[,\s]+/).filter(function (x) { return /@/.test(x); }) } }); toast('Saved'); } catch (er) { DS.err(er); } e.target.disabled = false; } }));
  };

  // ---------- booking ----------
  VIEWS.booking = async function (view) {
    await reload(); var b = Object.assign({ mode: 'off', url: '', minutes: 60, days: {}, lead_hours: 12, max_days: 21, timezone: 'America/Chicago', services: [], auto_confirm: false, per_slot: 1 }, a.booking || {});
    var mode = h('select', {}, h('option', { value: 'off', text: 'Off' }), h('option', { value: 'calendar', text: 'Book here (built-in schedule)' }), h('option', { value: 'link', text: 'Share my booking link' })); mode.value = b.mode;
    var url = h('input', { value: b.url, placeholder: 'https://calendly.com/…' }), mins = h('input', { type: 'number', min: '10', step: '5', value: b.minutes }), lead = h('input', { type: 'number', min: '0', value: b.lead_hours }), maxd = h('input', { type: 'number', min: '1', value: b.max_days }), per = h('input', { type: 'number', min: '1', value: b.per_slot });
    var svc = h('input', { value: b.services.join(', '), placeholder: 'e.g. Consultation, Haircut, Estimate' }), auto = h('input', { type: 'checkbox', checked: b.auto_confirm });
    var tz = h('select', {}, ['America/Chicago', 'America/New_York', 'America/Denver', 'America/Phoenix', 'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu'].map(function (z) { var o = h('option', { value: z, text: z.replace('America/', '').replace('_', ' ') }); if (z === b.timezone) o.selected = true; return o; }));
    var rows = DAYS.map(function (d) { var r = (b.days[d[0]] || [])[0], off = h('input', { type: 'checkbox', checked: !r }), s = h('input', { type: 'time', value: r ? r[0] : '09:00' }), e = h('input', { type: 'time', value: r ? r[1] : '17:00' }); return { d: d[0], el: h('tr', {}, h('td', { text: d[1] }), h('td', {}, h('label', { class: 'row small' }, off, ' Closed')), h('td', {}, s, ' – ', e)), get: function () { return off.checked ? [] : [[s.value, e.value]]; } }; });
    var cal = h('div', {}, h('div', { class: 'grid g3' }, field('Appointment length (minutes)', mins), field('Earliest booking (hours from now)', lead), field('Book up to (days ahead)', maxd)), h('div', { class: 'grid g3' }, field('Time zone', tz), field('Appointments at the same time', per), field('Services', svc, '(optional)')),
      h('h3', { text: 'Bookable hours', style: 'margin:12px 0 4px' }), h('table', { class: 'as-hours' }, h('tbody', {}, rows.map(function (r) { return r.el; }))), h('label', { class: 'row small' }, auto, ' Confirm bookings automatically (otherwise you confirm each one)'));
    var linkBox = h('div', {}, field('Booking link', url));
    function show() { cal.hidden = mode.value !== 'calendar'; linkBox.hidden = mode.value !== 'link'; }
    mode.addEventListener('change', show); show();
    view.replaceChildren(title('Booking', 'Let your assistant book appointments for you.'), h('div', { class: 'card' }, field('How should it book?', mode), linkBox, cal),
      h('button', { class: 'btn', text: 'Save booking settings', onclick: async function (e) { var days = {}; rows.forEach(function (r) { days[r.d] = r.get(); }); e.target.disabled = true;
        try { await fn({ action: 'client_update', booking: { mode: mode.value, url: url.value.trim(), minutes: mins.value, lead_hours: lead.value, max_days: maxd.value, timezone: tz.value, per_slot: per.value, services: svc.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean), auto_confirm: auto.checked, days: days } }); toast('Saved'); } catch (er) { DS.err(er); } e.target.disabled = false; } }));
  };

  // ---------- email replies ----------
  VIEWS.email = async function (view) {
    await reload();
    var addr = 'assist+' + a.email_token + '@' + INBOUND;
    var en = h('input', { type: 'checkbox', checked: a.email_enabled }), sig = h('textarea', { rows: 3, maxlength: 500, placeholder: 'e.g. The Flying Cookie Team\n(214) 555-0100' }); sig.value = a.email_signature || '';
    view.replaceChildren(title('Email replies', 'Your assistant can answer customer emails too, and hands anything tricky to you.'),
      h('div', { class: 'card' }, h('h2', { text: '1. Forward your support email' }), h('p', { text: 'In your email account (Gmail, Outlook, Zoho…), set up automatic forwarding from the address customers write to (like info@yourbusiness.com) to:' }),
        h('div', { class: 'row' }, h('div', { class: 'as-code', text: addr }), h('button', { class: 'btn sm ghost', text: 'Copy', onclick: function () { navigator.clipboard.writeText(addr).then(function () { toast('Copied'); }); } })),
        h('p', { class: 'small muted', text: 'Tip: forward only the address customers use for questions, not your personal inbox. Some email providers send a confirmation code first; if so, ask DataSpark and we\'ll pass it to you.' })),
      h('div', { class: 'card' }, h('h2', { text: '2. Turn it on' }), h('label', { class: 'row small' }, en, ' Let the assistant reply to forwarded emails'), field('Email signature', sig),
        h('p', { class: 'small muted', text: 'Replies come from your business name. When a customer replies, the conversation continues. If they need a person, you get an alert and can answer from the Inbox. It never replies to automatic emails or newsletters.' }),
        h('button', { class: 'btn', text: 'Save', onclick: async function (e) { e.target.disabled = true; try { await fn({ action: 'client_update', email_enabled: en.checked, email_signature: sig.value.trim() }); toast('Saved'); } catch (er) { DS.err(er); } e.target.disabled = false; } })));
  };

  // ---------- usage ----------
  VIEWS.usage = async function (view) {
    await reload();
    var hist = await q(sb.from('assistant_usage').select('*').eq('assistant_id', a.id).order('month', { ascending: false }).limit(12));
    var cur = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' }).slice(0, 7), n = a.month === cur ? a.conversations_this_month : 0, free = a.free_conversations, over = Math.max(0, n - free);
    var label = function (m) { return new Date(m + '-15').toLocaleDateString('en-US', { month: 'long', year: 'numeric' }); };
    view.replaceChildren(title('Usage', 'A conversation is one customer chat or email thread, however many messages it has.'),
      h('div', { class: 'card' }, h('h2', { text: label(cur) }), h('p', {}, h('b', { text: n + ' conversations' }), ' of ' + free + ' included'), h('div', { class: 'as-bar' }, h('i', { style: 'width:' + Math.min(100, Math.round(n / Math.max(1, free) * 100)) + '%' })),
        over ? h('p', { text: over + ' extra conversations so far' + (a.overage_cents ? ' at $' + (a.overage_cents / 100).toFixed(2) + ' each, added to your next monthly invoice.' : '.') }) : h('p', { class: 'small muted', text: 'Extra conversations past ' + free + (a.overage_cents ? ' are $' + (a.overage_cents / 100).toFixed(2) + ' each, billed monthly.' : ' are billed monthly.') })),
      hist.length ? h('div', { class: 'card' }, h('h2', { text: 'History' }), h('table', {}, h('thead', {}, h('tr', {}, ['Month', 'Conversations', 'Included', 'Extra', 'Billed'].map(function (x) { return h('th', { text: x }); }))), h('tbody', {}, hist.map(function (u) { return h('tr', {}, h('td', { text: label(u.month) }), h('td', { text: String(u.conversations) }), h('td', { text: String(u.free) }), h('td', { text: String(u.overage) }), h('td', { text: u.invoice_id ? 'On invoice' : u.overage && u.month !== cur ? '-' : '' })); })))) : null);
  };
})();
