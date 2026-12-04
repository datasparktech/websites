// Online store add-on (products, cart, checkout, orders, returns, shopper accounts) for a client's website.
// Public (by store key): catalog, quote, checkout, status, download, return_request, login_start, login_verify, me.
// Owner (signed-in client member or admin): connect, connect_check, stripe_dashboard, sync, fulfill, refund, return_decide.
// Admin: enable. Cron: sync_all (confirms payments for orders whose shopper closed the tab).
// Payments are direct charges on the shop's own Stripe account (Stripe Connect).
// Secrets: STRIPE_SECRET_KEY, RESEND_API_KEY, GITHUB_TOKEN. Shopper sign-in tokens are signed with the service key.
import { admin, cors, json, isCron } from "./mini.ts";

const db = admin();
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (c: number) => "$" + ((c || 0) / 100).toFixed(2);
const FUL: Record<string, string> = { ship: "Shipping", pickup: "Local pickup", delivery: "Local delivery", digital: "Digital download" };
const err = (m: string, status = 400) => Object.assign(new Error(m), { status });

// ---------- Stripe ----------
function enc(obj: unknown, prefix = "", out: string[] = []): string[] {
  if (obj === undefined || obj === null) return out;
  if (Array.isArray(obj)) obj.forEach((v, i) => enc(v, `${prefix}[${i}]`, out));
  else if (typeof obj === "object") for (const [k, v] of Object.entries(obj as Record<string, unknown>)) enc(v, prefix ? `${prefix}[${k}]` : k, out);
  else out.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(obj))}`);
  return out;
}
async function stripe(method: "GET" | "POST", path: string, params?: Record<string, unknown>, account?: string, idem?: string) {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw err("Payments aren't set up yet.");
  const qs = params ? enc(params).join("&") : "";
  const r = await fetch("https://api.stripe.com/v1" + path + (method === "GET" && qs ? "?" + qs : ""), {
    method, body: method === "GET" ? undefined : qs,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20", ...(account ? { "Stripe-Account": account } : {}), ...(idem ? { "Idempotency-Key": idem } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw err(j?.error?.message || `Stripe ${r.status}`);
  return j;
}

// ---------- settings ----------
function cfg(s: any) {
  const x = s || {};
  return {
    timezone: x.timezone || "America/Chicago",
    shipping: { enabled: true, flat_cents: 0, free_over_cents: 0, tiers: [] as { min_cents: number; cents: number }[], ...(x.shipping || {}) },
    pickup: { enabled: false, address: "", instructions: "", ...(x.pickup || {}) },
    local_delivery: { enabled: false, zips: [] as string[], fee_cents: 0, min_cents: 0, ...(x.local_delivery || {}) },
    tax_rate: Number(x.tax_rate) || 0, tax_shipping: !!x.tax_shipping,
    low_stock: x.low_stock == null ? 3 : Number(x.low_stock),
    notify_emails: Array.isArray(x.notify_emails) ? x.notify_emails : [],
    return_days: x.return_days == null ? 30 : Number(x.return_days), return_policy: x.return_policy || "",
    phone: x.phone || "", email: x.email || "", note: x.note || "", platform_fee_pct: Number(x.platform_fee_pct) || 0,
  };
}
type Cfg = ReturnType<typeof cfg>;
function shipCost(c: Cfg, subtotal: number) {
  if (c.shipping.free_over_cents && subtotal >= Number(c.shipping.free_over_cents)) return 0;
  const tiers = (c.shipping.tiers || []).filter((t) => subtotal >= Number(t.min_cents)).sort((a, b) => Number(b.min_cents) - Number(a.min_cents));
  return Math.max(0, tiers.length ? Number(tiers[0].cents) : Number(c.shipping.flat_cents) || 0);
}

async function storeByKey(key: string) {
  const { data: s } = await db.from("st_stores").select("*").eq("public_key", String(key || "")).maybeSingle();
  if (!s || !s.active) throw err("This shop isn't available right now.");
  return s;
}

// ---------- shopper sign-in (email code -> signed token) ----------
const te = new TextEncoder();
const b64u = (u: Uint8Array) => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function hmac(data: string) {
  const k = await crypto.subtle.importKey("raw", te.encode("st-shopper:" + Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(new Uint8Array(await crypto.subtle.sign("HMAC", k, te.encode(data))));
}
async function sha(s: string) { return b64u(new Uint8Array(await crypto.subtle.digest("SHA-256", te.encode(s)))); }
async function makeToken(cid: string, sid: string) { const p = b64u(te.encode(JSON.stringify({ c: cid, s: sid, e: Date.now() + 60 * 864e5 }))); return p + "." + await hmac(p); }
async function readToken(t: string, sid: string): Promise<string | null> {
  const [p, sig] = String(t || "").split("."); if (!p || !sig || sig !== await hmac(p)) return null;
  try { const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(p.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))); return j.s === sid && j.e > Date.now() ? j.c : null; } catch { return null; }
}

// ---------- public ----------
async function catalog(b: any) {
  const s = await storeByKey(b.key); const c = cfg(s.settings);
  const [{ data: cats }, { data: prods }, { data: vars }] = await Promise.all([
    db.from("st_categories").select("id,name,description,sort").eq("store_id", s.id).eq("active", true).order("sort").order("name"),
    db.from("st_products").select("id,category_id,name,slug,description,images,price_cents,compare_at_cents,kind,option_names,track_stock,featured,sort").eq("store_id", s.id).eq("active", true).order("sort").order("name"),
    db.from("st_variants").select("id,product_id,title,options,price_cents,stock,sort").eq("store_id", s.id).eq("active", true).order("sort"),
  ]);
  const products = (prods || []).map((p: any) => {
    const v = (vars || []).filter((x: any) => x.product_id === p.id).map((x: any) => {
      const avail = !p.track_stock || p.kind === "digital" || x.stock > 0;
      return { id: x.id, title: x.title, options: x.options, price_cents: x.price_cents ?? p.price_cents, available: avail, left: p.track_stock && p.kind !== "digital" && x.stock > 0 && x.stock <= 5 ? x.stock : null };
    });
    const { track_stock: _t, ...rest } = p;
    return { ...rest, variants: v, available: v.some((x: any) => x.available) };
  }).filter((p: any) => p.variants.length);
  return { ok: true, store: { name: s.name, demo: !!s.settings?.demo, note: c.note, phone: c.phone, email: c.email, accepting: s.accepting && (s.charges_enabled || !!s.settings?.demo),
    shipping: { enabled: !!c.shipping.enabled, flat_cents: c.shipping.flat_cents, free_over_cents: c.shipping.free_over_cents, tiers: c.shipping.tiers },
    pickup: { enabled: !!c.pickup.enabled, address: c.pickup.address, instructions: c.pickup.instructions },
    local_delivery: { enabled: !!c.local_delivery.enabled, fee_cents: c.local_delivery.fee_cents, min_cents: c.local_delivery.min_cents },
    tax_rate: c.tax_rate, return_days: c.return_days, return_policy: c.return_policy }, categories: cats || [], products };
}

async function priceCart(s: any, cart: any[]) {
  if (!Array.isArray(cart) || !cart.length) throw err("Your cart is empty.");
  if (cart.length > 80) throw err("That's a lot of items. Please contact the shop for big orders.");
  const ids = [...new Set(cart.map((l) => String(l.variant_id)))];
  const { data: vars } = await db.from("st_variants").select("*, st_products!inner(*)").eq("store_id", s.id).in("id", ids);
  const by = new Map((vars || []).map((v: any) => [v.id, v]));
  const want = new Map<string, number>();
  const lines = cart.map((l) => {
    const v: any = by.get(String(l.variant_id)); const p = v?.st_products;
    if (!v || !v.active || !p?.active) throw err("Something in your cart is no longer for sale. Please remove it.");
    const qty = Math.min(Math.max(parseInt(l.qty) || 1, 1), 99);
    want.set(v.id, (want.get(v.id) || 0) + qty);
    if (p.track_stock && p.kind !== "digital" && want.get(v.id)! > v.stock) throw err(v.stock > 0 ? `Only ${v.stock} left of ${p.name}${v.title !== "Default" ? " (" + v.title + ")" : ""}.` : `${p.name}${v.title !== "Default" ? " (" + v.title + ")" : ""} is sold out.`);
    const unit = v.price_cents ?? p.price_cents;
    return { product_id: p.id, variant_id: v.id, name: p.name, variant: v.title === "Default" ? "" : v.title, sku: v.sku || "", qty, unit_cents: unit, line_cents: unit * qty, digital: p.kind === "digital", image: (p.images || [])[0] || null };
  });
  return lines;
}
async function promoFor(s: any, code: string, subtotal: number) {
  if (!code) return { cents: 0, free_ship: false, code: null as string | null };
  const { data: p } = await db.from("st_promos").select("*").eq("store_id", s.id).ilike("code", code.trim()).eq("active", true).maybeSingle();
  const now = Date.now();
  if (!p || (p.starts_at && Date.parse(p.starts_at) > now) || (p.ends_at && Date.parse(p.ends_at) < now) || (p.max_uses && p.uses >= p.max_uses)) throw err("That discount code isn't valid.");
  if (subtotal < p.min_cents) throw err(`That code needs an order of at least ${money(p.min_cents)}.`);
  if (p.kind === "free_shipping") return { cents: 0, free_ship: true, code: p.code as string };
  const cents = p.kind === "percent" ? Math.round(subtotal * Math.min(Number(p.value), 100) / 100) : Math.min(subtotal, Math.round(Number(p.value) * 100));
  return { cents, free_ship: false, code: p.code as string };
}
async function quote(s: any, b: any) {
  const c = cfg(s.settings);
  const items = await priceCart(s, b.cart);
  const physical = items.some((l) => !l.digital);
  let ful = physical ? String(b.fulfillment || "ship") : "digital";
  if (physical) {
    if (ful === "ship" && !c.shipping.enabled) throw err("Shipping isn't available. Choose pickup or delivery.");
    if (ful === "pickup" && !c.pickup.enabled) throw err("Pickup isn't available.");
    if (ful === "delivery" && !c.local_delivery.enabled) throw err("Local delivery isn't available.");
    if (!["ship", "pickup", "delivery"].includes(ful)) throw err("Choose how you'd like to get your order.");
  }
  const subtotal = items.reduce((t, l) => t + l.line_cents, 0);
  const promo = await promoFor(s, String(b.promo || ""), subtotal);
  let shipping = 0;
  const zip = String(b.address?.zip || "").trim().slice(0, 5);
  if (ful === "ship") shipping = promo.free_ship ? 0 : shipCost(c, subtotal);
  if (ful === "delivery") {
    if (zip && c.local_delivery.zips.length && !c.local_delivery.zips.map(String).includes(zip)) throw err("Sorry, local delivery doesn't reach that ZIP code. Try shipping or pickup.");
    if (subtotal < Number(c.local_delivery.min_cents)) throw err(`Local delivery needs an order of at least ${money(Number(c.local_delivery.min_cents))}.`);
    shipping = promo.free_ship ? 0 : Math.max(0, Number(c.local_delivery.fee_cents) || 0);
  }
  if (ful === "digital" && promo.free_ship) throw err("That code is for free shipping, and this order has nothing to ship.");
  const taxable = Math.max(0, subtotal - promo.cents) + (c.tax_shipping ? shipping : 0);
  const tax = Math.round(taxable * c.tax_rate / 100);
  return { c, ful, items, subtotal, discount: promo.cents, promo: promo.code, shipping, tax, total: Math.max(0, subtotal - promo.cents) + shipping + tax };
}

async function checkout(b: any) {
  const s = await storeByKey(b.key);
  if (!s.accepting) throw err("The shop isn't taking orders right now.");
  const demo = !!s.settings?.demo; // demo shop: no card is charged
  if (!demo && (!s.stripe_account || !s.charges_enabled)) throw err("Online payments aren't switched on yet for this shop.");
  const q = await quote(s, b);
  if (b.dry) return { ok: true, fulfillment: q.ful, subtotal: q.subtotal, discount: q.discount, shipping: q.shipping, tax: q.tax, total: q.total };
  if (q.total < 50) throw err("The order total is too small to pay by card.");
  const cust = { name: String(b.customer?.name || "").trim().slice(0, 80), phone: String(b.customer?.phone || "").trim().slice(0, 30), email: String(b.customer?.email || "").trim().toLowerCase().slice(0, 120), marketing: b.customer?.marketing === true };
  if (!cust.name || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(cust.email)) throw err("Add your name and email.");
  if ((q.ful === "pickup" || q.ful === "delivery") && cust.phone.replace(/\D/g, "").length < 10) throw err("Add a phone number so the shop can reach you.");
  const a = b.address || {};
  const addr = q.ful === "ship" || q.ful === "delivery" ? { line1: String(a.line1 || "").slice(0, 120), line2: String(a.line2 || "").slice(0, 60), city: String(a.city || "").slice(0, 60), state: String(a.state || "").slice(0, 30), zip: String(a.zip || "").slice(0, 10) } : null;
  if (addr && (!addr.line1 || !addr.city || !/^\d{5}(-\d{4})?$/.test(addr.zip) || (q.ful === "ship" && !addr.state))) throw err("Add your full address with a 5-digit ZIP code.");
  const ret = String(b.return_url || "");
  if (!/^https:\/\/[^\s]+$/i.test(ret)) throw err("Bad return address.");
  const cid = b.token ? await readToken(b.token, s.id) : null;

  const { data: num } = await db.rpc("st_next_number", { p_store: s.id });
  const { data: o, error } = await db.from("st_orders").insert({
    store_id: s.id, client_id: s.client_id, customer_id: cid, number: num || 0, fulfillment: q.ful, customer: cust, address: addr, notes: String(b.notes || "").slice(0, 500), items: q.items,
    subtotal_cents: q.subtotal, discount_cents: q.discount, shipping_cents: q.shipping, tax_cents: q.tax, total_cents: q.total, promo_code: q.promo, page_url: ret.slice(0, 300),
  }).select().single();
  if (error) throw err(error.message);
  const back = (extra: string) => ret + (ret.includes("?") ? "&" : "?") + extra;
  if (demo) {
    const allDigital = q.items.every((l) => l.digital);
    await db.from("st_orders").update({ status: allDigital ? "completed" : "paid", paid_at: new Date().toISOString() }).eq("id", o.id);
    return { ok: true, url: back(`order=${o.id}&t=${o.token}&demo=1`), order_id: o.id, demo: true };
  }
  const fee = q.c.platform_fee_pct > 0 ? Math.round(q.total * q.c.platform_fee_pct / 100) : 0;
  const desc = q.items.map((l) => `${l.qty}x ${l.name}${l.variant ? " (" + l.variant + ")" : ""}`).join(", ").slice(0, 480);
  const sess = await stripe("POST", "/checkout/sessions", {
    mode: "payment", customer_email: cust.email, client_reference_id: o.id,
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: q.total, product_data: { name: `${s.name} order #${o.number}`, description: desc || undefined } } }],
    success_url: back(`order=${o.id}&t=${o.token}`), cancel_url: back("cancelled=1"),
    metadata: { order_id: o.id, store_id: s.id, kind: "st" }, payment_intent_data: { metadata: { order_id: o.id }, ...(fee ? { application_fee_amount: fee } : {}) },
    expires_at: Math.floor(Date.now() / 1000) + 35 * 60,
  }, s.stripe_account, `st-${o.id}`);
  await db.from("st_orders").update({ stripe_session: sess.id }).eq("id", o.id);
  return { ok: true, url: sess.url, order_id: o.id };
}

// confirm payment by reading the Checkout Session back (no webhook needed)
async function finalize(o: any, s: any) {
  if (o.status !== "pending_payment" || !o.stripe_session) return o;
  const sess = await stripe("GET", `/checkout/sessions/${o.stripe_session}`, undefined, s.stripe_account);
  if (sess.payment_status === "paid") {
    const allDigital = (o.items || []).every((l: any) => l.digital);
    const { data: upd } = await db.from("st_orders").update({ status: allDigital ? "completed" : "paid", paid_at: new Date().toISOString(), completed_at: allDigital ? new Date().toISOString() : null, payment_intent: sess.payment_intent || null, stock_applied: true })
      .eq("id", o.id).eq("status", "pending_payment").select().maybeSingle();
    if (!upd) return o;
    // stock, customer record, promo use, emails
    const lines = (upd.items || []).filter((l: any) => !l.digital).map((l: any) => ({ variant_id: l.variant_id, qty: -l.qty }));
    const { data: low } = lines.length ? await db.rpc("st_move_stock", { p_store: s.id, p_lines: lines }) : { data: [] };
    let cid = upd.customer_id;
    if (!cid) {
      const { data: cu } = await db.from("st_customers").upsert({ store_id: s.id, client_id: s.client_id, email: upd.customer.email, name: upd.customer.name, phone: upd.customer.phone || null }, { onConflict: "store_id,email" }).select("id").single();
      cid = cu?.id || null; if (cid) await db.from("st_orders").update({ customer_id: cid }).eq("id", upd.id);
    }
    if (upd.address && cid) await db.from("st_customers").update({ address: upd.address }).eq("id", cid);
    if (upd.promo_code) { const { data: p } = await db.from("st_promos").select("id,uses").eq("store_id", s.id).ilike("code", upd.promo_code).maybeSingle(); if (p) await db.from("st_promos").update({ uses: (p.uses || 0) + 1 }).eq("id", p.id); }
    await notifyPaid(upd, s, (low as any[]) || []).catch(() => {});
    return upd;
  }
  if (sess.status === "expired") {
    await db.from("st_orders").update({ status: "expired" }).eq("id", o.id).eq("status", "pending_payment");
    return { ...o, status: "expired" };
  }
  return o;
}

async function orderByToken(b: any) {
  const { data: o } = await db.from("st_orders").select("*").eq("id", String(b.order_id || "")).maybeSingle();
  if (!o || o.token !== String(b.t || "")) throw err("Order not found.", 404);
  const { data: s } = await db.from("st_stores").select("*").eq("id", o.store_id).single();
  return { o, s };
}
function returnable(o: any, c: Cfg, rets: any[]) {
  if (!c.return_days || !["paid", "processing", "shipped", "ready_for_pickup", "out_for_delivery", "completed"].includes(o.status)) return [];
  const since = Date.parse(o.shipped_at || o.paid_at || o.created_at);
  if (Date.now() > since + c.return_days * 864e5) return [];
  return (o.items || []).map((l: any, i: number) => {
    const used = rets.filter((r) => r.status !== "rejected").reduce((t, r) => t + (r.items || []).filter((x: any) => x.line === i).reduce((a: number, x: any) => a + x.qty, 0), 0);
    return { line: i, max: l.digital ? 0 : Math.max(0, l.qty - used) };
  }).filter((x: any) => x.max > 0);
}
async function status(b: any) {
  const { o, s } = await orderByToken(b);
  let f = await finalize(o, s);
  const c = cfg(s.settings);
  if (s.settings?.demo && f.fulfillment !== "digital" && ["paid", "processing", "shipped", "ready_for_pickup", "out_for_delivery"].includes(f.status)) { // demo shop moves the order along by itself
    const age = (Date.now() - Date.parse(f.paid_at || f.created_at)) / 60000, done = f.fulfillment === "ship" ? "shipped" : f.fulfillment === "pickup" ? "ready_for_pickup" : "out_for_delivery";
    const st = age < 1 ? "paid" : age < 3 ? "processing" : done;
    if (st !== f.status) { const patch: any = { status: st }; if (st === "shipped") { patch.carrier = "USPS"; patch.tracking_number = "DEMO" + String(f.number); patch.shipped_at = new Date().toISOString(); } const { data: u } = await db.from("st_orders").update(patch).eq("id", f.id).select().single(); if (u) f = u; }
  }
  const { data: rets } = await db.from("st_returns").select("id,items,reason,status,refund_cents,owner_note,created_at").eq("order_id", f.id).order("created_at");
  const paid = !["pending_payment", "expired", "cancelled"].includes(f.status);
  return { ok: true, order: { number: f.number, status: f.status, fulfillment: f.fulfillment, items: (f.items || []).map((l: any, i: number) => ({ ...l, line: i, download: paid && l.digital })),
    subtotal_cents: f.subtotal_cents, discount_cents: f.discount_cents, shipping_cents: f.shipping_cents, tax_cents: f.tax_cents, total_cents: f.total_cents, refunded_cents: f.refunded_cents,
    carrier: f.carrier, tracking_number: f.tracking_number, tracking_url: f.tracking_url, address: f.address, created_at: f.created_at, paid_at: f.paid_at, shipped_at: f.shipped_at },
    returns: rets || [], returnable: returnable(f, c, rets || []), return_policy: c.return_policy, return_days: c.return_days,
    store: { name: s.name, phone: c.phone, email: c.email, pickup: f.fulfillment === "pickup" ? { address: c.pickup.address, instructions: c.pickup.instructions } : null } };
}
async function download(b: any) {
  const { o } = await orderByToken(b);
  if (["pending_payment", "expired", "cancelled", "refunded"].includes(o.status)) throw err("This order isn't paid.");
  const l = (o.items || [])[Number(b.line)];
  if (!l?.digital) throw err("No download for that item.");
  const { data: p } = await db.from("st_products").select("digital_path").eq("id", l.product_id).single();
  if (!p?.digital_path) throw err("The shop hasn't added the file yet. Please contact them.");
  const { data, error } = await db.storage.from("store-files").createSignedUrl(p.digital_path, 3600, { download: true });
  if (error) throw err("The file isn't available right now.");
  return { ok: true, url: data.signedUrl };
}
async function returnRequest(b: any) {
  const { o, s } = await orderByToken(b);
  if (s.settings?.demo) throw err("This is a demo shop, so returns are switched off here. In your real shop, customers request returns right from this page.");
  const c = cfg(s.settings);
  const { data: rets } = await db.from("st_returns").select("*").eq("order_id", o.id);
  const ok = returnable(o, c, rets || []);
  const items = (Array.isArray(b.items) ? b.items : []).map((x: any) => ({ line: Number(x.line), qty: parseInt(x.qty) || 0 })).filter((x: any) => x.qty > 0);
  if (!items.length) throw err("Choose the items you want to return.");
  for (const x of items) { const m = ok.find((r: any) => r.line === x.line); if (!m || x.qty > m.max) throw err("One of those items can't be returned."); }
  const reason = String(b.reason || "").trim().slice(0, 80); if (!reason) throw err("Pick a reason for the return.");
  if ((rets || []).filter((r: any) => r.status === "requested").length >= 3) throw err("You already have open return requests for this order.");
  const { data: r } = await db.from("st_returns").insert({ order_id: o.id, store_id: s.id, client_id: s.client_id, items, reason, details: String(b.details || "").slice(0, 1000) }).select().single();
  const list = items.map((x: any) => { const l = o.items[x.line]; return `${x.qty} &times; ${esc(l.name)}${l.variant ? " (" + esc(l.variant) + ")" : ""}`; }).join("<br>");
  await send(await ownerEmails(s), `Return request for order #${o.number}`, box(`Return request: order #${o.number}`, `<p>${esc(o.customer?.name)} (${esc(o.customer?.email)}) asked to return:</p><p>${list}</p><p><b>Reason:</b> ${esc(reason)}${r.details ? `<br>${esc(r.details)}` : ""}</p>${btn("https://websites.datasparktech.com/portal/store.html#returns", "Review the return")}`), o.customer?.email).catch(() => {});
  await send([o.customer.email], `We got your return request for order #${o.number}`, box("Return request received", `<p>${esc(s.name)} will review your request and email you with next steps.</p><p>${list}</p>${c.return_policy ? `<p style="color:#6b6585;font-size:13px">${esc(c.return_policy)}</p>` : ""}`), (await ownerEmails(s))[0]).catch(() => {});
  return { ok: true, return_id: r.id };
}

async function loginStart(b: any) {
  const s = await storeByKey(b.key);
  const email = String(b.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) throw err("Enter a valid email.");
  let { data: cu } = await db.from("st_customers").select("*").eq("store_id", s.id).eq("email", email).maybeSingle();
  if (cu?.login_code_expires && Date.parse(cu.login_code_expires) - 14 * 60000 > Date.now()) throw err("We just sent a code. Please wait a minute before asking for another.");
  if (!cu) cu = (await db.from("st_customers").insert({ store_id: s.id, client_id: s.client_id, email }).select().single()).data;
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  await db.from("st_customers").update({ login_code: await sha(code + cu.id), login_code_expires: new Date(Date.now() + 15 * 60000).toISOString(), login_tries: 0 }).eq("id", cu.id);
  await send([email], `Your ${s.name} sign-in code: ${code}`, box(`Your sign-in code`, `<p>Use this code to sign in to your account at <b>${esc(s.name)}</b>:</p><p style="font-size:30px;letter-spacing:6px;font-weight:700;margin:8px 0">${code}</p><p style="color:#6b6585;font-size:13px">The code works for 15 minutes. If you didn't ask for it, you can ignore this email.</p>`));
  return { ok: true };
}
async function loginVerify(b: any) {
  const s = await storeByKey(b.key);
  const email = String(b.email || "").trim().toLowerCase();
  const { data: cu } = await db.from("st_customers").select("*").eq("store_id", s.id).eq("email", email).maybeSingle();
  if (!cu || !cu.login_code || !cu.login_code_expires || Date.parse(cu.login_code_expires) < Date.now()) throw err("That code expired. Ask for a new one.");
  if (cu.login_tries >= 5) throw err("Too many tries. Ask for a new code.");
  if (await sha(String(b.code || "").replace(/\D/g, "") + cu.id) !== cu.login_code) { await db.from("st_customers").update({ login_tries: cu.login_tries + 1 }).eq("id", cu.id); throw err("That code isn't right."); }
  await db.from("st_customers").update({ login_code: null, login_code_expires: null, login_tries: 0, last_login_at: new Date().toISOString() }).eq("id", cu.id);
  return { ok: true, token: await makeToken(cu.id, s.id), customer: { email: cu.email, name: cu.name, phone: cu.phone, address: cu.address } };
}
async function me(b: any) {
  const s = await storeByKey(b.key);
  const cid = await readToken(b.token, s.id); if (!cid) throw err("Please sign in again.", 401);
  const { data: cu } = await db.from("st_customers").select("email,name,phone,address").eq("id", cid).single();
  const { data: orders } = await db.from("st_orders").select("id,token,number,status,fulfillment,total_cents,created_at,items").eq("store_id", s.id).eq("customer_id", cid).neq("status", "pending_payment").neq("status", "expired").order("created_at", { ascending: false }).limit(50);
  return { ok: true, customer: cu, orders: (orders || []).map((o: any) => ({ id: o.id, t: o.token, number: o.number, status: o.status, fulfillment: o.fulfillment, total_cents: o.total_cents, created_at: o.created_at, count: (o.items || []).reduce((a: number, l: any) => a + l.qty, 0) })) };
}

// ---------- emails ----------
async function send(to: string[], subject: string, html: string, replyTo?: string) {
  const key = Deno.env.get("RESEND_API_KEY"); to = to.filter((x) => /@/.test(String(x || ""))); if (!key || !to.length) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Online Store <connect@datasparktech.com>", to, subject, html, ...(replyTo ? { reply_to: replyTo } : {}), tags: [{ name: "kind", value: "st_order" }] }) });
}
const box = (title: string, inner: string) => `<div style="background:#f4f2fa;padding:24px 12px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e6e1f3;padding:22px 26px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b;line-height:1.5"><h2 style="margin:0 0 12px;font-size:20px">${title}</h2>${inner}</div></div>`;
const btn = (href: string, label: string) => `<p style="margin:16px 0 0"><a href="${esc(href)}" style="display:inline-block;background:#5B2EC9;color:#fff;padding:11px 18px;border-radius:9px;text-decoration:none;font-weight:600">${esc(label)}</a></p>`;
function itemsHtml(o: any) {
  const rows = (o.items || []).map((l: any) => `<tr><td style="padding:6px 0">${l.qty} &times; <b>${esc(l.name)}</b>${l.variant ? `<br><span style="color:#6b6585;font-size:13px">${esc(l.variant)}</span>` : ""}${l.digital ? `<br><span style="color:#6b6585;font-size:13px">Digital download</span>` : ""}</td><td style="padding:6px 0;text-align:right">${money(l.line_cents)}</td></tr>`).join("");
  const t = (k: string, v: number, neg = false) => v ? `<tr><td style="padding:3px 0;color:#6b6585">${k}</td><td style="text-align:right;color:#6b6585">${neg ? "-" : ""}${money(v)}</td></tr>` : "";
  return `<table width="100%" cellpadding="0" cellspacing="0" style="font-size:15px">${rows}<tr><td colspan="2" style="border-top:1px solid #eee;padding-top:6px"></td></tr>${t("Subtotal", o.subtotal_cents)}${t("Discount", o.discount_cents, true)}${t(o.fulfillment === "delivery" ? "Delivery" : "Shipping", o.shipping_cents)}${t("Tax", o.tax_cents)}<tr><td style="padding:6px 0"><b>Total</b></td><td style="text-align:right"><b>${money(o.total_cents)}</b></td></tr></table>`;
}
const addrText = (a: any) => a ? [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(", "), a.zip].filter(Boolean).join(", ") : "";
const orderLink = (o: any) => o.page_url ? o.page_url + (o.page_url.includes("?") ? "&" : "?") + `order=${o.id}&t=${o.token}` : "";
async function ownerEmails(s: any) {
  const c = cfg(s.settings);
  const { data: cl } = await db.from("clients").select("email").eq("id", s.client_id).single();
  return [...new Set([...(c.notify_emails || []), cl?.email].filter((x) => /@/.test(String(x || ""))))] as string[];
}
async function notifyPaid(o: any, s: any, low: any[]) {
  const c = cfg(s.settings); const owners = await ownerEmails(s);
  const info = `<p style="margin:0 0 12px"><b>${FUL[o.fulfillment]}</b><br>${esc(o.customer?.name)} &middot; ${esc(o.customer?.email)}${o.customer?.phone ? " &middot; " + esc(o.customer.phone) : ""}${o.address ? `<br>${esc(addrText(o.address))}` : ""}${o.notes ? `<br><i>${esc(o.notes)}</i>` : ""}</p>`;
  await send(owners, `New order #${o.number}: ${money(o.total_cents)}`, box(`New order #${o.number}`, info + itemsHtml(o) + btn("https://websites.datasparktech.com/portal/store.html#orders", "Open my store dashboard")), o.customer?.email);
  const next = o.fulfillment === "pickup" ? `We'll email you when it's ready to pick up${c.pickup.address ? ` at ${esc(c.pickup.address)}` : ""}.` : o.fulfillment === "delivery" ? "We'll email you when it's out for delivery." : o.fulfillment === "ship" ? "We'll email you the tracking number when it ships." : "Your download is ready now.";
  const link = orderLink(o);
  await send([o.customer.email], `Your order #${o.number} at ${s.name}`, box(`Thanks, ${esc(String(o.customer?.name || "").split(" ")[0])}! Your order is confirmed.`, `<p style="margin:0 0 12px">Order <b>#${o.number}</b> &middot; ${FUL[o.fulfillment]}. ${next}</p>` + itemsHtml(o) + (link ? btn(link, (o.items || []).some((l: any) => l.digital) ? "View order & downloads" : "View your order") : "") + `<p style="margin:16px 0 0;color:#6b6585;font-size:13px">${esc(s.name)}${c.phone ? " &middot; " + esc(c.phone) : ""}${c.email ? " &middot; " + esc(c.email) : ""}</p>`), owners[0]);
  if (low.length) await send(owners, `Low stock: ${low.length} item${low.length > 1 ? "s" : ""}`, box("Running low", `<p>These items are at or below your low-stock level:</p><ul>${low.map((v) => `<li>${esc(v.product)}${v.title !== "Default" ? " (" + esc(v.title) + ")" : ""}: <b>${v.stock}</b> left</li>`).join("")}</ul>${btn("https://websites.datasparktech.com/portal/store.html#inventory", "Update stock")}`));
}

// ---------- owner ----------
function aalOf(jwt: string) { try { return JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { return ""; } }
async function owner(req: Request, storeId: string) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) throw err("Sign in first", 401);
  const { data: s } = await db.from("st_stores").select("*").eq("id", String(storeId || "")).maybeSingle();
  if (!s) throw err("Store not found");
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  if (!(prof?.role === "admin" && aalOf(jwt) === "aal2")) {
    const { data: cl } = await db.from("clients").select("id").eq("id", s.client_id).eq("owner_user", u.user.id).maybeSingle();
    const { data: m } = cl ? { data: null } : await db.from("client_members").select("client_id").eq("client_id", s.client_id).eq("user_id", u.user.id).maybeSingle();
    if (!cl && !m) throw err("Not allowed", 403);
  }
  return s;
}
const TRACK: Record<string, string> = { USPS: "https://tools.usps.com/go/TrackConfirmAction?tLabels=", UPS: "https://www.ups.com/track?tracknum=", FedEx: "https://www.fedex.com/fedextrack/?trknbr=", DHL: "https://www.dhl.com/us-en/home/tracking.html?tracking-id=" };
async function fulfill(s: any, b: any) {
  const { data: o } = await db.from("st_orders").select("*").eq("id", String(b.order_id || "")).eq("store_id", s.id).single();
  if (!o) throw err("Order not found");
  const st = String(b.status || "");
  const allowed = ["processing", "shipped", "ready_for_pickup", "out_for_delivery", "completed"];
  if (!allowed.includes(st)) throw err("Unknown status");
  if (["pending_payment", "expired", "cancelled", "refunded"].includes(o.status)) throw err("This order can't be changed.");
  const patch: any = { status: st };
  if (st === "shipped") {
    patch.carrier = String(b.carrier || "").slice(0, 30) || null; patch.tracking_number = String(b.tracking_number || "").trim().slice(0, 60) || null;
    patch.tracking_url = /^https:\/\//.test(String(b.tracking_url || "")) ? String(b.tracking_url) : patch.tracking_number && TRACK[patch.carrier] ? TRACK[patch.carrier] + encodeURIComponent(patch.tracking_number) : null;
    patch.shipped_at = new Date().toISOString();
  }
  if (st === "completed") patch.completed_at = new Date().toISOString();
  await db.from("st_orders").update(patch).eq("id", o.id);
  const c = cfg(s.settings), link = orderLink(o), first = esc(String(o.customer?.name || "").split(" ")[0]);
  if (b.notify !== false) {
    if (st === "shipped") await send([o.customer.email], `Your order #${o.number} has shipped`, box(`Good news, ${first}! Your order is on its way.`, `<p>Order <b>#${o.number}</b> from ${esc(s.name)} has shipped${patch.carrier ? " with " + esc(patch.carrier) : ""}.${patch.tracking_number ? `<br>Tracking number: <b>${esc(patch.tracking_number)}</b>` : ""}</p>${patch.tracking_url ? btn(patch.tracking_url, "Track your package") : link ? btn(link, "View your order") : ""}`), (await ownerEmails(s))[0]).catch(() => {});
    if (st === "ready_for_pickup") await send([o.customer.email], `Your order #${o.number} is ready for pickup`, box(`Your order is ready, ${first}!`, `<p>Order <b>#${o.number}</b> is ready to pick up${c.pickup.address ? ` at <b>${esc(c.pickup.address)}</b>` : ""}.</p>${c.pickup.instructions ? `<p>${esc(c.pickup.instructions)}</p>` : ""}${link ? btn(link, "View your order") : ""}`), (await ownerEmails(s))[0]).catch(() => {});
    if (st === "out_for_delivery") await send([o.customer.email], `Your order #${o.number} is out for delivery`, box(`It's on the way, ${first}!`, `<p>Order <b>#${o.number}</b> from ${esc(s.name)} is out for delivery to ${esc(addrText(o.address))}.</p>${link ? btn(link, "View your order") : ""}`), (await ownerEmails(s))[0]).catch(() => {});
  }
  return { ok: true };
}
async function doRefund(s: any, o: any, amt: number, restock: { line: number; qty: number }[], newStatus?: string) {
  const left = o.total_cents - o.refunded_cents;
  amt = Math.min(Math.max(Math.round(amt), 0), left);
  if (amt > 0) {
    if (!o.payment_intent) throw err("This order has no payment to refund.");
    await stripe("POST", "/refunds", { payment_intent: o.payment_intent, amount: amt, metadata: { order_id: o.id } }, s.stripe_account, `st-ref-${o.id}-${o.refunded_cents + amt}`);
  }
  const back = restock.map((r) => ({ l: o.items[r.line], q: Math.min(r.qty, o.items[r.line]?.qty || 0) })).filter((x) => x.l && !x.l.digital && x.q > 0).map((x) => ({ variant_id: x.l.variant_id, qty: x.q }));
  if (back.length && o.stock_applied) await db.rpc("st_move_stock", { p_store: s.id, p_lines: back });
  const full = o.refunded_cents + amt >= o.total_cents;
  await db.from("st_orders").update({ refunded_cents: o.refunded_cents + amt, ...(newStatus ? { status: newStatus } : full && amt > 0 ? { status: "refunded" } : {}) }).eq("id", o.id);
  return { amt, full, restocked: back.length > 0 };
}
async function refund(s: any, b: any) {
  const { data: o } = await db.from("st_orders").select("*").eq("id", String(b.order_id || "")).eq("store_id", s.id).single();
  if (!o || ["pending_payment", "expired"].includes(o.status)) throw err("This order isn't paid.");
  const amt = b.amount_cents == null ? o.total_cents - o.refunded_cents : parseInt(b.amount_cents) || 0;
  const r = await doRefund(s, o, amt, Array.isArray(b.restock) ? b.restock : [], b.cancel ? "cancelled" : undefined);
  if (r.amt && o.customer?.email) await send([o.customer.email], `Refund for order #${o.number} at ${s.name}`, box("Your refund is on the way", `<p>${esc(s.name)} refunded <b>${money(r.amt)}</b> for order #${o.number}${b.cancel ? " and cancelled the order" : ""}. It usually shows on your card in 5-10 business days.</p>`)).catch(() => {});
  return { ok: true, refunded_cents: r.amt, full: r.full, restocked: r.restocked };
}
async function returnDecide(s: any, b: any) {
  const { data: r } = await db.from("st_returns").select("*").eq("id", String(b.return_id || "")).eq("store_id", s.id).single();
  if (!r) throw err("Return not found");
  const { data: o } = await db.from("st_orders").select("*").eq("id", r.order_id).single();
  const note = String(b.note || "").slice(0, 1000), first = esc(String(o.customer?.name || "").split(" ")[0]), c = cfg(s.settings), owners = await ownerEmails(s);
  const list = (r.items || []).map((x: any) => { const l = o.items[x.line]; return l ? `${x.qty} &times; ${esc(l.name)}${l.variant ? " (" + esc(l.variant) + ")" : ""}` : ""; }).join("<br>");
  if (b.decision === "reject") {
    if (r.status !== "requested") throw err("This return was already handled.");
    await db.from("st_returns").update({ status: "rejected", owner_note: note || null, decided_at: new Date().toISOString() }).eq("id", r.id);
    await send([o.customer.email], `About your return for order #${o.number}`, box(`About your return, ${first}`, `<p>${esc(s.name)} wasn't able to accept this return:</p><p>${list}</p>${note ? `<p>${esc(note)}</p>` : ""}<p style="color:#6b6585;font-size:13px">Questions? Reply to this email.</p>`), owners[0]).catch(() => {});
    return { ok: true };
  }
  if (b.decision === "approve") {
    if (r.status !== "requested") throw err("This return was already handled.");
    await db.from("st_returns").update({ status: "approved", owner_note: note || null, decided_at: new Date().toISOString() }).eq("id", r.id);
    await send([o.customer.email], `Your return for order #${o.number} is approved`, box(`Your return is approved, ${first}`, `<p>${list}</p>${note ? `<p><b>Next steps:</b> ${esc(note)}</p>` : `<p>Please send the items back or bring them to the shop. Your refund goes out once they arrive.</p>`}${c.return_policy ? `<p style="color:#6b6585;font-size:13px">${esc(c.return_policy)}</p>` : ""}`), owners[0]).catch(() => {});
    return { ok: true };
  }
  if (b.decision === "refund") {
    if (!["requested", "approved"].includes(r.status)) throw err("This return was already handled.");
    const suggested = (r.items || []).reduce((t: number, x: any) => t + (o.items[x.line]?.unit_cents || 0) * x.qty, 0);
    const amt = b.amount_cents == null ? suggested : parseInt(b.amount_cents) || 0;
    const res = await doRefund(s, o, amt, b.restock === false ? [] : r.items);
    await db.from("st_returns").update({ status: "refunded", refund_cents: res.amt, restocked: res.restocked, owner_note: note || r.owner_note, decided_at: new Date().toISOString() }).eq("id", r.id);
    await send([o.customer.email], `Refund for your return (order #${o.number})`, box(`Your refund is on the way, ${first}`, `<p>${esc(s.name)} refunded <b>${money(res.amt)}</b> for:</p><p>${list}</p><p>It usually shows on your card in 5-10 business days.</p>`), owners[0]).catch(() => {});
    return { ok: true, refunded_cents: res.amt };
  }
  throw err("Unknown decision");
}

async function enableStore(req: Request, b: any) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  const { data: prof } = u?.user ? await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle() : { data: null };
  if (prof?.role !== "admin" || aalOf(jwt) !== "aal2") throw err("Admins only", 403);
  const { data: site } = await db.from("sites").select("id,client_id,repo,name,clients(business_name,email,phone)").eq("id", String(b.site_id || "")).single();
  if (!site) throw err("Site not found");
  const cl: any = (site as any).clients || {};
  let { data: s } = await db.from("st_stores").select("*").eq("site_id", site.id).maybeSingle();
  if (!s) s = (await db.from("st_stores").insert({ client_id: site.client_id, site_id: site.id, name: cl.business_name || site.name, settings: { phone: cl.phone || "", email: cl.email || "", notify_emails: [cl.email].filter(Boolean), shipping: { enabled: true, flat_cents: 0, free_over_cents: 0, tiers: [] }, tax_rate: 8.25, return_days: 30, low_stock: 3 } }).select().single()).data;
  else if (!s.active) await db.from("st_stores").update({ active: true }).eq("id", s.id);
  if (site.repo && Deno.env.get("GITHUB_TOKEN")) {
    const gh = (p: string, init: RequestInit = {}) => fetch("https://api.github.com" + p, { ...init, headers: { Authorization: `Bearer ${Deno.env.get("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" } }).then(async (r) => ({ ok: r.ok, j: await r.json().catch(() => ({})) }));
    const f = await gh(`/repos/${site.repo}/contents/site.config.json`);
    if (f.ok) {
      const conf = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(f.j.content).replace(/\n/g, "")), (c) => c.charCodeAt(0))));
      conf.addons = { ...(conf.addons || {}), store: { key: s.public_key, label: String(b.label || "Shop").slice(0, 30) } };
      const bytes = new TextEncoder().encode(JSON.stringify(conf, null, 2) + "\n"); let bin = ""; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
      const put = await gh(`/repos/${site.repo}/contents/site.config.json`, { method: "PUT", body: JSON.stringify({ message: "Turn on the online store", content: btoa(bin), sha: f.j.sha }) });
      if (!put.ok) return { ok: true, store_id: s.id, key: s.public_key, warning: "Store created, but the website page could not be switched on: " + (put.j?.message || "GitHub error") };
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
      case "catalog": return json(await catalog(b));
      case "quote": return json(await checkout({ ...b, dry: true }));
      case "checkout": return json(await checkout(b));
      case "status": return json(await status(b));
      case "download": return json(await download(b));
      case "return_request": return json(await returnRequest(b));
      case "login_start": return json(await loginStart(b));
      case "login_verify": return json(await loginVerify(b));
      case "me": return json(await me(b));
      case "enable": return json(await enableStore(req, b));
      case "sync_all": {
        if (!(await isCron(req))) return json({ error: "Not allowed" }, 401);
        const { data: pend } = await db.from("st_orders").select("*, st_stores(*)").eq("status", "pending_payment").not("stripe_session", "is", null).gte("created_at", new Date(Date.now() - 26 * 3600000).toISOString()).lte("created_at", new Date(Date.now() - 3 * 60000).toISOString()).limit(60);
        let paid = 0, expired = 0;
        for (const o of pend || []) { const f = await finalize(o, (o as any).st_stores).catch(() => o); if (f.status === "expired") expired++; else if (f.status !== "pending_payment") paid++; }
        await db.from("st_orders").update({ status: "expired" }).eq("status", "pending_payment").lt("created_at", new Date(Date.now() - 26 * 3600000).toISOString());
        return json({ ok: true, checked: (pend || []).length, paid, expired });
      }
    }
    // owner actions
    const s = await owner(req, b.store_id);
    switch (b.action) {
      case "connect": {
        const ret = /^https:\/\//.test(String(b.return_url || "")) ? String(b.return_url) : "https://websites.datasparktech.com/portal/store.html";
        let acct = s.stripe_account;
        if (!acct) {
          const { data: cl } = await db.from("clients").select("email").eq("id", s.client_id).single();
          const a = await stripe("POST", "/accounts", { controller: { stripe_dashboard: { type: "full" }, fees: { payer: "account" }, losses: { payments: "stripe" }, requirement_collection: "stripe" }, country: "US", email: cl?.email || undefined, business_profile: { name: s.name, mcc: "5999", product_description: "Online store orders" }, capabilities: { card_payments: { requested: true }, transfers: { requested: true } }, metadata: { store_id: s.id, client_id: s.client_id, kind: "store" } }, undefined, `st-acct-${s.id}`);
          acct = a.id; await db.from("st_stores").update({ stripe_account: acct }).eq("id", s.id);
        }
        const link = await stripe("POST", "/account_links", { account: acct, refresh_url: ret + (ret.includes("?") ? "&" : "?") + "stripe=refresh", return_url: ret + (ret.includes("?") ? "&" : "?") + "stripe=done", type: "account_onboarding" });
        return json({ ok: true, url: link.url });
      }
      case "connect_check": {
        if (!s.stripe_account) return json({ ok: true, connected: false });
        const a = await stripe("GET", `/accounts/${s.stripe_account}`);
        await db.from("st_stores").update({ charges_enabled: !!a.charges_enabled }).eq("id", s.id);
        return json({ ok: true, connected: true, charges_enabled: !!a.charges_enabled, details_submitted: !!a.details_submitted, requirements: a.requirements?.currently_due || [] });
      }
      case "stripe_dashboard": {
        if (!s.stripe_account) throw err("Connect Stripe first");
        return json({ ok: true, url: "https://dashboard.stripe.com/" }); // their own full Stripe Dashboard (they sign in there)
      }
      case "sync": {
        const { data: pend } = await db.from("st_orders").select("*").eq("store_id", s.id).eq("status", "pending_payment").not("stripe_session", "is", null).gte("created_at", new Date(Date.now() - 26 * 3600000).toISOString()).limit(30);
        let paid = 0; for (const o of pend || []) { const f = await finalize(o, s).catch(() => o); if (!["pending_payment", "expired"].includes(f.status)) paid++; }
        return json({ ok: true, paid });
      }
      case "fulfill": return json(await fulfill(s, b));
      case "refund": return json(await refund(s, b));
      case "return_decide": return json(await returnDecide(s, b));
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, (e as any).status || 400);
  }
});
