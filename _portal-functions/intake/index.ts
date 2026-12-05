// Public form intake: DataSpark website forms -> CRM leads, client websites -> client lead inbox.
// Spam protection: honeypot field, size limits, max 8 submissions per IP per 10 minutes,
// 10-minute duplicate check per email and form, and a random-text / too-fast bot filter (stored as lost, no ack email).
import { admin, cors, json } from "./mini.ts";

const s = (v: unknown, n = 300) => (typeof v === "string" ? v.trim().slice(0, n) : null) || null;
const SOURCES = ["preview_form", "contact", "audit", "call", "chat", "referral", "free_site"];
const FREE_TOTAL = 10; // free custom websites offer (portfolio launch)
const FREE_TAKEN = ["preview_building", "preview_sent", "approved", "won"];


// ---------- spam checks ----------
// Bot strings look like "iJXHwqqqhnPktmBNFFDTKD": one long run of letters with many case flips and no spaces.
function gibberish(t: string | null) {
  if (!t) return false;
  return t.split(/[\s\]\[:,.]+/).some((w) => {
    if (w.length < 12 || !/^[A-Za-z]+$/.test(w)) return false;
    const flips = (w.match(/[a-z][A-Z]|[A-Z][a-z]/g) || []).length;
    return flips >= 5;
  });
}
function looksLikeSpam(b: any) {
  const msg = typeof b.message === "string" ? b.message.replace(/^\[[^\]]*\]\s*/, "") : null; // drop our "[Software project: …]" prefix
  if (gibberish(s(b.name, 120)) || gibberish(msg) || gibberish(s(b.business, 160))) return "random text";
  if (typeof b._t === "number" && b._t > 0 && b._t < 2500) return "submitted too fast";
  return null;
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const TOPICS = ["General question", "Domain", "Transfer", "Transfer a domain", "Business email", "Hosting", "Website", "Billing", "Premium domain quote", "Connect my domain", "Logo or Google profile", "Online store", "Booking", "Local SEO", "Google Business Profile", "Branding", "Website care", "Site move", "Reseller program", "Site is down (urgent)", "Other"];

// ---------- referral partners ----------
async function partnerToken(code: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("partner:" + code));
  return [...new Uint8Array(sig)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const SITE = "https://websites.datasparktech.com";
async function partnerSignup(db: any, b: any, email: string | null) {
  const name = s(b.name, 100), company = s(b.company, 120), kind = s(b.partner_kind, 40);
  if (!name || !email) return json({ error: "Please add your name and email." }, 400);
  if (!b.agree) return json({ error: "Please accept the partner terms." }, 400);
  const { data: ex } = await db.from("partners").select("code,name").ilike("email", email).maybeSingle();
  let code = ex?.code;
  if (!code) {
    const base = (name.split(/\s+/)[0] || "PARTNER").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 8) || "PARTNER";
    for (let i = 0; i < 5 && !code; i++) {
      const c = base + Math.floor(1000 + Math.random() * 9000);
      const { error } = await db.from("partners").insert({ code: c, name, email, company, kind, phone: s(b.phone, 40) });
      if (!error) code = c;
    }
    if (!code) return json({ error: "Could not sign you up. Please email connect@datasparktech.com." }, 500);
    await db.from("leads").insert({ source: "referral", stage: "new", name, email, business: company, message: `Joined the referral partner program (${kind || "partner"}). Code ${code}.`, details: { origin: "partner_signup", partner_code: code } }).then(() => {}, () => {});
  }
  const link = `${SITE}/?ref=${code}`, dash = `${SITE}/partners.html?code=${code}&k=${await partnerToken(code)}`;
  await db.from("email_outbox").insert({ to_email: email, kind: "partner_welcome", data: { name: ex?.name || name, link, dash }, dedupe_key: `pwel:${code}:${new Date().toISOString().slice(0, 10)}` }).then(() => {}, () => {});
  return json({ ok: true, code, link, existing: !!ex });
}
async function partnerStats(db: any, b: any) {
  const code = String(b.code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
  if (!code || String(b.k || "") !== await partnerToken(code)) return json({ error: "This partner link isn't valid. Use the link from your welcome email." }, 403);
  const { data: p } = await db.from("partners").select("id,name,code,created_at").eq("code", code).maybeSingle();
  if (!p) return json({ error: "Partner not found" }, 404);
  const { data: refs } = await db.from("partner_referrals").select("business,status,amount,created_at,earned_at,paid_at").eq("partner_id", p.id).order("created_at", { ascending: false }).limit(200);
  const sum = (st: string[]) => (refs || []).filter((r: any) => st.includes(r.status)).reduce((a: number, r: any) => a + Number(r.amount || 0), 0);
  return json({ ok: true, name: p.name, code: p.code, link: `${SITE}/?ref=${p.code}`, since: p.created_at,
    referrals: (refs || []).map((r: any) => ({ business: r.business, status: r.status, amount: r.amount, date: r.created_at })),
    totals: { referred: (refs || []).length, earned: sum(["earned", "paid"]), paid: sum(["paid"]), owed: sum(["earned"]) } });
}

// Support ticket: saved, emailed to the team (reply-to the customer) and confirmed to the customer with a reference.
async function ticket(db: any, b: any, email: string | null, phone: string | null) {
  if (!email) return json({ error: "Please add your email so we can reply." }, 400);
  const message = s(b.message, 8000);
  if (!message || message.length < 5) return json({ error: "Please describe what you need help with." }, 400);
  const topic = TOPICS.includes(b.topic) ? b.topic : "General question";
  const urgent = topic === "Site is down (urgent)";
  const ref = "DS-" + Math.random().toString(36).slice(2, 8).toUpperCase();
  const row = { ref, name: s(b.name, 120), email, phone, domain: s(b.domain, 200), topic, message, urgent, site: s(b.site, 40) || "domains" };
  const { error } = await db.from("support_tickets").insert(row);
  if (error) return json({ error: "Could not save. Please email connect@datasparktech.com." }, 500);
  const key = Deno.env.get("RESEND_API_KEY");
  if (key) {
    const send = (payload: unknown) => fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(payload) }).catch(() => {});
    const when = urgent ? "today (urgent outages are handled the same day)" : "within 1 business day (Monday to Friday, 9am to 5pm Central)";
    await Promise.all([
      send({ from: "DataSpark Support <connect@datasparktech.com>", to: ["connect@datasparktech.com"], reply_to: email,
        subject: `${urgent ? "URGENT " : ""}[${ref}] ${topic}${row.domain ? " - " + row.domain : ""}`,
        html: `<p><b>${esc(row.name || "")}</b> ${esc(email)} ${esc(phone || "")}<br>Domain: ${esc(row.domain || "-")}<br>Site: ${esc(row.site)}</p><pre style="white-space:pre-wrap;font-family:inherit">${esc(message)}</pre><p>Reply to this email to answer the customer.</p>` }),
      send({ from: "DataSpark Support <connect@datasparktech.com>", to: [email], reply_to: `ticket+${ref}@${Deno.env.get("INBOUND_DOMAIN") || "reply.datasparktech.com"}`,
        subject: `We got your message [${ref}]`,
        html: `<p>Hi ${esc(row.name || "there")},</p><p>Thanks for contacting DataSpark. Your reference is <b>${ref}</b>. A real person will reply ${when}.</p><p>You can reply to this email to add details.</p><p><b>Your message:</b></p><pre style="white-space:pre-wrap;font-family:inherit">${esc(message)}</pre><p>DataSpark Tech LLC<br>connect@datasparktech.com</p>` }),
    ]);
  }
  return json({ ok: true, ref, urgent });
}

// Short "we got it" email for website form leads (tickets have their own; previews have their own).
const ACK: Record<string, [string, string]> = {
  contact: ["We got your message", "Thanks for reaching out to DataSpark. A real person will reply within 1 business day (Monday to Friday, 9am to 5pm Central)."],
  call: ["We got your call request", "Thanks for asking for a call. We'll email you within 1 business day to confirm a time that works."],
  audit: ["We got your audit request", "Thanks for asking for a website audit. We'll run it by hand and email you the results within 1 business day."],
  free_site: ["We got your application", "Thanks for applying for a free website. We review every application and reply within 2 business days."],
  chat: ["We got your question", "Thanks for your question. A real person will email you an answer within 1 business day."],
};
async function ack(db: any, email: string, name: string, source: string) {
  const a = ACK[source], key = Deno.env.get("RESEND_API_KEY");
  if (!a || !key || !email) return;
  const { count } = await db.from("email_optouts").select("email", { count: "exact", head: true }).eq("email", email.toLowerCase());
  if (count) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({
    from: "The DataSpark Team <connect@datasparktech.com>", to: [email], reply_to: "connect@datasparktech.com", subject: a[0],
    html: `<p>Hi ${esc(name || "there")},</p><p>${a[1]}</p><p>You can reply to this email to add details.</p><p>The DataSpark Team<br>DataSpark Tech LLC &middot; <a href="https://websites.datasparktech.com">websites.datasparktech.com</a></p>`,
  }) }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  if (b._hp) return json({ ok: true }); // bots fill the hidden field; pretend success
  const db = admin();
  if (b.action === "free_spots") {
    // A spot counts as taken once the admin moves the applicant to building/preview/approved/won.
    const { count } = await db.from("leads").select("id", { count: "exact", head: true }).eq("source", "free_site").in("stage", FREE_TAKEN);
    return json({ total: FREE_TOTAL, left: Math.max(0, FREE_TOTAL - (count || 0)) });
  }
  if (b.action === "status") {
    // Public status page data: current state + 90 days of daily uptime per core service, and recent incidents.
    const since = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
    const [cur, days, inc] = await Promise.all([
      db.from("status_current").select("service,ok,ms,checked_at"),
      db.from("status_daily").select("service,day,checks,ok").gte("day", since).order("day"),
      db.from("status_incidents").select("title,body,severity,started_at,resolved_at").gte("started_at", new Date(Date.now() - 30 * 864e5).toISOString()).order("started_at", { ascending: false }).limit(20),
    ]);
    return json({ services: cur.data || [], days: days.data || [], incidents: inc.data || [] });
  }
  if (b.action === "partner_stats") return partnerStats(db, b);
  if (b.action === "showcase") {
    // Real client websites, only those the owner published with the client's permission.
    const { data } = await db.from("showcase").select("business,trade,city,url,image_url,quote,quote_by").eq("published", true).eq("permission", true).order("sort").order("created_at", { ascending: false }).limit(12);
    return json({ items: data || [] });
  }
  const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("intake_log").select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", since);
  if ((count || 0) >= 8) return json({ error: "Too many submissions. Please try again in a few minutes." }, 429);
  await db.from("intake_log").insert({ ip, kind: b.kind || "dataspark" });
  const email = s(b.email, 200), phone = s(b.phone, 40);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter a valid email." }, 400);
  let details = b.details && typeof b.details === "object" ? b.details : {};
  if (JSON.stringify(details).length > 20000) details = { note: "details too large" };

  if (b.action === "ticket") return ticket(db, b, email, phone);
  if (b.action === "partner_signup") return partnerSignup(db, b, email);
  const ref = String(b.ref || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
  if (ref) details = { ...details, partner_ref: ref };

  if (b.kind === "site") {
    const { data: site } = await db.from("sites").select("id,client_id").eq("public_key", s(b.key, 40) || "-").maybeSingle();
    if (!site) return json({ error: "Unknown site" }, 404);
    if (!email && !phone) return json({ error: "Please add an email or phone number." }, 400);
    await db.from("client_leads").insert({ client_id: site.client_id, site_id: site.id, name: s(b.name, 120), email, phone, service: s(b.service, 120), message: s(b.message, 5000), fields: details, page: s(b.page, 300) });
    return json({ ok: true });
  }

  const source = SOURCES.includes(b.source) ? b.source : "contact";
  if (!email && !phone) return json({ error: "Please add an email or phone number." }, 400);
  // Same person, same form, within 10 minutes (double clicks, bots re-posting): keep the first one only.
  if (email) {
    const { data: dup } = await db.from("leads").select("id").ilike("email", email).eq("source", source).gte("created_at", since).limit(1);
    if (dup && dup.length) return json({ ok: true });
  }
  // Obvious bot submissions are kept out of the pipeline and get no acknowledgment email.
  const spam = looksLikeSpam(b);
  if (spam) {
    await db.from("leads").insert({ source, stage: "lost", lost_reason: "spam (auto): " + spam, name: s(b.name, 120), business: s(b.business, 160), email, phone, message: s(b.message, 2000), details: { ...details, spam: true, ip } });
    return json({ ok: true });
  }
  const { data: lead, error } = await db.from("leads").insert({
    source, name: s(b.name, 120), business: s(b.business, 160), email, phone, website: s(b.website, 300),
    industry: s(b.industry, 80), city: s(b.city, 80), message: s(b.message, 5000), details,
  }).select("id").single();
  if (error) return json({ error: "Could not save. Please email connect@datasparktech.com." }, 500);
  if (email) await ack(db, email, s(b.name, 120) || "", source);
  if (source === "referral") {
    const refEmail = s(b.referrer_email, 200);
    let refClient = null;
    if (refEmail) refClient = (await db.from("clients").select("id").ilike("email", refEmail).maybeSingle()).data;
    await db.from("referrals").insert({ referrer_client_id: refClient?.id || null, referrer_name: s(b.referrer_name, 120), referrer_email: refEmail, lead_id: lead.id, referred_business: s(b.business, 160), referred_contact: [s(b.name, 120), email, phone].filter(Boolean).join(" / ") });
    if (refClient) await db.from("leads").update({ referred_by_client: refClient.id }).eq("id", lead.id);
  }
  return json({ ok: true });
});
