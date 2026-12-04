// Restaurant ordering add-on (online ordering + payments for a client's website).
// Public (from the client's site, by store key): menu, checkout, status.
// Owner (signed-in client member or admin): connect (Stripe Connect onboarding), connect_check, stripe_dashboard, sync, refund.
// Admin: enable (create the store for a site and switch the order page on in its repo).
// Payments are direct charges on the restaurant's own Stripe account (Stripe Connect), so the money goes straight to them.
// Connected accounts: full Stripe Dashboard, Stripe-hosted onboarding, Stripe carries negative-balance losses (platform setup Dec 4, 2026).
// Secrets: STRIPE_SECRET_KEY, RESEND_API_KEY, GITHUB_TOKEN.
import { admin, cors, json } from "./mini.ts";

const db = admin();
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (c: number) => "$" + (c / 100).toFixed(2);
const TYPE_LABEL: Record<string, string> = { pickup: "Pickup", delivery: "Delivery", dinein: "Dine-in", catering: "Catering" };

// ---------- Stripe (form-encoded REST, optional connected account) ----------
function enc(obj: unknown, prefix = "", out: string[] = []): string[] {
  if (obj === undefined || obj === null) return out;
  if (Array.isArray(obj)) obj.forEach((v, i) => enc(v, `${prefix}[${i}]`, out));
  else if (typeof obj === "object") for (const [k, v] of Object.entries(obj as Record<string, unknown>)) enc(v, prefix ? `${prefix}[${k}]` : k, out);
  else out.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(obj))}`);
  return out;
}
async function stripe(method: "GET" | "POST", path: string, params?: Record<string, unknown>, account?: string, idem?: string) {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("Payments aren't set up yet.");
  const qs = params ? enc(params).join("&") : "";
  const r = await fetch("https://api.stripe.com/v1" + path + (method === "GET" && qs ? "?" + qs : ""), {
    method, body: method === "GET" ? undefined : qs,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20", ...(account ? { "Stripe-Account": account } : {}), ...(idem ? { "Idempotency-Key": idem } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `Stripe ${r.status}`);
  return j;
}

// ---------- settings, hours ----------
function cfg(s: any) {
  const x = s || {};
  return {
    timezone: x.timezone || "America/Chicago",
    hours: x.hours || {},                                   // { mon: [["11:00","21:00"]], ... }
    types: { pickup: true, delivery: false, dinein: false, catering: false, ...(x.types || {}) },
    prep_minutes: Number(x.prep_minutes) || 20,
    schedule_days: Math.min(Math.max(Number(x.schedule_days ?? 3), 0), 30),
    delivery: { zips: [], fee_cents: 0, min_cents: 0, ...(x.delivery || {}) },
    catering: { min_cents: 0, lead_hours: 24, ...(x.catering || {}) },
    tax_rate: Number(x.tax_rate) || 0,
    tips_enabled: x.tips_enabled !== false, tips: Array.isArray(x.tips) && x.tips.length ? x.tips.map(Number) : [15, 18, 20],
    notify_emails: Array.isArray(x.notify_emails) ? x.notify_emails : [],
    phone: x.phone || "", address: x.address || "", note: x.note || "",
    platform_fee_pct: Number(x.platform_fee_pct) || 0,
  };
}
function local(d: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: String(p.weekday).toLowerCase().slice(0, 3), mins: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}
const toMin = (t: string) => { const [h, m] = String(t || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
function openAt(c: ReturnType<typeof cfg>, d: Date) {
  const { day, mins } = local(d, c.timezone);
  return (c.hours[day] || []).some((r: string[]) => { const a = toMin(r[0]), b = toMin(r[1]); return b > a ? mins >= a && mins < b : mins >= a || mins < b; });
}
function nextOpen(c: ReturnType<typeof cfg>, from = new Date()) {
  for (let i = 0; i < 8 * 24 * 4; i++) { const d = new Date(from.getTime() + i * 15 * 60000); if (openAt(c, d)) return d.toISOString(); }
  return null;
}

// ---------- pricing (always server-side) ----------
async function priceCart(store: any, cart: any[]) {
  if (!Array.isArray(cart) || !cart.length) throw new Error("Your cart is empty.");
  if (cart.length > 60) throw new Error("That's a lot of items. Please call us for very large orders.");
  const ids = [...new Set(cart.map((l) => String(l.item_id)))];
  const { data: items } = await db.from("ro_items").select("*").eq("store_id", store.id).in("id", ids);
  const by = new Map((items || []).map((i: any) => [i.id, i]));
  const lines = cart.map((l) => {
    const it: any = by.get(String(l.item_id));
    if (!it || !it.active) throw new Error("An item in your cart is no longer on the menu.");
    if (it.sold_out) throw new Error(`${it.name} is sold out right now.`);
    const qty = Math.min(Math.max(parseInt(l.qty) || 1, 1), 99);
    const picked: { group: string; choice: string; price_cents: number }[] = [];
    for (const g of (Array.isArray(it.options) ? it.options : [])) {
      const want = ((l.options || []).find((o: any) => o.group === g.name)?.choices || []).map(String);
      const valid = (g.choices || []).filter((c: any) => want.includes(String(c.name)));
      if (g.required && !valid.length) throw new Error(`Choose ${g.name} for ${it.name}.`);
      if (g.max && valid.length > Number(g.max)) throw new Error(`Choose up to ${g.max} for ${g.name}.`);
      for (const c of valid) picked.push({ group: g.name, choice: c.name, price_cents: Math.max(0, parseInt(c.price_cents) || 0) });
    }
    const unit = it.price_cents + picked.reduce((s, o) => s + o.price_cents, 0);
    return { item_id: it.id, name: it.name, qty, unit_cents: unit, options: picked, note: String(l.note || "").slice(0, 200), line_cents: unit * qty };
  });
  return lines;
}
async function promoFor(store: any, code: string, subtotal: number) {
  if (!code) return { cents: 0, code: null as string | null };
  const { data: p } = await db.from("ro_promos").select("*").eq("store_id", store.id).ilike("code", code.trim()).eq("active", true).maybeSingle();
  const now = Date.now();
  if (!p || (p.starts_at && Date.parse(p.starts_at) > now) || (p.ends_at && Date.parse(p.ends_at) < now) || (p.max_uses && p.uses >= p.max_uses)) throw new Error("That promo code isn't valid.");
  if (subtotal < p.min_cents) throw new Error(`That code needs an order of at least ${money(p.min_cents)}.`);
  const cents = p.kind === "percent" ? Math.round(subtotal * Math.min(Number(p.value), 100) / 100) : Math.min(subtotal, Math.round(Number(p.value) * 100));
  return { cents, code: p.code as string };
}
async function quote(store: any, b: any) {
  const c = cfg(store.settings);
  const type = String(b.type || "pickup");
  if (!(c.types as any)[type]) throw new Error("That order type isn't available.");
  const items = await priceCart(store, b.cart);
  const subtotal = items.reduce((s, l) => s + l.line_cents, 0);
  const promo = await promoFor(store, String(b.promo || ""), subtotal);
  let delivery = 0;
  if (type === "delivery") {
    const zip = String(b.address?.zip || "").trim().slice(0, 5);
    if (c.delivery.zips.length && !c.delivery.zips.map(String).includes(zip)) throw new Error("Sorry, we don't deliver to that ZIP code.");
    if (subtotal < Number(c.delivery.min_cents)) throw new Error(`Delivery needs an order of at least ${money(Number(c.delivery.min_cents))}.`);
    delivery = Math.max(0, Number(c.delivery.fee_cents) || 0);
  }
  if (type === "catering" && subtotal < Number(c.catering.min_cents)) throw new Error(`Catering orders start at ${money(Number(c.catering.min_cents))}.`);
  const taxable = Math.max(0, subtotal - promo.cents);
  const tax = Math.round(taxable * c.tax_rate / 100);
  let tip = 0;
  if (c.tips_enabled && b.tip) tip = b.tip.pct ? Math.round(taxable * Math.min(Number(b.tip.pct), 50) / 100) : Math.min(Math.max(parseInt(b.tip.cents) || 0, 0), Math.max(taxable, 5000));
  return { c, type, items, subtotal, discount: promo.cents, promo: promo.code, delivery, tax, tip, total: taxable + delivery + tax + tip };
}

async function storeByKey(key: string) {
  const { data: s } = await db.from("ro_stores").select("*").eq("public_key", String(key || "")).maybeSingle();
  if (!s || !s.active) throw new Error("Online ordering isn't available for this restaurant.");
  return s;
}

// ---------- public ----------
async function menu(b: any) {
  const s = await storeByKey(b.key);
  const c = cfg(s.settings);
  const [{ data: cats }, { data: items }] = await Promise.all([
    db.from("ro_categories").select("id,name,description,sort").eq("store_id", s.id).eq("active", true).order("sort").order("name"),
    db.from("ro_items").select("id,category_id,name,description,price_cents,image,sold_out,options,sort").eq("store_id", s.id).eq("active", true).order("sort").order("name"),
  ]);
  const open = openAt(c, new Date());
  return { ok: true, store: { name: s.name, phone: c.phone, address: c.address, note: c.note, accepting: s.accepting && (s.charges_enabled || !!s.settings?.demo), open, next_open: open ? null : nextOpen(c), timezone: c.timezone, hours: c.hours,
    demo: !!s.settings?.demo, types: c.types, prep_minutes: c.prep_minutes, schedule_days: c.schedule_days, delivery: { fee_cents: c.delivery.fee_cents, min_cents: c.delivery.min_cents, zips: c.delivery.zips }, catering: c.catering,
    tax_rate: c.tax_rate, tips_enabled: c.tips_enabled, tips: c.tips }, categories: cats || [], items: items || [] };
}

async function checkout(b: any) {
  const s = await storeByKey(b.key);
  if (!s.accepting) throw new Error("We're not taking online orders right now. Please call us.");
  const demo = !!s.settings?.demo; // demo restaurant: no card is charged
  if (!demo && (!s.stripe_account || !s.charges_enabled)) throw new Error("Online payments aren't switched on yet for this restaurant.");
  const q = await quote(s, b);
  if (b.dry) return { ok: true, subtotal: q.subtotal, discount: q.discount, delivery: q.delivery, tax: q.tax, tip: q.tip, total: q.total, items: q.items };
  const cust = { name: String(b.customer?.name || "").trim().slice(0, 80), phone: String(b.customer?.phone || "").trim().slice(0, 30), email: String(b.customer?.email || "").trim().toLowerCase().slice(0, 120), marketing: b.customer?.marketing === true };
  if (!cust.name || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(cust.email) || cust.phone.replace(/\D/g, "").length < 10) throw new Error("Add your name, email and phone number.");
  // when: ASAP needs the restaurant open now; scheduled must fall in opening hours and the allowed window
  let when: Date | null = b.scheduled_for ? new Date(b.scheduled_for) : null;
  if (when && isNaN(when.getTime())) when = null;
  if (q.type === "catering") {
    if (!when) throw new Error("Pick a date and time for your catering order.");
    if (when.getTime() < Date.now() + Number(q.c.catering.lead_hours) * 3600000) throw new Error(`Catering orders need at least ${q.c.catering.lead_hours} hours notice.`);
  }
  if (when) {
    if (when.getTime() < Date.now() + 10 * 60000 || when.getTime() > Date.now() + Math.max(q.c.schedule_days, q.type === "catering" ? 60 : 0) * 864e5 + 3600000) throw new Error("Pick a time within the ordering window.");
    if (!openAt(q.c, when)) throw new Error("We're closed at that time. Please pick another time.");
  } else if (!openAt(q.c, new Date())) throw new Error("We're closed right now. Schedule your order for later.");
  if (q.type === "dinein" && !String(b.table || "").trim()) throw new Error("Enter your table number.");
  const addr = q.type === "delivery" ? { line1: String(b.address?.line1 || "").slice(0, 120), line2: String(b.address?.line2 || "").slice(0, 60), city: String(b.address?.city || "").slice(0, 60), zip: String(b.address?.zip || "").slice(0, 10) } : null;
  if (addr && (!addr.line1 || !addr.zip)) throw new Error("Add your delivery address.");
  const ret = String(b.return_url || "");
  if (!/^https:\/\/[^\s]+$/i.test(ret)) throw new Error("Bad return address.");
  (cust as any).page = ret.split(/[?#]/)[0].slice(0, 300); // for the "your order is waiting" reminder

  const { data: num } = await db.rpc("ro_next_number", { p_store: s.id });
  const { data: o, error } = await db.from("ro_orders").insert({
    store_id: s.id, client_id: s.client_id, number: num || 0, type: q.type, customer: cust, table_label: q.type === "dinein" ? String(b.table).slice(0, 20) : null,
    scheduled_for: when ? when.toISOString() : null, address: addr, notes: String(b.notes || "").slice(0, 500), items: q.items,
    subtotal_cents: q.subtotal, discount_cents: q.discount, delivery_cents: q.delivery, tax_cents: q.tax, tip_cents: q.tip, total_cents: q.total, promo_code: q.promo,
  }).select().single();
  if (error) throw new Error(error.message);
  const back = (extra: string) => ret + (ret.includes("?") ? "&" : "?") + extra;
  if (demo) { await db.from("ro_orders").update({ status: "new", paid_at: new Date().toISOString() }).eq("id", o.id); return { ok: true, url: back(`order=${o.id}&t=${o.token}&demo=1`), order_id: o.id, demo: true }; }
  const fee = q.c.platform_fee_pct > 0 ? Math.round(q.total * q.c.platform_fee_pct / 100) : 0;
  const desc = q.items.map((l) => `${l.qty}x ${l.name}`).join(", ").slice(0, 480);
  const sess = await stripe("POST", "/checkout/sessions", {
    mode: "payment", customer_email: cust.email, client_reference_id: o.id,
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: q.total, product_data: { name: `${s.name} order #${o.number} (${TYPE_LABEL[q.type]})`, description: desc || undefined } } }],
    success_url: back(`order=${o.id}&t=${o.token}`), cancel_url: back("cancelled=1"),
    metadata: { order_id: o.id, store_id: s.id }, payment_intent_data: { metadata: { order_id: o.id }, ...(fee ? { application_fee_amount: fee } : {}) },
    expires_at: Math.floor(Date.now() / 1000) + 35 * 60,
  }, s.stripe_account, `ro-${o.id}`);
  await db.from("ro_orders").update({ stripe_session: sess.id }).eq("id", o.id);
  return { ok: true, url: sess.url, order_id: o.id };
}

// mark an order paid once Stripe confirms (no webhook needed: we read the session back from Stripe)
async function finalize(o: any, s: any) {
  if (o.status !== "pending_payment" || !o.stripe_session) return o;
  const sess = await stripe("GET", `/checkout/sessions/${o.stripe_session}`, undefined, s.stripe_account);
  if (sess.payment_status === "paid") {
    const { data: upd } = await db.from("ro_orders").update({ status: "new", paid_at: new Date().toISOString(), payment_intent: sess.payment_intent || null }).eq("id", o.id).eq("status", "pending_payment").select().maybeSingle();
    if (upd) {
      if (upd.promo_code) { const { data: p } = await db.from("ro_promos").select("id,uses").eq("store_id", s.id).ilike("code", upd.promo_code).maybeSingle(); if (p) await db.from("ro_promos").update({ uses: (p.uses || 0) + 1 }).eq("id", p.id); }
      await notify(upd, s).catch(() => {});
      return upd;
    }
  } else if (sess.status === "expired") {
    await db.from("ro_orders").update({ status: "expired" }).eq("id", o.id).eq("status", "pending_payment");
    return { ...o, status: "expired" };
  }
  return o;
}

async function status(b: any) {
  const { data: o } = await db.from("ro_orders").select("*").eq("id", String(b.order_id || "")).maybeSingle();
  if (!o || o.token !== String(b.t || "")) throw new Error("Order not found.");
  const { data: s } = await db.from("ro_stores").select("*").eq("id", o.store_id).single();
  let f = await finalize(o, s);
  const c = cfg(s.settings);
  if (s.settings?.demo && !["cancelled", "refunded", "expired"].includes(f.status)) { // demo kitchen moves the order along by itself
    const age = (Date.now() - Date.parse(f.paid_at || f.created_at)) / 60000;
    const st = age < 0.5 ? "new" : age < 2 ? "accepted" : age < 4 ? "ready" : "completed";
    if (st !== f.status) { const patch: any = { status: st }; if (st === "accepted" && !f.prep_minutes) patch.prep_minutes = 2; const { data: u } = await db.from("ro_orders").update(patch).eq("id", f.id).select().single(); if (u) f = u; }
  }
  return { ok: true, demo: !!s.settings?.demo, order: { number: f.number, status: f.status, type: f.type, items: f.items, subtotal_cents: f.subtotal_cents, discount_cents: f.discount_cents, delivery_cents: f.delivery_cents, tax_cents: f.tax_cents, tip_cents: f.tip_cents, total_cents: f.total_cents,
    scheduled_for: f.scheduled_for, prep_minutes: f.prep_minutes, accepted_at: f.accepted_at, ready_at: f.ready_at, table_label: f.table_label, created_at: f.created_at }, store: { name: s.name, phone: c.phone, address: c.address } };
}

// ---------- emails ----------
function itemsHtml(o: any) {
  const rows = (o.items || []).map((l: any) => `<tr><td style="padding:6px 0">${l.qty} &times; <b>${esc(l.name)}</b>${(l.options || []).length ? `<br><span style="color:#6b6585;font-size:13px">${l.options.map((x: any) => esc(x.choice)).join(", ")}</span>` : ""}${l.note ? `<br><i style="color:#6b6585;font-size:13px">${esc(l.note)}</i>` : ""}</td><td style="padding:6px 0;text-align:right">${money(l.line_cents)}</td></tr>`).join("");
  const t = (k: string, v: number) => v ? `<tr><td style="padding:3px 0;color:#6b6585">${k}</td><td style="text-align:right;color:#6b6585">${k === "Discount" ? "-" : ""}${money(v)}</td></tr>` : "";
  return `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rows}<tr><td colspan="2" style="border-top:1px solid #eee;padding-top:6px"></td></tr>${t("Subtotal", o.subtotal_cents)}${t("Discount", o.discount_cents)}${t("Delivery", o.delivery_cents)}${t("Tax", o.tax_cents)}${t("Tip", o.tip_cents)}<tr><td style="padding:6px 0"><b>Total</b></td><td style="text-align:right"><b>${money(o.total_cents)}</b></td></tr></table>`;
}
function when(o: any, tz: string) { return o.scheduled_for ? new Date(o.scheduled_for).toLocaleString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "As soon as possible"; }
async function send(to: string[], subject: string, html: string, replyTo?: string) {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key || !to.length) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Online Orders <connect@datasparktech.com>", to, subject, html, ...(replyTo ? { reply_to: replyTo } : {}), tags: [{ name: "kind", value: "ro_order" }] }) });
}
const box = (title: string, inner: string) => `<div style="background:#f4f2fa;padding:24px 12px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e6e1f3;padding:22px 26px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b;line-height:1.5"><h2 style="margin:0 0 12px;font-size:20px">${title}</h2>${inner}</div></div>`;
async function notify(o: any, s: any) {
  const c = cfg(s.settings);
  const { data: cl } = await db.from("clients").select("email").eq("id", s.client_id).single();
  const owners = [...new Set([...(c.notify_emails || []), cl?.email].filter((x) => /@/.test(String(x || ""))))] as string[];
  const info = `<p style="margin:0 0 12px"><b>${TYPE_LABEL[o.type]}</b> &middot; ${esc(when(o, c.timezone))}${o.table_label ? ` &middot; Table ${esc(o.table_label)}` : ""}<br>${esc(o.customer?.name)} &middot; ${esc(o.customer?.phone)} &middot; ${esc(o.customer?.email)}${o.address ? `<br>${esc([o.address.line1, o.address.line2, o.address.city, o.address.zip].filter(Boolean).join(", "))}` : ""}${o.notes ? `<br><i>${esc(o.notes)}</i>` : ""}</p>`;
  await send(owners, `New order #${o.number}: ${money(o.total_cents)} (${TYPE_LABEL[o.type]})`, box(`New order #${o.number}`, info + itemsHtml(o) + `<p style="margin:16px 0 0"><a href="https://websites.datasparktech.com/portal/ordering.html#orders" style="display:inline-block;background:#5B2EC9;color:#fff;padding:11px 18px;border-radius:9px;text-decoration:none;font-weight:600">Open the order screen</a></p>`), o.customer?.email);
  await send([o.customer.email], `Your order #${o.number} at ${s.name}`, box(`Thanks, ${esc(String(o.customer?.name || "").split(" ")[0])}! Your order is in.`, `<p style="margin:0 0 12px">Order <b>#${o.number}</b> at <b>${esc(s.name)}</b> &middot; ${TYPE_LABEL[o.type]} &middot; ${esc(when(o, c.timezone))}${o.table_label ? ` &middot; Table ${esc(o.table_label)}` : ""}</p>` + itemsHtml(o) + `<p style="margin:16px 0 0;color:#6b6585;font-size:13px">${esc(s.name)}${c.phone ? " &middot; " + esc(c.phone) : ""}${c.address ? " &middot; " + esc(c.address) : ""}</p>`), owners[0]);
}

// ---------- owner ----------
async function owner(req: Request, storeId: string) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) throw Object.assign(new Error("Sign in first"), { status: 401 });
  const { data: s } = await db.from("ro_stores").select("*").eq("id", storeId).maybeSingle();
  if (!s) throw new Error("Store not found");
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  const isAdmin = prof?.role === "admin" && aal === "aal2";
  if (!isAdmin) {
    const { data: cl } = await db.from("clients").select("id").eq("id", s.client_id).eq("owner_user", u.user.id).maybeSingle();
    const { data: m } = cl ? { data: null } : await db.from("client_members").select("client_id").eq("client_id", s.client_id).eq("user_id", u.user.id).maybeSingle();
    if (!cl && !m) throw Object.assign(new Error("Not allowed"), { status: 403 });
  }
  return { s, user: u.user, isAdmin };
}

async function enableStore(req: Request, b: any) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  const { data: prof } = u?.user ? await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle() : { data: null };
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  if (prof?.role !== "admin" || aal !== "aal2") throw Object.assign(new Error("Admins only"), { status: 403 });
  const { data: site } = await db.from("sites").select("id,client_id,repo,name,clients(business_name,email,phone)").eq("id", String(b.site_id || "")).single();
  if (!site) throw new Error("Site not found");
  let { data: s } = await db.from("ro_stores").select("*").eq("site_id", site.id).maybeSingle();
  if (!s) s = (await db.from("ro_stores").insert({ client_id: site.client_id, site_id: site.id, name: (site as any).clients?.business_name || site.name, settings: { types: { pickup: true }, phone: (site as any).clients?.phone || "", notify_emails: [(site as any).clients?.email].filter(Boolean),
    hours: { mon: [["11:00", "21:00"]], tue: [["11:00", "21:00"]], wed: [["11:00", "21:00"]], thu: [["11:00", "21:00"]], fri: [["11:00", "22:00"]], sat: [["11:00", "22:00"]], sun: [["11:00", "20:00"]] }, tax_rate: 8.25 } }).select().single()).data;
  else if (!s.active) await db.from("ro_stores").update({ active: true }).eq("id", s.id);
  // switch the "Order online" page on in the site's repo
  if (site.repo && Deno.env.get("GITHUB_TOKEN")) {
    const gh = (p: string, init: RequestInit = {}) => fetch("https://api.github.com" + p, { ...init, headers: { Authorization: `Bearer ${Deno.env.get("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" } }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }));
    const f = await gh(`/repos/${site.repo}/contents/site.config.json`);
    if (f.ok) {
      const conf = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(f.j.content).replace(/\n/g, "")), (c) => c.charCodeAt(0))));
      conf.addons = { ...(conf.addons || {}), ordering: { key: s.public_key, label: b.label || "Order online" } };
      const body = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(conf, null, 2) + "\n")));
      await gh(`/repos/${site.repo}/contents/site.config.json`, { method: "PUT", body: JSON.stringify({ message: "Turn on online ordering", content: body, sha: f.j.sha }) });
    }
  }
  return { ok: true, store_id: s.id, key: s.public_key };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  try {
    switch (b.action) {
      case "menu": return json(await menu(b));
      case "quote": return json(await checkout({ ...b, dry: true }));
      case "checkout": return json(await checkout(b));
      case "status": return json(await status(b));
      case "enable": return json(await enableStore(req, b));
      case "connect": {
        const { s } = await owner(req, b.store_id);
        const ret = /^https:\/\//.test(String(b.return_url || "")) ? String(b.return_url) : "https://websites.datasparktech.com/portal/ordering.html";
        let acct = s.stripe_account;
        if (!acct) {
          const { data: cl } = await db.from("clients").select("email,business_name").eq("id", s.client_id).single();
          const a = await stripe("POST", "/accounts", { controller: { stripe_dashboard: { type: "full" }, fees: { payer: "account" }, losses: { payments: "stripe" }, requirement_collection: "stripe" }, country: "US", email: cl?.email || undefined, business_profile: { name: s.name, mcc: "5812", product_description: "Restaurant online orders" }, capabilities: { card_payments: { requested: true }, transfers: { requested: true } }, metadata: { store_id: s.id, client_id: s.client_id } }, undefined, `ro-acct-${s.id}`);
          acct = a.id; await db.from("ro_stores").update({ stripe_account: acct }).eq("id", s.id);
        }
        const link = await stripe("POST", "/account_links", { account: acct, refresh_url: ret + (ret.includes("?") ? "&" : "?") + "stripe=refresh", return_url: ret + (ret.includes("?") ? "&" : "?") + "stripe=done", type: "account_onboarding" });
        return json({ ok: true, url: link.url });
      }
      case "connect_check": {
        const { s } = await owner(req, b.store_id);
        if (!s.stripe_account) return json({ ok: true, connected: false });
        const a = await stripe("GET", `/accounts/${s.stripe_account}`);
        await db.from("ro_stores").update({ charges_enabled: !!a.charges_enabled }).eq("id", s.id);
        return json({ ok: true, connected: true, charges_enabled: !!a.charges_enabled, details_submitted: !!a.details_submitted, requirements: a.requirements?.currently_due || [] });
      }
      case "stripe_dashboard": {
        const { s } = await owner(req, b.store_id);
        if (!s.stripe_account) throw new Error("Connect Stripe first");
        return json({ ok: true, url: "https://dashboard.stripe.com/" }); // their own full Stripe Dashboard (they sign in there)
      }
      case "sync": { // the order screen calls this: confirm payments for recent pending orders
        const { s } = await owner(req, b.store_id);
        const { data: pend } = await db.from("ro_orders").select("*").eq("store_id", s.id).eq("status", "pending_payment").gte("created_at", new Date(Date.now() - 3 * 3600000).toISOString()).limit(20);
        let paid = 0; for (const o of pend || []) { const f = await finalize(o, s).catch(() => o); if (f.status === "new") paid++; }
        return json({ ok: true, paid });
      }
      case "refund": {
        const { s } = await owner(req, b.store_id);
        const { data: o } = await db.from("ro_orders").select("*").eq("id", String(b.order_id || "")).eq("store_id", s.id).single();
        if (!o?.payment_intent) throw new Error("This order has no payment to refund.");
        const left = o.total_cents - o.refunded_cents;
        const amt = b.amount_cents ? Math.min(Math.max(parseInt(b.amount_cents), 1), left) : left;
        if (amt <= 0) throw new Error("Already fully refunded.");
        await stripe("POST", "/refunds", { payment_intent: o.payment_intent, amount: amt, metadata: { order_id: o.id } }, s.stripe_account, `ro-ref-${o.id}-${o.refunded_cents + amt}`);
        const full = o.refunded_cents + amt >= o.total_cents;
        await db.from("ro_orders").update({ refunded_cents: o.refunded_cents + amt, ...(full ? { status: b.cancel ? "cancelled" : "refunded" } : {}) }).eq("id", o.id);
        if (o.customer?.email) await send([o.customer.email], `Refund for order #${o.number} at ${s.name}`, box("Your refund is on the way", `<p>${esc(s.name)} refunded <b>${money(amt)}</b> for order #${o.number}. It usually shows on your card in 5-10 business days.</p>`)).catch(() => {});
        return json({ ok: true, refunded_cents: amt, full });
      }
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, (e as any).status || 400);
  }
});
