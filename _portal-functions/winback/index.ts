// Bring customers back, for the online ordering (ro_*) and online store (st_*) add-ons.
// Marketing emails go only to customers who ticked "Email me offers" at checkout (customer.marketing = true on the order),
// and every email has a one-click unsubscribe link (per business, kept in mk_unsubs).
//
// Cron (hourly, x-cron-secret), action "run":
//   abandoned  one reminder ~1 hour after a checkout was started but not paid (ordering + store)
//   winback    "We miss you" after N days without an order (restaurants, optional promo code)
//   review     next-day review request with the business's Google review link (logged in review_requests)
// Owner (signed-in client or 2FA admin):
//   overview { kind, store_id }                         settings, audience size, sends, past campaigns
//   settings { kind, store_id, marketing }              save switches, days, promo, mailing address
//   campaign { kind, store_id, subject, body, promo_code, test }   test goes to the owner only
// Public: GET/POST ?u=1&k=&s=&e=&t=   unsubscribe (signed link)
// Demo stores (settings.demo) never send automatic emails.
import { admin, json, cors, isCron } from "./mini.ts";

const db = admin();
const FN = `${Deno.env.get("SUPABASE_URL")}/functions/v1/`;
const SRK = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const T = { ro: { stores: "ro_stores", orders: "ro_orders", fn: "ordering" }, st: { stores: "st_stores", orders: "st_orders", fn: "store" } } as const;
type Kind = keyof typeof T;
const NOT_PAID = ["pending_payment", "expired", "cancelled"];
const H = 3600000, D = 864e5;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (c: number) => "$" + (c / 100).toFixed(2);
const okEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e);
const first = (n: unknown) => String(n || "").trim().split(/\s+/)[0] || "there";

function mk(s: any) {
  const m = s.settings?.marketing || {};
  return {
    abandoned: m.abandoned !== false,
    review: m.review !== false,
    winback: m.winback !== false,
    winback_days: Math.min(180, Math.max(14, Number(m.winback_days) || 30)),
    winback_promo: String(m.winback_promo || "").toUpperCase().slice(0, 30),
    winback_message: String(m.winback_message || "").slice(0, 600),
    address: String(m.address || s.settings?.address || s.settings?.pickup?.address || "").slice(0, 200),
  };
}

async function sign(kind: string, store: string, email: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SRK), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`mk:${kind}:${store}:${email}`));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const unsubUrl = async (k: Kind, store: string, email: string) => `${FN}winback?u=1&k=${k}&s=${store}&e=${encodeURIComponent(email)}&t=${await sign(k, store, email)}`;

async function unsubbed(storeId: string) {
  const { data } = await db.from("mk_unsubs").select("email").eq("store_id", storeId).limit(20000);
  return new Set((data || []).map((x: any) => x.email));
}

// opted-in customers of one store: email -> { name, last }
async function audience(k: Kind, s: any) {
  const { data } = await db.from(T[k].orders).select("customer,created_at").eq("store_id", s.id).eq("customer->>marketing", "true").not("status", "in", `(${NOT_PAID.join(",")})`).order("created_at", { ascending: false }).limit(20000);
  const out = new Map<string, { name: string; last: string }>(), off = await unsubbed(s.id);
  for (const o of data || []) { const e = String(o.customer?.email || "").toLowerCase(); if (okEmail(e) && !off.has(e) && !out.has(e)) out.set(e, { name: o.customer?.name || "", last: o.created_at }); }
  return out;
}

async function storeContext(k: Kind, s: any) {
  const { data: site } = s.site_id ? await db.from("sites").select("id,name,live_url,domain,preview_url,google_review_url,content").eq("id", s.site_id).maybeSingle() : { data: null };
  const { data: cl } = await db.from("clients").select("email,business_name").eq("id", s.client_id).maybeSingle();
  const c = s.settings || {};
  const reply = [c.email, ...(c.notify_emails || []), cl?.email].find((x) => okEmail(String(x || ""))) || "connect@datasparktech.com";
  const home = site?.live_url || (site?.domain ? "https://" + String(site.domain).replace(/^https?:\/\//, "") : "") || site?.preview_url || "";
  const color = /^#[0-9a-f]{6}$/i.test(site?.content?.site?.theme?.primary || "") ? site!.content.site.theme.primary : "#5B2EC9";
  return { site, reply, home: home.replace(/\/$/, ""), color, name: s.name || cl?.business_name || "Our shop" };
}
const pageFor = (k: Kind, ctx: any) => ctx.home ? ctx.home + (k === "ro" ? "/order.html" : "/shop.html") : "";

function layout(ctx: any, m: ReturnType<typeof mk>, title: string, inner: string, unsub: string) {
  return `<div style="background:#f5f4f8;padding:24px 12px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e7e4ef;overflow:hidden;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b;line-height:1.55">
<div style="background:${ctx.color};color:#fff;padding:16px 26px;font-weight:700;font-size:17px">${esc(ctx.name)}</div>
<div style="padding:22px 26px"><h2 style="margin:0 0 12px;font-size:21px">${title}</h2>${inner}</div></div>
<p style="max-width:560px;margin:14px auto 0;text-align:center;color:#8a8499;font-size:12px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">${esc(ctx.name)}${m.address ? " &middot; " + esc(m.address) : ""}<br>You're getting this because you asked for emails from ${esc(ctx.name)} when you ordered. <a href="${esc(unsub)}" style="color:#8a8499">Unsubscribe</a></p></div>`;
}
const button = (href: string, label: string, color: string) => href ? `<p style="margin:18px 0 4px"><a href="${esc(href)}" style="display:inline-block;background:${color};color:#fff;padding:12px 20px;border-radius:9px;text-decoration:none;font-weight:600">${esc(label)}</a></p>` : "";
const promoBox = (code: string) => code ? `<div style="margin:16px 0;padding:14px;border:2px dashed #cfc7e6;border-radius:10px;text-align:center"><div style="font-size:13px;color:#6b6585">Use code</div><div style="font-size:24px;font-weight:800;letter-spacing:2px">${esc(code)}</div></div>` : "";
const itemsList = (o: any) => `<ul style="padding-left:18px;margin:8px 0">${(o.items || []).slice(0, 8).map((l: any) => `<li>${l.qty} &times; ${esc(l.name)}${l.variant ? " (" + esc(l.variant) + ")" : ""}</li>`).join("")}</ul>`;

async function sendMany(msgs: { to: string; subject: string; html: string; unsub: string }[], ctx: any, tag: string) {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key || !msgs.length) return 0;
  let sent = 0;
  for (let i = 0; i < msgs.length; i += 100) {
    const batch = msgs.slice(i, i + 100).map((m) => ({ from: `${ctx.name.replace(/[<>"]/g, "").slice(0, 60)} <connect@datasparktech.com>`, to: [m.to], reply_to: ctx.reply, subject: m.subject, html: m.html,
      headers: { "List-Unsubscribe": `<${m.unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }, tags: [{ name: "kind", value: tag }] }));
    const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(batch) });
    if (r.ok) sent += batch.length; else console.error("resend batch", r.status, await r.text());
  }
  return sent;
}

// claim a send (unique kind+ref+email) so a retry or a second cron run never sends twice
async function claim(k: Kind, s: any, kind: string, ref: string, email: string) {
  const { error } = await db.from("mk_sends").insert({ store_kind: k, store_id: s.id, client_id: s.client_id, kind, ref, email });
  return !error;
}
async function recently(s: any, kind: string, email: string, days: number) {
  const { data } = await db.from("mk_sends").select("id").eq("store_id", s.id).eq("email", email).eq("kind", kind).gte("created_at", new Date(Date.now() - days * D).toISOString()).limit(1);
  return !!data?.length;
}

// ---------- automatic emails ----------
async function runStore(k: Kind, s: any) {
  const m = mk(s), out = { abandoned: 0, winback: 0, review: 0 };
  if (s.settings?.demo || !s.active) return out;
  const ctx = await storeContext(k, s), off = await unsubbed(s.id), shop = pageFor(k, ctx);
  const now = Date.now(), iso = (t: number) => new Date(t).toISOString();

  if (m.abandoned) {
    const { data: carts } = await db.from(T[k].orders).select("*").eq("store_id", s.id).in("status", ["pending_payment", "expired"]).eq("customer->>marketing", "true").gte("created_at", iso(now - 24 * H)).lte("created_at", iso(now - H)).limit(50);
    for (const o of carts || []) {
      const e = String(o.customer?.email || "").toLowerCase(); if (!okEmail(e) || off.has(e)) continue;
      // make sure it really wasn't paid (the customer may have closed the tab after paying)
      if (o.status === "pending_payment") {
        const r = await fetch(FN + T[k].fn, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${SRK}` }, body: JSON.stringify({ action: "status", order_id: o.id, t: o.token }) }).then((x) => x.json()).catch(() => null);
        if (!r?.order || !["pending_payment", "expired"].includes(r.order.status)) continue;
      }
      const { data: later } = await db.from(T[k].orders).select("id").eq("store_id", s.id).eq("customer->>email", e).gt("created_at", o.created_at).not("status", "in", `(${NOT_PAID.join(",")})`).limit(1);
      if (later?.length || await recently(s, "abandoned", e, 7)) continue;
      if (!await claim(k, s, "abandoned", o.id, e)) continue;
      const link = (k === "st" ? (o.page_url || shop) : (o.customer?.page || shop)) || ctx.home;
      const unsub = await unsubUrl(k, s.id, e);
      out.abandoned += await sendMany([{ to: e, unsub, subject: k === "ro" ? `Still hungry? Your order from ${ctx.name} is waiting` : `You left something in your cart at ${ctx.name}`,
        html: layout(ctx, m, k === "ro" ? `Still hungry, ${esc(first(o.customer?.name))}?` : `Still thinking it over, ${esc(first(o.customer?.name))}?`,
          `<p style="margin:0 0 8px">You started an order but didn't finish checking out, so nothing was charged. Here's what you picked:</p>${itemsList(o)}<p style="margin:8px 0 0;color:#6b6585">Total was ${money(o.total_cents || 0)}.</p>${button(link, k === "ro" ? "Finish my order" : "Back to my cart", ctx.color)}`, unsub) }], ctx, "mk_abandoned");
    }
  }

  if (m.review && ctx.site?.google_review_url) {
    // next day after it was completed (restaurants often stop at "ready"; shipped store orders get 5 days to arrive)
    const a = iso(now - 48 * H), z = iso(now - 20 * H);
    const or = k === "ro" ? `and(status.eq.completed,completed_at.gte.${a},completed_at.lte.${z}),and(status.eq.ready,ready_at.gte.${a},ready_at.lte.${z})`
      : `and(status.eq.completed,completed_at.gte.${a},completed_at.lte.${z}),and(status.eq.shipped,shipped_at.gte.${iso(now - 6 * D)},shipped_at.lte.${iso(now - 5 * D)})`;
    const { data: done } = await db.from(T[k].orders).select("id,customer,created_at").eq("store_id", s.id).eq("customer->>marketing", "true").or(or).limit(100);
    for (const o of (done || []) as any[]) {
      const e = String(o.customer?.email || "").toLowerCase(); if (!okEmail(e) || off.has(e)) continue;
      if (await recently(s, "review", e, 60) || !await claim(k, s, "review", o.id, e)) continue;
      const unsub = await unsubUrl(k, s.id, e);
      const n = await sendMany([{ to: e, unsub, subject: `How was your order from ${ctx.name}?`,
        html: layout(ctx, m, `Thanks for your order, ${esc(first(o.customer?.name))}!`, `<p style="margin:0">We hope you loved it. If you have a minute, a quick Google review helps a small business like ours more than you'd think.</p>${button(ctx.site.google_review_url, "Leave a review", ctx.color)}<p style="margin:12px 0 0;color:#6b6585;font-size:14px">Something not right? Just reply to this email and we'll make it right.</p>`, unsub) }], ctx, "mk_review");
      if (n) { out.review += n; await db.from("review_requests").insert({ client_id: s.client_id, site_id: s.site_id, customer_name: o.customer?.name || null, channel: "auto_email" }).then(() => {}, () => {}); }
    }
  }

  if (k === "ro" && m.winback) {
    const from = now - (m.winback_days + 14) * D, cut = now - m.winback_days * D;
    const { data: recent } = await db.from(T[k].orders).select("customer,created_at").eq("store_id", s.id).gte("created_at", iso(from)).not("status", "in", `(${NOT_PAID.join(",")})`).limit(20000);
    const last = new Map<string, { t: number; name: string; opted: boolean }>();
    for (const o of recent || []) {
      const e = String(o.customer?.email || "").toLowerCase(); if (!okEmail(e)) continue;
      const t = Date.parse(o.created_at), p = last.get(e);
      if (!p || t > p.t) last.set(e, { t, name: o.customer?.name || p?.name || "", opted: (p?.opted || false) || o.customer?.marketing === true });
      else if (o.customer?.marketing === true) p.opted = true;
    }
    const msgs: any[] = [];
    for (const [e, v] of last) {
      if (v.t > cut || !v.opted || off.has(e) || msgs.length >= 300) continue;
      if (await recently(s, "winback", e, 90) || !await claim(k, s, "winback", s.id + ":" + new Date().toISOString().slice(0, 7), e)) continue;
      const unsub = await unsubUrl(k, s.id, e);
      msgs.push({ to: e, unsub, subject: m.winback_promo ? `We miss you! Here's a treat from ${ctx.name}` : `We miss you at ${ctx.name}`,
        html: layout(ctx, m, `We miss you, ${esc(first(v.name))}!`, `<p style="margin:0">${m.winback_message ? esc(m.winback_message).replace(/\n/g, "<br>") : `It's been a little while since your last order. Your favorites are ready when you are.`}</p>${promoBox(m.winback_promo)}${button(shop, "Order now", ctx.color)}`, unsub) });
    }
    out.winback += await sendMany(msgs, ctx, "mk_winback");
  }
  return out;
}

async function runAll() {
  const tot = { stores: 0, abandoned: 0, winback: 0, review: 0, errors: 0 };
  for (const k of ["ro", "st"] as Kind[]) {
    const { data: stores } = await db.from(T[k].stores).select("*").eq("active", true);
    for (const s of stores || []) {
      try { const r = await runStore(k, s); tot.stores++; tot.abandoned += r.abandoned; tot.winback += r.winback; tot.review += r.review; }
      catch (e) { tot.errors++; console.error("winback", k, s.id, e); }
    }
  }
  return tot;
}

// ---------- owner ----------
async function owner(req: Request, k: Kind, storeId: string) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) throw Object.assign(new Error("Sign in first"), { status: 401 });
  const { data: s } = await db.from(T[k].stores).select("*").eq("id", storeId).maybeSingle();
  if (!s) throw new Error("Store not found");
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  if (!(prof?.role === "admin" && aal === "aal2")) {
    const { data: cl } = await db.from("clients").select("id").eq("id", s.client_id).eq("owner_user", u.user.id).maybeSingle();
    const { data: mem } = cl ? { data: null } : await db.from("client_members").select("client_id").eq("client_id", s.client_id).eq("user_id", u.user.id).maybeSingle();
    if (!cl && !mem) throw Object.assign(new Error("Not allowed"), { status: 403 });
  }
  return { s, user: u.user };
}

async function overview(k: Kind, s: any) {
  const ctx = await storeContext(k, s), aud = await audience(k, s);
  const { data: sends } = await db.from("mk_sends").select("kind").eq("store_id", s.id).gte("created_at", new Date(Date.now() - 30 * D).toISOString()).limit(20000);
  const counts: Record<string, number> = { abandoned: 0, winback: 0, review: 0, campaign: 0 }; for (const x of sends || []) counts[x.kind] = (counts[x.kind] || 0) + 1;
  const { data: camps } = await db.from("mk_campaigns").select("id,subject,promo_code,recipients,created_at").eq("store_id", s.id).order("created_at", { ascending: false }).limit(20);
  const { count: unsubs } = await db.from("mk_unsubs").select("email", { count: "exact", head: true }).eq("store_id", s.id);
  return { ok: true, settings: mk(s), audience: aud.size, unsubscribed: unsubs || 0, sent_30d: counts, campaigns: camps || [], review_url: ctx.site?.google_review_url || null, demo: !!s.settings?.demo, owner_email: ctx.reply };
}

async function campaign(k: Kind, s: any, user: any, b: any) {
  const subject = String(b.subject || "").trim().slice(0, 120), body = String(b.body || "").trim().slice(0, 5000), promo = String(b.promo_code || "").trim().toUpperCase().slice(0, 30);
  if (subject.length < 3 || body.length < 10) throw new Error("Add a subject and a message.");
  const m = mk(s); if (!m.address) throw new Error("Add your business mailing address in the email settings first. The law (CAN-SPAM) requires it in marketing emails.");
  const ctx = await storeContext(k, s);
  const inner = `<div style="font-size:15px">${esc(body).split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px">${p.replace(/\n/g, "<br>")}</p>`).join("")}</div>${promoBox(promo)}${button(pageFor(k, ctx) || ctx.home, k === "ro" ? "Order now" : "Shop now", ctx.color)}`;
  if (b.test) {
    const to = okEmail(user.email || "") ? user.email : ctx.reply;
    await sendMany([{ to, unsub: await unsubUrl(k, s.id, to), subject: "[Test] " + subject, html: layout(ctx, m, esc(subject), inner, await unsubUrl(k, s.id, to)) }], ctx, "mk_campaign_test");
    return { ok: true, test: true, to };
  }
  if (s.settings?.demo) throw new Error("This is a demo store, so campaigns only send as tests.");
  const { data: lastC } = await db.from("mk_campaigns").select("created_at").eq("store_id", s.id).gte("created_at", new Date(Date.now() - 20 * H).toISOString()).limit(1);
  if (lastC?.length) throw new Error("You sent a campaign in the last day. Wait a bit so customers don't get too many emails.");
  const aud = await audience(k, s);
  if (!aud.size) throw new Error("No customers have opted in to emails yet.");
  const { data: c } = await db.from("mk_campaigns").insert({ store_kind: k, store_id: s.id, client_id: s.client_id, subject, body, promo_code: promo || null, recipients: 0, created_by: user.id }).select().single();
  const msgs: any[] = [];
  for (const [e, v] of [...aud].slice(0, 5000)) {
    if (!await claim(k, s, "campaign", c.id, e)) continue;
    const unsub = await unsubUrl(k, s.id, e);
    msgs.push({ to: e, unsub, subject, html: layout(ctx, m, esc(subject), `<p style="margin:0 0 12px">Hi ${esc(first(v.name))},</p>` + inner, unsub) });
  }
  const sent = await sendMany(msgs, ctx, "mk_campaign");
  await db.from("mk_campaigns").update({ recipients: sent }).eq("id", c.id);
  return { ok: true, sent };
}

const page = (title: string, msg: string, status = 200) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head><body style="margin:0;background:#f1eff7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b"><div style="max-width:460px;margin:12vh auto;background:#fff;border-radius:16px;padding:32px 28px"><h1 style="font-size:22px;margin:0 0 10px">${title}</h1><p style="font-size:15px;line-height:1.6;margin:0">${msg}</p></div></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const u = new URL(req.url);
  if (u.searchParams.get("u") === "1") {
    const k = u.searchParams.get("k") as Kind, sid = u.searchParams.get("s") || "", e = (u.searchParams.get("e") || "").toLowerCase(), t = u.searchParams.get("t") || "";
    if (!T[k] || !/^[0-9a-f-]{36}$/.test(sid) || !okEmail(e) || t !== await sign(k, sid, e)) return page("Link not valid", "This unsubscribe link is incomplete. Reply to the email and ask to be removed.", 400);
    await db.from("mk_unsubs").upsert({ store_kind: k, store_id: sid, email: e }, { onConflict: "store_id,email" });
    if (req.method === "POST") return new Response("ok");
    const { data: s } = await db.from(T[k].stores).select("name").eq("id", sid).maybeSingle();
    return page("You're unsubscribed", `${esc(e)} won't get offers or reminders from ${esc(s?.name || "this business")} anymore. Order receipts still arrive as usual.`);
  }
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  try {
    if (b.action === "run") { if (!(await isCron(req))) return json({ error: "Not allowed" }, 401); return json({ ok: true, ...(await runAll()) }); }
    const k = b.kind as Kind; if (!T[k]) throw new Error("Unknown store type");
    const { s, user } = await owner(req, k, String(b.store_id || ""));
    if (b.action === "overview") return json(await overview(k, s));
    if (b.action === "settings") {
      const x = b.marketing || {}, cur = s.settings?.marketing || {};
      const next = { ...cur, abandoned: !!x.abandoned, review: !!x.review, winback: !!x.winback, winback_days: Math.min(180, Math.max(14, Number(x.winback_days) || 30)),
        winback_promo: String(x.winback_promo || "").toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 30), winback_message: String(x.winback_message || "").slice(0, 600), address: String(x.address || "").trim().slice(0, 200) };
      await db.from(T[k].stores).update({ settings: { ...(s.settings || {}), marketing: next }, updated_at: new Date().toISOString() }).eq("id", s.id);
      return json({ ok: true, settings: mk({ ...s, settings: { ...(s.settings || {}), marketing: next } }) });
    }
    if (b.action === "campaign") return json(await campaign(k, s, user, b));
    throw new Error("Unknown action");
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, (e as any).status || 400);
  }
});
