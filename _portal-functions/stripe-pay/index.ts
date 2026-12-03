// DataSpark Tech payments on Stripe (replaces PayPal for new payments across datasparktech.com).
// Public:   config, pay_checkout (pay page + flash sale), hosting_checkout (domain store hosting plans), session_status
// Signed-in client: autopay_start, autopay_cancel, billing_portal
// Webhook:  Stripe POSTs events here. Each event is fetched back from Stripe before anything changes,
//           so a forged request can't mark anything paid.
// Prices are always computed here, never taken from the browser.
import { admin, cors, json, updateRepoConfig } from "./shared.ts";
import { stripe, cents, customerFor, stripeReady } from "./stripe.ts";
import { rp, rpReady, planId, pickOs, freeUsername, strongPassword, dedicatedStock } from "./rp.ts";

const db = admin();
const MAIN = "https://websites.datasparktech.com";
const STORE = "https://domain.datasparktech.com";
const PORTAL = MAIN + "/portal/";
const TAX = 0.066; // Texas sales tax on website services (80% of 8.25%)
const r2 = (n: number) => Math.round(n * 100) / 100;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: number) => "$" + Number(n).toFixed(2);
const okEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e);
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);

// ---------- catalog ----------
const ONE_TIME: Record<string, { name: string; price: number }> = {
  starter: { name: "Starter Website (one-time)", price: 350 },
  flash: { name: "Premium Website - Flash Sale (one-time build)", price: 99 },
  store_build: { name: "Online Store Build (one-time)", price: 699 },
  branding: { name: "Branding Kit (logo, colors, fonts)", price: 249 },
  migration: { name: "Website & Email Move (one-time)", price: 99 },
  brand_starter: { name: "Logo & Brand Starter Kit", price: 99 },
  starter_bundle: { name: "New Business Starter Bundle (website, domain, email, logo, Google profile, cards)", price: 299 },
  ada_audit: { name: "Website Accessibility (ADA) Audit & Fixes", price: 149 },
  workspace_setup: { name: "Google Workspace Setup", price: 49 },
  m365_setup: { name: "Microsoft 365 Setup", price: 49 },
};
const ADDONS: Record<string, { name: string; price: number; max: number }> = {
  extra_page: { name: "Extra Page", price: 50, max: 20 },
  logo: { name: "Simple Text Logo", price: 75, max: 1 },
  gbp: { name: "Google Business Profile Setup", price: 75, max: 1 },
  rush: { name: "Rush Delivery (48-hour preview)", price: 100, max: 1 },
};
const PLANS: Record<string, { name: string; price: number; min?: number; site?: boolean; interval?: "month" | "year" }> = {
  care: { name: "Care Plan", price: 39, min: 12, site: true },
  pro: { name: "Pro Plan", price: 59, min: 12, site: true },
  template: { name: "Template Plan", price: 19, min: 12, site: true },
  store_monthly: { name: "Online Store Plan", price: 79, min: 12 },
  booking: { name: "Online Booking Add-on", price: 15 },
  seo: { name: "Local SEO (monthly)", price: 149 },
  gbp_mgmt: { name: "Google Business Profile Management", price: 49 },
  care_any: { name: "Website Care (any site)", price: 29 },
  gbp_care: { name: "Google Profile Care", price: 29 },
  reputation: { name: "Reviews & Reputation", price: 39 },
  social: { name: "Social Media Posts", price: 99 },
  content: { name: "Blog & Content (2 articles a month)", price: 99 },
  receptionist: { name: "AI Phone Receptionist", price: 79 },
  listings: { name: "Business Listings Sync", price: 29 },
  ads_mgmt: { name: "Google & Facebook Ads Management", price: 199 },
  ada_monitor: { name: "Accessibility Monitoring", price: 19 },
  // Yearly billing for website plans: 2 months free. A year covers the 12-month minimum term.
  care_year: { name: "Care Plan (yearly)", price: 390, site: true, interval: "year" },
  pro_year: { name: "Pro Plan (yearly)", price: 590, site: true, interval: "year" },
};
// What the team does after each new service order (added to the onboarding ticket).
const CHECKLIST: Record<string, string[]> = {
  starter_bundle: ["Email the welcome + intake form (services, areas, photos, logo ideas)", "Register the .com in the client's business name (1 year included)", "Set up 1 business email mailbox and DNS (SPF/DKIM/DMARC)", "Logo starter: 1 concept + 1 revision", "Build the 5-page website preview and send it for approval", "Create or claim the Google Business Profile and start verification", "Order 250 QR business cards once the logo is approved", "After launch: Care plan $39/mo starts (12-month minimum)"],
  receptionist: ["Collect: business hours, services/prices, FAQs, booking link, forwarding cell number, area code", "Buy a local Twilio number in Admin > Phone lines (needs Twilio keys)", "Create the AI agent from the client's site content and connect it to the number", "Turn on missed-call text-back and call summaries by email", "Make 2 test calls, then send the client their new number"],
  reputation: ["Get the Google review link and a customer list (or connect their POS export)", "Turn on review requests in the portal Review booster", "Draft replies to new reviews within 2 business days (client approves)", "Add the reviews widget to their website", "Monthly rating report in the client's report email"],
  social: ["Get access to their Facebook Page, Instagram and Google profile (as a manager, never their password)", "Agree on tone, topics and a monthly theme", "Draft 12 posts for the month and send for approval", "Schedule approved posts; monthly summary"],
  content: ["Agree on 6 topics (services, local searches, FAQs)", "Write 2 articles a month (~800 words each), client approves", "Publish on their site with titles, descriptions and internal links", "Monthly note on what was published"],
  listings: ["Collect the exact business name, address, phone, hours, categories, photos", "Claim/update Yelp, Bing Places, Apple Business Connect, Facebook, Nextdoor, Yellow Pages, BBB and other major directories", "Fix duplicates and mismatches", "Monthly check that details still match"],
  ads_mgmt: ["Kickoff call: goals, budget (ad spend is paid by the client to Google/Meta), service area", "Client creates or grants access to Google Ads / Meta Ads accounts (billing on their card)", "Set up conversion tracking (calls, forms)", "Launch the first campaigns, then weekly tuning", "Monthly report: spend, clicks, calls, cost per lead"],
  ada_audit: ["Run an automated WCAG 2.1 AA scan plus a manual keyboard and screen-reader check", "Fix issues on DataSpark-hosted sites (alt text, contrast, labels, headings, focus)", "Send the audit report and accessibility statement", "Note: this is a best-effort audit, not a legal guarantee"],
  ada_monitor: ["Monthly accessibility scan of the site", "Fix new issues on DataSpark-hosted sites; report others to the client"],
  workspace_setup: ["Client signs up for Google Workspace and pays Google directly (we can walk them through it)", "Verify the domain and set MX, SPF, DKIM and DMARC records", "Create up to 5 users and aliases", "Test sending and receiving; share login steps"],
  m365_setup: ["Client signs up for Microsoft 365 and pays Microsoft directly", "Verify the domain and set MX, SPF, DKIM, DMARC and autodiscover records", "Create up to 5 users and aliases", "Test sending and receiving; share login steps"],
};

// Service pages on websites.datasparktech.com that can start a checkout (used for the cancel/back link).
const SERVICE_PAGES = ["online-store", "online-booking", "local-seo", "google-business-profile-management", "branding", "website-care", "website-migration",
  "new-business-starter", "ai-receptionist", "reviews-reputation", "social-media-management", "blog-content", "business-listings", "ads-management", "website-accessibility", "google-workspace-microsoft-365"];
const SERVICE_ITEMS = ["store_build", "branding", "migration", "store_monthly", "booking", "seo", "gbp_mgmt", "care_any", "gbp_care", "brand_starter",
  "starter_bundle", "ada_audit", "workspace_setup", "m365_setup", "reputation", "social", "content", "receptionist", "listings", "ads_mgmt", "ada_monitor"];
export const HOSTING: Record<string, { name: string; month: number }> = {
  free: { name: "Free", month: 0 },
  starter: { name: "Starter", month: 5 },
  business: { name: "Business", month: 12 },
  pro: { name: "Pro", month: 25 },
};
const hostPrice = (tier: string, interval: string) => (interval === "year" ? HOSTING[tier].month * 10 : HOSTING[tier].month);
// Servers and SSL resold from ResellersPanel (bought at wholesale from the reseller wallet after the customer pays).
const PRODUCTS: Record<string, { type: string; name: string; month?: number; year?: number; wholesale: number; rp: string }> = {
  vps_4: { type: "vps", name: "VPS 4 (4 GB RAM, 80 GB, 4 TB)", month: 24, wholesale: 12, rp: "KVM 4" },
  vps_8: { type: "vps", name: "VPS 8 (8 GB RAM, 160 GB, 5 TB)", month: 44, wholesale: 24, rp: "KVM 8" },
  vps_16: { type: "vps", name: "VPS 16 (16 GB RAM, 320 GB, 6 TB)", month: 84, wholesale: 48, rp: "KVM 16" },
  semi_l: { type: "semi", name: "Semi-dedicated L", month: 29, wholesale: 15, rp: "Semi-dedicated L" },
  semi_xl: { type: "semi", name: "Semi-dedicated XL", month: 45, wholesale: 25, rp: "Semi-dedicated XL" },
  ded_e3: { type: "dedicated", name: "Dedicated Xeon E3 (4 cores, 16 GB, 2x240 GB SSD)", month: 119, wholesale: 70, rp: "Xeon E3 v5" },
  ded_d: { type: "dedicated", name: "Dedicated Xeon D (8 cores, 16 GB ECC, 2x240 GB SSD)", month: 139, wholesale: 85, rp: "Xeon D" },
  ded_s6: { type: "dedicated", name: "Dedicated Xeon Scalable (6 cores, 16 GB ECC, 2x240 GB NVMe)", month: 169, wholesale: 105, rp: "Xeon Scalable 6c" },
  ssl_std: { type: "ssl", name: "SSL certificate (standard, 1 year)", year: 39, wholesale: 16, rp: "SSL Certificate" },
  ssl_wild: { type: "ssl", name: "Wildcard SSL certificate (1 year)", year: 149, wholesale: 98, rp: "Wildcard SSL" },
};
const productPrice = (p: { month?: number; year?: number }, interval: string) => (p.year ? p.year : interval === "year" ? (p.month || 0) * 10 : p.month || 0);
const planLabel = (a: any) => a.plan_name || `${a.type === "wordpress" ? "WordPress" : "Website"} Hosting ${HOSTING[a.tier]?.name || a.tier}`;

// ---------- email (Resend) ----------
async function mail(to: string[], subject: string, inner: string, idem: string, from = "DataSpark Tech <connect@datasparktech.com>") {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) return;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1d1a2b;max-width:560px">${inner}<p style="margin:24px 0 0;color:#555;font-size:13px">DataSpark Tech LLC · Dallas, Texas<br>Reply to this email for help.</p></div>`;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idem },
    body: JSON.stringify({ from, to, reply_to: from.match(/<(.+)>/)?.[1], subject, html }) }).catch(() => {});
}
const adminMail = (subject: string, inner: string, idem: string) => mail(["connect@datasparktech.com"], subject, inner, idem);

// ---------- helpers ----------
async function authUser(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  const { data: prof } = await db.from("profiles").select("role,email").eq("id", u.user.id).single();
  return { user: u.user, isAdmin: prof?.role === "admin" && aal === "aal2", email: prof?.email || u.user.email || "" };
}
async function canBill(who: any, clientId: string) {
  if (who.isAdmin) return true;
  const { data: c } = await db.from("clients").select("owner_user").eq("id", clientId).single();
  if (c?.owner_user === who.user.id) return true;
  const { data: m } = await db.from("client_members").select("role").eq("client_id", clientId).eq("user_id", who.user.id).maybeSingle();
  return m?.role === "billing";
}
async function clientCustomer(clientId: string) {
  const { data: c } = await db.from("clients").select("id,business_name,email,stripe_customer_id").eq("id", clientId).single() as any;
  if (c.stripe_customer_id) return c.stripe_customer_id as string;
  const id = await customerFor(c.email, c.business_name, { client_id: c.id });
  await db.from("clients").update({ stripe_customer_id: id }).eq("id", c.id);
  return id;
}
const PORTAL_CLIENTS = "bpc_1Ui81KFUVdahNbCwSGDBF3pM", PORTAL_HOSTING = "bpc_1Ui81KFUVdahNbCwGGNlMZay";
async function myHosting(who: any): Promise<string[]> {
  const { data: cl } = await db.from("clients").select("id").eq("owner_user", who.user.id);
  const ids = (cl || []).map((c: any) => c.id);
  const { data } = await db.from("hosting_accounts").select("id,client_id,email");
  return (data || []).filter((h: any) => ids.includes(h.client_id) || (h.email || "").toLowerCase() === String(who.email).toLowerCase()).map((h: any) => h.id);
}
async function findOrCreateClient(email: string, business: string, name: string, source: string) {
  const { data: ex } = await db.from("clients").select("*").ilike("email", email).limit(1);
  if (ex?.[0]) return ex[0];
  const { data: prof } = await db.from("profiles").select("id").ilike("email", email).maybeSingle();
  const { data: c } = await db.from("clients").insert({ business_name: business || name || email, contact_name: name || null, email, status: "active", source, owner_user: prof?.id || null }).select().single();
  return c;
}
function lineItem(name: string, amount: number, qty = 1, recurring?: "month" | "year") {
  return { quantity: qty, price_data: { currency: "usd", unit_amount: cents(amount), product_data: { name: name.slice(0, 250) }, ...(recurring ? { recurring: { interval: recurring } } : {}) } };
}
function consentMeta(c: any) {
  const o: Record<string, string> = {};
  if (c && typeof c === "object") for (const k of ["ref", "terms", "at", "page"]) if (c[k]) o["consent_" + k] = clip(c[k], 400);
  return o;
}

// ================= HANDLER =================
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const raw = await req.text();
  let b: any; try { b = JSON.parse(raw); } catch { return json({ error: "Bad JSON" }, 400); }

  try {
    // ---------- Stripe webhook ----------
    if (b.object === "event" && typeof b.id === "string" && b.id.startsWith("evt_")) {
      const ev = await stripe("GET", `/events/${b.id}`); // authoritative copy
      await handleEvent(ev);
      return json({ ok: true });
    }

    const action = String(b.action || "");
    if (action === "config") return json({ ok: true, ready: stripeReady(), hosting: HOSTING, tax: TAX, rp: rpReady() });
    if (action === "stock") {
      const out: Record<string, boolean> = {};
      await Promise.all(Object.entries(PRODUCTS).filter(([, p]) => p.type === "dedicated").map(async ([k, p]) => { out[k] = (await dedicatedStock(p.rp)) !== 0; }));
      return json({ ok: true, in_stock: out });
    }

    // ---------- pay page / flash sale ----------
    if (action === "pay_checkout") {
      const item = String(b.item || ""), biz = clip(b.biz, 160), email = clip(b.email, 200).toLowerCase();
      if (!biz || !okEmail(email)) return json({ error: "Add your business name and a valid email." }, 400);
      if (!b.agree) return json({ error: "Please accept the terms." }, 400);
      const back = b.from === "flash" ? `${MAIN}/flash-sale.html` : SERVICE_PAGES.includes(b.from) ? `${MAIN}/${b.from}.html` : `${MAIN}/pay.html`;
      const meta: Record<string, string> = { kind: "pay", item, business: biz, ...consentMeta(b.consent) };
      const base: Record<string, unknown> = {
        customer: await customerFor(email, biz, { business: biz }),
        success_url: `${MAIN}/payment-thanks.html?session_id={CHECKOUT_SESSION_ID}`, cancel_url: back + "?cancelled=1",
        metadata: meta, allow_promotion_codes: SERVICE_ITEMS.includes(item), billing_address_collection: "auto",
      };
      let items: any[] = [], mode = "payment", desc = "";
      if (ONE_TIME[item]) {
        const p = ONE_TIME[item]; desc = p.name;
        items = [lineItem(p.name, p.price), lineItem("Texas sales tax (6.6%)", r2(p.price * TAX))];
      } else if (item === "addons") {
        let sub = 0; const picked: string[] = [];
        for (const [k, a] of Object.entries(ADDONS)) {
          const q = Math.min(a.max, Math.max(0, Math.floor(Number(b.addons?.[k]) || 0)));
          if (q > 0) { items.push(lineItem(a.name, a.price, q)); sub += a.price * q; picked.push(`${a.name}${q > 1 ? " x" + q : ""}`); }
        }
        if (!items.length) return json({ error: "Choose at least one add-on." }, 400);
        items.push(lineItem("Texas sales tax (6.6%)", r2(sub * TAX))); desc = "Website add-ons: " + picked.join(", ");
      } else if (item === "invoice") {
        const ref = clip(b.inv_ref, 40); let amt = r2(Number(b.inv_amount) || 0), label = clip(b.inv_type || "Invoice", 60) + (ref ? " " + ref : "");
        if (/^DS-\d{4}-\d+$/i.test(ref)) {
          const { data: inv } = await db.from("invoices").select("id,number,description,total,status,client_id").ilike("number", ref).maybeSingle();
          if (inv?.status === "paid") return json({ error: `Invoice ${inv.number} is already paid. Thank you!` }, 409);
          if (inv?.status === "due") { amt = Number(inv.total); label = `Invoice ${inv.number}: ${inv.description || "DataSpark Tech"}`; meta.invoice_id = inv.id; meta.client_id = inv.client_id; }
        }
        if (!(amt >= 1 && amt <= 20000)) return json({ error: "Enter the amount due." }, 400);
        meta.inv_ref = ref; items = [lineItem(label, amt)]; desc = label;
      } else if (PLANS[item]) {
        const p = PLANS[item], iv = p.interval || "month"; mode = "subscription"; desc = `${p.name} ($${p.price}/${iv} + tax)`;
        items = [lineItem(p.name, p.price, 1, iv), lineItem("Texas sales tax (6.6%)", r2(p.price * TAX), 1, iv)];
        base.subscription_data = p.min
          ? { metadata: { ...meta, plan: item, min_term: `${p.min} months` }, description: `${p.name} for ${biz}. ${p.min}-month minimum term.` }
          : { metadata: { ...meta, plan: item }, description: `${p.name} for ${biz}. Cancel any time.` };
      } else return json({ error: "Unknown item" }, 400);
      meta.desc = desc.slice(0, 450);
      if (mode === "payment") base.payment_intent_data = { description: `DataSpark Tech LLC - ${desc}`.slice(0, 1000), metadata: meta, statement_descriptor_suffix: "DATASPARK" };
      if (mode === "payment") base.invoice_creation = { enabled: true };
      const s = await stripe("POST", "/checkout/sessions", { ...base, mode, line_items: items });
      return json({ ok: true, url: s.url });
    }

    // ---------- hosting plans (domain store) ----------
    if (action === "hosting_checkout" && b.product) {
      const key = String(b.product), p = PRODUCTS[key];
      if (!p) return json({ error: "Pick a plan" }, 400);
      const interval = p.year ? "year" : b.interval === "year" ? "year" : "month";
      const email = clip(b.email, 200).toLowerCase(), name = clip(b.name, 100), business = clip(b.business, 160), domain = clip(b.domain, 120).toLowerCase();
      if (!name || !okEmail(email)) return json({ error: "Add your name and a valid email." }, 400);
      if (!b.agree) return json({ error: "Please accept the terms." }, 400);
      if (p.type === "ssl" && !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain.replace(/^\*\./, ""))) return json({ error: "Enter the domain the certificate is for." }, 400);
      if (p.type === "ssl" && (await hasFreeSsl(email, domain))) return json({ error: "Good news: SSL is already included free with your DataSpark website or hosting plan, and it renews automatically. There's nothing to buy. Questions? Email connect@datasparktech.com." }, 409);
      if (p.type === "dedicated" && (await dedicatedStock(p.rp)) === 0) return json({ error: "That server is sold out right now. Pick another, or email connect@datasparktech.com and we'll tell you when it's back." }, 409);
      const price = productPrice(p, interval);
      const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
      const { data: acct, error } = await db.from("hosting_accounts").insert({ signup_ip: ip, email, name, business, type: p.type, tier: key, plan_name: p.name, billing_interval: interval, price, wholesale: p.wholesale, provider: "resellerspanel", domain: domain || null, wants_move: !!b.move, move_details: clip(b.move_details, 1000) || null }).select().single();
      if (error) throw error;
      const label = `${p.name}${p.year ? "" : interval === "year" ? " (yearly)" : " (monthly)"}`;
      const meta = { kind: "hosting", hosting_id: acct.id, tier: key, type: p.type, interval };
      const s = await stripe("POST", "/checkout/sessions", {
        mode: "subscription", customer: await customerFor(email, business || name, { hosting: "yes" }),
        line_items: [lineItem(label, price, 1, interval as "month" | "year")],
        subscription_data: { metadata: meta, description: label },
        billing_address_collection: "required", phone_number_collection: { enabled: true }, customer_update: { address: "auto", name: "auto" },
        metadata: meta, success_url: `${STORE}/hosting.html?welcome={CHECKOUT_SESSION_ID}`, cancel_url: `${STORE}/hosting.html?cancelled=1#servers`,
      });
      await db.from("hosting_accounts").update({ stripe_session_id: s.id }).eq("id", acct.id);
      return json({ ok: true, url: s.url });
    }

    if (action === "hosting_checkout") {
      const tier = String(b.tier || ""), type = b.type === "wordpress" ? "wordpress" : "static", interval = b.interval === "year" ? "year" : "month";
      const email = clip(b.email, 200).toLowerCase(), name = clip(b.name, 100), business = clip(b.business, 160), domain = clip(b.domain, 120).toLowerCase();
      if (!HOSTING[tier]) return json({ error: "Pick a plan" }, 400);
      if (tier === "free" && type === "wordpress") return json({ error: "The free plan is for static sites. WordPress starts on Starter." }, 400);
      if (!name || !okEmail(email)) return json({ error: "Add your name and a valid email." }, 400);
      if (!b.agree) return json({ error: "Please accept the hosting terms." }, 400);
      const move = !!b.move && tier !== "free", moveDetails = clip(b.move_details, 1000);
      const price = hostPrice(tier, interval);
      const { data: acct, error } = await db.from("hosting_accounts").insert({ signup_ip: (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null, email, name, business, type, tier, plan_name: `${type === "wordpress" ? "WordPress" : "Website"} Hosting ${HOSTING[tier].name}`, wholesale: type === "wordpress" ? ({ starter: 33, business: 42, pro: 84 } as any)[tier] : 0, provider: type === "wordpress" ? "resellerspanel" : "cloudflare", billing_interval: tier === "free" ? null : interval, price, domain: domain || null, wants_move: move, move_details: moveDetails || null }).select().single();
      if (error) throw error;
      if (tier === "free") {
        await activateHosting(acct.id, {});
        return json({ ok: true, free: true, next: PORTAL });
      }
      const label = `${type === "wordpress" ? "WordPress" : "Website"} Hosting - ${HOSTING[tier].name} (${interval === "year" ? "yearly" : "monthly"})`;
      const meta = { kind: "hosting", hosting_id: acct.id, tier, type, interval };
      const s = await stripe("POST", "/checkout/sessions", {
        mode: "subscription", customer: await customerFor(email, business || name, { hosting: "yes" }),
        line_items: [lineItem(label, price, 1, interval as "month" | "year")],
        subscription_data: { metadata: meta, description: label },
        ...(type === "wordpress" ? { billing_address_collection: "required", phone_number_collection: { enabled: true }, customer_update: { address: "auto", name: "auto" } } : {}),
        metadata: meta, success_url: `${STORE}/hosting.html?welcome={CHECKOUT_SESSION_ID}`, cancel_url: `${STORE}/hosting.html?cancelled=1#plans`,
      });
      await db.from("hosting_accounts").update({ stripe_session_id: s.id }).eq("id", acct.id);
      return json({ ok: true, url: s.url });
    }

    if (action === "session_status") {
      const id = String(b.session_id || ""); if (!/^cs_/.test(id)) return json({ error: "Bad session" }, 400);
      const s = await stripe("GET", `/checkout/sessions/${id}`);
      if (s.status === "complete") await fulfillSession(s); // in case the webhook is slow
      return json({ ok: true, status: s.status, paid: s.payment_status === "paid" || s.payment_status === "no_payment_required", total: (s.amount_total || 0) / 100, kind: s.metadata?.kind, desc: s.metadata?.desc || null, email: s.customer_details?.email || null });
    }

    // ---------- signed-in client actions ----------
    const who = await authUser(req);
    if (!who) return json({ error: "Please sign in again." }, 401);

    if (action === "billing_portal") {
      let clientId = String(b.client_id || "");
      if (!clientId) { const { data: c } = await db.from("clients").select("id").eq("owner_user", who.user.id).limit(1).maybeSingle(); clientId = c?.id || ""; }
      let customer = "";
      if (b.hosting) {
        const { data: h } = await db.from("hosting_accounts").select("stripe_customer_id").eq("id", String(b.account_id || "")).maybeSingle();
        if (h?.stripe_customer_id && (who.isAdmin || (await myHosting(who)).includes(String(b.account_id)))) customer = h.stripe_customer_id;
      } else if (clientId && await canBill(who, clientId)) customer = await clientCustomer(clientId);
      else { const found = await stripe("GET", "/customers", { email: who.email, limit: 1 }); customer = found.data?.[0]?.id || ""; }
      if (!customer) return json({ error: "No billing account yet. It's created with your first payment." }, 404);
      const p = await stripe("POST", "/billing_portal/sessions", { customer, configuration: b.hosting ? PORTAL_HOSTING : PORTAL_CLIENTS, return_url: clip(b.return_url, 300).startsWith(MAIN) ? b.return_url : PORTAL + (b.hosting ? "#hosting" : "#billing") });
      return json({ ok: true, url: p.url });
    }

    if (action === "rp_retry") {
      if (!who.isAdmin) return json({ error: "Admins only" }, 403);
      const r = await rpProvision(String(b.id || ""));
      return json(r);
    }

    if (action === "hosting_change") {
      const id = String(b.account_id || ""), tier = String(b.tier || ""), interval = b.interval === "year" ? "year" : "month";
      if (!who.isAdmin && !(await myHosting(who)).includes(id)) return json({ error: "Hosting account not found" }, 404);
      const { data: h } = await db.from("hosting_accounts").select("*").eq("id", id).single() as any;
      if (!HOSTING[tier] || tier === "free") return json({ error: "Pick a paid plan. To stop paying, cancel from Manage billing." }, 400);
      if (!["static", "wordpress"].includes(h.type)) return json({ error: "To change a server or SSL plan, open a request and our team will switch it for you." }, 400);
      if (!h.stripe_subscription_id) {
        // free plan upgrading: start a new subscription through Checkout
        const label = `${h.type === "wordpress" ? "WordPress" : "Website"} Hosting - ${HOSTING[tier].name} (${interval === "year" ? "yearly" : "monthly"})`;
        const meta = { kind: "hosting_upgrade", hosting_id: h.id, tier, interval };
        const s = await stripe("POST", "/checkout/sessions", { mode: "subscription", customer: await customerFor(h.email, h.business || h.name, { hosting: "yes" }),
          line_items: [lineItem(label, hostPrice(tier, interval), 1, interval)], subscription_data: { metadata: meta, description: label }, metadata: meta,
          success_url: `${PORTAL}?upgraded=1#hosting`, cancel_url: `${PORTAL}#hosting` });
        return json({ ok: true, url: s.url });
      }
      const sub = await stripe("GET", `/subscriptions/${h.stripe_subscription_id}`);
      const item = sub.items?.data?.[0];
      await stripe("POST", `/subscriptions/${h.stripe_subscription_id}`, { proration_behavior: "create_prorations", cancel_at_period_end: false,
        items: [{ id: item.id, price_data: { currency: "usd", product: item.price.product, unit_amount: cents(hostPrice(tier, interval)), recurring: { interval } } }],
        metadata: { ...sub.metadata, tier, interval } });
      await db.from("hosting_accounts").update({ tier, plan_name: `${h.type === "wordpress" ? "WordPress" : "Website"} Hosting ${HOSTING[tier].name}`, billing_interval: interval, price: hostPrice(tier, interval), updated_at: new Date().toISOString() }).eq("id", h.id);
      return json({ ok: true, changed: true });
    }

    if (action === "autopay_start" || action === "autopay_cancel" || action === "autopay_check") {
      const { data: site } = await db.from("sites").select("*").eq("id", String(b.site_id || "")).maybeSingle();
      if (!site) return json({ error: "Website not found" }, 404);
      if (!(await canBill(who, site.client_id))) return json({ error: "Only the account owner or a billing team member can change autopay." }, 403);

      if (action === "autopay_cancel") {
        if (site.stripe_subscription_id) await stripe("DELETE", `/subscriptions/${site.stripe_subscription_id}`).catch(() => {});
        await db.from("sites").update({ autopay: false, stripe_subscription_id: null, subscription_status: "autopay_off" }).eq("id", site.id);
        await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, action: "autopay_off", detail: { by: who.email } });
        return json({ ok: true, autopay: false });
      }
      if (action === "autopay_check") {
        const { data: s2 } = await db.from("sites").select("autopay,subscription_status").eq("id", site.id).single();
        return json({ ok: true, autopay: !!s2?.autopay, status: s2?.subscription_status });
      }
      if (site.autopay && site.stripe_subscription_id) return json({ error: "Autopay is already on." }, 409);
      const { data: parent } = await db.from("invoices").select("*").eq("site_id", site.id).eq("recurring", "monthly").neq("status", "void").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!parent || !parent.next_issue_date) return json({ error: "Autopay becomes available once your monthly billing has started. Open a request if you need help." }, 400);
      const anchor = Math.floor(new Date(parent.next_issue_date + "T18:00:00Z").getTime() / 1000);
      const meta = { kind: "autopay", site_id: site.id, client_id: site.client_id };
      const s = await stripe("POST", "/checkout/sessions", {
        mode: "subscription", customer: await clientCustomer(site.client_id),
        line_items: [lineItem(parent.description || "Monthly website plan", Number(parent.amount), 1, "month"), ...(Number(parent.tax) > 0 ? [lineItem("Texas sales tax (6.6%)", Number(parent.tax), 1, "month")] : [])],
        subscription_data: { metadata: meta, ...(anchor > Date.now() / 1000 + 3600 * 48 ? { trial_end: anchor } : {}), description: "Autopay for your DataSpark monthly plan" },
        metadata: meta, success_url: `${PORTAL}?autopay=done#billing`, cancel_url: `${PORTAL}?autopay=cancelled#billing`,
      });
      await db.from("sites").update({ subscription_status: "approval_pending" }).eq("id", site.id);
      return json({ ok: true, url: s.url });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});

// Website clients and hosting customers already get free, auto-renewing SSL, so they shouldn't pay for a certificate.
async function hasFreeSsl(email: string, domain: string) {
  const bare = domain.replace(/^\*\./, "").replace(/^www\./, "");
  const { data: cl } = await db.from("clients").select("id").ilike("email", email);
  const ids = (cl || []).map((c: any) => c.id);
  if (ids.length) {
    const { data: st } = await db.from("sites").select("id").in("client_id", ids).neq("status", "cancelled").limit(1);
    if (st?.length) return true;
  }
  const { data: h } = await db.from("hosting_accounts").select("id").ilike("email", email).eq("status", "active").in("type", ["static", "wordpress"]).limit(1);
  if (h?.length) return true;
  if (bare) {
    const { data: sd } = await db.from("sites").select("id").ilike("domain", `%${bare}%`).neq("status", "cancelled").limit(1);
    if (sd?.length) return true;
    const { data: hd } = await db.from("hosting_accounts").select("id").ilike("domain", bare).eq("status", "active").in("type", ["static", "wordpress"]).limit(1);
    if (hd?.length) return true;
  }
  return false;
}

// ================= fulfilment =================
async function recordPayment(row: Record<string, unknown>) {
  await db.from("payments").upsert({ source: "stripe", ...row }, { onConflict: "source,paypal_id,event_type", ignoreDuplicates: true });
}

async function fulfillSession(s: any) {
  const m = s.metadata || {}, kind = m.kind;
  if (s.status !== "complete") return;
  if (kind === "domain") {
    // the domain store function owns registration; it re-checks the session with Stripe
    await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/domains`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm_session", session_id: s.id }) }).catch(() => {});
    return;
  }
  if (kind === "hosting") {
    await activateHosting(m.hosting_id, { customer: s.customer, subscription: s.subscription, session: s.id });
    return;
  }
  if (kind === "bundle") {
    // domain + hosting + email in one subscription checkout (15% off the first invoice)
    const { data: before } = await db.from("hosting_accounts").select("status,email,name,business").eq("id", m.hosting_id).maybeSingle();
    await activateHosting(m.hosting_id, { customer: s.customer, subscription: s.subscription, session: s.id });
    await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/domains`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "confirm_session", session_id: s.id }) }).catch(() => {});
    const { count: dupT } = await db.from("support_tickets").select("id", { count: "exact", head: true }).eq("topic", "Business email").eq("domain", m.domain).ilike("message", "Bundle order:%");
    if (before && before.status !== "active" && !dupT) {
      // ticket so the team sets up the mailbox(es); only once (first activation)
      const ref = "DS-" + Math.random().toString(36).slice(2, 8).toUpperCase();
      await db.from("support_tickets").insert({ ref, name: before.name, email: before.email, domain: m.domain, topic: "Business email", site: "domains",
        message: `Bundle order: set up ${m.mailboxes || 1} Zoho Mail mailbox${Number(m.mailboxes) > 1 ? "es" : ""} on ${m.domain} (paid, renews yearly). Hosting: ${m.type === "wordpress" ? "WordPress" : "Website"} Business. Ask the customer which addresses they want if not given.` }).then(() => {}, () => {});
      await adminMail(`Bundle sold: ${m.domain} (${money((s.amount_total || 0) / 100)})`, `<p>${esc(before.name)} &lt;${esc(before.email)}&gt;${before.business ? " (" + esc(before.business) + ")" : ""} bought the bundle for <b>${esc(m.domain)}</b>: ${esc(m.type === "wordpress" ? "WordPress" : "Website")} Hosting Business + ${esc(m.mailboxes || "1")} Zoho mailbox(es) + domain. Paid ${money((s.amount_total || 0) / 100)} (15% off year one).</p><p><b>Action:</b> set up the mailboxes (ticket ${ref}). Domain registration and hosting run automatically.</p>`, "bundle-" + s.id);
    }
    return;
  }
  if (kind === "hosting_upgrade") {
    const { data: h } = await db.from("hosting_accounts").select("*").eq("id", m.hosting_id).maybeSingle();
    if (!h || h.stripe_subscription_id === s.subscription) return;
    await db.from("hosting_accounts").update({ tier: m.tier, billing_interval: m.interval, price: hostPrice(m.tier, m.interval), status: "active", stripe_customer_id: s.customer, stripe_subscription_id: s.subscription, updated_at: new Date().toISOString() }).eq("id", h.id);
    await adminMail(`Hosting upgrade: ${h.email} -> ${m.tier}`, `<p>${esc(h.email)} upgraded ${esc(h.type)} hosting from free to ${esc(m.tier)} (${esc(m.interval)}).</p>`, "host-up-" + s.id);
    return;
  }
  if (kind === "autopay") {
    const { data: site } = await db.from("sites").select("*").eq("id", m.site_id).maybeSingle();
    if (!site || site.stripe_subscription_id === s.subscription) return;
    await db.from("sites").update({ autopay: true, subscription_status: "active", stripe_subscription_id: s.subscription, stripe_customer_id: s.customer, autopay_since: new Date().toISOString() }).eq("id", site.id);
    await db.rpc("queue_client_email", { p_client: site.client_id, p_kind: "autopay_on", p_data: { plan: site.plan === "pro" ? "Pro" : site.plan === "template" ? "Template" : "Care", first: null }, p_key: "apon:" + s.subscription });
    await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, action: "autopay_on", detail: { subscription: s.subscription } });
    return;
  }
  if (kind !== "pay") return;
  // one record per checkout session (the webhook and the thank-you page may both get here)
  const { data: seen } = await db.from("payments").select("id").eq("source", "stripe").eq("paypal_id", s.id).eq("event_type", "checkout.session.completed").maybeSingle();
  if (seen) return;
  const amount = (s.amount_total || 0) / 100;
  let clientId: string | null = m.client_id || null, siteId: string | null = null;
  if (!clientId && m.business) { const { data: c } = await db.from("clients").select("id").ilike("business_name", m.business).limit(1).maybeSingle(); clientId = c?.id || null; }
  if (clientId) { const { data: st } = await db.from("sites").select("id").eq("client_id", clientId).order("created_at").limit(1).maybeSingle(); siteId = st?.id || null; }
  await recordPayment({ client_id: clientId, site_id: siteId, event_type: "checkout.session.completed", paypal_id: s.id, amount, status: s.payment_status, method: "card", paid_on: new Date().toISOString().slice(0, 10), note: m.desc || null, raw: s });
  if (m.invoice_id) {
    const { data: inv } = await db.from("invoices").select("id,client_id,total,status,number").eq("id", m.invoice_id).maybeSingle();
    if (inv && inv.status === "due" && amount >= Number(inv.total) - 0.01) {
      await db.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", inv.id);
      await db.from("payments").update({ invoice_id: inv.id }).eq("source", "stripe").eq("paypal_id", s.id);
      await db.from("activity").insert({ client_id: inv.client_id, action: "invoice_paid_online", detail: { invoice: inv.number, amount } });
    }
  }
  if (s.mode === "subscription" && siteId && s.subscription && PLANS[m.item]?.site) {
    await db.from("sites").update({ stripe_subscription_id: s.subscription, stripe_customer_id: s.customer, subscription_status: "active" }).eq("id", siteId);
  }
  if (clientId && s.customer) await db.from("clients").update({ stripe_customer_id: s.customer }).eq("id", clientId).is("stripe_customer_id", null);
  if (SERVICE_ITEMS.includes(m.item)) {
    // New service order: open a support ticket so onboarding is tracked (reply promised within 1 business day).
    await db.from("support_tickets").insert({ ref: "DS-" + Math.random().toString(36).slice(2, 8).toUpperCase(), name: m.business || null, email: s.customer_details?.email || "unknown", topic: "New order",
      message: `New order: ${m.desc || m.item} (${money(amount)}${s.mode === "subscription" ? (PLANS[m.item]?.interval === "year" ? " first year" : " first month") : ""}). Stripe session ${s.id}. Contact the customer to start onboarding.` +
        (CHECKLIST[m.item] ? "\n\nChecklist:\n" + CHECKLIST[m.item].map((x) => "- " + x).join("\n") : ""), site: "websites" });
  }
  await adminMail(`${s.mode === "subscription" ? "New subscription" : "Payment received"} - ${m.business || ""} - ${money(amount)}`,
    `<p><b>${esc(m.desc || "")}</b></p><p>Business: ${esc(m.business)}<br>Email: ${esc(s.customer_details?.email)}<br>Total: ${money(amount)}${s.mode === "subscription" ? " (first month)" : ""}<br>Stripe: ${esc(s.payment_intent || s.subscription || s.id)}<br>Matched client: ${clientId ? "yes" : "<b>no, match it in the admin portal</b>"}</p>` +
    `<p style="color:#666;font-size:13px">Terms accepted: ${esc(m.consent_terms || "")} at ${esc(m.consent_at || "")} (ref ${esc(m.consent_ref || "")}) on ${esc(m.consent_page || "")}</p>`, "pay-" + s.id);
}

async function activateHosting(id: string, o: { customer?: string; subscription?: string; session?: string }) {
  // claim atomically so the webhook and the thank-you page can't both activate (and double-order) it
  const { data: claimed } = await db.from("hosting_accounts").update({ status: "active" }).eq("id", id).neq("status", "active").select("*");
  const a = claimed?.[0];
  if (!a) return;
  const client = await findOrCreateClient(a.email, a.business, a.name, "hosting");
  let periodEnd: string | null = null;
  if (o.subscription) { try { const sub = await stripe("GET", `/subscriptions/${o.subscription}`); periodEnd = new Date(sub.current_period_end * 1000).toISOString(); } catch { /* */ } }
  await db.from("hosting_accounts").update({ status: "active", client_id: client.id, stripe_customer_id: o.customer || null, stripe_subscription_id: o.subscription || null, current_period_end: periodEnd, updated_at: new Date().toISOString() }).eq("id", a.id);
  if (o.customer) await db.from("clients").update({ stripe_customer_id: o.customer }).eq("id", client.id).is("stripe_customer_id", null);
  const plan = planLabel(a);
  const rp = PRODUCTS[a.tier]?.rp || (a.type === "wordpress" ? ({ starter: "Beginner", business: "Professional", pro: "Expert" } as any)[a.tier] + " (Cloud Hosting)" : "");
  const steps = ["vps", "semi", "dedicated"].includes(a.type)
    ? `<p>We're setting up your server now. You'll get your login details by email, usually within one business day${a.type === "dedicated" ? " (dedicated servers can take up to 3 business days)" : ""}.</p>`
    : a.type === "ssl"
    ? `<p>We're ordering your certificate for <b>${esc(a.domain || "your domain")}</b>. We'll email you the next step (a quick domain verification), usually within one business day.</p>`
    : a.type === "wordpress"
    ? `<p>We're setting up your WordPress hosting now and will email your login within one business day${a.wants_move ? ", then move your existing site over for free" : ""}.</p>`
    : `<p><b>Next step:</b> sign in to your client portal with this email address and open <b>Hosting</b> to upload your site as a ZIP file. It goes live on a free address right away${a.tier === "free" ? "" : ", and we'll connect your own domain with free SSL"}.</p><p><a href="${PORTAL}#hosting" style="display:inline-block;background:#5B2EC9;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:600">Open my hosting</a></p>` +
      (a.wants_move ? `<p>You asked us to move your current site. Reply with where it's hosted now and we'll take care of it for free.</p>` : "");
  await mail([a.email], `Your ${plan} is ready`, `<p>Hi ${esc((a.name || "").split(" ")[0] || "there")},</p><p>Welcome to DataSpark hosting. Your <b>${esc(plan)}</b> plan is active${a.price ? ` (${money(Number(a.price))}/${a.billing_interval})` : ""}.</p>${steps}<p>You can manage billing or cancel any time from your portal at <a href="${PORTAL}#hosting">websites.datasparktech.com/portal</a>.</p>`, "host-welcome-" + a.id, "DataSpark Domains <domains@datasparktech.com>");
  await db.from("leads").insert({ source: "hosting", stage: "won", name: a.name, email: a.email, business: a.business, website: a.domain, client_id: client.id, message: `Signed up for ${plan}${a.wants_move ? " and wants their site moved" : ""}.` }).then(() => {}, () => {});
  let auto: any = null;
  if (a.provider === "resellerspanel") auto = await rpProvision(a.id);
  if (auto?.ok) return;
  await adminMail(`New hosting: ${plan} - ${a.email}`, `<p>${esc(a.name)} &lt;${esc(a.email)}&gt; ${a.business ? "(" + esc(a.business) + ")" : ""}<br>${esc(plan)}, ${a.price ? money(Number(a.price)) + "/" + a.billing_interval : "free"}<br>Domain: ${esc(a.domain || "-")}<br>Move existing site: ${a.wants_move ? "YES - " + esc(a.move_details || "") : "no"}</p>${a.provider === "resellerspanel" ? `<p><b>Action:</b> in ResellersPanel, use Buy @ Wholesale to order <b>${esc(rp)}</b> for this customer (wholesale about ${money(Number(a.wholesale || 0))}${a.type === "ssl" || a.type === "wordpress" ? "/yr" : "/mo"}), then email them their login and add a note in Admin → Hosting.</p>${auto?.error ? `<p style="color:#b42318">Automatic order didn't go through: ${esc(auto.error)}. Fix it and press Retry in Admin → Hosting, or order by hand.</p>` : ""}` : ""}`, "host-admin-" + a.id);
}

// ================= webhook events =================
async function siteForSub(subId: string) {
  return (await db.from("sites").select("*").eq("stripe_subscription_id", subId).maybeSingle()).data;
}

async function handleEvent(ev: any) {
  const o = ev.data?.object || {}, type: string = ev.type;
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") return fulfillSession(o);

  if (type === "invoice.paid" && o.subscription) {
    const amount = (o.amount_paid || 0) / 100;
    // hosting renewals
    let { data: h } = await db.from("hosting_accounts").select("*").eq("stripe_subscription_id", o.subscription).maybeSingle();
    const hid = o.subscription_details?.metadata?.hosting_id;
    if (!h && hid) {
      h = (await db.from("hosting_accounts").select("*").eq("id", hid).maybeSingle()).data;
      if (h && h.status !== "active") { await activateHosting(h.id, { customer: o.customer, subscription: o.subscription }); h = (await db.from("hosting_accounts").select("*").eq("id", hid).maybeSingle()).data; }
    }
    if (h) {
      await db.from("hosting_accounts").update({ status: "active", current_period_end: o.lines?.data?.[0]?.period?.end ? new Date(o.lines.data[0].period.end * 1000).toISOString() : h.current_period_end, updated_at: new Date().toISOString() }).eq("id", h.id);
      await recordPayment({ client_id: h.client_id, event_type: type, paypal_id: o.id, amount, status: "paid", method: "card", paid_on: new Date().toISOString().slice(0, 10), note: (h.bundle_id ? (o.billing_reason === "subscription_create" ? "Bundle (domain + hosting + email): " : "Bundle renewal (hosting + email): ") + (h.domain || "") : "Hosting: " + (h.plan_name || h.tier)), raw: o });
      if (h.provider === "resellerspanel" && o.billing_reason === "subscription_cycle") await rpRenew(h, o.id);
      return;
    }
    const site = await siteForSub(o.subscription);
    await recordPayment({ client_id: site?.client_id ?? null, site_id: site?.id ?? null, event_type: type, paypal_id: o.id, amount, status: "paid", method: "card", paid_on: new Date().toISOString().slice(0, 10), raw: o });
    if (!site) return;
    if (site.autopay && amount > 0) await autopayPaid(site, amount, o.id);
    await db.from("sites").update({ subscription_status: "active" }).eq("id", site.id);
    if (site.status === "suspended" && site.suspended_reason === "payment") await restore(site, type);
    return;
  }

  if (type === "invoice.payment_failed" && o.subscription) {
    const { data: h } = await db.from("hosting_accounts").select("id,email,name").eq("stripe_subscription_id", o.subscription).maybeSingle();
    if (h) { await db.from("hosting_accounts").update({ status: "past_due", updated_at: new Date().toISOString() }).eq("id", h.id); return; }
    const site = await siteForSub(o.subscription); if (!site) return;
    await db.from("sites").update({ subscription_status: "payment_failed" }).eq("id", site.id);
    if (site.autopay) await db.rpc("queue_client_email", { p_client: site.client_id, p_kind: "autopay_failed", p_data: {}, p_key: "apfail:" + o.id });
    await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, action: "payment_failed", detail: { invoice: o.id } });
    return; // Stripe retries automatically; we only act when the subscription is finally cancelled
  }

  if (type === "customer.subscription.deleted" || (type === "customer.subscription.updated" && ["unpaid", "canceled"].includes(o.status))) {
    const { data: h } = await db.from("hosting_accounts").select("*").eq("stripe_subscription_id", o.id).maybeSingle();
    if (h) {
      await db.from("hosting_accounts").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", h.id);
      await adminMail(`Hosting cancelled: ${h.email}`, `<p>${esc(h.plan_name || h.type + " " + h.tier)} for ${esc(h.email)} was cancelled. ${h.provider === "resellerspanel" ? "Cancel the service in ResellersPanel (My Clients) so the wallet is not charged again." : "The site stays up for 7 days, then take it down."}</p>`, "host-cancel-" + h.id);
      return;
    }
    const site = await siteForSub(o.id); if (!site) return;
    if (site.autopay) {
      await db.from("sites").update({ autopay: false, stripe_subscription_id: null, subscription_status: "autopay_off" }).eq("id", site.id);
      await db.rpc("queue_client_email", { p_client: site.client_id, p_kind: "autopay_off", p_data: {}, p_key: "apoff:" + o.id });
      return;
    }
    const inTerm = !site.term_end || new Date(site.term_end) > new Date();
    await db.from("sites").update({ subscription_status: "cancelled" }).eq("id", site.id);
    if (inTerm && site.status === "live") {
      await db.from("sites").update({ status: "suspended", suspended_reason: "payment", suspended_at: new Date().toISOString() }).eq("id", site.id);
      if (site.repo) await updateRepoConfig(site.repo, { suspended: true, suspendedMessage: "This website is temporarily unavailable." }, "Auto-suspend: subscription ended").catch(() => {});
      await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, action: "auto_suspend", detail: { event: type } });
      await adminMail(`Site suspended (subscription ended in term): ${site.name}`, `<p>The Stripe subscription for site ${esc(site.name)} ended during the 12-month term. The site is marked suspended; the holding page was switched on automatically.</p>`, "susp-" + o.id);
    }
    return;
  }

  if (type === "charge.dispute.created") {
    await db.from("activity").insert({ action: "payment_dispute", detail: { dispute: o.id, charge: o.charge, amount: (o.amount || 0) / 100, reason: o.reason } });
    await adminMail("Payment dispute opened", `<p>Dispute ${esc(o.id)} for ${money((o.amount || 0) / 100)} (${esc(o.reason)}). Respond in the Stripe dashboard.</p>`, "disp-" + o.id);
  }
}

async function restore(site: any, why: string) {
  if (site.repo) await updateRepoConfig(site.repo, { suspended: false, suspendedMessage: "" }, "Auto-restore: payment received").catch(() => {});
  await db.from("sites").update({ status: "live", suspended_reason: null, suspended_at: null }).eq("id", site.id);
  await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, action: "auto_restore", detail: { event: why } });
}

async function autopayPaid(site: any, amount: number, stripeInvoice: string) {
  const { data: open } = await db.from("invoices").select("id,total,number").eq("site_id", site.id).eq("status", "due").eq("source", "recurring").order("due_date").limit(1).maybeSingle();
  if (open && amount >= Number(open.total) - 0.02) {
    await db.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", open.id);
    await db.from("payments").update({ invoice_id: open.id }).eq("source", "stripe").eq("paypal_id", stripeInvoice);
    return;
  }
  if (open) return;
  const { data: parent } = await db.from("invoices").select("*").eq("site_id", site.id).eq("recurring", "monthly").neq("status", "void").order("created_at", { ascending: false }).limit(1).maybeSingle();
  const tax = parent ? Number(parent.tax || 0) : r2(amount / (1 + TAX) * TAX);
  const { data: ni } = await db.from("invoices").insert({ client_id: site.client_id, site_id: site.id, description: parent?.description || "Monthly website plan (autopay)",
    amount: r2(amount - tax), tax, due_date: new Date().toISOString().slice(0, 10), status: "paid", paid_at: new Date().toISOString(), source: "autopay", recurring_parent: parent?.id || null }).select("id,number,description,total,paid_at").single();
  if (ni) {
    await db.from("payments").update({ invoice_id: ni.id }).eq("source", "stripe").eq("paypal_id", stripeInvoice);
    await db.rpc("queue_client_email", { p_client: site.client_id, p_kind: "receipt", p_data: { number: ni.number, description: ni.description, total: ni.total, paid_at: ni.paid_at, autopay: true }, p_key: "paid:" + ni.id });
  }
  if (parent?.next_issue_date && new Date(parent.next_issue_date + "T12:00:00").getTime() - Date.now() < 5 * 864e5) {
    const n = new Date(parent.next_issue_date + "T12:00:00"); n.setMonth(n.getMonth() + 1);
    await db.from("invoices").update({ next_issue_date: n.toISOString().slice(0, 10) }).eq("id", parent.id);
  }
}

// ================= ResellersPanel automation =================
const RP_RETURN = "https://thankyou.duoservers.com/";
async function rpProvision(id: string): Promise<{ ok: boolean; error?: string; username?: string }> {
  const { data: a } = await db.from("hosting_accounts").select("*").eq("id", id).maybeSingle();
  if (!a) return { ok: false, error: "Account not found" };
  if (a.rp_status === "ordered" || a.rp_status === "ordering") return { ok: true, username: a.rp_username };
  if (a.type === "ssl") return { ok: false, error: "SSL certificates are ordered in the reseller panel by hand (the API doesn't sell them)" };
  if (!rpReady()) { await db.from("hosting_accounts").update({ rp_status: "manual", rp_error: "API not connected" }).eq("id", a.id); return { ok: false, error: "ResellersPanel API is not connected yet" }; }
  const { data: lock } = await db.from("hosting_accounts").update({ rp_status: "ordering" }).eq("id", a.id).or("rp_status.is.null,rp_status.in.(manual,failed)").select("id");
  if (!lock?.length) return { ok: true, username: a.rp_username };
  try {
    const cust0 = a.stripe_customer_id ? await stripe("GET", `/customers/${a.stripe_customer_id}`) : {};
    const sd = a.stripe_session_id ? (await stripe("GET", `/checkout/sessions/${a.stripe_session_id}`).catch(() => ({})))?.customer_details || {} : {};
    const cust = { name: sd.name || cust0.name, phone: sd.phone || cust0.phone, address: sd.address?.line1 ? sd.address : cust0.address };
    const ad = cust.address || {}, nm = String(cust.name || a.name || "").trim().split(/\s+/);
    const first = nm[0] || "Customer", last = nm.slice(1).join(" ") || first;
    const rpName = PRODUCTS[a.tier]?.rp || ({ starter: "Beginner", business: "Professional", pro: "Expert" } as any)[a.tier];
    const plan = await planId(a.type, rpName);
    const username = a.rp_username || await freeUsername(a.business || a.name || a.email.split("@")[0]);
    const params: Record<string, unknown> = {
      firstname: first, lastname: last, username, email: a.email, company_name: a.business || undefined,
      address1: ad.line1 || "N/A", address2: ad.line2 || undefined, city: ad.city || "N/A", state: ad.state || "N/A", zip: ad.postal_code || "00000", country: ad.country || "US",
      phone: String(cust.phone || "").replace(/[^\d+]/g, "") || "+10000000000", ip: a.signup_ip || "127.0.0.1",
      currency: "USD", plan, period: a.type === "wordpress" ? 12 : 1, price_type: "wholesale", payment_method: "Wallet",
      return_url: RP_RETURN, cancel_url: RP_RETURN, signup_from: "domain.datasparktech.com",
    };
    let rootpass = "";
    if (a.type === "wordpress" && a.domain) params.domains = [{ type: "host", domain: a.domain }];
    if (a.type === "vps" || a.type === "dedicated") {
      rootpass = strongPassword();
      const host = `server.${(a.domain || `${username}.datasparktech.com`).replace(/^www\./, "")}`;
      params[a.type] = { os: await pickOs(a.type), rootpass, hostname: host };
    }
    const res = await rp("order", "create", params);
    const ref = String(res.temporary_id || res.order_id || res.id || "");
    const months = a.type === "wordpress" ? 12 : 1;
    const needsPay = res.redirect && Number(res.redirect) === 1;
    await db.from("hosting_accounts").update({ rp_status: needsPay ? "pending_payment" : "ordered", rp_username: username, rp_order_ref: ref || null, rp_error: needsPay ? "ResellersPanel asked for a payment redirect; check the wallet and the order in the reseller panel" : null, rp_paid_until: new Date(Date.now() + months * 30.5 * 864e5).toISOString(), notes: `${a.notes ? a.notes + "\n" : ""}Auto-ordered in ResellersPanel as ${username}${ref ? " (ref " + ref + ")" : ""}` }).eq("id", a.id);
    const plan_ = planLabel(a);
    const creds = rootpass ? `<p>Server root login: user <b>root</b>, password <b>${esc(rootpass)}</b>. Please change it after your first login. We don't keep a copy.</p>` : "";
    await mail([a.email], `Your ${plan_} is being set up`, `<p>Hi ${esc(first)},</p><p>Your <b>${esc(plan_)}</b> has been ordered and is being set up now. Your control panel username is <b>${esc(username)}</b>. You'll get a separate email with your control panel login link and password as soon as the account is live, usually within minutes${a.type === "dedicated" ? " (dedicated servers can take 1 to 3 business days)" : ""}.</p>${creds}<p>Manage billing any time in your portal at <a href="${PORTAL}#hosting">websites.datasparktech.com/portal</a>. Questions? Just reply to this email.</p>`, "rp-ok-" + a.id, "DataSpark Domains <domains@datasparktech.com>");
    await adminMail(`Auto-ordered in ResellersPanel: ${plan_} - ${a.email}`, `<p>${esc(rpName)} ordered from the wallet as <b>${esc(username)}</b>${ref ? " (ref " + esc(ref) + ")" : ""}. Wholesale about ${money(Number(a.wholesale || 0))}.</p>${needsPay ? "<p><b>Check:</b> ResellersPanel returned a payment redirect, so the wallet may not have covered it. Look at Orders in the reseller panel.</p>" : ""}`, "rp-adm-" + a.id);
    return { ok: true, username };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 300);
    await db.from("hosting_accounts").update({ rp_status: "failed", rp_error: msg }).eq("id", a.id);
    return { ok: false, error: msg };
  }
}

async function rpRenew(h: any, invoiceId: string) {
  if (!h.rp_username || h.rp_status !== "ordered") return;
  const months = h.type === "wordpress" ? 12 : 1;
  if (h.type === "wordpress" && h.rp_paid_until && new Date(h.rp_paid_until).getTime() - Date.now() > 10 * 864e5) return; // yearly wholesale still prepaid
  try {
    const cust = h.stripe_customer_id ? await stripe("GET", `/customers/${h.stripe_customer_id}`) : {};
    await rp("renew", "create", { username: h.rp_username, ip: h.signup_ip || "127.0.0.1", currency: "USD", price_type: "wholesale", payment_method: "Wallet", country: cust.address?.country || "US", return_url: RP_RETURN, cancel_url: RP_RETURN, renew_plan: 1 });
    const base = h.rp_paid_until && new Date(h.rp_paid_until) > new Date() ? new Date(h.rp_paid_until) : new Date();
    await db.from("hosting_accounts").update({ rp_paid_until: new Date(base.getTime() + months * 30.5 * 864e5).toISOString(), rp_error: null }).eq("id", h.id);
  } catch (e) {
    await db.from("hosting_accounts").update({ rp_error: "Renewal: " + (e as Error).message.slice(0, 250) }).eq("id", h.id);
    await adminMail(`ResellersPanel renewal FAILED: ${h.plan_name} - ${h.email}`, `<p>The customer paid us (Stripe invoice ${esc(invoiceId)}), but the wholesale renewal didn't go through: ${esc((e as Error).message)}.</p><p>Top up the wallet and renew <b>${esc(h.rp_username)}</b> in the reseller panel so the service isn't suspended.</p>`, "rp-renfail-" + invoiceId);
  }
}
