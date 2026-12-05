// Portal shop: a signed-in client adds a service from the client portal and pays on a prefilled Stripe Checkout,
// then lands back in the portal. Orders live in public.service_orders (with any setup answers, e.g. Sparky).
// Actions: catalog (public), checkout (owner), confirm (owner, after returning from Stripe), sync (timer: confirms
// paid orders whose customer never came back to the portal).
// Prices come from the one price list (public.catalog, Admin > Prices), the same list stripe-pay uses.
// Special offers (public.offers): one client, one special price, a link that opens checkout at that price.
// Stripe sessions carry metadata.kind = "portal" so stripe-pay leaves them alone; this function records the payment,
// opens the onboarding ticket and emails the team.
import { admin, cors, json, isCron, denied } from "./mini.ts";
import { stripe, cents, customerFor } from "./stripe.ts";

const db = admin();
const PORTAL = "https://websites.datasparktech.com/portal/";
const TAX = 0.066; // Texas sales tax on website services (80% of 8.25%)
const r2 = (n: number) => Math.round(n * 100) / 100;
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: number) => "$" + n.toFixed(2);
// Website Launch Package: domain + hosting, sold without sales tax (same as domains and hosting); optional $5/mo business email
const NO_TAX = new Set(["launch"]);
const taxFor = (item: unknown) => NO_TAX.has(String(item || "")) ? 0 : TAX;
const LAUNCH = { price: 49.99, months: 12, days: 30 };

type Item = { name: string; title: string; price: number; every?: "month" | "year"; group: string; blurb: string; page: string; checklist: string[] };
let CATALOG: Record<string, Item> = {};
let ALL: Record<string, Item> = {};
let catalogAt = 0;
async function loadCatalog() {
  if (Date.now() - catalogAt < 30000) return;
  const { data, error } = await db.from("catalog").select("*").order("sort");
  if (error || !data?.length) throw new Error("Prices are unavailable right now. Please try again in a minute.");
  const all: Record<string, Item> = {}, shop: Record<string, Item> = {};
  for (const r of data as any[]) {
    const it: Item = { name: r.name, title: r.title || r.name, price: Number(r.price), every: r.every || undefined, group: r.grp || "", blurb: r.blurb || "", page: r.page || "", checklist: Array.isArray(r.checklist) ? r.checklist : [] };
    all[r.id] = it;
    if (r.portal && r.active) shop[r.id] = it;
  }
  ALL = all; CATALOG = shop; catalogAt = Date.now();
}
const LABELS: Record<string, string> = { email_addon: "Business email add-on ($5/month)", goal: "Main goal", faqs: "Top customer questions and answers", services: "Services and prices to mention", hours: "Hours and service area",
  never: "Never say or promise", handoff: "When someone wants help", handoff_contact: "Contact for hand-offs", tone: "Tone", languages: "Languages", name: "Assistant name", greeting: "Greeting", other: "Anything else" };

const lineItem = (name: string, amount: number, every?: "month" | "year") => ({ quantity: 1, price_data: { currency: "usd", unit_amount: cents(amount), product_data: { name: name.slice(0, 250) }, ...(every ? { recurring: { interval: every } } : {}) } });

async function who(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt || jwt.split(".").length !== 3) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  const { data: prof } = await db.from("profiles").select("role,email").eq("id", u.user.id).maybeSingle();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  return { id: u.user.id, email: String(prof?.email || u.user.email || "").toLowerCase(), isAdmin: prof?.role === "admin" && aal === "aal2" };
}
// Owners (and client members with the owner/admin role) may buy for the business.
async function canBuy(w: any, clientId: string) {
  if (w.isAdmin) return true;
  const { data: c } = await db.from("clients").select("owner_user").eq("id", clientId).maybeSingle();
  if (c?.owner_user === w.id) return true;
  const { data: m } = await db.from("client_members").select("role").eq("client_id", clientId).eq("user_id", w.id).maybeSingle();
  return !!m && ["owner", "admin"].includes(String(m.role));
}
async function clientCustomer(clientId: string) {
  const { data: c } = await db.from("clients").select("id,business_name,email,stripe_customer_id").eq("id", clientId).single() as any;
  if (c.stripe_customer_id) return c.stripe_customer_id as string;
  const id = await customerFor(c.email, c.business_name, { client_id: c.id });
  await db.from("clients").update({ stripe_customer_id: id }).eq("id", c.id);
  return id;
}
async function mail(to: string[], subject: string, inner: string, idem: string) {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idem },
    body: JSON.stringify({ from: "DataSpark Tech <connect@datasparktech.com>", to, reply_to: "connect@datasparktech.com", subject,
      html: `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1d1a2b;max-width:560px">${inner}</div>` }) }).catch(() => {});
}
function answersText(o: any) {
  const lines = Object.entries(o.intake || {}).filter(([, v]) => String(v ?? "").trim()).map(([k, v]) => `${LABELS[k] || k}: ${String(v).trim()}`);
  return (lines.length ? "\n\nSetup answers from the client:\n" + lines.join("\n") : "") + (o.note ? "\n\nClient note: " + o.note : "");
}

// Paid (or included) order: onboarding ticket for the team, a note to the client, payment record for the books.
async function finish(o: any, s: any | null) {
  const it = ALL[o.item];
  const { data: c } = await db.from("clients").select("id,business_name,email").eq("id", o.client_id).single() as any;
  const paid = s ? (s.amount_total || 0) / 100 : 0;
  const ref = "DS-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  const how = s ? `${money(paid)}${o.recurring ? ` first ${o.recurring}` : ""}, paid in the portal` : "included with their plan, no charge";
  await db.from("support_tickets").insert({ ref, name: c.business_name, email: c.email, topic: "New order", client_id: c.id, site: "websites",
    message: `New order from the client portal: ${o.name} (${how}). Contact the customer within 1 business day to start.` +
      (it?.checklist?.length ? "\n\nChecklist:\n" + it.checklist.map((x) => "- " + x).join("\n") : "") + answersText(o) + `\n\nPortal order ${String(o.id).slice(0, 8)}${s ? ", Stripe " + s.id : ""}` });
  await db.from("service_orders").update({ ticket_ref: ref, amount_paid: paid, stripe_subscription_id: s?.subscription || null }).eq("id", o.id);
  // Business email add-on: its own monthly subscription on the card they just used (Stripe can't mix yearly and monthly in one checkout)
  if (o.intake?.email_addon && s?.subscription && s.customer) {
    try {
      const main = await stripe("GET", `/subscriptions/${s.subscription}`);
      const prod = await stripe("POST", "/products", { name: "Business email (1 mailbox)" }, "product-mailbox-month");
      const sub = await stripe("POST", "/subscriptions", { customer: s.customer, default_payment_method: main.default_payment_method || undefined, description: `Business email for ${c.business_name}. $${ALL.mailbox_month?.price || 5}/month, cancel any time.`,
        items: [{ price_data: { currency: "usd", product: prod.id, unit_amount: cents(ALL.mailbox_month?.price || 5), recurring: { interval: "month" } } }], metadata: { kind: "portal", item: "mailbox_month", order_id: o.id, client_id: c.id, business: clip(c.business_name, 160) } }, `mailbox-sub-${o.id}`);
      await db.from("service_orders").insert({ client_id: c.id, site_id: o.site_id, item: "mailbox_month", name: "Business email (1 mailbox)", price: ALL.mailbox_month?.price || 5, recurring: "month", intake: {}, status: "paid", paid_at: new Date().toISOString(), stripe_subscription_id: sub.id, ticket_ref: ref, note: "Added on the Website Launch Package checkout" }).then(() => {}, () => {});
    } catch (e) {
      await mail(["connect@datasparktech.com"], `Business email add-on needs attention - ${c.business_name}`, `<p>${esc(c.business_name)} ticked the $5/month business email on their Website Launch Package checkout, but the monthly subscription could not be created: ${esc((e as Error).message)}.</p><p>Create it by hand in Stripe or send them an invoice. Ticket <b>${ref}</b>.</p>`, "mailbox-fail-" + o.id);
    }
  }
  if (o.offer_id) await db.from("offers").update({ status: "paid", paid_at: new Date().toISOString(), order_id: o.id }).eq("id", o.offer_id);
  // Website Launch Package bought: the lead becomes a client, the lead is won, and the site is linked to the subscription
  // (so the preview is never auto-removed and the Sites tab shows it as paid)
  if (o.item === "launch" && s) {
    const now = new Date(), end = new Date(now.getTime() + 365 * 864e5);
    await db.from("clients").update({ status: "active" }).eq("id", c.id).eq("status", "lead");
    await db.from("leads").update({ stage: "won" }).eq("client_id", c.id).neq("stage", "won");
    if (o.site_id) await db.from("sites").update({ stripe_subscription_id: s.subscription || null, stripe_customer_id: s.customer || null, subscription_status: "active", term_start: now.toISOString().slice(0, 10), term_end: end.toISOString().slice(0, 10), notes: `Website Launch Package: $${o.price} first year, renews at $${ALL.launch?.price || 77.99}/year. 5 edits after launch included in year 1.` }).eq("id", o.site_id);
    await db.from("activity").insert({ client_id: c.id, site_id: o.site_id, action: "launch_package_paid", detail: { order: o.id, subscription: s.subscription, email_addon: !!o.intake?.email_addon } }).then(() => {}, () => {});
  }
  if (s) {
    if (s.mode === "payment") {
      await db.from("payments").upsert({ source: "stripe", client_id: c.id, site_id: o.site_id, event_type: "checkout.session.completed", paypal_id: s.id, amount: paid, status: "paid", method: "card",
        paid_on: new Date().toISOString().slice(0, 10), note: `Portal order: ${o.name}`, raw: s }, { onConflict: "source,paypal_id,event_type", ignoreDuplicates: true }).then(() => {}, () => {});
    } else if (s.invoice) {
      // subscriptions: stripe-pay records the first invoice (invoice.paid); tag it with the client and service
      await db.from("payments").update({ client_id: c.id, site_id: o.site_id, note: `Portal order: ${o.name}` }).eq("source", "stripe").eq("paypal_id", s.invoice).is("client_id", null).then(() => {}, () => {});
    }
  }
  await db.from("activity").insert({ client_id: c.id, site_id: o.site_id, action: "service_ordered", detail: { item: o.item, order: o.id, amount: paid } }).then(() => {}, () => {});
  await mail(["connect@datasparktech.com"], `Portal order - ${c.business_name} - ${o.name}${s ? " - " + money(paid) : " (included)"}`,
    `<p><b>${esc(o.name)}</b> for ${esc(c.business_name)} (${esc(c.email)}): ${esc(how)}.</p><p>Ticket <b>${ref}</b> has the checklist${Object.keys(o.intake || {}).length ? " and their setup answers" : ""}.</p>`, "portal-order-admin-" + o.id);
  await mail([c.email], `We got your order: ${o.name}`,
    `<p>Hi,</p><p>Thanks! We got your order for <b>${esc(o.name)}</b>${s ? ` (${esc(how.replace(", paid in the portal", ""))})` : " (included with your plan)"}. ${Object.keys(o.intake || {}).length ? "We have your setup answers, so we can get started right away. " : ""}We'll be in touch within 1 business day, and you can follow it in your portal under Add services.</p><p>Reference: ${ref}</p><p>The DataSpark Team</p>`, "portal-order-client-" + o.id);
}

// Mark an order paid if Stripe says the checkout completed. Safe to call many times.
async function confirmOrder(o: any) {
  if (o.status !== "pending" || !o.stripe_session_id) return o.status;
  const s = await stripe("GET", `/checkout/sessions/${o.stripe_session_id}`);
  if (s.status !== "complete" || !["paid", "no_payment_required"].includes(s.payment_status)) return s.status === "expired" ? "cancelled" : "pending";
  const { data: claimed } = await db.from("service_orders").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", o.id).eq("status", "pending").select("*").maybeSingle();
  if (claimed) await finish(claimed, s);
  return "paid";
}

// ---------- websites follow the price list ----------
// Rebuild the public websites now (GitHub Action "Rebuild site"; it also runs every 3 hours).
async function rebuildSites() {
  const token = Deno.env.get("GITHUB_TOKEN");
  if (!token) throw new Error("GITHUB_TOKEN is not set");
  // repository_dispatch (needs only the token's Contents permission); each repo's rebuild.yml listens for type "rebuild"
  const failed: string[] = [];
  for (const repo of ["websites", "domains"]) {
    const r = await fetch(`https://api.github.com/repos/datasparktech/${repo}/dispatches`, { method: "POST",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" }, body: JSON.stringify({ event_type: "rebuild" }) });
    if (r.status !== 204) failed.push(`${repo}: GitHub said ${r.status}`);
  }
  if (failed.length) throw new Error(failed.join("; "));
  return true;
}
// Pages that show prices and start a checkout. Every priced element carries data-price plus the item it belongs to.
const PRICED_PAGES = ["pay", "flash-sale", "online-store", "online-booking", "local-seo", "google-business-profile-management", "branding", "website-care", "website-migration",
  "new-business-starter", "ai-receptionist", "reviews-reputation", "social-media-management", "blog-content", "business-listings", "ads-management", "website-accessibility", "google-workspace-microsoft-365"];
const DOMAIN_PAGES = ["hosting", "domains"]; // domain.datasparktech.com
async function priceCheck() {
  const [{ data: rows }, { data: tlds }] = await Promise.all([db.from("catalog").select("id,price,title"), db.from("domain_prices").select("tld,first_year,renewal").eq("active", true)]);
  const price: Record<string, number> = {}; for (const r of rows || []) price[r.id] = Number(r.price);
  const dom: Record<string, [number, number]> = {}; for (const t of tlds || []) dom[t.tld] = [Number(t.first_year), Number(t.renewal)];
  const bad: string[] = []; let checked = 0;
  const pages = [...PRICED_PAGES.map((p) => `https://websites.datasparktech.com/${p}.html`), ...DOMAIN_PAGES.map((p) => `https://domain.datasparktech.com/${p}.html`)];
  for (const url of pages) {
    const pg = url.replace(/^https:\/\//, "");
    let html = "";
    try { const r = await fetch(`${url}?pc=${Date.now()}`, { headers: { "User-Agent": "dataspark-price-check" } }); if (!r.ok) { bad.push(`${pg} did not load (${r.status})`); continue; } html = await r.text(); } catch (e) { bad.push(`${pg} did not load (${(e as Error).message})`); continue; }
    for (const tag of html.match(/<[a-z]+\b[^>]*\bdata-price="[^"]*"[^>]*>/g) || []) {
      const attr = (n: string) => (tag.match(new RegExp(`\\b${n}="([^"]*)"`)) || [])[1];
      const shown = Number(attr("data-price"));
      const item = attr("data-item") || attr("data-pick") || attr("data-key") || (attr("name") === "svc_item" ? attr("value") : "") || attr("data-kind");
      if (item?.startsWith("tld:")) { // domain price table: first year and renewal
        const t = item.slice(4), want = dom[t];
        checked++;
        if (!want) bad.push(`${pg} still lists .${t}, which is no longer for sale`);
        else if (Math.abs(shown - want[0]) >= 0.005 || Math.abs(Number(attr("data-renew")) - want[1]) >= 0.005) bad.push(`${pg} shows .${t} at $${shown} / $${attr("data-renew")}, the price list says $${want[0]} / $${want[1]}`);
        continue;
      }
      if (!item || !(item in price)) continue;
      checked++;
      if (Math.abs(shown - price[item]) >= 0.005) bad.push(`${pg} shows $${shown} for ${item}, the price list says $${price[item]}`);
    }
    // "pay yearly" boxes: data-yearly holds the yearly price of the plan named in data-plan-year
    for (const tag of html.match(/<input\b[^>]*\bdata-yearly="[^"]*"[^>]*>/g) || []) {
      const y = Number((tag.match(/data-yearly="([^"]*)"/) || [])[1]), item = (tag.match(/data-plan-year="([^"]*)"/) || [])[1];
      if (!item || !(item in price)) continue;
      checked++;
      if (Math.abs(y - price[item]) >= 0.005) bad.push(`${pg} shows $${y}/year for ${item}, the price list says $${price[item]}`);
    }
  }
  if (bad.length) {
    let rebuilt = false; try { rebuilt = await rebuildSites(); } catch { /* reported below */ }
    await mail(["connect@datasparktech.com"], `Website prices don't match the price list (${bad.length})`, `<p>The nightly price check found pages showing a different price than Admin &gt; Prices:</p><ul>${bad.map((b) => `<li>${esc(b)}</li>`).join("")}</ul><p>${rebuilt ? "A website rebuild was started automatically; the pages should be right within a few minutes." : "The automatic rebuild could not be started. Press <b>Rebuild websites now</b> in Admin &gt; Prices."} Customers can't be overcharged in the meantime: checkout stops and asks them to refresh whenever a page's price differs from the price list.</p>`, `price-check-${new Date().toISOString().slice(0, 10)}`);
  }
  return { checked, problems: bad };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  const action = String(b.action || "");
  try {
    await loadCatalog();
    if (action === "catalog") return json({ ok: true, tax: TAX, items: Object.entries(CATALOG).map(([id, x]) => ({ id, name: x.title, price: x.price, every: x.every || null, group: x.group, blurb: x.blurb, page: x.page || null })) });

    if (action === "sync") {
      if (!(await isCron(req))) return denied();
      const { data: list } = await db.from("service_orders").select("*").eq("status", "pending").not("stripe_session_id", "is", null).gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString()).limit(50);
      let paid = 0;
      for (const o of list || []) { try { if ((await confirmOrder(o)) === "paid") paid++; } catch { /* next run */ } }
      await db.from("service_orders").update({ status: "cancelled" }).eq("status", "pending").lt("created_at", new Date(Date.now() - 2 * 864e5).toISOString());
      return json({ ok: true, checked: (list || []).length, paid });
    }

    if ((action === "price_check" || action === "rebuild_sites") && req.headers.get("x-cron-secret") && (await isCron(req)))
      return json({ ok: true, ...(action === "price_check" ? await priceCheck() : { rebuilt: await rebuildSites() }) });

    // ---------- special offers: public link actions (the token is the key) ----------
    if (action === "offer_get" || action === "offer_checkout" || action === "offer_status") {
      const { data: of } = await db.from("offers").select("*, clients(business_name,email)").eq("token", clip(b.token, 64)).maybeSingle();
      if (!of || of.status === "draft" || of.status === "cancelled") return json({ error: "This offer link isn't valid. Please contact us." }, 404);
      if (action === "offer_status") {
        if (of.status === "sent" && of.stripe_session_id) {
          const { data: os } = await db.from("service_orders").select("*").eq("offer_id", of.id).eq("status", "pending");
          for (const o of os || []) await confirmOrder(o);
          const { data: again } = await db.from("offers").select("status").eq("id", of.id).single();
          return json({ ok: true, status: again?.status });
        }
        return json({ ok: true, status: of.status });
      }
      const expired = of.valid_until && of.valid_until < new Date().toISOString().slice(0, 10);
      if (expired && of.status === "sent") { await db.from("offers").update({ status: "expired" }).eq("id", of.id); of.status = "expired"; }
      const view = { item: of.item, title: of.title, description: of.description, business: of.clients?.business_name, price: Number(of.price), list_price: of.list_price ? Number(of.list_price) : null, every: of.every, special_months: of.special_months, valid_until: of.valid_until, status: of.status, tax: taxFor(of.item), email_addon_price: of.item === "launch" ? (ALL.mailbox_month?.price || 5) : null };
      if (action === "offer_get") return json({ ok: true, offer: view });
      if (of.status !== "sent") return json({ error: of.status === "paid" ? "This offer is already paid. Thank you!" : "This offer has expired. Please contact us for a new one." }, 409);
      if (!b.agree) return json({ error: "Please accept the terms." }, 400);
      // An earlier checkout for this offer that was opened but not finished: settle it first, so nobody pays twice.
      const { data: older } = await db.from("service_orders").select("*").eq("offer_id", of.id).eq("status", "pending");
      for (const o of older || []) {
        if ((await confirmOrder(o)) === "paid") return json({ error: "This offer is already paid. Thank you!" }, 409);
        try { await stripe("POST", `/checkout/sessions/${o.stripe_session_id}/expire`); } catch { /* already expired */ }
        await db.from("service_orders").update({ status: "cancelled" }).eq("id", o.id).eq("status", "pending");
      }
      const price = Number(of.price), list = of.list_price ? Number(of.list_price) : price, every = of.every || undefined;
      const { data: sites } = await db.from("sites").select("id").eq("client_id", of.client_id).order("created_at").limit(1);
      const { data: o, error: oe } = await db.from("service_orders").insert({ client_id: of.client_id, site_id: sites?.[0]?.id || null, item: of.item || "custom", name: of.title, price, recurring: every || null,
        intake: of.item === "launch" && b.email_addon ? { email_addon: "yes" } : {}, note: of.description || null, status: "pending", offer_id: of.id }).select("*").single();
      if (oe) throw oe;
      const meta: Record<string, string> = { kind: "portal", item: of.item || "custom", order_id: o.id, offer_id: of.id, client_id: of.client_id, business: clip(of.clients?.business_name, 160),
        desc: `${of.title} (special offer $${price}${every ? "/" + every : ""}${taxFor(of.item) ? " + tax" : ""})${of.item === "launch" && b.email_addon ? " + business email $5/mo" : ""}`.slice(0, 450), consent_terms: "Website Services Terms and Conditions", consent_at: new Date().toISOString(), consent_page: "special offer link" };
      // Special price for N months, then the regular price: charge the regular price with a coupon for the difference (tax included).
      const promo = every && of.special_months && list > price;
      const linePrice = promo ? list : price;
      const sess: Record<string, unknown> = {
        mode: every ? "subscription" : "payment", customer: await clientCustomer(of.client_id), metadata: meta,
        line_items: [lineItem(of.title, linePrice, every), ...(taxFor(of.item) ? [lineItem("Texas sales tax (6.6%)", r2(linePrice * TAX), every)] : [])],
        success_url: `https://websites.datasparktech.com/offer.html?o=${of.token}&paid=1`, cancel_url: `https://websites.datasparktech.com/offer.html?o=${of.token}`,
      };
      if (promo) {
        const cid = `offer-${String(of.id).slice(0, 8)}`;
        try { await stripe("GET", `/coupons/${cid}`); } catch { await stripe("POST", "/coupons", { id: cid, amount_off: cents(r2((list - price) * (1 + taxFor(of.item)))), currency: "usd", duration: "repeating", duration_in_months: of.special_months, name: `Special price for ${of.special_months} months` }, `coupon-${of.id}`); }
        sess.discounts = [{ coupon: cid }];
      }
      if (every) sess.subscription_data = { metadata: meta, description: `${of.title} for ${of.clients?.business_name}.${promo ? ` Special price for ${of.special_months} months, then $${list}/${every}${taxFor(of.item) ? " + tax" : ""}.` : ""} Cancel any time.` };
      else { sess.payment_intent_data = { description: `DataSpark Tech LLC - ${of.title}`, metadata: meta, statement_descriptor_suffix: "DATASPARK" }; sess.invoice_creation = { enabled: true }; }
      const s2 = await stripe("POST", "/checkout/sessions", sess, `offer-order-${o.id}`);
      await db.from("service_orders").update({ stripe_session_id: s2.id }).eq("id", o.id);
      await db.from("offers").update({ stripe_session_id: s2.id }).eq("id", of.id);
      return json({ ok: true, url: s2.url });
    }

    const w = await who(req);
    if (!w) return json({ error: "Please sign in again." }, 401);

    if (action === "rebuild_sites" || action === "price_check") {
      if (!w.isAdmin) return json({ error: "Admins only (with two-step verification)" }, 403);
      if (action === "price_check") return json({ ok: true, ...(await priceCheck()) });
      await rebuildSites();
      await db.from("activity").insert({ action: "websites_rebuild", detail: { by: w.email } }).then(() => {}, () => {});
      return json({ ok: true, message: "Rebuild started. The websites show the new prices in about 2 to 3 minutes." });
    }

    // ---------- special offers: admin ----------
    // Website Launch Package for a lead: reuse their open offer, or make a new one (first year $49.99, then the launch price list amount (default $77.99)/yr, open 30 days)
    if (action === "launch_offer") {
      if (!w.isAdmin) return json({ error: "Admins only (with two-step verification)" }, 403);
      const clientId = String(b.client_id || ""), today = new Date().toISOString().slice(0, 10);
      const { data: c } = await db.from("clients").select("id").eq("id", clientId).maybeSingle();
      if (!c) return json({ error: "Client not found" }, 404);
      const { data: open } = await db.from("offers").select("*").eq("client_id", clientId).eq("item", "launch").eq("status", "sent").gte("valid_until", today).order("created_at", { ascending: false }).limit(1);
      let of = open?.[0];
      if (!of) {
        const it = ALL.launch; if (!it) return json({ error: "The Website Launch Package is missing from the price list" }, 500);
        const valid = new Date(Date.now() + LAUNCH.days * 864e5).toISOString().slice(0, 10);
        const ins = await db.from("offers").insert({ client_id: clientId, item: "launch", title: it.title, list_price: it.price, price: LAUNCH.price, every: "year", special_months: LAUNCH.months, valid_until: valid, created_by: w.id, status: "sent",
          description: `Everything for your first year:\n• A .com domain for your business\n• Hosting and SSL security\n• Your website, designed by us\n• Up to 5 edits after your site goes live\n\nRenews after 12 months at $${it.price}/year ($17.99 domain + $60 hosting). Not renewing? Reply to any of our emails before then and we'll cancel.` }).select("*").single();
        if (ins.error) throw ins.error; of = ins.data;
      }
      const until = new Date(of.valid_until + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
      return json({ ok: true, link: `https://websites.datasparktech.com/offer.html?o=${of.token}`, valid_until: of.valid_until, valid_until_text: until, offer_id: of.id });
    }

    if (action === "offer_create" || action === "offer_send" || action === "offer_cancel") {
      if (!w.isAdmin) return json({ error: "Admins only (with two-step verification)" }, 403);
      if (action === "offer_create") {
        const clientId = String(b.client_id || ""), item = b.item ? String(b.item) : null;
        const { data: c } = await db.from("clients").select("id").eq("id", clientId).maybeSingle();
        if (!c) return json({ error: "Pick a client" }, 400);
        if (item && !ALL[item]) return json({ error: "Unknown service" }, 400);
        const price = r2(Number(b.price) || 0);
        if (!(price > 0 && price <= 50000)) return json({ error: "Enter the special price" }, 400);
        const every = ["month", "year"].includes(b.every) ? b.every : (item ? ALL[item].every || null : null);
        const title = clip(b.title, 160) || (item ? ALL[item].title : "");
        if (!title) return json({ error: "Give the offer a title" }, 400);
        const months = every && b.special_months ? Math.min(36, Math.max(1, Math.floor(Number(b.special_months)))) : null;
        const valid = /^\d{4}-\d{2}-\d{2}$/.test(String(b.valid_until || "")) ? b.valid_until : new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
        const { data: of, error } = await db.from("offers").insert({ client_id: clientId, item, title, description: clip(b.description, 2000) || null, list_price: item ? ALL[item].price : (Number(b.list_price) || null),
          price, every, special_months: months, valid_until: valid, created_by: w.id, status: "sent" }).select("*").single(); // the link works right away
        if (error) throw error;
        return json({ ok: true, offer: of, link: `https://websites.datasparktech.com/offer.html?o=${of.token}` });
      }
      const { data: of } = await db.from("offers").select("*, clients(business_name,email,contact_name)").eq("id", String(b.id || "")).maybeSingle();
      if (!of) return json({ error: "Offer not found" }, 404);
      if (action === "offer_cancel") { await db.from("offers").update({ status: "cancelled" }).eq("id", of.id).in("status", ["draft", "sent"]); return json({ ok: true }); }
      if (!["draft", "sent"].includes(of.status)) return json({ error: `This offer is ${of.status}.` }, 409);
      const link = `https://websites.datasparktech.com/offer.html?o=${of.token}`;
      const per = of.every ? `/${of.every}` : "";
      const terms = of.special_months && of.list_price ? ` for the first ${of.special_months} months (then $${Number(of.list_price)}${per})` : "";
      await mail([of.clients.email], `Your special offer: ${of.title}`,
        `<p>Hi ${esc(String(of.clients.contact_name || "").split(" ")[0] || "there")},</p><p>As promised, here is your special price for <b>${esc(of.title)}</b>: <b>$${Number(of.price)}${per}</b>${esc(terms)}, plus Texas sales tax${of.list_price && Number(of.list_price) > Number(of.price) ? ` (regular price $${Number(of.list_price)}${per})` : ""}.</p>${of.description ? `<p>${esc(of.description).replace(/\n/g, "<br>")}</p>` : ""}<p><a href="${link}" style="display:inline-block;background:#5B2EC9;color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">See the offer and pay securely</a></p><p>This offer is valid until ${esc(of.valid_until)}. Questions? Just reply to this email.</p><p>The DataSpark Team</p>`,
        `offer-send-${of.id}-${new Date().toISOString().slice(0, 13)}`);
      await db.from("offers").update({ status: "sent", sent_at: new Date().toISOString() }).eq("id", of.id);
      await db.from("activity").insert({ client_id: of.client_id, action: "offer_sent", detail: { offer: of.id, title: of.title, price: of.price } }).then(() => {}, () => {});
      return json({ ok: true, link });
    }

    if (action === "checkout") {
      const clientId = String(b.client_id || ""), item = String(b.item || ""), it = CATALOG[item];
      if (!clientId || !(await canBuy(w, clientId))) return json({ error: "Only the account owner can add paid services. Ask them, or open a request." }, 403);
      if (!it) return json({ error: "That service isn't available here. Open a request and we'll help." }, 400);
      if (!b.agree) return json({ error: "Please accept the terms." }, 400);
      if (b.shown_price !== undefined && Math.abs(Number(b.shown_price) - it.price) >= 0.005) {
        await mail(["connect@datasparktech.com"], `Price mismatch blocked a checkout: ${item}`, `<p>A client saw <b>$${esc(b.shown_price)}</b> for <b>${esc(it.title)}</b> in the portal shop, but the price list says <b>$${it.price}</b>. The checkout was stopped; nobody was charged.</p>`, `mismatch-portal-${item}-${new Date().toISOString().slice(0, 10)}`);
        return json({ error: "This price was just updated. Please refresh to see the current price. You have not been charged.", price_changed: true }, 409);
      }
      let intake = b.intake && typeof b.intake === "object" && !Array.isArray(b.intake) ? b.intake : {};
      intake = Object.fromEntries(Object.entries(intake).slice(0, 30).map(([k, v]) => [clip(k, 40), clip(v, 3000)]).filter(([, v]) => v));
      if (item === "assistant" && !String(intake.goal || "").trim()) return json({ error: "Please pick Sparky's main goal." }, 400);
      const { data: c } = await db.from("clients").select("id,business_name,email").eq("id", clientId).single() as any;
      const { data: sites } = await db.from("sites").select("id,plan,status").eq("client_id", clientId).order("created_at");
      const included = item === "assistant" && (sites || []).some((x: any) => x.plan === "pro");
      if (it.every && !included) {
        const { count } = await db.from("service_orders").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("item", item).in("status", ["paid", "included", "active"]);
        if (count) return json({ error: `You already have ${it.title}. Open a request if you'd like to change it.` }, 409);
      }
      const { data: o, error: oe } = await db.from("service_orders").insert({ client_id: clientId, site_id: sites?.[0]?.id || null, item, name: it.title, price: included ? 0 : it.price,
        recurring: included ? null : it.every || null, intake, note: clip(b.note, 2000) || null, status: included ? "included" : "pending", created_by: w.id }).select("*").single();
      if (oe) throw oe;
      if (included) { await finish(o, null); return json({ ok: true, included: true }); }
      const desc = it.every ? `${it.title} ($${it.price}/${it.every} + tax)` : it.title;
      const meta: Record<string, string> = { kind: "portal", item, order_id: o.id, client_id: clientId, business: clip(c.business_name, 160), desc: desc.slice(0, 450),
        consent_terms: "Website Services Terms and Conditions", consent_at: new Date().toISOString(), consent_page: "client portal" };
      const sess: Record<string, unknown> = {
        mode: it.every ? "subscription" : "payment", customer: await clientCustomer(clientId), metadata: meta, allow_promotion_codes: true,
        line_items: [lineItem(it.name, it.price, it.every), lineItem("Texas sales tax (6.6%)", r2(it.price * TAX), it.every)],
        success_url: `${PORTAL}?order={CHECKOUT_SESSION_ID}#services`, cancel_url: `${PORTAL}#services`,
      };
      if (it.every) sess.subscription_data = { metadata: meta, description: `${it.name} for ${c.business_name}. Cancel any time.` };
      else { sess.payment_intent_data = { description: `DataSpark Tech LLC - ${it.name}`, metadata: meta, statement_descriptor_suffix: "DATASPARK" }; sess.invoice_creation = { enabled: true }; }
      const s = await stripe("POST", "/checkout/sessions", sess, `portal-order-${o.id}`);
      await db.from("service_orders").update({ stripe_session_id: s.id }).eq("id", o.id);
      return json({ ok: true, url: s.url });
    }

    if (action === "confirm") {
      const sid = String(b.session_id || "");
      const q = db.from("service_orders").select("*");
      const { data: list } = /^cs_/.test(sid) ? await q.eq("stripe_session_id", sid) : await q.eq("client_id", String(b.client_id || "")).eq("status", "pending").not("stripe_session_id", "is", null);
      const out: any[] = [];
      for (const o of list || []) {
        if (!(await canBuy(w, o.client_id)) && !(await isMember(w, o.client_id))) continue;
        out.push({ id: o.id, name: o.name, status: await confirmOrder(o) });
      }
      return json({ ok: true, orders: out });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});

async function isMember(w: any, clientId: string) {
  const { count } = await db.from("client_members").select("client_id", { count: "exact", head: true }).eq("client_id", clientId).eq("user_id", w.id);
  return !!count;
}
