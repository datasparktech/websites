// Weekly insights email for clients with add-ons (online ordering, online store, AI support).
// Cron every Monday (x-cron-secret), action "run": one email per client per ISO week, skipped when nothing happened.
//   Sales: orders, revenue, average order, top items, new vs returning customers, change vs the week before.
//   AI support: conversations, leads, hand-offs, bookings, and (Sparky clients only) a Claude Haiku summary of what
//   customers asked, questions Sparky couldn't answer, and suggested FAQ additions.
// Admin (2FA) or cron: action "preview" { client_id } returns the HTML without sending.
// Public: GET ?off=1&c=&t= stops these emails for that client (signed link in the footer).
import { admin, json, cors, isCron } from "./mini.ts";

const db = admin();
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const FN = `${Deno.env.get("SUPABASE_URL")}/functions/v1/`;
const PORTAL = "https://websites.datasparktech.com/portal/";
const MODEL = "claude-haiku-5-5";
const D = 864e5;
const NOT_PAID = "(pending_payment,expired,cancelled)";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (c: number) => "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function isoWeek(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t.getTime() - y.getTime()) / D + 1) / 7)).padStart(2, "0")}`;
}
async function sign(c: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SRK), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`insights:${c}`));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ---------- sales for one store ----------
async function sales(table: "ro_orders" | "st_orders", storeId: string, since: number, until: number) {
  const { data } = await db.from(table).select("customer,items,total_cents,refunded_cents,created_at").eq("store_id", storeId).not("status", "in", NOT_PAID)
    .gte("created_at", new Date(since).toISOString()).lt("created_at", new Date(until).toISOString()).limit(5000);
  const rows = data || [];
  const revenue = rows.reduce((t, o: any) => t + (o.total_cents || 0) - (o.refunded_cents || 0), 0);
  const items = new Map<string, { qty: number; cents: number }>();
  for (const o of rows as any[]) for (const l of o.items || []) { const k = String(l.name || "Item"); const x = items.get(k) || { qty: 0, cents: 0 }; x.qty += Number(l.qty) || 1; x.cents += Number(l.line_cents ?? l.total_cents ?? (l.price_cents || l.unit_cents || 0) * (Number(l.qty) || 1)) || 0; items.set(k, x); }
  const emails = [...new Set(rows.map((o: any) => String(o.customer?.email || "").toLowerCase()).filter(Boolean))];
  let returning = 0;
  if (emails.length) {
    const { data: before } = await db.from(table).select("customer->>email").eq("store_id", storeId).not("status", "in", NOT_PAID).lt("created_at", new Date(since).toISOString()).in("customer->>email", emails.slice(0, 300)).limit(5000);
    returning = new Set((before || []).map((x: any) => String(x.email || "").toLowerCase())).size;
  }
  return { orders: rows.length, revenue, avg: rows.length ? Math.round(revenue / rows.length) : 0, top: [...items].sort((a, b) => b[1].qty - a[1].qty).slice(0, 5), customers: emails.length, returning };
}

// ---------- AI support ----------
async function support(a: any, since: number) {
  const { data: sess } = await db.from("chat_sessions").select("id,status,handoff_at,lead_id,channel").eq("assistant_id", a.id).neq("ip_hash", "test").gte("created_at", new Date(since).toISOString()).limit(2000);
  const s = sess || [];
  const { count: booked } = await db.from("appointments").select("id", { count: "exact", head: true }).eq("assistant_id", a.id).gte("created_at", new Date(since).toISOString());
  const out: any = { conversations: s.length, leads: s.filter((x: any) => x.lead_id).length, handoffs: s.filter((x: any) => x.handoff_at).length, booked: booked || 0, email: s.filter((x: any) => x.channel === "email").length, ai: null };
  if (!s.length || !a.enabled || !Deno.env.get("ANTHROPIC_API_KEY")) return out;
  // transcript sample: newest 40 conversations, user questions with the reply they got (kept short to keep the cost tiny)
  const ids = s.slice(0, 40).map((x: any) => x.id);
  const { data: msgs } = await db.from("chat_messages").select("session_id,role,content,created_at").in("session_id", ids).in("role", ["user", "assistant"]).order("created_at").limit(600);
  const by = new Map<string, string[]>();
  for (const m of msgs || []) { const L = by.get(m.session_id) || []; if (L.length < 8) L.push(`${m.role === "user" ? "Customer" : "Assistant"}: ${String(m.content).replace(/\s+/g, " ").slice(0, m.role === "user" ? 220 : 160)}`); by.set(m.session_id, L); }
  const convo = [...by.values()].map((L, i) => `#${i + 1}\n${L.join("\n")}`).join("\n\n").slice(0, 24000);
  const faqs = (a.faqs || []).map((f: any) => "- " + f.q).join("\n").slice(0, 3000);
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 900, system: "You review a week of website chat conversations for a small business owner. Be specific, plain and brief. Never invent facts about the business. Reply with JSON only.",
        messages: [{ role: "user", content: `Existing FAQ questions:\n${faqs || "(none)"}\n\nConversations this week:\n${convo}\n\nReturn JSON: {"summary": "2-3 sentences on what customers wanted this week", "topics": ["up to 5 short topics, most common first"], "unanswered": ["up to 5 questions the assistant could not answer or answered vaguely, phrased as the customer asked"], "faq_suggestions": [{"q": "question to add to the FAQ", "why": "short reason"}]} (at most 4 faq_suggestions, none that duplicate the existing FAQ; use empty arrays when there is nothing).` }] }), signal: AbortSignal.timeout(45000) });
    const j = await r.json(); const t = (j.content || []).map((c: any) => c.text || "").join("");
    const m = t.match(/\{[\s\S]*\}/); if (m) out.ai = JSON.parse(m[0]);
  } catch (e) { console.error("haiku", a.id, e); }
  return out;
}

// ---------- email ----------
const pct = (a: number, b: number) => !b ? (a ? "new this week" : "") : `${a >= b ? "+" : ""}${Math.round((a - b) / b * 100)}% vs last week`;
const stat = (n: string, label: string, sub = "") => `<td style="padding:10px 8px;text-align:center;border:1px solid #eee;border-radius:10px;width:33%"><div style="font-size:22px;font-weight:800">${n}</div><div style="font-size:12px;color:#6b6585">${esc(label)}</div>${sub ? `<div style="font-size:11px;color:#6b6585">${esc(sub)}</div>` : ""}</td>`;
const list = (xs: string[]) => xs.length ? `<ul style="margin:6px 0 0;padding-left:18px">${xs.map((x) => `<li style="margin:2px 0">${x}</li>`).join("")}</ul>` : "";

function salesBlock(title: string, cur: any, prev: any, link: string) {
  return `<h3 style="margin:22px 0 8px;font-size:17px">${esc(title)}</h3>
<table width="100%" cellspacing="6" cellpadding="0"><tr>${stat(money(cur.revenue), "sales", pct(cur.revenue, prev.revenue))}${stat(String(cur.orders), "orders", pct(cur.orders, prev.orders))}${stat(money(cur.avg), "average order")}</tr></table>
<p style="margin:8px 0 0;font-size:14px">${cur.customers} customer${cur.customers === 1 ? "" : "s"}, ${cur.returning} came back for another order.</p>
${cur.top.length ? `<p style="margin:10px 0 0;font-size:14px"><b>Best sellers</b></p>${list(cur.top.map(([n, x]: any) => `${esc(n)} &times; ${x.qty}`))}` : ""}
<p style="margin:10px 0 0;font-size:14px"><a href="${link}" style="color:#5B2EC9">See all orders</a></p>`;
}

function supportBlock(name: string, s: any, prev: number) {
  const ai = s.ai || {};
  return `<h3 style="margin:22px 0 8px;font-size:17px">${esc(name)}, your AI support</h3>
<table width="100%" cellspacing="6" cellpadding="0"><tr>${stat(String(s.conversations), "conversations", pct(s.conversations, prev))}${stat(String(s.leads), "leads captured")}${stat(String(s.booked || s.handoffs), s.booked ? "bookings" : "handed to you")}</tr></table>
${ai.summary ? `<p style="margin:10px 0 0;font-size:14px">${esc(ai.summary)}</p>` : ""}
${(ai.topics || []).length ? `<p style="margin:10px 0 0;font-size:14px"><b>What people asked about</b></p>${list(ai.topics.slice(0, 5).map(esc))}` : ""}
${(ai.unanswered || []).length ? `<p style="margin:10px 0 0;font-size:14px"><b>Questions ${esc(name)} couldn't fully answer</b></p>${list(ai.unanswered.slice(0, 5).map((x: string) => `&ldquo;${esc(x)}&rdquo;`))}` : ""}
${(ai.faq_suggestions || []).length ? `<p style="margin:10px 0 0;font-size:14px"><b>Add these to your FAQ</b> so ${esc(name)} can answer next time:</p>${list(ai.faq_suggestions.slice(0, 4).map((x: any) => `${esc(x.q)}${x.why ? ` <span style="color:#6b6585">(${esc(x.why)})</span>` : ""}`))}` : ""}
<p style="margin:10px 0 0;font-size:14px"><a href="${PORTAL}assistant.html" style="color:#5B2EC9">Open AI support</a></p>`;
}

async function buildFor(clientId: string) {
  const now = Date.now(), since = now - 7 * D, prevSince = now - 14 * D;
  const { data: c } = await db.from("clients").select("id,business_name,email").eq("id", clientId).single();
  const [ro, st, as] = await Promise.all([
    db.from("ro_stores").select("id,name,settings,active").eq("client_id", clientId).eq("active", true).then((r) => (r.data || []).filter((x: any) => !x.settings?.demo)),
    db.from("st_stores").select("id,name,settings,active").eq("client_id", clientId).eq("active", true).then((r) => (r.data || []).filter((x: any) => !x.settings?.demo)),
    db.from("site_assistants").select("id,name,enabled,faqs").eq("client_id", clientId).eq("enabled", true).then((r) => r.data || []),
  ]);
  let body = "", happened = false; const summary: any = {};
  for (const s of ro) {
    const cur = await sales("ro_orders", s.id, since, now), prev = await sales("ro_orders", s.id, prevSince, since);
    if (cur.orders || prev.orders) { happened = happened || cur.orders > 0; body += salesBlock(ro.length + st.length > 1 ? `Online orders: ${s.name}` : "Online orders", cur, prev, PORTAL + "ordering.html#history"); summary["ro:" + s.id] = { orders: cur.orders, revenue: cur.revenue }; }
  }
  for (const s of st) {
    const cur = await sales("st_orders", s.id, since, now), prev = await sales("st_orders", s.id, prevSince, since);
    if (cur.orders || prev.orders) { happened = happened || cur.orders > 0; body += salesBlock(ro.length + st.length > 1 ? `Online store: ${s.name}` : "Online store", cur, prev, PORTAL + "store.html#orders"); summary["st:" + s.id] = { orders: cur.orders, revenue: cur.revenue }; }
  }
  for (const a of as) {
    const s = await support(a, since);
    const { count: prevN } = await db.from("chat_sessions").select("id", { count: "exact", head: true }).eq("assistant_id", a.id).neq("ip_hash", "test").gte("created_at", new Date(prevSince).toISOString()).lt("created_at", new Date(since).toISOString());
    if (s.conversations) { happened = true; body += supportBlock(a.name || "Sparky", s, prevN || 0); summary["as:" + a.id] = { conversations: s.conversations, leads: s.leads, ai: s.ai }; }
  }
  if (!happened || !c?.email) return { skip: !c?.email ? "no email" : "nothing happened this week", c };
  const off = `${FN}owner-insights?off=1&c=${c.id}&t=${await sign(c.id)}`;
  const range = `${new Date(since).toLocaleDateString("en-US", { month: "short", day: "numeric" })} to ${new Date(now - D).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  const html = `<div style="background:#f4f2fa;padding:24px 12px"><div style="max-width:580px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e6e1f3;padding:24px 28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b;line-height:1.5">
<h2 style="margin:0 0 4px;font-size:21px">Your week at ${esc(c.business_name || "your business")}</h2><p style="margin:0;color:#6b6585;font-size:14px">${esc(range)}</p>${body}</div>
<p style="max-width:580px;margin:14px auto 0;text-align:center;color:#8a8499;font-size:12px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">DataSpark Tech LLC &middot; Weekly insights for your add-ons. <a href="${off}" style="color:#8a8499">Stop these emails</a></p></div>`;
  return { html, c, summary, subject: `Your week: ${Object.values(summary).reduce((t: number, x: any) => t + (x.orders || 0), 0) ? Object.values(summary).reduce((t: number, x: any) => t + (x.orders || 0), 0) + " orders" : ""}${Object.values(summary).some((x: any) => x.conversations) ? (Object.values(summary).some((x: any) => x.orders) ? ", " : "") + Object.values(summary).reduce((t: number, x: any) => t + (x.conversations || 0), 0) + " conversations" : ""}`.replace(/: $/, "") };
}

async function runAll(force = false) {
  const week = isoWeek(), out = { sent: 0, skipped: 0, errors: 0 };
  const ids = new Set<string>();
  for (const t of ["ro_stores", "st_stores"]) for (const r of (await db.from(t).select("client_id,settings").eq("active", true)).data || []) if (!(r as any).settings?.demo) ids.add((r as any).client_id);
  for (const r of (await db.from("site_assistants").select("client_id").eq("enabled", true)).data || []) ids.add((r as any).client_id);
  const { data: offs } = await db.from("insights_optouts").select("client_id"); for (const o of offs || []) ids.delete(o.client_id);
  const { data: demoC } = await db.from("clients").select("id").eq("email", "demos@datasparktech.com"); for (const o of demoC || []) ids.delete(o.id);
  for (const id of ids) {
    try {
      if (!force) { const { data: done } = await db.from("insights_sent").select("client_id").eq("client_id", id).eq("week", week).maybeSingle(); if (done) { out.skipped++; continue; } }
      const r: any = await buildFor(id);
      if (!r.html) { out.skipped++; continue; }
      const { error } = await db.from("insights_sent").insert({ client_id: id, week, summary: r.summary });
      if (error && !force) { out.skipped++; continue; }
      const key = Deno.env.get("RESEND_API_KEY");
      if (key) await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `insights-${id}-${week}` },
        body: JSON.stringify({ from: "DataSpark Tech <connect@datasparktech.com>", to: [r.c.email], reply_to: "connect@datasparktech.com", subject: r.subject, html: r.html, tags: [{ name: "kind", value: "owner_insights" }] }) });
      out.sent++;
    } catch (e) { out.errors++; console.error("insights", id, e); }
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const u = new URL(req.url);
  if (u.searchParams.get("off") === "1") {
    const c = u.searchParams.get("c") || "", t = u.searchParams.get("t") || "";
    const ok = /^[0-9a-f-]{36}$/.test(c) && t === await sign(c);
    if (ok) await db.from("insights_optouts").upsert({ client_id: c }, { onConflict: "client_id" });
    return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Weekly insights</title></head><body style="margin:0;background:#f1eff7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b"><div style="max-width:460px;margin:12vh auto;background:#fff;border-radius:16px;padding:32px 28px"><h1 style="font-size:22px;margin:0 0 10px">${ok ? "Weekly insights stopped" : "Link not valid"}</h1><p style="font-size:15px;line-height:1.6;margin:0">${ok ? "You won't get the weekly insights email anymore. Reply to any DataSpark email if you want it back." : "This link is incomplete. Reply to the email and we'll stop it for you."}</p></div></body></html>`, { status: ok ? 200 : 400, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  let allowed = await isCron(req);
  if (!allowed) {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: usr } = jwt ? await db.auth.getUser(jwt) : { data: null } as any;
    if (usr?.user) { const { data: p } = await db.from("profiles").select("role").eq("id", usr.user.id).maybeSingle(); let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ } allowed = p?.role === "admin" && aal === "aal2"; }
  }
  if (!allowed) return json({ error: "Not allowed" }, 401);
  try {
    if (b.action === "preview") { const r: any = await buildFor(String(b.client_id || "")); return json({ ok: true, skip: r.skip || null, subject: r.subject || null, html: r.html || null }); }
    if (b.action === "run") return json({ ok: true, week: isoWeek(), ...(await runAll(!!b.force)) });
    throw new Error("Unknown action");
  } catch (e) { return json({ error: String((e as Error).message || e) }, 400); }
});
