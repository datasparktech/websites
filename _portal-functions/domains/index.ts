// DataSpark Domains: domain search, checkout and registration under the DataSpark brand (Dynadot reseller account).
// Public (domain.datasparktech.com):  search, create_order, capture_order, config
// Admin (two-step verified):           admin_search, admin_register, sync, renew, set_ns, point_dns, auth_code, push, balance, orders, refund
// Prices: a customer buying on the store pays $19.99/yr (.com and other standard TLDs).
//         a domain DataSpark buys for a client (admin_register) is billed at $30/yr.
// Payment: PayPal order created and captured on the server, the price is always recomputed here.
// If registration fails after payment, the PayPal capture is refunded automatically.
import { admin, cors, json } from "./mini.ts";

const db = admin();
const DYN = "https://api.dynadot.com/api3.json";
const PP = Deno.env.get("PAYPAL_API") || "https://api-m.paypal.com";
const TLDS = ["com", "net", "org", "co", "us", "info", "biz", "io"];
const STORE_STD = 19.99, ADMIN_STD = 30;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: number) => "$" + n.toFixed(2);
const r2 = (n: number) => Math.round(n * 100) / 100;

// ---------- pricing ----------
export function storePrice(cost: number) { return cost <= 15 ? STORE_STD : Math.ceil(cost + 10) - 0.01; }
export function adminPrice(cost: number) { return cost <= 15 ? ADMIN_STD : Math.ceil(cost + 15) - 0.01; }

// ---------- Dynadot ----------
async function dyn(command: string, params: Record<string, string | number> = {}) {
  const key = Deno.env.get("DYNADOT_API_KEY");
  if (!key) throw new Error("Domain service is not configured yet (DYNADOT_API_KEY)");
  const u = new URL(DYN);
  u.searchParams.set("key", key); u.searchParams.set("command", command);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
  const r = await fetch(u, { signal: AbortSignal.timeout(25000) });
  const t = await r.text();
  let j: any; try { j = JSON.parse(t); } catch { throw new Error("Registrar returned an unexpected response"); }
  const top = j[Object.keys(j)[0]] || {};
  const code = String(top.ResponseCode ?? top.ResponseHeader?.ResponseCode ?? "0");
  if (code !== "0" || /error|fail/i.test(String(top.Status || ""))) {
    throw new Error(String(top.Error || top.ResponseHeader?.Error || top.Status || "Registrar error"));
  }
  return top;
}

const cleanName = (s: string) => String(s || "").toLowerCase().trim().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").replace(/\s+/g, "");
const validDomain = (d: string) => /^(?!-)[a-z0-9-]{1,63}(?<!-)\.[a-z]{2,24}(\.[a-z]{2})?$/.test(d);

async function checkOne(domain: string) {
  try {
    const top = await dyn("search", { domain0: domain, show_price: 1, currency: "USD" });
    const res = (top.SearchResults || [])[0] || {};
    const available = String(res.Available || "").toLowerCase() === "yes";
    const m = String(res.Price || "").match(/([\d.]+)/);
    const cost = m ? Number(m[1]) : null;
    return { domain, available, cost };
  } catch (e) {
    return { domain, available: false, cost: null, error: (e as Error).message };
  }
}

async function search(q: string, priceFn: (c: number) => number) {
  const raw = cleanName(q);
  if (!raw) throw new Error("Type a name to search");
  const base = raw.includes(".") ? raw.split(".")[0] : raw;
  const label = base.replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "").slice(0, 63);
  if (!label) throw new Error("Use letters, numbers and hyphens only");
  const wanted = raw.includes(".") ? raw : `${label}.com`;
  const list = [wanted, ...TLDS.map((t) => `${label}.${t}`).filter((d) => d !== wanted)].filter(validDomain).slice(0, 9);
  const out = await Promise.all(list.map(checkOne));
  return out.map((r) => ({
    domain: r.domain,
    available: r.available && r.cost != null && r.cost < 100,
    premium: r.available && r.cost != null && r.cost >= 100,
    price: r.cost != null ? priceFn(r.cost) : null,
    cost: r.cost,
    error: (r as any).error,
  }));
}

async function createContact(o: any) {
  try {
    const a = o.address || {};
    const digits = String(o.phone || "").replace(/\D/g, "");
    const top = await dyn("create_contact", {
      name: o.name, email: o.email, organization: a.org || "",
      phonecc: digits.length > 10 ? digits.slice(0, digits.length - 10) : "1", phonenum: digits.slice(-10) || "0000000000",
      address1: a.line1 || "", city: a.city || "", state: a.state || "", zip: a.zip || "", country: a.country || "US",
    });
    return String(top.CreateContactContent?.ContactId || top.ContactId || "") || null;
  } catch { return null; }
}

async function register(domain: string, years: number, contactId?: string | null) {
  const p: Record<string, string | number> = { domain, duration: years, currency: "USD" };
  if (contactId) { p.registrant_contact = contactId; }
  const top = await dyn("register", p);
  const exp = Number(top.Expiration || 0);
  return { expires_on: exp ? new Date(exp).toISOString().slice(0, 10) : null };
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
const wrap = (inner: string) => `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1d1a2b;max-width:560px">${inner}<p style="margin:24px 0 0;color:#555;font-size:13px">DataSpark Domains · a service of DataSpark Tech LLC<br><a href="https://domain.datasparktech.com" style="color:#0b6e4f">domain.datasparktech.com</a> · reply to this email for help</p></div>`;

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

const ADMIN_ACTIONS = ["admin_search", "admin_register", "sync", "renew", "set_ns", "point_dns", "auth_code", "push", "balance", "orders", "refund"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const action = String(b.action || "");

  try {
    // ================= PUBLIC =================
    if (action === "config") {
      return json({ ok: true, store_price: STORE_STD, tlds: TLDS, paypal_client_id: Deno.env.get("PAYPAL_CLIENT_ID") || null, ready: !!Deno.env.get("DYNADOT_API_KEY") });
    }

    if (action === "search") {
      const h = await ipHash(req);
      const since = new Date(Date.now() - 3600e3).toISOString();
      const { count } = await db.from("agent_log").select("id", { count: "exact", head: true }).eq("action", "domain_search").eq("detail->>ip", h).gte("created_at", since);
      if ((count || 0) > 60) return json({ error: "Too many searches. Try again in a few minutes." }, 429);
      await db.from("agent_log").insert({ action: "domain_search", detail: { ip: h, q: String(b.q || "").slice(0, 80) } }).then(() => {}, () => {});
      const results = (await search(String(b.q || ""), storePrice)).map(({ cost: _c, ...r }) => r);
      return json({ ok: true, results });
    }

    if (action === "create_order") {
      const domain = cleanName(b.domain), years = Math.min(10, Math.max(1, Number(b.years) || 1));
      const name = String(b.name || "").trim().slice(0, 100), email = String(b.email || "").trim().toLowerCase().slice(0, 200);
      if (!validDomain(domain)) return json({ error: "That domain name isn't valid" }, 400);
      if (!name || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) return json({ error: "Add your name and a valid email" }, 400);
      if (!b.agree) return json({ error: "Please accept the terms" }, 400);
      const c = await checkOne(domain);
      if (!c.available || c.cost == null || c.cost >= 100) return json({ error: "Sorry, that domain was just taken or needs a custom quote. Search again." }, 409);
      const price = storePrice(c.cost), total = r2(price * years);
      const addons = Array.isArray(b.addons) ? b.addons.slice(0, 3).map((a: any) => ({ kind: "email", provider: ["zoho", "google", "microsoft"].includes(a.provider) ? a.provider : "zoho", users: Math.min(50, Math.max(1, Number(a.users) || 1)) })) : [];
      const { data: ord, error } = await db.from("domain_orders").insert({
        domain, years, price, total, cost: c.cost, addons, name, email, phone: String(b.phone || "").slice(0, 30),
        address: b.address && typeof b.address === "object" ? b.address : null, ip_hash: await ipHash(req),
      }).select("id").single();
      if (error) throw error;
      const o = await pp("/v2/checkout/orders", {
        intent: "CAPTURE",
        purchase_units: [{ reference_id: ord.id, custom_id: `DOM-${ord.id}`, description: `Domain registration: ${domain} (${years} yr)`.slice(0, 127), amount: { currency_code: "USD", value: total.toFixed(2) } }],
        application_context: { brand_name: "DataSpark Domains", shipping_preference: "NO_SHIPPING", user_action: "PAY_NOW" },
      }, `dom-create-${ord.id}`);
      await db.from("domain_orders").update({ paypal_order_id: o.id }).eq("id", ord.id);
      return json({ ok: true, order_id: ord.id, paypal_order_id: o.id, total });
    }

    if (action === "capture_order") {
      const { data: ord } = await db.from("domain_orders").select("*").eq("paypal_order_id", String(b.paypal_order_id || "")).maybeSingle();
      if (!ord) return json({ error: "Order not found" }, 404);
      if (ord.status === "registered") return json({ ok: true, status: "registered", domain: ord.domain, expires_on: ord.expires_on });
      if (ord.status !== "created") return json({ error: `This order is ${ord.status}` }, 409);
      const cap = await pp(`/v2/checkout/orders/${ord.paypal_order_id}/capture`, {}, `dom-cap-${ord.id}`);
      const capture = cap.purchase_units?.[0]?.payments?.captures?.[0];
      if (cap.status !== "COMPLETED" || !capture || Number(capture.amount?.value) + 0.001 < Number(ord.total)) {
        return json({ error: "Payment was not completed" }, 402);
      }
      await db.from("domain_orders").update({ status: "paid", paypal_capture_id: capture.id }).eq("id", ord.id);

      try {
        const contact = await createContact(ord);
        const reg = await register(ord.domain, ord.years, contact);
        await db.from("domain_orders").update({ status: "registered", registered_at: new Date().toISOString(), expires_on: reg.expires_on }).eq("id", ord.id);
        await saveDomainRow({
          domain: ord.domain, purchased_by: "client", registrar: "DataSpark Domains (Dynadot)", expires_on: reg.expires_on, registered_on: new Date().toISOString().slice(0, 10),
          renewal_price: ord.price, auto_renew: false, status: "active", source: "store", customer_name: ord.name, customer_email: ord.email, order_id: ord.id, synced_at: new Date().toISOString(),
        });
        const wantsEmail = (ord.addons || []).length > 0;
        await db.from("leads").insert({
          source: wantsEmail ? "email_addon" : "domain_store", stage: "new", name: ord.name, email: ord.email, phone: ord.phone, website: ord.domain,
          message: `Bought ${ord.domain} on the domain store (${money(Number(ord.total))}).` + (wantsEmail ? ` Wants business email: ${ord.addons.map((a: any) => `${a.provider} x${a.users}`).join(", ")}.` : " Good prospect for a website build."),
          details: { order_id: ord.id, addons: ord.addons },
        }).then(() => {}, () => {});
        const exp = reg.expires_on ? new Date(reg.expires_on + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "";
        await sendEmail([ord.email], `${ord.domain} is yours`, wrap(
          `<p>Hi ${esc(ord.name.split(" ")[0])},</p><p><b>${esc(ord.domain)}</b> is registered to you${exp ? ` until <b>${exp}</b>` : ""}. Paid: ${money(Number(ord.total))} (order ${esc(ord.id.slice(0, 8))}).</p>` +
          `<p>WHOIS privacy is on at no extra cost. Need it pointed somewhere, a website built on it, or email set up? Just reply and our team will take care of it.</p>` +
          ((ord.addons || []).length ? `<p>You asked for business email (${esc(ord.addons.map((a: any) => a.provider).join(", "))}). We'll reply within one business day to set it up.</p>` : `<p>Want a website on it? Our builds start at $99 during the flash sale: <a href="https://websites.datasparktech.com/flash-sale.html">see the offer</a>.</p>`)),
          `${ord.domain} is registered to you${exp ? " until " + exp : ""}. Paid ${money(Number(ord.total))}. Reply for help with DNS, a website or email.`, `dom-ok-${ord.id}`);
        await sendEmail(["connect@datasparktech.com"], `Domain sold: ${ord.domain} (${money(Number(ord.total))})`, wrap(
          `<p><b>${esc(ord.domain)}</b> registered for ${esc(ord.name)} &lt;${esc(ord.email)}&gt;, ${ord.years} yr, paid ${money(Number(ord.total))}, our cost ~${money(Number(ord.cost || 0) * ord.years)}.</p>` +
          ((ord.addons || []).length ? `<p><b>Wants business email:</b> ${esc(JSON.stringify(ord.addons))}</p>` : "")), "", `dom-admin-${ord.id}`);
        return json({ ok: true, status: "registered", domain: ord.domain, expires_on: reg.expires_on });
      } catch (e) {
        const msg = (e as Error).message;
        let refunded = false;
        try { await pp(`/v2/payments/captures/${capture.id}/refund`, {}, `dom-ref-${ord.id}`); refunded = true; } catch { /* manual */ }
        await db.from("domain_orders").update({ status: refunded ? "refunded" : "failed", error: msg.slice(0, 300) }).eq("id", ord.id);
        await sendEmail(["connect@datasparktech.com"], `Domain registration FAILED: ${ord.domain}`, wrap(`<p>${esc(msg)}</p><p>Customer: ${esc(ord.name)} &lt;${esc(ord.email)}&gt;. ${refunded ? "PayPal refund issued automatically." : "<b>Refund NOT issued automatically. Refund in PayPal.</b>"}</p>`), msg, `dom-fail-${ord.id}`);
        await sendEmail([ord.email], `We couldn't register ${ord.domain}`, wrap(`<p>Hi ${esc(ord.name.split(" ")[0])},</p><p>Your payment went through but the registry didn't accept the registration for <b>${esc(ord.domain)}</b>. ${refunded ? "We've refunded you in full; it can take a few days to show." : "Our team will refund you in full within one business day."}</p><p>Reply to this email and we'll help you find another name.</p>`), "", `dom-failc-${ord.id}`);
        return json({ error: `We couldn't register the domain. ${refunded ? "You've been refunded in full." : "Our team will refund you."}`, refunded }, 502);
      }
    }

    // ================= ADMIN =================
    if (!ADMIN_ACTIONS.includes(action)) return json({ error: "Unknown action" }, 400);
    const user = await requireAdmin(req);
    if (!user) return json({ error: "Admins only (with two-step verification)" }, 403);

    if (action === "admin_search") return json({ ok: true, results: await search(String(b.q || ""), adminPrice) });

    if (action === "admin_register") {
      const domain = cleanName(b.domain), years = Math.min(10, Math.max(1, Number(b.years) || 1));
      if (!validDomain(domain)) return json({ error: "Invalid domain" }, 400);
      const c = await checkOne(domain);
      if (!c.available || c.cost == null) return json({ error: "Not available" }, 409);
      if (c.cost >= 100 && !b.confirm_premium) return json({ error: `Premium domain (${money(c.cost)}/yr cost). Confirm to buy.` }, 409);
      const reg = await register(domain, years, null);
      const price = b.bill_price != null && b.bill_price !== "" ? Number(b.bill_price) : adminPrice(c.cost);
      await saveDomainRow({ domain, client_id: b.client_id || null, site_id: b.site_id || null, purchased_by: "dataspark", registrar: "DataSpark Domains (Dynadot)", expires_on: reg.expires_on, registered_on: new Date().toISOString().slice(0, 10), renewal_price: price, auto_renew: true, status: "active", source: "admin", synced_at: new Date().toISOString() });
      if (b.log_expense !== false) {
        await db.from("expenses").insert({ description: `Domain: ${domain} (${years} yr)`, vendor: "Dynadot", category: "domain", amount: c.cost, client_id: b.client_id || null, frequency: "yearly", start_date: new Date().toISOString().slice(0, 10), next_due: reg.expires_on, auto_renew: true, status: "active" }).then(() => {}, () => {});
      }
      return json({ ok: true, domain, expires_on: reg.expires_on, cost: c.cost, bill: price });
    }

    if (action === "sync") {
      const all: any[] = [];
      for (let page = 1; page <= 20; page++) {
        const top = await dyn("list_domain", { count_per_page: 100, page_index: page });
        const list = top.MainDomains || top.DomainInfoList || top.DomainInfo || [];
        const arr = Array.isArray(list) ? list : (list.DomainInfo ? [].concat(list.DomainInfo) : []);
        all.push(...arr);
        if (arr.length < 100) break;
      }
      let added = 0, updated = 0;
      for (const d of all) {
        const name = String(d.Name || d.DomainName || "").toLowerCase(); if (!name) continue;
        const exp = Number(d.Expiration || 0), regd = Number(d.Registration || 0);
        const expires_on = exp ? new Date(exp).toISOString().slice(0, 10) : null;
        const status = expires_on && expires_on < new Date().toISOString().slice(0, 10) ? "expired" : "active";
        const { data: ex } = await db.from("domains").select("id,status").ilike("domain", name).maybeSingle();
        const patch: any = { expires_on, registrar: "DataSpark Domains (Dynadot)", synced_at: new Date().toISOString(), auto_renew: String(d.RenewOption || "").toLowerCase().includes("auto") };
        if (regd) patch.registered_on = new Date(regd).toISOString().slice(0, 10);
        if (ex) { if (ex.status !== "transferred") patch.status = status; await db.from("domains").update(patch).eq("id", ex.id); updated++; }
        else { await db.from("domains").insert({ ...patch, domain: name, purchased_by: "dataspark", status, source: "sync", renewal_price: ADMIN_STD }); added++; }
      }
      return json({ ok: true, total: all.length, added, updated });
    }

    if (action === "renew") {
      const domain = cleanName(b.domain), years = Math.min(10, Math.max(1, Number(b.years) || 1));
      const top = await dyn("renew", { domain, duration: years, currency: "USD" });
      const exp = Number(top.Expiration || 0); const expires_on = exp ? new Date(exp).toISOString().slice(0, 10) : null;
      if (expires_on) await db.from("domains").update({ expires_on, status: "active", synced_at: new Date().toISOString() }).ilike("domain", domain);
      return json({ ok: true, expires_on });
    }

    if (action === "set_ns") {
      const domain = cleanName(b.domain);
      const ns: string[] = (Array.isArray(b.ns) ? b.ns : String(b.ns || "").split(/[\s,]+/)).map((x: string) => x.trim().toLowerCase()).filter(Boolean).slice(0, 13);
      if (ns.length < 2) return json({ error: "Enter at least two nameservers" }, 400);
      for (const n of ns) { try { await dyn("add_ns", { host: n }); } catch { /* already added */ } }
      const p: Record<string, string> = { domain }; ns.forEach((n, i) => (p[`ns${i}`] = n));
      await dyn("set_ns", p);
      await db.from("domains").update({ nameservers: ns }).ilike("domain", domain);
      return json({ ok: true, nameservers: ns });
    }

    if (action === "point_dns") {
      // Point a domain at where the site is hosted, using Dynadot DNS.
      const domain = cleanName(b.domain), target = String(b.target || "vercel");
      const p: Record<string, string> = { domain };
      if (target === "vercel") { p.main_record_type0 = "a"; p.main_record0 = "76.76.21.21"; p.subdomain0 = "www"; p.sub_record_type0 = "cname"; p.sub_record0 = "cname.vercel-dns.com"; }
      else if (target === "github") { ["185.199.108.153", "185.199.109.153", "185.199.110.153", "185.199.111.153"].forEach((ip, i) => { p[`main_record_type${i}`] = "a"; p[`main_record${i}`] = ip; }); p.subdomain0 = "www"; p.sub_record_type0 = "cname"; p.sub_record0 = String(b.github_host || "datasparktech.github.io"); }
      else if (target === "custom") { p.main_record_type0 = "a"; p.main_record0 = String(b.ip || ""); if (b.www) { p.subdomain0 = "www"; p.sub_record_type0 = "cname"; p.sub_record0 = String(b.www); } }
      else return json({ error: "Unknown target" }, 400);
      if (b.mx === "zoho") { p.mx_host0 = "mx.zoho.com"; p.mx_distance0 = "10"; p.mx_host1 = "mx2.zoho.com"; p.mx_distance1 = "20"; p.mx_host2 = "mx3.zoho.com"; p.mx_distance2 = "50"; }
      if (b.mx === "google") { p.mx_host0 = "smtp.google.com"; p.mx_distance0 = "1"; }
      await dyn("set_dns2", p);
      return json({ ok: true });
    }

    if (action === "auth_code") {
      const top = await dyn("get_transfer_auth_code", { domain: cleanName(b.domain), unlock_domain_for_transfer: 1 });
      return json({ ok: true, auth_code: top.AuthCode });
    }

    if (action === "push") {
      const domain = cleanName(b.domain), u = String(b.username || "").trim();
      if (!u) return json({ error: "Enter the client's Dynadot username" }, 400);
      const top = await dyn("push", { domain, receiver_push_username: u, unlock_domain_for_push: 1 });
      return json({ ok: true, status: top.Status });
    }

    if (action === "balance") {
      try {
        const top = await dyn("get_account_balance", {});
        const list = top.BalanceList || top.Balance || [];
        const arr = Array.isArray(list) ? list : [list];
        const usd = arr.find((x: any) => /usd/i.test(String(x.Currency || ""))) || arr[0] || {};
        return json({ ok: true, balance: usd.Amount ?? usd.amount ?? null, raw: arr.slice(0, 3) });
      } catch (e) { return json({ ok: true, balance: null, note: (e as Error).message }); }
    }

    if (action === "orders") {
      const { data } = await db.from("domain_orders").select("*").order("created_at", { ascending: false }).limit(100);
      return json({ ok: true, orders: data || [] });
    }

    if (action === "refund") {
      const { data: ord } = await db.from("domain_orders").select("*").eq("id", b.id).single();
      if (!ord?.paypal_capture_id) return json({ error: "No payment to refund" }, 400);
      await pp(`/v2/payments/captures/${ord.paypal_capture_id}/refund`, {}, `dom-ref-${ord.id}`);
      await db.from("domain_orders").update({ status: "refunded" }).eq("id", ord.id);
      return json({ ok: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});
