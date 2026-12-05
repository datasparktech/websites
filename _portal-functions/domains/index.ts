// DataSpark Domains: domain search, checkout and registration under the DataSpark brand (Dynadot reseller account).
// Public (domain.datasparktech.com):  search, create_order, create_cart_order (several domains, one payment), bundle_quote, bundle_order (domain + hosting + email, 15% off year one), confirm_session, config, cron_sync
// Public (transfers):                   transfer_order (paid transfer-in at the renewal price)
// Signed-in owners (client portal):    my_list, renew_checkout, transfer_code, owner_dns, forwarding, auto_renew, auto_renew_confirm
// Cron:                                 auto_renew_cron (charges saved cards 14 days before expiry, then renews)
// Admin (two-step verified):           admin_search, admin_register, sync, renew, set_ns, point_dns, auth_code, push, balance, orders, refund
// Prices: per extension in public.domain_prices (Admin > Prices > Domains): first year / each renewal year. PRICES below is
//         the starting table and the fallback if the database can't be read; the live table replaces it on each request.
//         If Dynadot's live cost ever rises above what the table allows, the first-year price moves up automatically.
//         A domain DataSpark buys for a client (admin_register) is billed at least $30/yr.
// Payment: Stripe Checkout session created on the server (price always recomputed here), confirmed with Stripe before registering.
// If registration fails after payment, the payment is refunded automatically, except when the Dynadot balance is too low:
// then the order waits as needs_manual (customer and owner emailed) and Admin > Orders > Retry finishes it. Older PayPal orders can still be refunded.
import { admin, cors, json, isCron, denied } from "./mini.ts";
import { stripe, cents, customerFor, stripeReady } from "./stripe.ts";

const db = admin();
const PP = Deno.env.get("PAYPAL_API") || "https://api-m.paypal.com";
// [first year, renewal per year] in USD. Dynadot cost Dec 2026 in the comment (register / renew).
const PRICES: Record<string, [number, number]> = { // fallback; loadPrices() replaces it with public.domain_prices
  com: [17.99, 17.99], // 11.62 / 11.62
  net: [12.99, 18.99], // 7.49 / 12.52
  org: [12.99, 17.99], // 7.99 / 11.64
  co: [9.99, 37.99], // 2.20 / 31.20
  us: [8.99, 12.99], // 4.30 / 6.96 (US presence required)
  io: [39.99, 64.99], // 28.89 / 53.50
  xyz: [4.99, 19.99], // 1.50 / 14.45
  info: [7.99, 28.99], // 3.99 / 22.69
  biz: [6.99, 24.99], // 1.50 / 18.93
  me: [6.99, 22.99], // 1.79 / 16.72
  dev: [18.99, 18.99], // 12.84 / 12.50 (HTTPS only)
  app: [19.99, 19.99], // 14.98 / 14.50 (HTTPS only)
  page: [16.99, 16.99], // 10.92 / 10.92
  pro: [7.99, 28.99], // 3.79 / 22.69
  llc: [16.99, 41.99], // 10.92 / 35.20
  online: [5.99, 35.99], // 2.50 / 29.64
  site: [5.99, 32.99], // 2.50 / 26.97
  website: [5.99, 27.99], // 2.50 / 21.62
  space: [5.99, 27.99], // 2.50 / 21.62
  shop: [5.99, 38.99], // 1.49 / 32.32
  store: [6.99, 49.99], // 2.50 / 43.02
  tech: [12.99, 59.99], // 6.64 / 52.65
  cloud: [7.99, 27.99], // 3.99 / 21.62
  blog: [7.99, 27.99], // 3.50 / 21.62
  club: [4.99, 21.99], // 1.50 / 15.96
  live: [5.99, 38.99], // 2.50 / 32.32
  life: [6.99, 41.99], // 2.50 / 35.53
  world: [6.99, 44.99], // 2.50 / 38.74
  agency: [7.99, 34.99], // 3.50 / 28.04
  studio: [17.99, 49.99], // 11.99 / 43.02
  design: [8.99, 55.99], // 3.00 / 48.37
  business: [6.99, 25.99], // 2.50 / 19.48
  company: [6.99, 25.99], // 2.50 / 19.48
  group: [10.99, 29.99], // 6.10 / 23.76
  services: [13.99, 41.99], // 8.78 / 35.53
  solutions: [7.99, 38.99], // 3.50 / 32.32
  consulting: [27.99, 52.99], // 21.62 / 45.16
  digital: [6.99, 41.99], // 2.50 / 35.53
  marketing: [10.99, 41.99], // 5.57 / 35.53
  media: [9.99, 48.99], // 4.50 / 41.95
  photography: [10.99, 39.99], // 5.57 / 33.39
  restaurant: [19.99, 69.99], // 13.06 / 60.14
  cafe: [9.99, 55.99], // 4.50 / 48.37
  salon: [16.99, 59.99], // 10.92 / 52.65
  fitness: [10.99, 41.99], // 5.57 / 35.53
  health: [8.99, 72.99], // 3.00 / 64.42
  construction: [13.99, 41.99], // 8.78 / 35.53
  events: [14.99, 59.99], // 9.85 / 53.72
  academy: [17.99, 52.99], // 11.99 / 45.16
  church: [11.99, 59.99], // 6.64 / 53.72
  homes: [4.99, 19.99], // 1.54 / 14.45
};
// Extensions offered next to the name a customer searches for.
const TLDS = ["com", "net", "org", "co", "us", "io", "xyz", "info", "biz", "online", "shop", "pro"];
const ADMIN_STD = 30;
// Bundle: domain (1 yr) + Business hosting (yearly) + Zoho mailbox(es) (yearly), 15% off the first payment only.
// Hosting = Hosting Business on the price list x 10 (yearly); mailbox price from the price list.
const BUNDLE = { host: 120, mailbox: 60, off: 15, maxMailboxes: 10, coupon: "BUNDLE15" }; // host/mailbox come from the price list
let pricesAt = 0;
async function loadPrices() {
  if (Date.now() - pricesAt < 30000) return;
  const [d, c] = await Promise.all([db.from("domain_prices").select("tld,first_year,renewal,active"), db.from("catalog").select("id,price").in("id", ["host_business", "mailbox"])]);
  if (!d.error && d.data?.length) {
    for (const k of Object.keys(PRICES)) delete PRICES[k];
    for (const r of d.data) if (r.active) PRICES[r.tld] = [Number(r.first_year), Number(r.renewal)];
  }
  for (const r of c.data || []) { if (r.id === "host_business") BUNDLE.host = Number(r.price) * 10; if (r.id === "mailbox") BUNDLE.mailbox = Number(r.price); }
  pricesAt = Date.now();
}
async function bundleCoupon() {
  try { await stripe("GET", `/coupons/${BUNDLE.coupon}`); }
  catch { try { await stripe("POST", "/coupons", { id: BUNDLE.coupon, percent_off: BUNDLE.off, duration: "once", name: "Bundle: 15% off first year" }, "coupon-bundle15"); } catch { /* created concurrently */ } }
  return BUNDLE.coupon;
}
function bundleQuote(q: { first: number; renew: number }, mailboxes: number, wp = false) {
  const items = [
    { label: wp ? "WordPress Hosting Business (1 year)" : "Website Hosting Business (1 year)", amount: BUNDLE.host, renews: BUNDLE.host },
    { label: `Zoho Mail business email, ${mailboxes} mailbox${mailboxes > 1 ? "es" : ""} (1 year)`, amount: BUNDLE.mailbox * mailboxes, renews: BUNDLE.mailbox * mailboxes },
    { label: "Domain registration (1 year)", amount: q.first, renews: q.renew },
  ];
  const list = r2(items.reduce((t, i) => t + i.amount, 0)), save = r2(list * BUNDLE.off / 100);
  return { items, list, save, total: r2(list - save), renews: r2(items.reduce((t, i) => t + i.renews, 0)), off: BUNDLE.off };
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: number) => "$" + n.toFixed(2);
const r2 = (n: number) => Math.round(n * 100) / 100;

// ---------- pricing ----------
const tldOf = (d: string) => d.slice(d.indexOf(".") + 1);
// Store price for a domain: { first, renew } or null when we don't sell that extension.
function storeQuote(domain: string, cost: number | null) {
  const p = PRICES[tldOf(domain)];
  if (!p || cost == null) return null;
  const first = Math.max(p[0], Math.ceil(cost + 4) - 0.01);
  return { first, renew: Math.max(p[1], first) };
}
const orderTotal = (q: { first: number; renew: number }, years: number) => r2(q.first + q.renew * (years - 1));
function adminPrice(domain: string, cost: number) { const p = PRICES[tldOf(domain)]; return p ? Math.max(ADMIN_STD, Math.ceil(p[1] + 10) - 0.01) : Math.max(ADMIN_STD, Math.ceil(cost + 15) - 0.01); }

// ---------- Dynadot (RESTful API v2, signed with the API secret) ----------
const DYN_BASE = "https://api.dynadot.com";
async function dyn(method: string, path: string, body?: unknown) {
  const key = (Deno.env.get("DYNADOT_API_KEY") || "").trim(), secret = (Deno.env.get("DYNADOT_API_SECRET") || "").trim();
  if (!key || !secret) throw new Error("Domain service is not configured yet (Dynadot key/secret)");
  const raw = body === undefined ? "" : JSON.stringify(body);
  const rid = crypto.randomUUID();
  const toSign = `${key}\n${path}\n${rid}\n${raw}`;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(toSign)))));
  const r = await fetch(DYN_BASE + path, {
    method, signal: AbortSignal.timeout(25000), body: raw || undefined,
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${key}`, "X-Request-ID": rid, "X-Signature": sig },
  });
  const t = await r.text();
  let j: any; try { j = JSON.parse(t); } catch { throw new Error(`Registrar returned ${r.status}`); }
  const code = Number(j.code ?? r.status);
  if (!r.ok || (code !== 200 && code !== 0 && code !== 201)) throw new Error(`${String(j.message || j.error || 'Registrar error')} (${r.status}/${code})`);
  return j.data ?? {};
}
const enc = encodeURIComponent;
// Legacy api3 commands (forwarding, transfers) that the RESTful API doesn't cover cleanly. Key-only, JSON format.
async function api3(command: string, params: Record<string, string>) {
  const key = (Deno.env.get("DYNADOT_API_KEY") || "").trim();
  if (!key) throw new Error("Domain service is not configured yet (Dynadot key)");
  const qs = new URLSearchParams({ key, command, ...params }).toString();
  const r = await fetch(`${DYN_BASE}/api3.json?${qs}`, { signal: AbortSignal.timeout(25000) });
  const j = await r.json().catch(() => ({}));
  const top: any = Object.values(j)[0] || {};
  const hdr = top.ResponseHeader || top[Object.keys(top).find((k) => /Header$/.test(k)) || ""] || top;
  const code = String(hdr.ResponseCode ?? hdr.SuccessCode ?? top.ResponseCode ?? "");
  if (code !== "0") throw new Error(String(hdr.Error || top.Error || hdr.Status || `Registrar error (${command})`));
  return top;
}
// Finish a paid order that needs the registrar (transfer-in or auto-renewal). Leaves it as needs_manual on failure.
async function finishOrder(ord: any) {
  try {
    if (ord.kind === "transfer") {
      await api3("transfer", { domain: ord.domain, auth: String(ord.auth_code || ""), currency: "USD" });
      await db.from("domain_orders").update({ status: "transfer_pending", error: null, auth_code: null }).eq("id", ord.id);
      const clientId = await linkClient(ord.email, ord.name, ord.address?.org || "").catch(() => null);
      await saveDomainRow({ domain: ord.domain, purchased_by: "client", registrar: "DataSpark Domains (Dynadot)", renewal_price: ord.renew_price ?? ord.price, auto_renew: false, status: "transferring", source: "store", customer_name: ord.name, customer_email: ord.email, order_id: ord.id, client_id: clientId });
      await sendEmail([ord.email], `Transfer started: ${ord.domain}`, wrap(`<p>Hi ${esc(ord.name.split(" ")[0])},</p><p>We've started moving <b>${esc(ord.domain)}</b> to DataSpark Domains. Your current registrar may email you to approve it; approving speeds things up. Transfers usually finish within 5 to 7 days, and your domain gets an extra year added.</p><p>Your website and email keep working during the move.</p>`), "", `dom-tr-ok-${ord.id}`);
      return { ok: true, status: "transfer_pending" };
    }
    if (ord.kind === "renew") {
      const d = await dyn("POST", `/restful/v2/domains/${enc(ord.domain)}/renew`, { duration: ord.years, currency: "usd" });
      const expires_on = msDate(d.expiration_date);
      await db.from("domain_orders").update({ status: "registered", registered_at: new Date().toISOString(), expires_on, error: null }).eq("id", ord.id);
      if (ord.domain_id) await db.from("domains").update({ expires_on, status: "active", synced_at: new Date().toISOString() }).eq("id", ord.domain_id);
      await sendEmail([ord.email], `${ord.domain} renewed automatically`, wrap(`<p>Hi ${esc(String(ord.name || "").split(" ")[0])},</p><p><b>${esc(ord.domain)}</b> was renewed automatically${expires_on ? ` and now runs until <b>${expires_on}</b>` : ""}. Charged: ${money(Number(ord.total))} to your saved card. You can turn auto-renew off any time in your portal.</p>`), "", `dom-ar-ok-${ord.id}`);
      return { ok: true, status: "registered", expires_on };
    }
    if (!ord.kind || ord.kind === "register") return await doRegister(ord);
    return { ok: false, error: "Nothing to finish" };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 300);
    await db.from("domain_orders").update({ status: "needs_manual", error: msg }).eq("id", ord.id);
    await sendEmail(["connect@datasparktech.com"], `Domain ${ord.kind} needs you: ${ord.domain}`, wrap(`<p>The customer paid ${money(Number(ord.total))} for a ${esc(ord.kind)} of <b>${esc(ord.domain)}</b>, but the registrar step failed:</p><p>${esc(msg)}</p><p>Fund Dynadot if needed, then open Admin → Domains → Orders and press <b>Retry</b>, or finish it by hand.</p>`), msg, `dom-manual-${ord.id}-${Date.now()}`);
    return { ok: true, status: "needs_manual" };
  }
}
async function dynBalance(): Promise<{ bal: number | null; str: string }> {
        const d = await dyn("GET", "/restful/v2/accounts/info");
        const str = JSON.stringify(d);
        let bal: number | null = null;
        const find = (o: any): void => { if (!o || typeof o !== "object" || bal != null) return; const list = o.balance_list || o.account_balance_list; if (Array.isArray(list)) { const u = list.find((x: any) => /usd/i.test(String(x.currency || ""))) || list[0]; if (u) bal = Number(u.amount ?? u.balance); } if (bal == null && (o.account_balance != null || o.balance != null) && typeof (o.account_balance ?? o.balance) !== "object") bal = Number(String(o.account_balance ?? o.balance).replace(/[^\d.]/g, "")); for (const v of Object.values(o)) find(v); };
        find(d);
        return { bal, str };
}
const msDate = (v: unknown) => { const n = Number(v || 0); return n ? new Date(n).toISOString().slice(0, 10) : null; };
const firstArray = (o: any): any[] => { if (Array.isArray(o)) return o; if (o && typeof o === "object") for (const v of Object.values(o)) if (Array.isArray(v)) return v as any[]; return []; };

const cleanName = (s: string) => String(s || "").toLowerCase().trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").replace(/\s+/g, "");
const validDomain = (d: string) => /^(?!-)[a-z0-9-]{1,63}(?<!-)\.[a-z]{2,24}(\.[a-z]{2})?$/.test(d);

async function checkOne(domain: string) {
  try {
    const d = await dyn("GET", `/restful/v2/domains/${enc(domain)}/search?show_price=true&currency=usd`);
    const available = d.available === true || String(d.available).toLowerCase() === "yes" || String(d.available) === "true";
    const pl = Array.isArray(d.price_list) ? d.price_list : [];
    const p = pl.find((x: any) => /usd/i.test(String(x.currency || "usd"))) || pl[0] || {};
    const m = String(p.registration_price ?? "").match(/([\d.]+)/);
    const cost = m ? Number(m[1]) : null;
    return { domain, available, cost, premium: String(d.premium || "").toLowerCase() === "yes" };
  } catch (e) {
    try {
      const key = (Deno.env.get("DYNADOT_API_KEY") || "").trim();
      const u = `https://api.dynadot.com/api3.json?key=${enc(key)}&command=search&domain0=${enc(domain)}&show_price=1&currency=USD`;
      const j = await (await fetch(u, { signal: AbortSignal.timeout(20000) })).json();
      const top = j.SearchResponse || {};
      if (String(top.ResponseCode) !== "0") throw new Error(String(top.Error || "legacy error"));
      const res = (top.SearchResults || [])[0] || {};
      const m = String(res.Price || "").match(/([\d.]+)/);
      return { domain, available: String(res.Available).toLowerCase() === "yes", cost: m ? Number(m[1]) : null, premium: false };
    } catch (e2) {
      return { domain, available: false, cost: null, error: `${(e as Error).message}; legacy: ${(e2 as Error).message}` };
    }
  }
}

async function search(q: string) {
  const raw = cleanName(q);
  if (!raw) throw new Error("Type a name to search");
  const base = raw.includes(".") ? raw.split(".")[0] : raw;
  const label = base.replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 63);
  if (!label) throw new Error("Use letters, numbers and hyphens only");
  const wanted = raw.includes(".") ? raw : `${label}.com`;
  const list = [wanted, ...TLDS.map((t) => `${label}.${t}`).filter((d) => d !== wanted)].filter(validDomain).slice(0, 12);
  const out = await Promise.all(list.map(checkOne));
  return out.map((r: any) => {
    const premium = r.available && (r.premium || (r.cost != null && r.cost >= 100));
    const q = storeQuote(r.domain, r.cost);
    const unsupported = !PRICES[tldOf(r.domain)];
    return { domain: r.domain, available: r.available && !!q && !premium, registrable: r.available && r.cost != null && !premium, premium, unsupported, price: q?.first ?? null, renew: q?.renew ?? null, cost: r.cost, error: r.error };
  });
}

function contactFrom(o: any) {
  const a = o.address || {};
  const digits = String(o.phone || "").replace(/\D/g, "");
  return {
    organization: a.org || "", name: o.name, email: o.email,
    phone_cc: digits.length > 10 ? digits.slice(0, digits.length - 10) : "1", phone_number: digits.slice(-10),
    address1: a.line1 || "", city: a.city || "", state: a.state || "", zip: a.zip || "", country: a.country || "US",
  };
}
async function createContact(o: any) {
  try { const d = await dyn("POST", "/restful/v2/contacts", { contact: contactFrom(o) }); return d.contact_id ? Number(d.contact_id) : null; } catch { return null; }
}

async function register(domain: string, years: number, contactId?: number | null) {
  const dom: Record<string, unknown> = { duration: years, privacy: "full" };
  if (contactId) { dom.registrant_contact_id = contactId; dom.admin_contact_id = contactId; dom.tech_contact_id = contactId; dom.billing_contact_id = contactId; }
  const d = await dyn("POST", `/restful/v2/domains/${enc(domain)}/register`, { domain: dom, currency: "usd" });
  return { expires_on: msDate(d.expiration_date) };
}

// ---------- PayPal ----------
async function ppToken() {
  const id = Deno.env.get("PAYPAL_CLIENT_ID"), secret = Deno.env.get("PAYPAL_CLIENT_SECRET");
  if (!id || !secret) throw new Error("Payments are not configured");
  const t = await fetch(`${PP}/v1/oauth2/token`, { method: "POST", headers: { Authorization: "Basic " + btoa(`${id}:${secret}`), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" }).then((r) => r.json());
  if (!t.access_token) throw new Error("Payment provider sign-in failed");
  return t.access_token as string;
}
async function pp(path: string, body?: unknown, idem?: string) {
  const tok = await ppToken();
  const r = await fetch(`${PP}${path}`, { method: "POST", headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json", ...(idem ? { "PayPal-Request-Id": idem } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.message || j.details?.[0]?.description || `PayPal ${r.status}`);
  return j;
}

// ---------- email ----------
async function sendEmail(to: string[], subject: string, html: string, text: string, idem: string) {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) return;
  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idem },
    body: JSON.stringify({ from: "DataSpark Domains <domains@datasparktech.com>", to, reply_to: "domains@datasparktech.com", subject, html, text }),
  }).catch(() => {});
}
const wrap = (inner: string) => `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1d1a2b;max-width:560px">${inner}<p style="margin:24px 0 0;color:#555;font-size:13px">DataSpark Domains · a service of DataSpark Tech LLC<br><a href="https://domain.datasparktech.com" style="color:#5B2EC9">domain.datasparktech.com</a> · reply to this email for help</p></div>`;

async function ipHash(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "0";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + "|domains"));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function requireAdmin(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).single();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  return prof?.role === "admin" && aal === "aal2" ? u.user : null;
}

async function saveDomainRow(row: Record<string, unknown>) {
  const { data: ex } = await db.from("domains").select("id").ilike("domain", String(row.domain)).maybeSingle();
  if (ex) await db.from("domains").update(row).eq("id", ex.id);
  else await db.from("domains").insert(row);
}

async function signedIn(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  const { data: prof } = await db.from("profiles").select("role,email").eq("id", u.user.id).single();
  const { data: cl } = await db.from("clients").select("id").eq("owner_user", u.user.id);
  const { data: mem } = await db.from("client_members").select("client_id,role").eq("user_id", u.user.id);
  const ids = [...(cl || []).map((c: any) => c.id), ...(mem || []).filter((m: any) => m.role !== "staff").map((m: any) => m.client_id)];
  return { id: u.user.id, email: String(prof?.email || u.user.email || "").toLowerCase(), clientIds: ids };
}
async function ownedDomain(w: any, domainId: string) {
  const { data: d } = await db.from("domains").select("*").eq("id", domainId).maybeSingle();
  if (!d) return null;
  if ((d.client_id && w.clientIds.includes(d.client_id)) || String(d.customer_email || "").toLowerCase() === w.email) return d;
  return null;
}
async function linkClient(email: string, name: string, org: string) {
  const { data: ex } = await db.from("clients").select("id").ilike("email", email).limit(1);
  if (ex?.[0]) return ex[0].id as string;
  const { data: prof } = await db.from("profiles").select("id").ilike("email", email).maybeSingle();
  const { data: c } = await db.from("clients").insert({ business_name: org || name || email, contact_name: name || null, email, status: "active", source: "domain store", owner_user: prof?.id || null }).select("id").single();
  return c?.id as string;
}

// Register one paid domain order. refundCents is what to give back if the registry refuses it
// (the order's share of what was actually paid, so promo discounts and carts refund correctly).
// The registrar refused because our Dynadot account balance is too low: keep the customer's payment and finish later.
const LOW_BALANCE = /insufficient|not enough|balance|fund|credit|payment required|top.?up/i;
async function registerPaid(ord: any, sess: any, refundCents: number) {
  try {
    return await doRegister(ord);
  } catch (e) {
    const msg = (e as Error).message;
    if (LOW_BALANCE.test(msg)) return await queueForFunding(ord, msg);
    return await failAndRefund(ord, sess, refundCents, msg);
  }
}
async function queueForFunding(ord: any, msg: string) {
  await db.from("domain_orders").update({ status: "needs_manual", error: ("Registrar balance too low: " + msg).slice(0, 300) }).eq("id", ord.id);
  await sendEmail(["connect@datasparktech.com"], `Domain order waiting for Dynadot funds: ${ord.domain}`, wrap(`<p>${esc(ord.name)} &lt;${esc(ord.email)}&gt; paid ${money(Number(ord.total))} for <b>${esc(ord.domain)}</b> (${ord.years} yr), but Dynadot refused the registration because the account balance is too low:</p><p>${esc(msg)}</p><p><b>To finish:</b> add funds in Dynadot, then open Admin &gt; Domains &gt; Orders and press <b>Retry</b> on this order. The customer was told it will be done within 1 business day. Register it soon: someone else could take the name.</p>`), "", `dom-fund-${ord.id}`);
  await sendEmail([ord.email], `We're finishing your registration: ${ord.domain}`, wrap(`<p>Hi ${esc(String(ord.name || "").split(" ")[0])},</p><p>Thanks, your payment for <b>${esc(ord.domain)}</b> went through. We're finishing the registration and will email you as soon as it's done, within 1 business day.</p><p>If for any reason we can't complete it, you'll get a full refund.</p>`), "", `dom-fundc-${ord.id}`);
  return { ok: true, status: "needs_manual", domain: ord.domain, error: "Payment received. We're finishing the registration and will email you within 1 business day." };
}
async function doRegister(ord: any) {
  {
    const contact = await createContact(ord);
    const reg = await register(ord.domain, ord.years, contact);
    await db.from("domain_orders").update({ status: "registered", registered_at: new Date().toISOString(), expires_on: reg.expires_on }).eq("id", ord.id);
    const clientId = await linkClient(ord.email, ord.name, ord.address?.org || "").catch(() => null);
    await saveDomainRow({
      domain: ord.domain, purchased_by: "client", registrar: "DataSpark Domains (Dynadot)", expires_on: reg.expires_on, registered_on: new Date().toISOString().slice(0, 10),
      renewal_price: ord.renew_price ?? ord.price, auto_renew: false, status: "active", source: "store", customer_name: ord.name, customer_email: ord.email, order_id: ord.id, synced_at: new Date().toISOString(), client_id: clientId,
    });
    if (clientId) await db.from("domain_orders").update({ client_id: clientId }).eq("id", ord.id);
    const wantsEmail = (ord.addons || []).length > 0;
    await db.from("leads").insert({
      source: wantsEmail ? "email_addon" : "domain_store", stage: "new", name: ord.name, email: ord.email, phone: ord.phone, website: ord.domain,
      message: `Bought ${ord.domain} on the domain store (${money(Number(ord.total))}).` + (wantsEmail ? ` Wants business email: ${ord.addons.map((a: any) => `${a.provider} x${a.users}`).join(", ")}.` : " Good prospect for a website build."),
      details: { order_id: ord.id, addons: ord.addons, cart_id: ord.cart_id || null },
    }).then(() => {}, () => {});
    const exp = reg.expires_on ? new Date(reg.expires_on + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
    await sendEmail([ord.email], `${ord.domain} is yours`, wrap(
      `<p>Hi ${esc(ord.name.split(" ")[0])},</p><p><b>${esc(ord.domain)}</b> is registered to you${exp ? ` until <b>${exp}</b>` : ""}. Order ${esc(ord.id.slice(0, 8))}.</p>` +
      `<p>WHOIS privacy is on at no extra cost. Manage it any time in your portal at <a href="https://websites.datasparktech.com/portal/#domains">websites.datasparktech.com/portal</a>: sign in with this email to renew it, change DNS, set up forwarding or get a transfer code. Need it pointed somewhere, a website built on it, or email set up? Just reply and our team will take care of it.</p>` +
      ((ord.addons || []).length ? `<p>You asked for business email (${esc(ord.addons.map((a: any) => a.provider).join(", "))}). We'll reply within one business day to set it up.</p>` : `<p>Want a website on it? Host one free at <a href="https://domain.datasparktech.com/hosting.html">domain.datasparktech.com/hosting</a>, or have us build one: <a href="https://websites.datasparktech.com/flash-sale.html">see the offer</a>.</p>`)),
      `${ord.domain} is registered to you${exp ? " until " + exp : ""}. Manage it at websites.datasparktech.com/portal.`, `dom-ok-${ord.id}`);
    await sendEmail(["connect@datasparktech.com"], `Domain sold: ${ord.domain} (${money(Number(ord.total))})`, wrap(
      `<p><b>${esc(ord.domain)}</b> registered for ${esc(ord.name)} &lt;${esc(ord.email)}&gt;, ${ord.years} yr, list ${money(Number(ord.total))}, our cost ~${money(Number(ord.cost || 0) * ord.years)}${ord.cart_id ? " (part of a cart)" : ""}.</p>` +
      ((ord.addons || []).length ? `<p><b>Wants business email:</b> ${esc(JSON.stringify(ord.addons))}</p>` : "")), "", `dom-admin-${ord.id}`);
    return { ok: true, status: "registered", domain: ord.domain, expires_on: reg.expires_on };
  }
}

async function failAndRefund(ord: any, sess: any, refundCents: number, msg: string) {
  {
    let refunded = false;
    const amount = Math.max(0, Math.round(refundCents));
    if (amount > 0) { try { await stripe("POST", "/refunds", { payment_intent: String(sess.payment_intent), amount }, `dom-ref-${ord.id}`); refunded = true; } catch { /* manual */ } }
    await db.from("domain_orders").update({ status: refunded ? "refunded" : "failed", error: msg.slice(0, 300) }).eq("id", ord.id);
    await sendEmail(["connect@datasparktech.com"], `Domain registration FAILED: ${ord.domain}`, wrap(`<p>${esc(msg)}</p><p>Customer: ${esc(ord.name)} &lt;${esc(ord.email)}&gt;. ${refunded ? `Refunded ${money(amount / 100)} automatically.` : "<b>Refund NOT issued automatically. Refund in Stripe.</b>"}</p>`), msg, `dom-fail-${ord.id}`);
    await sendEmail([ord.email], `We couldn't register ${ord.domain}`, wrap(`<p>Hi ${esc(ord.name.split(" ")[0])},</p><p>Your payment went through but the registry didn't accept the registration for <b>${esc(ord.domain)}</b>. ${refunded ? `We've refunded ${money(amount / 100)} for it; it can take a few days to show.` : "Our team will refund you within one business day."}</p><p>Reply to this email and we'll help you find another name.</p>`), "", `dom-failc-${ord.id}`);
    return { ok: false, status: refunded ? "refunded" : "failed", domain: ord.domain, refunded, error: `We couldn't register ${ord.domain}. ${refunded ? "You've been refunded for it." : "Our team will refund you."}` };
  }
}

const OWNER_ACTIONS = ["my_list", "renew_checkout", "transfer_code", "owner_dns", "forwarding", "auto_renew", "auto_renew_confirm"];

const ADMIN_ACTIONS = ["admin_search", "admin_register", "sync", "renew", "set_ns", "point_dns", "auth_code", "push", "balance", "orders", "refund", "retry_order"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const action = String(b.action || "");

  try {
    await loadPrices();
    // ================= PUBLIC =================
    if (action === "config") {
      return json({ ok: true, store_price: PRICES.com[0], prices: PRICES, tlds: TLDS, payments: stripeReady() ? "stripe" : null, ready: !!Deno.env.get("DYNADOT_API_KEY") });
    }

    if (action === "search") {
      const h = await ipHash(req);
      const since = new Date(Date.now() - 3600e3).toISOString();
      const { count } = await db.from("agent_log").select("id", { count: "exact", head: true }).eq("action", "domain_search").eq("detail->>ip", h).gte("created_at", since);
      if ((count || 0) > 60) return json({ error: "Too many searches. Try again in a few minutes." }, 429);
      await db.from("agent_log").insert({ action: "domain_search", detail: { ip: h, q: String(b.q || "").slice(0, 80) } }).then(() => {}, () => {});
      const results = (await search(String(b.q || ""))).map(({ cost: _c, registrable: _g, ...r }) => r);
      return json({ ok: true, results });
    }

    if (action === "create_order") {
      const domain = cleanName(b.domain), years = Math.min(10, Math.max(1, Number(b.years) || 1));
      const name = String(b.name || "").trim().slice(0, 100), email = String(b.email || "").trim().toLowerCase().slice(0, 200);
      if (!validDomain(domain)) return json({ error: "That domain name isn't valid" }, 400);
      if (!name || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return json({ error: "Add your name and a valid email" }, 400);
      if (!b.agree) return json({ error: "Please accept the terms" }, 400);
      if (!PRICES[tldOf(domain)]) return json({ error: `We don't sell .${tldOf(domain)} domains yet. Email connect@datasparktech.com and we'll get you a quote.` }, 400);
      const c = await checkOne(domain);
      if (!c.available || c.cost == null || c.cost >= 100 || (c as any).premium) return json({ error: "Sorry, that domain was just taken or needs a custom quote. Search again." }, 409);
      const quote = storeQuote(domain, c.cost)!, price = quote.first, total = orderTotal(quote, years);
      const addons = Array.isArray(b.addons) ? b.addons.slice(0, 3).map((a: any) => ({ kind: "email", provider: ["zoho", "google", "microsoft"].includes(a.provider) ? a.provider : "zoho", users: Math.min(50, Math.max(1, Number(a.users) || 1)) })) : [];
      const { data: ord, error } = await db.from("domain_orders").insert({
        domain, years, price, renew_price: quote.renew, total, cost: c.cost, addons, name, email, phone: String(b.phone || "").slice(0, 30),
        address: b.address && typeof b.address === "object" ? b.address : null, ip_hash: await ipHash(req),
      }).select("id").single();
      if (error) throw error;
      const sess = await stripe("POST", "/checkout/sessions", {
        mode: "payment", customer: await customerFor(email, name, { source: "domain_store" }),
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: cents(total), product_data: { name: `Domain registration: ${domain} (${years} yr)`, description: `Includes free WHOIS privacy. ${years > 1 ? `First year ${money(price)}, then ${money(quote.renew)}/yr. ` : ""}Renews at ${money(quote.renew)}/yr. Domain registrations are non-refundable.` } } }],
        metadata: { kind: "domain", order_id: ord.id, domain },
        payment_intent_data: { description: `DataSpark Domains - ${domain} (${years} yr)`, metadata: { kind: "domain", order_id: ord.id, domain }, statement_descriptor_suffix: "DOMAINS" },
        invoice_creation: { enabled: true }, allow_promotion_codes: true,
        success_url: `https://domain.datasparktech.com/domains.html?paid={CHECKOUT_SESSION_ID}`,
        cancel_url: `https://domain.datasparktech.com/domains.html?q=${encodeURIComponent(domain)}&cancelled=1`,
      }, `dom-sess-${ord.id}`);
      await db.from("domain_orders").update({ stripe_session_id: sess.id }).eq("id", ord.id);
      return json({ ok: true, order_id: ord.id, url: sess.url, total });
    }

    // ---------- bundle: domain + hosting + email ----------
    if (action === "bundle_quote") {
      const domain = cleanName(b.domain), mailboxes = Math.min(BUNDLE.maxMailboxes, Math.max(1, Number(b.mailboxes) || 1));
      if (!validDomain(domain)) return json({ error: "Enter a domain name, like yourbusiness.com" }, 400);
      if (!PRICES[tldOf(domain)]) return json({ error: `We don't sell .${tldOf(domain)} domains yet. Try .com, .net or .co.` }, 400);
      const c = await checkOne(domain);
      if (!c.available || c.cost == null || c.cost >= 100 || (c as any).premium) return json({ ok: true, domain, available: false });
      return json({ ok: true, domain, available: true, quote: bundleQuote(storeQuote(domain, c.cost)!, mailboxes, b.hosting_type === "wordpress") });
    }
    if (action === "bundle_order") {
      const domain = cleanName(b.domain), mailboxes = Math.min(BUNDLE.maxMailboxes, Math.max(1, Number(b.mailboxes) || 1)), wp = b.hosting_type === "wordpress";
      const name = String(b.name || "").trim().slice(0, 100), email = String(b.email || "").trim().toLowerCase().slice(0, 200), business = String(b.business || "").trim().slice(0, 160);
      const mailboxNames = String(b.mailbox_names || "").trim().slice(0, 300);
      if (!validDomain(domain)) return json({ error: "That domain name isn't valid" }, 400);
      if (!name || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return json({ error: "Add your name and a valid email" }, 400);
      if (!b.agree) return json({ error: "Please accept the terms" }, 400);
      if (!PRICES[tldOf(domain)]) return json({ error: `We don't sell .${tldOf(domain)} domains yet.` }, 400);
      const c = await checkOne(domain);
      if (!c.available || c.cost == null || c.cost >= 100 || (c as any).premium) return json({ error: "Sorry, that domain was just taken or needs a custom quote. Search again." }, 409);
      const dq = storeQuote(domain, c.cost)!, bq = bundleQuote(dq, mailboxes, wp);
      const bundle_id = crypto.randomUUID(), ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
      const { data: acct, error: he } = await db.from("hosting_accounts").insert({
        signup_ip: ip, email, name, business: business || null, type: wp ? "wordpress" : "static", tier: "business",
        plan_name: `${wp ? "WordPress" : "Website"} Hosting Business`, wholesale: wp ? 42 : 0, provider: wp ? "resellerspanel" : "cloudflare",
        billing_interval: "year", price: BUNDLE.host, domain, bundle_id,
      }).select("id").single();
      if (he) throw he;
      const addons = [{ kind: "email", provider: "zoho", users: mailboxes, domain, names: mailboxNames || null }];
      const { data: ord, error } = await db.from("domain_orders").insert({
        domain, years: 1, price: dq.first, renew_price: dq.renew, total: dq.first, cost: c.cost, addons, name, email, phone: String(b.phone || "").slice(0, 30),
        address: b.address && typeof b.address === "object" ? b.address : null, ip_hash: await ipHash(req), bundle_id,
      }).select("id").single();
      if (error) throw error;
      const meta = { kind: "bundle", bundle_id, hosting_id: acct.id, order_id: ord.id, domain, mailboxes: String(mailboxes), type: wp ? "wordpress" : "static" };
      const sess = await stripe("POST", "/checkout/sessions", {
        mode: "subscription", customer: await customerFor(email, business || name, { source: "bundle" }),
        line_items: [
          { quantity: 1, price_data: { currency: "usd", unit_amount: cents(BUNDLE.host), recurring: { interval: "year" }, product_data: { name: bq.items[0].label.replace(" (1 year)", ""), description: "Renews yearly. Free SSL." } } },
          { quantity: mailboxes, price_data: { currency: "usd", unit_amount: cents(BUNDLE.mailbox), recurring: { interval: "year" }, product_data: { name: "Zoho Mail business email (per mailbox)", description: `you@${domain}. Renews yearly. We set it up for you.` } } },
          { quantity: 1, price_data: { currency: "usd", unit_amount: cents(dq.first), product_data: { name: `Domain registration: ${domain} (1 yr)`, description: `Free WHOIS privacy. Renews at ${money(dq.renew)}/yr. Non-refundable once registered.` } } },
        ],
        discounts: [{ coupon: await bundleCoupon() }],
        subscription_data: { metadata: meta, description: `DataSpark bundle for ${domain}: hosting + ${mailboxes} mailbox${mailboxes > 1 ? "es" : ""}` },
        metadata: meta, billing_address_collection: "required", phone_number_collection: { enabled: true }, customer_update: { address: "auto", name: "auto" },
        success_url: `https://domain.datasparktech.com/bundle.html?paid={CHECKOUT_SESSION_ID}`,
        cancel_url: `https://domain.datasparktech.com/bundle.html?q=${encodeURIComponent(domain)}&cancelled=1`,
      }, `dom-bundle-${bundle_id}`);
      await db.from("domain_orders").update({ stripe_session_id: sess.id }).eq("id", ord.id);
      await db.from("hosting_accounts").update({ stripe_session_id: sess.id }).eq("id", acct.id);
      return json({ ok: true, url: sess.url, total: bq.total });
    }

    if (action === "create_cart_order") {
      const name = String(b.name || "").trim().slice(0, 100), email = String(b.email || "").trim().toLowerCase().slice(0, 200);
      if (!name || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return json({ error: "Add your name and a valid email" }, 400);
      if (!b.agree) return json({ error: "Please accept the terms" }, 400);
      const seen = new Set<string>();
      const want = (Array.isArray(b.items) ? b.items : []).map((x: any) => ({ domain: cleanName(x.domain), years: Math.min(10, Math.max(1, Number(x.years) || 1)) }))
        .filter((x: any) => validDomain(x.domain) && !seen.has(x.domain) && seen.add(x.domain)).slice(0, 10);
      if (!want.length) return json({ error: "Your cart is empty" }, 400);
      const bad = want.find((x: any) => !PRICES[tldOf(x.domain)]);
      if (bad) return json({ error: `We don't sell .${tldOf(bad.domain)} domains yet. Remove ${bad.domain} from your cart.` }, 400);
      const checks = await Promise.all(want.map((x: any) => checkOne(x.domain)));
      const gone = checks.filter((c: any) => !c.available || c.cost == null || c.cost >= 100 || c.premium).map((c: any) => c.domain);
      if (gone.length) return json({ error: `${gone.join(", ")} ${gone.length > 1 ? "are" : "is"} no longer available. Remove ${gone.length > 1 ? "them" : "it"} and try again.`, unavailable: gone }, 409);
      const addons = Array.isArray(b.addons) ? b.addons.slice(0, 3).map((a: any) => ({ kind: "email", provider: ["zoho", "google", "microsoft"].includes(a.provider) ? a.provider : "zoho", users: Math.min(50, Math.max(1, Number(a.users) || 1)), domain: cleanName(a.domain || want[0].domain) })) : [];
      const cart_id = crypto.randomUUID(), ip = await ipHash(req);
      const rows = want.map((x: any, i: number) => {
        const q = storeQuote(x.domain, checks[i].cost)!;
        return { domain: x.domain, years: x.years, price: q.first, renew_price: q.renew, total: orderTotal(q, x.years), cost: checks[i].cost, addons: addons.filter((a: any) => a.domain === x.domain), name, email,
          phone: String(b.phone || "").slice(0, 30), address: b.address && typeof b.address === "object" ? b.address : null, ip_hash: ip, cart_id };
      });
      const { data: ords, error } = await db.from("domain_orders").insert(rows).select("id,domain,years,price,renew_price,total");
      if (error) throw error;
      const sum = r2(ords.reduce((t: number, o: any) => t + Number(o.total), 0));
      const sess = await stripe("POST", "/checkout/sessions", {
        mode: "payment", customer: await customerFor(email, name, { source: "domain_store" }),
        line_items: ords.map((o: any) => ({ quantity: 1, price_data: { currency: "usd", unit_amount: cents(Number(o.total)), product_data: { name: `Domain registration: ${o.domain} (${o.years} yr)`, description: `Includes free WHOIS privacy. Renews at ${money(Number(o.renew_price))}/yr. Non-refundable once registered.` } } })),
        metadata: { kind: "domain", cart_id, order_id: ords[0].id, domains: ords.map((o: any) => o.domain).join(",").slice(0, 450) },
        payment_intent_data: { description: `DataSpark Domains - ${ords.length} domains`, metadata: { kind: "domain", cart_id }, statement_descriptor_suffix: "DOMAINS" },
        invoice_creation: { enabled: true }, allow_promotion_codes: true,
        success_url: `https://domain.datasparktech.com/domains.html?paid={CHECKOUT_SESSION_ID}`,
        cancel_url: `https://domain.datasparktech.com/domains.html?cancelled=1&cart=1`,
      }, `dom-cart-${cart_id}`);
      await db.from("domain_orders").update({ stripe_session_id: sess.id }).eq("cart_id", cart_id);
      return json({ ok: true, url: sess.url, total: sum, cart_id });
    }

    if (action === "transfer_order") {
      const domain = cleanName(b.domain), auth = String(b.auth_code || "").trim().slice(0, 64);
      const name = String(b.name || "").trim().slice(0, 100), email = String(b.email || "").trim().toLowerCase().slice(0, 200);
      if (!validDomain(domain)) return json({ error: "That domain name isn't valid" }, 400);
      if (!auth || auth.length < 4) return json({ error: "Enter the transfer (authorization) code from your current registrar" }, 400);
      if (!name || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return json({ error: "Add your name and a valid email" }, 400);
      if (!b.agree) return json({ error: "Please accept the terms" }, 400);
      const p = PRICES[tldOf(domain)];
      if (!p) return json({ error: `We can't transfer .${tldOf(domain)} domains yet. Email connect@datasparktech.com and we'll help.` }, 400);
      const total = p[1]; // a transfer adds one year at the renewal price
      const { data: ord, error } = await db.from("domain_orders").insert({ kind: "transfer", domain, years: 1, price: total, renew_price: p[1], total, name, email, phone: String(b.phone || "").slice(0, 30), auth_code: auth, ip_hash: await ipHash(req) }).select("id").single();
      if (error) throw error;
      const sess = await stripe("POST", "/checkout/sessions", {
        mode: "payment", customer: await customerFor(email, name, { source: "domain_store" }),
        line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: cents(total), product_data: { name: `Domain transfer: ${domain} (+1 year)`, description: `Includes one extra year and free WHOIS privacy. Then ${money(p[1])}/yr.` } } }],
        metadata: { kind: "domain", order_id: ord.id, domain, transfer: "yes" },
        payment_intent_data: { description: `DataSpark Domains transfer - ${domain}`, metadata: { kind: "domain", order_id: ord.id }, statement_descriptor_suffix: "DOMAINS" },
        invoice_creation: { enabled: true }, allow_promotion_codes: true,
        success_url: `https://domain.datasparktech.com/transfer.html?paid={CHECKOUT_SESSION_ID}`,
        cancel_url: `https://domain.datasparktech.com/transfer.html?q=${encodeURIComponent(domain)}&cancelled=1`,
      }, `dom-tsess-${ord.id}`);
      await db.from("domain_orders").update({ stripe_session_id: sess.id }).eq("id", ord.id);
      return json({ ok: true, url: sess.url, total });
    }

    if (action === "confirm_session") {
      const sid = String(b.session_id || "");
      if (!/^cs_/.test(sid)) return json({ error: "Bad session" }, 400);
      const sess = await stripe("GET", `/checkout/sessions/${sid}`);
      if (sess.metadata?.cart_id) {
        const { data: items } = await db.from("domain_orders").select("*").eq("cart_id", sess.metadata.cart_id).eq("stripe_session_id", sid).order("created_at");
        if (!items?.length) return json({ error: "Order not found" }, 404);
        const listTotal = items.reduce((t: number, o: any) => t + cents(Number(o.total)), 0);
        const summary = () => items.map((o: any) => ({ domain: o.domain, status: o.status, expires_on: o.expires_on }));
        if (items.every((o: any) => o.status !== "created")) return json({ ok: true, cart: true, status: items.some((o: any) => o.status === "paid") ? "processing" : "done", results: summary() });
        if (sess.payment_status !== "paid" || Number(sess.amount_subtotal ?? sess.amount_total) + 1 < listTotal) return json({ ok: false, status: "unpaid", error: "Payment was not completed" }, 402);
        const ratio = (sess.amount_total || 0) / Math.max(1, listTotal);
        await db.from("payments").upsert({ source: "stripe", event_type: "checkout.session.completed", paypal_id: sess.id, amount: (sess.amount_total || 0) / 100, status: "paid", method: "card", paid_on: new Date().toISOString().slice(0, 10), note: `Domain store cart: ${items.map((o: any) => o.domain).join(", ")} - ${items[0].email}`, raw: sess }, { onConflict: "source,paypal_id,event_type", ignoreDuplicates: true }).then(() => {}, () => {});
        for (let i = 0; i < items.length; i++) {
          const { data: claimed } = await db.from("domain_orders").update({ status: "paid", stripe_payment_intent: sess.payment_intent }).eq("id", items[i].id).eq("status", "created").select("*");
          if (!claimed?.length) continue;
          const r = await registerPaid(claimed[0], sess, cents(Number(claimed[0].total)) * ratio);
          items[i] = { ...claimed[0], status: r.status, expires_on: (r as any).expires_on || null };
        }
        return json({ ok: true, cart: true, status: "done", results: summary() });
      }
      const { data: ord0 } = await db.from("domain_orders").select("*").eq("stripe_session_id", sid).maybeSingle();
      if (!ord0 || sess.metadata?.order_id !== ord0.id) return json({ error: "Order not found" }, 404);
      if (ord0.status === "registered") return json({ ok: true, status: "registered", renewed: ord0.kind === "renew", domain: ord0.domain, expires_on: ord0.expires_on });
      if (["transfer_pending", "needs_manual"].includes(ord0.status)) return json({ ok: true, status: ord0.status, kind: ord0.kind, domain: ord0.domain });
      if (["refunded", "failed"].includes(ord0.status)) return json({ ok: false, status: ord0.status, domain: ord0.domain, error: ord0.status === "refunded" ? "We couldn't complete this order, and you've been refunded in full." : "We couldn't complete this order. Our team will refund you." });
      if (sess.payment_status !== "paid" || Number(sess.amount_subtotal ?? sess.amount_total) + 1 < cents(Number(ord0.total))) return json({ ok: false, status: "unpaid", error: "Payment was not completed" }, 402);
      // claim the order atomically so the webhook and the browser can't both register it
      const { data: claimed } = await db.from("domain_orders").update({ status: "paid", stripe_payment_intent: sess.payment_intent }).eq("id", ord0.id).eq("status", "created").select("*");
      if (!claimed?.length) return json({ ok: true, status: "processing", domain: ord0.domain });
      const ord = claimed[0];
      const capture = { id: String(sess.payment_intent), stripe: true };
      if (ord.kind === "transfer") {
        await db.from("payments").upsert({ source: "stripe", event_type: "checkout.session.completed", paypal_id: sess.id, amount: (sess.amount_total || 0) / 100, status: "paid", method: "card", paid_on: new Date().toISOString().slice(0, 10), note: `Domain transfer: ${ord.domain} - ${ord.email}` }, { onConflict: "source,paypal_id,event_type", ignoreDuplicates: true }).then(() => {}, () => {});
        await sendEmail(["connect@datasparktech.com"], `Domain transfer paid: ${ord.domain} (${money(Number(ord.total))})`, wrap(`<p>${esc(ord.name)} &lt;${esc(ord.email)}&gt; paid to transfer <b>${esc(ord.domain)}</b>.</p>`), "", `dom-tr-paid-${ord.id}`);
        const r = await finishOrder(ord);
        if (r.status === "needs_manual") await sendEmail([ord.email], `We're processing your transfer: ${ord.domain}`, wrap(`<p>Hi ${esc(ord.name.split(" ")[0])},</p><p>Thanks, your payment for transferring <b>${esc(ord.domain)}</b> went through. Our team is submitting the transfer and will email you within one business day. Nothing changes on your website or email in the meantime.</p>`), "", `dom-tr-wait-${ord.id}`);
        return json({ ok: true, status: r.status, kind: "transfer", domain: ord.domain });
      }
      if (ord.kind === "renew") {
        await db.from("payments").upsert({ source: "stripe", client_id: ord.client_id, event_type: "checkout.session.completed", paypal_id: sess.id, amount: (sess.amount_total || 0) / 100, status: "paid", method: "card", paid_on: new Date().toISOString().slice(0, 10), note: `Domain renewal: ${ord.domain} (${ord.years} yr)`, raw: sess }, { onConflict: "source,paypal_id,event_type", ignoreDuplicates: true }).then(() => {}, () => {});
        try {
          const d = await dyn("POST", `/restful/v2/domains/${enc(ord.domain)}/renew`, { duration: ord.years, currency: "usd" });
          const expires_on = msDate(d.expiration_date);
          await db.from("domain_orders").update({ status: "registered", registered_at: new Date().toISOString(), expires_on }).eq("id", ord.id);
          if (ord.domain_id) await db.from("domains").update({ expires_on, status: "active", synced_at: new Date().toISOString() }).eq("id", ord.domain_id);
          const exp = expires_on ? new Date(expires_on + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
          await sendEmail([ord.email], `${ord.domain} is renewed`, wrap(`<p>Hi ${esc(ord.name.split(" ")[0])},</p><p><b>${esc(ord.domain)}</b> is renewed${exp ? ` until <b>${exp}</b>` : ""}. Paid: ${money(Number(ord.total))}.</p><p>Thanks for staying with DataSpark Domains.</p>`), "", `dom-renok-${ord.id}`);
          await sendEmail(["connect@datasparktech.com"], `Domain renewed: ${ord.domain} (${money(Number(ord.total))})`, wrap(`<p>${esc(ord.domain)} renewed ${ord.years} yr for ${esc(ord.email)}.</p>`), "", `dom-renadm-${ord.id}`);
          return json({ ok: true, status: "registered", renewed: true, domain: ord.domain, expires_on });
        } catch (e) {
          const msg = (e as Error).message; let refunded = false;
          try { await stripe("POST", "/refunds", { payment_intent: capture.id }, `dom-ref-${ord.id}`); refunded = true; } catch { /* manual */ }
          await db.from("domain_orders").update({ status: refunded ? "refunded" : "failed", error: msg.slice(0, 300) }).eq("id", ord.id);
          await sendEmail(["connect@datasparktech.com"], `Domain RENEWAL failed: ${ord.domain}`, wrap(`<p>${esc(msg)}</p><p>${refunded ? "Refunded automatically." : "<b>Refund in Stripe.</b>"} Renew it by hand in Dynadot if possible.</p>`), msg, `dom-renfail-${ord.id}`);
          return json({ error: `We couldn't renew the domain right now. ${refunded ? "You've been refunded in full." : "Our team will sort it out."} We'll email you.`, refunded }, 502);
        }
      }
      if (ord.bundle_id) {
        // subscription checkout: the charge belongs to the first invoice; the hosting side records the payment
        if (!sess.payment_intent && sess.invoice) { try { const inv = await stripe("GET", `/invoices/${sess.invoice}`); sess.payment_intent = inv.payment_intent; } catch { /* refund by hand */ } }
      } else await db.from("payments").upsert({ source: "stripe", event_type: "checkout.session.completed", paypal_id: sess.id, amount: (sess.amount_total || 0) / 100, status: "paid", method: "card", paid_on: new Date().toISOString().slice(0, 10), note: `Domain store: ${ord.domain} (${ord.years} yr) - ${ord.email}`, raw: sess }, { onConflict: "source,paypal_id,event_type", ignoreDuplicates: true }).then(() => {}, () => {});
      const r = await registerPaid(ord, sess, cents(Number(ord.total)) * ((sess.amount_total || 0) / Math.max(1, sess.amount_subtotal || sess.amount_total || 1)));
      return r.ok ? json(r) : json({ error: r.error, refunded: r.refunded }, 502);
    }

    // daily auto-renew: charge saved cards 14 days before expiry, then renew (at most every 12 hours)
    if (action === "auto_renew_cron") {
      if (!(await isCron(req))) return denied();
      const since = new Date(Date.now() - 12 * 3600e3).toISOString();
      const { count } = await db.from("agent_log").select("id", { count: "exact", head: true }).eq("action", "domain_autorenew_cron").gte("created_at", since);
      if ((count || 0) > 0) return json({ ok: true, skipped: true });
      await db.from("agent_log").insert({ action: "domain_autorenew_cron", detail: {} });
      // low registrar balance: warn the owner (once a day) before paid orders start waiting
      try {
        const { bal } = await dynBalance();
        if (bal != null && bal < 25) await sendEmail(["connect@datasparktech.com"], `Dynadot balance is low: $${bal.toFixed(2)}`, wrap(`<p>Your Dynadot account has <b>$${bal.toFixed(2)}</b>. A .com costs about $11 to register, so new domain orders will start waiting for you once it runs out (customers keep their payment and are told it will be done within 1 business day).</p><p>Add funds in Dynadot, then retry any waiting orders in Admin &gt; Domains &gt; Orders.</p>`), "", `dyn-low-${new Date().toISOString().slice(0, 10)}`);
      } catch { /* best effort */ }
      const soon = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
      const { data: due } = await db.from("domains").select("*").eq("auto_renew", true).eq("source", "store").not("auto_renew_pm", "is", null).lte("expires_on", soon).in("status", ["active", "expiring"]);
      let charged = 0, failed = 0;
      for (const d of due || []) {
        if (d.auto_renewed_for === d.expires_on) continue;
        const price = Number(d.renewal_price || PRICES[tldOf(d.domain)]?.[1] || PRICES.com[1]);
        const { data: ord } = await db.from("domain_orders").insert({ kind: "renew", domain_id: d.id, client_id: d.client_id, domain: d.domain, years: 1, price, total: price, name: d.customer_name || d.customer_email, email: d.customer_email }).select("*").single();
        try {
          const pi = await stripe("POST", "/payment_intents", { amount: cents(price), currency: "usd", customer: d.auto_renew_customer, payment_method: d.auto_renew_pm, off_session: true, confirm: true, description: `DataSpark Domains auto-renewal - ${d.domain}`, metadata: { kind: "domain", order_id: ord.id, domain: d.domain, auto_renew: "yes" } }, `dom-ar-${d.id}-${d.expires_on}`);
          if (pi.status !== "succeeded") throw new Error(`Payment ${pi.status}`);
          await db.from("domains").update({ auto_renewed_for: d.expires_on }).eq("id", d.id);
          await db.from("domain_orders").update({ status: "paid", stripe_payment_intent: pi.id }).eq("id", ord.id);
          await db.from("payments").insert({ source: "stripe", client_id: d.client_id, event_type: "payment_intent.succeeded", paypal_id: pi.id, amount: price, status: "paid", method: "card", paid_on: new Date().toISOString().slice(0, 10), note: `Domain auto-renewal: ${d.domain}` }).then(() => {}, () => {});
          await finishOrder({ ...ord, status: "paid" });
          charged++;
        } catch (e) {
          failed++;
          await db.from("domain_orders").update({ status: "failed", error: (e as Error).message.slice(0, 300) }).eq("id", ord.id);
          await db.from("domains").update({ auto_renewed_for: d.expires_on }).eq("id", d.id);
          await sendEmail([d.customer_email], `Action needed: renew ${d.domain}`, wrap(`<p>We tried to renew <b>${esc(d.domain)}</b> automatically, but your saved card was declined. It expires on <b>${esc(d.expires_on)}</b>. Renew it in your portal: <a href="https://websites.datasparktech.com/portal/#domains">websites.datasparktech.com/portal</a>.</p>`), "", `dom-ar-fail-${d.id}-${d.expires_on}`);
        }
      }
      return json({ ok: true, due: (due || []).length, charged, failed });
    }

    // nightly expiry sync (read-only, at most every 6 hours)
    if (action === "cron_sync") {
      if (!(await isCron(req))) return denied();
      const since = new Date(Date.now() - 6 * 3600e3).toISOString();
      const { count } = await db.from("agent_log").select("id", { count: "exact", head: true }).eq("action", "domain_cron_sync").gte("created_at", since);
      if ((count || 0) > 0) return json({ ok: true, skipped: true });
      await db.from("agent_log").insert({ action: "domain_cron_sync", detail: {} });
      let synced = 0;
      try {
        for (let page = 1; page <= 20; page++) {
          const d = await dyn("GET", `/restful/v2/domains?page=${page}&page_size=100`);
          const arr = firstArray(d);
          for (const x of arr) {
            const name = String(x.domain_name || x.Name || "").toLowerCase(); if (!name) continue;
            const expires_on = msDate(x.expiration_date); if (!expires_on) continue;
            const status = expires_on < new Date().toISOString().slice(0, 10) ? "expired" : "active";
            const { data: ex } = await db.from("domains").select("id,status,expires_on").ilike("domain", name).maybeSingle();
            if (ex && ex.status !== "transferred" && (ex.expires_on !== expires_on || (ex.status !== status && ex.status !== "expiring"))) { await db.from("domains").update({ expires_on, status: ex.expires_on !== expires_on ? "active" : status, synced_at: new Date().toISOString() }).eq("id", ex.id); synced++; }
          }
          const more = d.pagination_result?.has_next_page ?? d.has_next_page;
          if (more === false || arr.length < 100) break;
        }
      } catch (e) { return json({ ok: false, error: (e as Error).message }); }
      return json({ ok: true, synced });
    }

    // ================= SIGNED-IN DOMAIN OWNERS =================
    if (OWNER_ACTIONS.includes(action)) {
      const w = await signedIn(req);
      if (!w) return json({ error: "Please sign in again." }, 401);
      if (action === "my_list") {
        const ors = [`customer_email.ilike.${w.email}`]; if (w.clientIds.length) ors.push(`client_id.in.(${w.clientIds.join(",")})`);
        const { data } = await db.from("domains").select("id,domain,purchased_by,source,expires_on,registered_on,status,renewal_price,auto_renew,auto_renew_pm,nameservers,url_forward,email_forwards").or(ors.join(",")).order("domain");
        const today = Date.now();
        return json({ ok: true, domains: (data || []).map(({ auto_renew_pm, ...d }: any) => ({ ...d, card_saved: !!auto_renew_pm, self_service: d.source === "store", transfer_ready: d.registered_on ? today - new Date(d.registered_on + "T12:00:00Z").getTime() > 60 * 864e5 : false })) });
      }
      const d = await ownedDomain(w, String(b.domain_id || ""));
      if (!d) return json({ error: "Domain not found on your account" }, 404);
      if (d.source !== "store") return json({ error: "This domain is managed by our team. Open a request and we'll take care of it." }, 400);
      if (action === "renew_checkout") {
        const years = Math.min(5, Math.max(1, Number(b.years) || 1));
        const price = Number(d.renewal_price || PRICES[tldOf(d.domain)]?.[1] || PRICES.com[1]), total = r2(price * years);
        const { data: ord, error } = await db.from("domain_orders").insert({ kind: "renew", domain_id: d.id, client_id: d.client_id, domain: d.domain, years, price, total, name: d.customer_name || w.email, email: w.email }).select("id").single();
        if (error) throw error;
        const sess = await stripe("POST", "/checkout/sessions", {
          mode: "payment", customer: await customerFor(w.email, d.customer_name || undefined, { source: "domain_store" }),
          line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: cents(total), product_data: { name: `Domain renewal: ${d.domain} (${years} yr)`, description: "Renewals are non-refundable once processed." } } }],
          metadata: { kind: "domain", order_id: ord.id, domain: d.domain, renew: "yes" },
          payment_intent_data: { description: `DataSpark Domains renewal - ${d.domain} (${years} yr)`, metadata: { kind: "domain", order_id: ord.id }, statement_descriptor_suffix: "DOMAINS" },
          invoice_creation: { enabled: true },
          success_url: `https://websites.datasparktech.com/portal/?renewed={CHECKOUT_SESSION_ID}#domains`, cancel_url: `https://websites.datasparktech.com/portal/#domains`,
        }, `dom-rsess-${ord.id}`);
        await db.from("domain_orders").update({ stripe_session_id: sess.id }).eq("id", ord.id);
        return json({ ok: true, url: sess.url, total });
      }
      if (action === "transfer_code") {
        if (d.registered_on && Date.now() - new Date(d.registered_on + "T12:00:00Z").getTime() < 60 * 864e5) return json({ error: "Domains can be transferred 60 days after registration (a registry rule)." }, 400);
        const x = await dyn("GET", `/restful/v2/domains/${enc(d.domain)}/transfer_auth_code?unlock_domain_for_transfer=true`);
        await db.from("activity").insert({ client_id: d.client_id, action: "domain_transfer_code", detail: { domain: d.domain, by: w.email } }).then(() => {}, () => {});
        await sendEmail(["connect@datasparktech.com"], `Transfer code requested: ${d.domain}`, wrap(`<p>${esc(w.email)} requested the transfer code for ${esc(d.domain)} in the portal.</p>`), "", `dom-tc-${d.id}-${new Date().toISOString().slice(0, 10)}`);
        return json({ ok: true, auth_code: x.auth_code, note: "The domain is unlocked. Give this code to your new registrar to start the transfer." });
      }
      if (action === "forwarding") {
        const mode = String(b.mode || "");
        if (mode === "url") {
          let url = String(b.url || "").trim();
          if (!/^https?:\/\//i.test(url)) url = "https://" + url;
          try { const u = new URL(url); if (!/\./.test(u.hostname)) throw 0; } catch { return json({ error: "Enter a full web address, like https://facebook.com/yourpage" }, 400); }
          await api3("set_forwarding", { domain: d.domain, forward_url: url, is_temp: b.temporary ? "yes" : "no" });
          await db.from("domains").update({ url_forward: url }).eq("id", d.id);
          await db.from("activity").insert({ client_id: d.client_id, action: "domain_forwarding", detail: { domain: d.domain, url, by: w.email } }).then(() => {}, () => {});
          return json({ ok: true, url_forward: url });
        }
        if (mode === "email") {
          const list = (Array.isArray(b.aliases) ? b.aliases : []).slice(0, 10).map((a: any) => ({ user: String(a.user || "").trim().toLowerCase(), to: String(a.to || "").trim().toLowerCase() }))
            .filter((a: any) => /^([a-z0-9._+-]{1,64}|\*)$/.test(a.user) && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(a.to));
          if (!list.length) return json({ error: "Add at least one address, like info → you@gmail.com" }, 400);
          const params: Record<string, string> = { domain: d.domain, forward_type: "forward" };
          list.forEach((a: any, i: number) => { params[`username${i}`] = a.user; params[`exist_email${i}`] = a.to; });
          await api3("set_email_forward", params);
          await db.from("domains").update({ email_forwards: list }).eq("id", d.id);
          await db.from("activity").insert({ client_id: d.client_id, action: "domain_email_forwarding", detail: { domain: d.domain, count: list.length, by: w.email } }).then(() => {}, () => {});
          return json({ ok: true, email_forwards: list, note: "Each forwarding address gets a verification email. Click the link in it to start receiving mail." });
        }
        return json({ error: "Unknown forwarding type" }, 400);
      }
      if (action === "auto_renew") {
        if (!b.on) { await db.from("domains").update({ auto_renew: false }).eq("id", d.id); return json({ ok: true, auto_renew: false }); }
        const customer = await customerFor(w.email, d.customer_name || undefined, { source: "domain_store" });
        const sess = await stripe("POST", "/checkout/sessions", {
          mode: "setup", customer, currency: "usd", payment_method_types: ["card"],
          metadata: { kind: "domain_autorenew", domain_id: d.id },
          setup_intent_data: { metadata: { kind: "domain_autorenew", domain_id: d.id }, description: `Auto-renew card for ${d.domain}` },
          success_url: `https://websites.datasparktech.com/portal/?autorenew={CHECKOUT_SESSION_ID}#domains`, cancel_url: `https://websites.datasparktech.com/portal/#domains`,
        });
        return json({ ok: true, url: sess.url });
      }
      if (action === "auto_renew_confirm") {
        const sid = String(b.session_id || "");
        if (!/^cs_/.test(sid)) return json({ error: "Bad session" }, 400);
        const sess = await stripe("GET", `/checkout/sessions/${sid}`, { "expand[]": "setup_intent" });
        if (sess.metadata?.domain_id !== d.id || sess.setup_intent?.status !== "succeeded") return json({ error: "Card wasn't saved. Try again." }, 400);
        const pm = String(sess.setup_intent.payment_method);
        await db.from("domains").update({ auto_renew: true, auto_renew_pm: pm, auto_renew_customer: String(sess.customer) }).eq("id", d.id);
        return json({ ok: true, auto_renew: true });
      }
      if (action === "owner_dns") {
        const mode = String(b.mode || "");
        if (mode === "nameservers") {
          const ns: string[] = (Array.isArray(b.ns) ? b.ns : String(b.ns || "").split(/[\s,]+/)).map((x: string) => x.trim().toLowerCase()).filter((x: string) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x)).slice(0, 13);
          if (ns.length < 2) return json({ error: "Enter at least two nameservers" }, 400);
          await dyn("PUT", `/restful/v2/domains/${enc(d.domain)}/nameservers`, { nameserver_list: ns });
          await db.from("domains").update({ nameservers: ns }).eq("id", d.id);
          return json({ ok: true, nameservers: ns });
        }
        if (mode === "records") {
          const recs = Array.isArray(b.records) ? b.records.slice(0, 20) : [];
          const main: any[] = [], sub: any[] = [];
          for (const r of recs) {
            const type = String(r.type || "").toLowerCase(), host = String(r.host || "@").trim().toLowerCase(), val = String(r.value || "").trim();
            if (!["a", "aaaa", "cname", "txt", "mx"].includes(type) || !val || val.length > 255) continue;
            if (type === "a" && !/^\d{1,3}(\.\d{1,3}){3}$/.test(val)) return json({ error: `"${val}" isn't a valid IPv4 address` }, 400);
            const rec: any = { record_type: type, record_value1: val };
            if (type === "mx") rec.record_value2 = String(Number(r.priority) || 10);
            if (host === "@" || host === "") { if (type === "cname") return json({ error: "The root (@) can't be a CNAME. Use an A record, or point www and we'll forward the root." }, 400); main.push(rec); }
            else if (/^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/.test(host)) sub.push({ ...rec, sub_host: host });
          }
          if (!main.length && !sub.length) return json({ error: "Add at least one valid record" }, 400);
          await dyn("POST", `/restful/v2/domains/${enc(d.domain)}/records`, { dns_main_list: main, dns_sub_list: sub, add_dns_to_current_setting: !!b.keep_existing });
          await db.from("activity").insert({ client_id: d.client_id, action: "domain_dns_changed", detail: { domain: d.domain, by: w.email, records: recs.length } }).then(() => {}, () => {});
          return json({ ok: true });
        }
        return json({ error: "Unknown DNS change" }, 400);
      }
    }

    // ================= ADMIN =================
    if (!ADMIN_ACTIONS.includes(action)) return json({ error: "Unknown action" }, 400);
    const user = await requireAdmin(req);
    if (!user) return json({ error: "Admins only (with two-step verification)" }, 403);

    if (action === "admin_search") return json({ ok: true, results: (await search(String(b.q || ""))).map((r) => ({ ...r, available: r.registrable, price: r.cost != null ? adminPrice(r.domain, r.cost) : null })) });

    if (action === "admin_register") {
      const domain = cleanName(b.domain), years = Math.min(10, Math.max(1, Number(b.years) || 1));
      if (!validDomain(domain)) return json({ error: "Invalid domain" }, 400);
      const c = await checkOne(domain);
      if (!c.available || c.cost == null) return json({ error: "Not available" }, 409);
      if (c.cost >= 100 && !b.confirm_premium) return json({ error: `Premium domain (${money(c.cost)}/yr cost). Confirm to buy.` }, 409);
      const reg = await register(domain, years, null);
      const price = b.bill_price != null && b.bill_price !== "" ? Number(b.bill_price) : adminPrice(domain, c.cost);
      await saveDomainRow({ domain, client_id: b.client_id || null, site_id: b.site_id || null, purchased_by: "dataspark", registrar: "DataSpark Domains (Dynadot)", expires_on: reg.expires_on, registered_on: new Date().toISOString().slice(0, 10), renewal_price: price, auto_renew: true, status: "active", source: "admin", synced_at: new Date().toISOString() });
      if (b.log_expense !== false) {
        await db.from("expenses").insert({ description: `Domain: ${domain} (${years} yr)`, vendor: "Dynadot", category: "domain", amount: c.cost, client_id: b.client_id || null, frequency: "yearly", start_date: new Date().toISOString().slice(0, 10), next_due: reg.expires_on, auto_renew: true, status: "active" }).then(() => {}, () => {});
      }
      return json({ ok: true, domain, expires_on: reg.expires_on, cost: c.cost, bill: price });
    }

    if (action === "sync") {
      const all: any[] = [];
      for (let page = 1; page <= 20; page++) {
        const d = await dyn("GET", `/restful/v2/domains?page=${page}&page_size=100`);
        const arr = firstArray(d);
        all.push(...arr);
        const more = d.pagination_result?.has_next_page ?? d.has_next_page;
        if (more === false || arr.length < 100) break;
      }
      let added = 0, updated = 0;
      for (const d of all) {
        const name = String(d.domain_name || d.Name || "").toLowerCase(); if (!name) continue;
        const expires_on = msDate(d.expiration_date), regd = Number(d.registration_date || 0);
        const status = expires_on && expires_on < new Date().toISOString().slice(0, 10) ? "expired" : "active";
        const { data: ex } = await db.from("domains").select("id,status").ilike("domain", name).maybeSingle();
        const patch: any = { expires_on, registrar: "DataSpark Domains (Dynadot)", synced_at: new Date().toISOString(), auto_renew: String(d.renew_option || "").toLowerCase().includes("auto") };
        if (regd) patch.registered_on = new Date(regd).toISOString().slice(0, 10);
        if (ex) { if (ex.status !== "transferred") patch.status = status; await db.from("domains").update(patch).eq("id", ex.id); updated++; }
        else { await db.from("domains").insert({ ...patch, domain: name, purchased_by: "dataspark", status, source: "sync", renewal_price: ADMIN_STD }); added++; }
      }
      return json({ ok: true, total: all.length, added, updated });
    }

    if (action === "renew") {
      const domain = cleanName(b.domain), years = Math.min(10, Math.max(1, Number(b.years) || 1));
      const d = await dyn("POST", `/restful/v2/domains/${enc(domain)}/renew`, { duration: years, currency: "usd" });
      const expires_on = msDate(d.expiration_date);
      if (expires_on) await db.from("domains").update({ expires_on, status: "active", synced_at: new Date().toISOString() }).ilike("domain", domain);
      return json({ ok: true, expires_on });
    }

    if (action === "set_ns") {
      const domain = cleanName(b.domain);
      const ns: string[] = (Array.isArray(b.ns) ? b.ns : String(b.ns || "").split(/[\s,]+/)).map((x: string) => x.trim().toLowerCase()).filter(Boolean).slice(0, 13);
      if (ns.length < 2) return json({ error: "Enter at least two nameservers" }, 400);
      await dyn("PUT", `/restful/v2/domains/${enc(domain)}/nameservers`, { nameserver_list: ns });
      await db.from("domains").update({ nameservers: ns }).ilike("domain", domain);
      return json({ ok: true, nameservers: ns });
    }

    if (action === "point_dns") {
      const domain = cleanName(b.domain), target = String(b.target || "vercel");
      const main: any[] = [], sub: any[] = [];
      if (target === "vercel") { main.push({ record_type: "a", record_value1: "76.76.21.21" }); sub.push({ sub_host: "www", record_type: "cname", record_value1: "cname.vercel-dns.com" }); }
      else if (target === "github") { ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"].forEach((ip) => main.push({ record_type: "a", record_value1: ip })); sub.push({ sub_host: "www", record_type: "cname", record_value1: String(b.github_host || "datasparktech.github.io") }); }
      else if (target === "custom") { if (!/^\d+\.\d+\.\d+\.\d+$/.test(String(b.ip || ""))) return json({ error: "Enter a valid IPv4 address" }, 400); main.push({ record_type: "a", record_value1: String(b.ip) }); if (b.www) sub.push({ sub_host: "www", record_type: "cname", record_value1: String(b.www) }); }
      else return json({ error: "Unknown target" }, 400);
      if (b.mx === "zoho") [["mx.zoho.com", "10"], ["mx2.zoho.com", "20"], ["mx3.zoho.com", "50"]].forEach(([h, p]) => main.push({ record_type: "mx", record_value1: h, record_value2: p }));
      if (b.mx === "google") main.push({ record_type: "mx", record_value1: "smtp.google.com", record_value2: "1" });
      await dyn("POST", `/restful/v2/domains/${enc(domain)}/records`, { dns_main_list: main, dns_sub_list: sub, add_dns_to_current_setting: false });
      return json({ ok: true });
    }

    if (action === "auth_code") {
      const d = await dyn("GET", `/restful/v2/domains/${enc(cleanName(b.domain))}/transfer_auth_code?unlock_domain_for_transfer=true`);
      return json({ ok: true, auth_code: d.auth_code });
    }

    if (action === "push") {
      const domain = cleanName(b.domain), u = String(b.username || "").trim();
      if (!u) return json({ error: "Enter the client's Dynadot username" }, 400);
      await dyn("POST", `/restful/v2/domains/${enc(domain)}/push`, { receiver_push_username: u });
      return json({ ok: true, status: "sent" });
    }

    if (action === "balance") {
      try {
        const { bal, str } = await dynBalance();
        return json({ ok: true, balance: bal, note: bal == null ? str.slice(0, 200) : undefined });
      } catch (e) { return json({ ok: true, balance: null, note: (e as Error).message }); }
    }

    if (action === "orders") {
      const { data } = await db.from("domain_orders").select("*").order("created_at", { ascending: false }).limit(100);
      return json({ ok: true, orders: data || [] });
    }

    if (action === "retry_order") {
      const { data: ord } = await db.from("domain_orders").select("*").eq("id", b.id).single();
      if (!ord || ord.status !== "needs_manual") return json({ error: "Only orders waiting for a manual finish can be retried" }, 400);
      return json(await finishOrder(ord));
    }

    if (action === "refund") {
      const { data: ord } = await db.from("domain_orders").select("*").eq("id", b.id).single();
      if (ord?.stripe_payment_intent) await stripe("POST", "/refunds", { payment_intent: ord.stripe_payment_intent }, `dom-ref-${ord.id}`);
      else if (ord?.paypal_capture_id) await pp(`/v2/payments/captures/${ord.paypal_capture_id}/refund`, {}, `dom-ref-${ord.id}`);
      else return json({ error: "No payment to refund" }, 400);
      await db.from("domain_orders").update({ status: "refunded" }).eq("id", ord.id);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});
