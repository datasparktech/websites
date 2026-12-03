// Portal shop: a signed-in client adds a service from the client portal and pays on a prefilled Stripe Checkout,
// then lands back in the portal. Orders live in public.service_orders (with any setup answers, e.g. Sparky).
// Actions: catalog (public), checkout (owner), confirm (owner, after returning from Stripe), sync (timer: confirms
// paid orders whose customer never came back to the portal).
// Prices must match stripe-pay (ONE_TIME / PLANS). Stripe sessions carry metadata.kind = "portal" so stripe-pay leaves
// them alone; this function records the payment, opens the onboarding ticket and emails the team.
import { admin, cors, json, isCron, denied } from "./mini.ts";
import { stripe, cents, customerFor } from "./stripe.ts";

const db = admin();
const PORTAL = "https://websites.datasparktech.com/portal/";
const TAX = 0.066; // Texas sales tax on website services (80% of 8.25%)
const r2 = (n: number) => Math.round(n * 100) / 100;
const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: number) => "$" + n.toFixed(2);

type Item = { name: string; price: number; every?: "month" | "year"; min?: number; group: string; blurb: string; page: string; checklist: string[] };
export const CATALOG: Record<string, Item> = {
  assistant: { group: "Grow", name: "AI Chat Assistant (Sparky)", price: 19, every: "month", blurb: "Answers your website visitors 24/7 and sends you their details. Free with the Pro plan.", page: "",
    checklist: ["Read the setup answers below", "Admin > client > Chat assistant: create it with their goal, FAQs, services/prices, hours, tone, languages, name and greeting", "Set where leads go and the never-say list", "Test it on their site, then tell the client it is live"] },
  reputation: { group: "Grow", name: "Reviews & Reputation", price: 39, every: "month", blurb: "More 5-star reviews, with replies drafted for you.", page: "reviews-reputation",
    checklist: ["Get the Google review link and a customer list", "Turn on review requests in the Review booster", "Draft replies to new reviews within 2 business days (client approves)"] },
  social: { group: "Grow", name: "Social Media Posts", price: 99, every: "month", blurb: "12 posts a month, done for you.", page: "social-media-management",
    checklist: ["Get manager access to their Facebook Page, Instagram and Google profile (never their password)", "Agree on tone and a monthly theme", "Draft 12 posts and send for approval"] },
  content: { group: "Grow", name: "Blog & Content", price: 99, every: "month", blurb: "2 articles a month on your website.", page: "blog-content",
    checklist: ["Agree on 6 topics", "Write 2 articles a month (~800 words), client approves", "Publish with titles, descriptions and internal links"] },
  seo: { group: "Grow", name: "Local SEO", price: 149, every: "month", blurb: "Show up in local Google searches.", page: "local-seo",
    checklist: ["Keyword and competitor check for their area", "On-page fixes and service-area pages", "Monthly ranking report"] },
  gbp_care: { group: "Grow", name: "Google Profile Care", price: 29, every: "month", blurb: "Posts, photos and a monthly Google Maps report.", page: "google-business-profile-management",
    checklist: ["Get manager access to the Google Business Profile", "Post weekly updates", "Monthly Google Maps report"] },
  gbp_mgmt: { group: "Grow", name: "Google Business Profile Management", price: 49, every: "month", blurb: "Posts, photos and review replies on your Google profile.", page: "google-business-profile-management",
    checklist: ["Get manager access to the Google Business Profile", "Optimize categories, services and photos", "Reply to reviews and Q&A"] },
  listings: { group: "Grow", name: "Business Listings Sync", price: 29, every: "month", blurb: "Your details kept correct on Yelp, Apple Maps, Bing and more.", page: "business-listings",
    checklist: ["Collect exact name, address, phone, hours, categories, photos", "Claim/update the major directories", "Fix duplicates and mismatches"] },
  ads_mgmt: { group: "Grow", name: "Google & Facebook Ads Management", price: 199, every: "month", blurb: "Google and Facebook ads, run for you. Ad spend is paid to Google or Meta.", page: "ads-management",
    checklist: ["Kickoff call: goals, budget, service area", "Client grants access to Google Ads / Meta Ads (billing on their card)", "Set up conversion tracking and launch"] },
  booking: { group: "Website", name: "Online Booking Add-on", price: 15, every: "month", blurb: "Let customers book appointments 24/7.", page: "online-booking",
    checklist: ["Get their services, durations and availability", "Set up the booking calendar and add it to the site"] },
  ada_monitor: { group: "Website", name: "Accessibility Monitoring", price: 19, every: "month", blurb: "A monthly accessibility check of your website.", page: "website-accessibility",
    checklist: ["Monthly accessibility scan", "Fix new issues on DataSpark-hosted sites; report others"] },
  ada_audit: { group: "Website", name: "Accessibility (ADA) Audit & Fixes", price: 149, blurb: "A WCAG accessibility audit, with fixes on sites we host.", page: "website-accessibility",
    checklist: ["Automated WCAG 2.1 AA scan plus manual keyboard and screen-reader check", "Fix issues on DataSpark-hosted sites", "Send the report and accessibility statement"] },
  store_build: { group: "Website", name: "Online Store Build", price: 699, blurb: "Sell online with your own store.", page: "online-store",
    checklist: ["Collect products, prices, photos, shipping and tax rules", "Build the store and connect payments", "Train the client"] },
  migration: { group: "Website", name: "Website & Email Move", price: 99, blurb: "Move your site and email to us without downtime.", page: "website-migration",
    checklist: ["Get current host/registrar access", "Copy site and email, test, then switch DNS"] },
  brand_starter: { group: "Brand", name: "Logo & Brand Starter Kit", price: 99, blurb: "A logo plus your brand colors and fonts.", page: "branding",
    checklist: ["Get business name, style ideas and colors they like", "Send the logo concept and revisions as described on the branding page", "Deliver logo files and color/font sheet"] },
  branding: { group: "Brand", name: "Branding Kit", price: 249, blurb: "A full branding kit: logo, colors and fonts.", page: "branding",
    checklist: ["Brand questionnaire (style, colors, examples they like)", "Logo concepts and revisions as described on the branding page", "Deliver logo files, colors and fonts"] },
  workspace_setup: { group: "Email", name: "Google Workspace Setup", price: 49, blurb: "Google email set up on your domain. Google bills you directly.", page: "google-workspace-microsoft-365",
    checklist: ["Client signs up for Google Workspace", "Verify the domain; set MX, SPF, DKIM, DMARC", "Create up to 5 users; test"] },
  m365_setup: { group: "Email", name: "Microsoft 365 Setup", price: 49, blurb: "Microsoft 365 email set up on your domain. Microsoft bills you directly.", page: "google-workspace-microsoft-365",
    checklist: ["Client signs up for Microsoft 365", "Verify the domain; set MX, SPF, DKIM, DMARC, autodiscover", "Create up to 5 users; test"] },
};
const LABELS: Record<string, string> = { goal: "Main goal", faqs: "Top customer questions and answers", services: "Services and prices to mention", hours: "Hours and service area",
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
  const it = CATALOG[o.item];
  const { data: c } = await db.from("clients").select("id,business_name,email").eq("id", o.client_id).single() as any;
  const paid = s ? (s.amount_total || 0) / 100 : 0;
  const ref = "DS-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  const how = s ? `${money(paid)}${o.recurring ? ` first ${o.recurring}` : ""}, paid in the portal` : "included with their plan, no charge";
  await db.from("support_tickets").insert({ ref, name: c.business_name, email: c.email, topic: "New order", client_id: c.id, site: "websites",
    message: `New order from the client portal: ${o.name} (${how}). Contact the customer within 1 business day to start.` +
      (it?.checklist?.length ? "\n\nChecklist:\n" + it.checklist.map((x) => "- " + x).join("\n") : "") + answersText(o) + `\n\nPortal order ${String(o.id).slice(0, 8)}${s ? ", Stripe " + s.id : ""}` });
  await db.from("service_orders").update({ ticket_ref: ref, amount_paid: paid, stripe_subscription_id: s?.subscription || null }).eq("id", o.id);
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  const action = String(b.action || "");
  try {
    if (action === "catalog") return json({ ok: true, tax: TAX, items: Object.entries(CATALOG).map(([id, x]) => ({ id, name: x.name, price: x.price, every: x.every || null, group: x.group, blurb: x.blurb, page: x.page || null })) });

    if (action === "sync") {
      if (!(await isCron(req))) return denied();
      const { data: list } = await db.from("service_orders").select("*").eq("status", "pending").not("stripe_session_id", "is", null).gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString()).limit(50);
      let paid = 0;
      for (const o of list || []) { try { if ((await confirmOrder(o)) === "paid") paid++; } catch { /* next run */ } }
      await db.from("service_orders").update({ status: "cancelled" }).eq("status", "pending").lt("created_at", new Date(Date.now() - 2 * 864e5).toISOString());
      return json({ ok: true, checked: (list || []).length, paid });
    }

    const w = await who(req);
    if (!w) return json({ error: "Please sign in again." }, 401);

    if (action === "checkout") {
      const clientId = String(b.client_id || ""), item = String(b.item || ""), it = CATALOG[item];
      if (!clientId || !(await canBuy(w, clientId))) return json({ error: "Only the account owner can add paid services. Ask them, or open a request." }, 403);
      if (!it) return json({ error: "That service isn't available here. Open a request and we'll help." }, 400);
      if (!b.agree) return json({ error: "Please accept the terms." }, 400);
      let intake = b.intake && typeof b.intake === "object" && !Array.isArray(b.intake) ? b.intake : {};
      intake = Object.fromEntries(Object.entries(intake).slice(0, 30).map(([k, v]) => [clip(k, 40), clip(v, 3000)]).filter(([, v]) => v));
      if (item === "assistant" && !String(intake.goal || "").trim()) return json({ error: "Please pick Sparky's main goal." }, 400);
      const { data: c } = await db.from("clients").select("id,business_name,email").eq("id", clientId).single() as any;
      const { data: sites } = await db.from("sites").select("id,plan,status").eq("client_id", clientId).order("created_at");
      const included = item === "assistant" && (sites || []).some((x: any) => x.plan === "pro");
      if (it.every && !included) {
        const { count } = await db.from("service_orders").select("id", { count: "exact", head: true }).eq("client_id", clientId).eq("item", item).in("status", ["paid", "included", "active"]);
        if (count) return json({ error: `You already have ${it.name}. Open a request if you'd like to change it.` }, 409);
      }
      const { data: o, error: oe } = await db.from("service_orders").insert({ client_id: clientId, site_id: sites?.[0]?.id || null, item, name: it.name, price: included ? 0 : it.price,
        recurring: included ? null : it.every || null, intake, note: clip(b.note, 2000) || null, status: included ? "included" : "pending", created_by: w.id }).select("*").single();
      if (oe) throw oe;
      if (included) { await finish(o, null); return json({ ok: true, included: true }); }
      const desc = it.every ? `${it.name} ($${it.price}/${it.every} + tax)` : it.name;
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
