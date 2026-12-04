// AI sales assistant. Claude researches prospects and writes a 3-email sequence; the admin approves each
// prospect's sequence in the admin portal; approved emails go out through Resend on weekdays in business hours.
//
// Admin actions (signed-in admin with two-step verification): import, research, draft, save, approve, cancel,
// replied, settings.  Timer-only: tick (x-cron-secret; sends only already-approved emails). Public: unsub (opt-out link).
// Secrets: ANTHROPIC_API_KEY, RESEND_API_KEY (already set for client emails).
import { admin, cors, json, isCron, denied } from "./mini.ts";

const MODEL = "claude-sonnet-5-5";
const FROM_ADDR = "connect@datasparktech.com";
const SITE = "websites.datasparktech.com";
const UNSUB_PAGE = `https://${SITE}/unsubscribe.html`;
const FN_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/sales-agent`;
const OPEN_STAGES = ["new", "contacted"];

const db = admin();

// ---------- helpers ----------
async function token(email: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("unsub:" + email.toLowerCase()));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const b64u = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s: string) => atob(s.replace(/-/g, "+").replace(/_/g, "/"));
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const log = (lead_id: string | null, action: string, detail?: unknown) => db.from("agent_log").insert({ lead_id, action, detail: detail ?? null });

function chicagoNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short", hour: "numeric", hour12: false, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { weekday: p.weekday, hour: Number(p.hour) % 24, date: `${p.year}-${p.month}-${p.day}` };
}

async function claude(system: string, user: string, opts: { search?: boolean; max?: number; uses?: number } = {}) {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) throw new Error("ANTHROPIC_API_KEY secret is not set in Supabase yet");
  const body: Record<string, unknown> = { model: MODEL, max_tokens: opts.max ?? 1500, system, messages: [{ role: "user", content: user }] };
  if (opts.search) body.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: opts.uses ?? 5 }];
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`Claude: ${j?.error?.message || r.status}`);
  const text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
  const m = text.match(/<json>([\s\S]*?)<\/json>/) || text.match(/(\{[\s\S]*\})/);
  if (!m) throw new Error("Claude did not return JSON");
  return JSON.parse(m[1]);
}

const leadFacts = (l: any) => {
  const d = l.details || {};
  return [
    `Business: ${l.business || l.name}`, `Trade: ${l.industry || "local service"}`, `City: ${l.city || "Dallas area"}`,
    l.website ? `Current website: ${l.website}` : "Current website: none found on their Google listing",
    d.rating ? `Google rating: ${d.rating} from ${d.reviews || "?"} reviews` : "", d.facebook ? `Facebook: ${d.facebook}` : "",
    d.research ? `Research notes: ${d.research}` : "", l.notes ? `Notes: ${l.notes}` : "",
  ].filter(Boolean).join("\n");
};

// "DataSpark" or "The DataSpark team" = write as the team ("we"), not as a named person.
const TEAM = (n: unknown) => /^(the\s+)?datasparks?(\s+tech)?(\s+team)?$/i.test(String(n || "").trim());

// ---------- email rendering ----------
async function render(o: any, s: any) {
  const link = `${UNSUB_PAGE}?e=${b64u(o.to_email)}&t=${await token(o.to_email)}`;
  const body = o.body.trim();
  const brandOnly = /^datasparks?$/i.test(String(s.sender_name || "").trim());
  const sig = [brandOnly ? null : s.sender_name, `DataSpark Tech LLC · ${SITE}`, s.postal_address].filter(Boolean);
  const text = `${body}\n\n--\n${sig.join("\n")}\n\nNot interested? Unsubscribe here and we won't email again: ${link}`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1d1a2b;max-width:560px">
${body.split(/\n{2,}/).map((p: string) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}
<p style="margin:22px 0 0;color:#444">--<br>${brandOnly ? "" : `<b>${esc(s.sender_name)}</b><br>`}DataSpark Tech LLC · <a href="https://${SITE}" style="color:#5b2bd6">${SITE}</a>${s.postal_address ? "<br>" + esc(s.postal_address) : ""}</p>
<p style="margin:18px 0 0;font-size:12px;color:#888">Not interested? <a href="${link}" style="color:#888">Unsubscribe</a> and we won't email again.</p></div>`;
  return { text, html, link };
}

// ---------- actions ----------
async function importProspects(list: any[]) {
  let added = 0, skipped = 0;
  for (const p of list || []) {
    // rule: a lead needs a published email (phone is optional); without one it isn't added
    if (!p.business || !p.email || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(String(p.email))) { skipped++; continue; }
    const { data: dup } = await db.from("leads").select("id").ilike("business", p.business).limit(1);
    if (dup?.length) { skipped++; continue; }
    const { error } = await db.from("leads").insert({
      source: "prospecting", stage: "new", business: p.business, industry: p.industry || null, city: p.city || null,
      phone: p.phone || null, email: p.email ? String(p.email).toLowerCase() : null, website: p.website || null, notes: p.notes || null,
      details: { rating: p.rating ?? null, reviews: p.reviews ?? null, prospect: true },
    });
    error ? skipped++ : added++;
  }
  return { added, skipped };
}

// Finds real local businesses with no website (or only a Facebook/directory page) and adds them as prospects.
async function findProspects(trade: string, city: string, n: number) {
  trade = String(trade || "").trim().slice(0, 60); city = String(city || "").trim().slice(0, 60);
  if (!trade || !city) throw new Error("Enter a type of business and a city");
  n = Math.min(Math.max(Number(n) || 10, 3), 15);
  const r = await claude(
    "You find real small local businesses for a web designer's outreach. Use web search (Google Maps listings, Yelp, Facebook pages, BBB, Nextdoor, local directories). " +
    "Only include businesses you actually found in a source, with details copied from that source. Never invent a business, phone number, email or rating. " +
    "Prefer independent owner-run businesses with no website of their own (only a Facebook page or directory listing) or a clearly broken/outdated site. " +
    "Skip franchises and chains. ONLY include a business if you found an email address it publishes (on its Google listing, Facebook page, Yelp, a directory or its own site); skip any business without one. Reply with only <json>{...}</json>.",
    `Find up to ${n} ${trade} businesses in or near ${city}, Texas (Dallas-Fort Worth area) that have no real website.\n` +
    `Return <json>{"prospects":[{"business": string, "industry": string, "city": string, "phone": string|null, "email": string|null, "rating": number|null, "reviews": number|null, "website": string|null, "source": string, "notes": string}]}</json>\n` +
    `"website" is null unless they have their own site (a Facebook or Yelp page is not a website; put it in notes). "email" is required: only list businesses that publish one, copied exactly from the source.`,
    { search: true, max: 4000, uses: 8 },
  );
  const list = (Array.isArray(r.prospects) ? r.prospects : []).filter((p: any) => p && p.business && p.source).map((p: any) => ({
    ...p, email: p.email && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(p.email) ? p.email : null,
    notes: [p.notes, p.source ? `Found via: ${p.source}` : ""].filter(Boolean).join(" | ").slice(0, 600),
  }));
  const res = await importProspects(list);
  await log(null, "find", { trade, city, found: list.length, ...res });
  return { found: list.length, ...res };
}

async function research(lead_id: string) {
  const { data: l } = await db.from("leads").select("*").eq("id", lead_id).single();
  if (!l) throw new Error("Prospect not found");
  const r = await claude(
    "You research small local businesses for a web designer's sales outreach. Use web search. Only report contact details the business itself publishes " +
    "(Google listing, Facebook page, Yelp, BBB, their own site). Never guess or construct an email address. Reply with only <json>{...}</json>.",
    `${leadFacts(l)}\nPhone: ${l.phone || "unknown"}\n\nFind: (1) a public business email, (2) their public phone number, (3) their Facebook page URL, (4) whether they have a real website ` +
    `(not just a directory listing), (5) one or two specific, friendly details useful for a personal email (years in business, services, recent reviews).\n` +
    `Return <json>{"email": string|null, "email_source": string|null, "phone": string|null, "facebook": string|null, "website": string|null, "notes": string}</json>`,
    { search: true, max: 2500 },
  );
  const details = { ...(l.details || {}), facebook: r.facebook || l.details?.facebook || null, research: r.notes || null, email_source: r.email_source || null, researched_at: new Date().toISOString() };
  const patch: Record<string, unknown> = { details };
  if (r.email && !l.email && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(r.email)) patch.email = String(r.email).toLowerCase();
  if (r.website && !l.website) patch.website = r.website;
  if (r.phone && !l.phone) patch.phone = String(r.phone).slice(0, 40);
  await db.from("leads").update(patch).eq("id", lead_id);
  await log(lead_id, "research", r);
  return { ...r, saved_email: patch.email || null, saved_phone: patch.phone || null };
}

async function draft(lead_id: string) {
  const [{ data: l }, { data: s }] = await Promise.all([db.from("leads").select("*").eq("id", lead_id).single(), db.from("agent_settings").select("*").eq("id", 1).single()]);
  if (!l) throw new Error("Prospect not found");
  const { data: existing } = await db.from("outreach").select("id,status").eq("lead_id", lead_id);
  if (existing?.some((x: any) => !["draft", "cancelled", "skipped"].includes(x.status))) throw new Error("This prospect already has an approved or sent sequence");
  const r = await claude(
    (TEAM(s.sender_name)
      ? `You write cold outreach emails for DataSpark (DataSpark Tech), a small Dallas-area web design studio (${SITE}). Write as the DataSpark team ("we"). `
      : `You write cold outreach emails for ${s.sender_name}, who runs DataSpark Tech, a small Dallas-area web design studio (${SITE}). `) +
    "Write like a real local person, not a marketer: plain text, short sentences, warm and direct. Rules: each email under 110 words; " +
    "no hype words (revolutionize, skyrocket, game-changer), no fake urgency, no claims you can't back up, no exclamation-point spam; " +
    "mention one specific, true detail about their business from the facts given; never invent facts; don't include a signature, address, phone or unsubscribe line " +
    "(those are added automatically); end each email with the sender's first name on its own line (or \"The DataSpark team\" when writing as the team). Subject lines: short, lowercase-friendly, not clickbait. " +
    "Reply with only <json>{...}</json>.",
    `${leadFacts(l)}\n\nCurrent offer: ${s.offer}\n\nWrite a 3-email sequence:\n` +
    `1) First touch: noticed they don't have a website of their own (or only a weak one), explain the offer in one or two lines, include the offer link once as a plain URL, and ask if they'd like one of the free spots.\n` +
    `2) Follow-up ~${s.followup_days[0]} days later: short and friendly, add one useful point (e.g. people search on their phone before calling), same offer.\n` +
    `3) Last note ~${s.followup_days[1]} days in: polite close-the-loop, easy to reply "not now".\n` +
    `Return <json>{"emails":[{"subject":"...","body":"..."},{"subject":"...","body":"..."},{"subject":"...","body":"..."}]}</json>`,
  );
  if (!Array.isArray(r.emails) || r.emails.length !== 3) throw new Error("Claude returned an unexpected sequence");
  await db.from("outreach").delete().eq("lead_id", lead_id).in("status", ["draft", "cancelled", "skipped"]);
  const rows = r.emails.map((e: any, i: number) => ({ lead_id, step: i + 1, subject: String(e.subject).slice(0, 150), body: String(e.body), to_email: l.email, status: "draft" }));
  const { data, error } = await db.from("outreach").insert(rows).select();
  if (error) throw new Error(error.message);
  await log(lead_id, "draft", { steps: 3 });
  return { drafts: data };
}

async function approve(lead_id: string) {
  const { data: l } = await db.from("leads").select("*").eq("id", lead_id).single();
  if (!l) throw new Error("Prospect not found");
  if (!l.email) throw new Error("Add an email address for this prospect first (or run Research)");
  const { data: opt } = await db.from("email_optouts").select("email").eq("email", l.email.toLowerCase()).maybeSingle();
  if (opt) throw new Error("This address unsubscribed. It can't be emailed again.");
  const { data: rows } = await db.from("outreach").select("*").eq("lead_id", lead_id).eq("status", "draft").order("step");
  if (!rows?.length) throw new Error("No drafts to approve. Write the emails first.");
  for (const o of rows) {
    await db.from("outreach").update({ status: "approved", to_email: l.email.toLowerCase(), scheduled_for: o.step === 1 ? new Date().toISOString() : null, updated_at: new Date().toISOString() }).eq("id", o.id);
  }
  await log(lead_id, "approve", { steps: rows.length });
  return { approved: rows.length };
}

async function stopSequence(lead_id: string, why: string) {
  await db.from("outreach").update({ status: "cancelled", last_error: why, updated_at: new Date().toISOString() }).eq("lead_id", lead_id).in("status", ["draft", "approved"]);
}

async function tick() {
  const { data: s } = await db.from("agent_settings").select("*").eq("id", 1).single();
  if (s.paused) return { ok: true, sent: 0, note: "paused" };
  if (!s.postal_address) return { ok: true, sent: 0, note: "locked: postal address not set" };
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "RESEND_API_KEY not set" };
  const now = chicagoNow();
  if (["Sat", "Sun"].includes(now.weekday) || now.hour < 9 || now.hour >= 16) return { ok: true, sent: 0, note: "outside business hours" };
  const since = new Date(Date.now() - 20 * 3600 * 1000).toISOString();
  const { count } = await db.from("outreach").select("id", { count: "exact", head: true }).eq("status", "sent").gte("sent_at", since);
  const room = Math.max(0, s.daily_limit - (count || 0));
  if (!room) return { ok: true, sent: 0, note: "daily limit reached" };

  const { data: rows, error } = await db.rpc("claim_outreach", { p_n: Math.min(room, 10) });
  if (error) return { ok: false, error: error.message };
  let sent = 0;
  for (const o of rows || []) {
    const { data: l } = await db.from("leads").select("id,stage,details,email").eq("id", o.lead_id).single();
    const { data: opt } = await db.from("email_optouts").select("email").eq("email", o.to_email).maybeSingle();
    if (!l || opt || !OPEN_STAGES.includes(l.stage) || l.details?.replied) {
      await db.from("outreach").update({ status: "cancelled", last_error: opt ? "unsubscribed" : "prospect moved on or replied" }).eq("id", o.id);
      await stopSequence(o.lead_id, "sequence stopped");
      continue;
    }
    const m = await render(o, s);
    let prevId: string | null = null;
    if (o.step > 1) { const { data: p } = await db.from("outreach").select("provider_id,subject").eq("lead_id", o.lead_id).eq("step", 1).single(); prevId = p?.provider_id || null; }
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `outreach-${o.id}` },
      body: JSON.stringify({
        from: TEAM(s.sender_name) ? `${/team/i.test(String(s.sender_name)) ? "The DataSpark Team" : "DataSpark"} <${FROM_ADDR}>` : `${s.sender_name} at DataSpark Tech <${FROM_ADDR}>`, to: [o.to_email], reply_to: FROM_ADDR, subject: o.subject, text: m.text, html: m.html,
        headers: { "List-Unsubscribe": `<${FN_URL}?unsub=${b64u(o.to_email)}&t=${await token(o.to_email)}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
        tags: [{ name: "kind", value: "outreach" }, { name: "step", value: String(o.step) }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      await db.from("outreach").update({ status: r.status === 429 || r.status >= 500 ? "approved" : "failed", last_error: `${r.status} ${j.message || ""}`.slice(0, 300) }).eq("id", o.id);
      continue;
    }
    sent++;
    const sentAt = new Date();
    await db.from("outreach").update({ status: "sent", sent_at: sentAt.toISOString(), provider_id: j.id || null, last_error: null }).eq("id", o.id);
    const gap = o.step === 1 ? s.followup_days[0] : s.followup_days[1] - s.followup_days[0];
    await db.from("outreach").update({ scheduled_for: new Date(sentAt.getTime() + gap * 86400000).toISOString() }).eq("lead_id", o.lead_id).eq("step", o.step + 1).eq("status", "approved");
    if (o.step === 1) await db.from("leads").update({ stage: "contacted", next_follow_up: new Date(sentAt.getTime() + gap * 86400000).toISOString().slice(0, 10) }).eq("id", o.lead_id).eq("stage", "new");
    await log(o.lead_id, "sent", { step: o.step, to: o.to_email, id: j.id, prev: prevId });
    await new Promise((res) => setTimeout(res, 600));
  }
  return { ok: true, claimed: (rows || []).length, sent };
}

async function unsubscribe(e: string, t: string) {
  let email = "";
  try { email = unb64u(e).toLowerCase(); } catch { return false; }
  if (!email || t !== await token(email)) return false;
  await db.from("email_optouts").upsert({ email }, { onConflict: "email" });
  const { data: ls } = await db.from("leads").select("id").eq("email", email);
  for (const l of ls || []) await stopSequence(l.id, "unsubscribed");
  await log(null, "unsubscribe", { email });
  return true;
}

// ---------- server ----------
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  if (url.searchParams.get("unsub")) { // one-click unsubscribe from mail apps (POST) or a direct visit (GET)
    const ok = await unsubscribe(url.searchParams.get("unsub")!, url.searchParams.get("t") || "");
    return new Response(ok ? "You're unsubscribed. We won't email you again." : "This unsubscribe link is invalid.", { status: ok ? 200 : 400, headers: { ...cors, "Content-Type": "text/plain" } });
  }
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: any = {};
  try { body = await req.json(); } catch { /* empty body = tick */ }
  const action = body.action || "tick";

  try {
    if (action === "tick") return (await isCron(req)) ? json(await tick()) : denied();
    if (action === "unsub") { const ok = await unsubscribe(body.e || "", body.t || ""); return json({ ok }, ok ? 200 : 400); }

    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Not signed in" }, 401);
    const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).single();
    let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
    if (prof?.role !== "admin" || aal !== "aal2") return json({ error: "Admins only (with two-step verification)" }, 403);

    switch (action) {
      case "import": return json(await importProspects(body.prospects));
      case "find": return json(await findProspects(body.trade, body.city, body.count));
      case "research": return json(await research(body.lead_id));
      case "draft": return json(await draft(body.lead_id));
      case "save": {
        const { data: o } = await db.from("outreach").select("status").eq("id", body.outreach_id).single();
        if (!o || o.status !== "draft") return json({ error: "Only drafts can be edited" }, 409);
        await db.from("outreach").update({ subject: String(body.subject || "").slice(0, 150), body: String(body.body || ""), updated_at: new Date().toISOString() }).eq("id", body.outreach_id);
        return json({ ok: true });
      }
      case "approve": return json(await approve(body.lead_id));
      case "cancel": await stopSequence(body.lead_id, "stopped by admin"); await log(body.lead_id, "cancel"); return json({ ok: true });
      case "replied": {
        const { data: l } = await db.from("leads").select("details").eq("id", body.lead_id).single();
        await db.from("leads").update({ details: { ...(l?.details || {}), replied: true, replied_at: new Date().toISOString() } }).eq("id", body.lead_id);
        await stopSequence(body.lead_id, "prospect replied"); await log(body.lead_id, "replied");
        return json({ ok: true });
      }
      case "settings": {
        const allowed = ["sender_name", "postal_address", "offer", "daily_limit", "paused", "followup_days"];
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of allowed) if (k in body) patch[k] = body[k];
        const { error } = await db.from("agent_settings").update(patch).eq("id", 1);
        if (error) return json({ error: error.message }, 400);
        return json({ ok: true });
      }
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 400);
  }
});
