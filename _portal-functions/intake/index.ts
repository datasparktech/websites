// Public form intake: DataSpark website forms -> CRM leads, client websites -> client lead inbox.
// Spam protection: honeypot field, size limits, and max 8 submissions per IP per 10 minutes.
import { admin, cors, json } from "./mini.ts";

const s = (v: unknown, n = 300) => (typeof v === "string" ? v.trim().slice(0, n) : null) || null;
const SOURCES = ["preview_form", "contact", "audit", "call", "chat", "referral", "free_site"];
const FREE_TOTAL = 10; // free custom websites offer (portfolio launch)
const FREE_TAKEN = ["preview_building", "preview_sent", "approved", "won"];

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const TOPICS = ["General question", "Domain", "Transfer", "Transfer a domain", "Business email", "Hosting", "Website", "Billing", "Premium domain quote", "Connect my domain", "Logo or Google profile", "Online store", "Booking", "Local SEO", "Google Business Profile", "Branding", "Website care", "Site move", "Reseller program", "Site is down (urgent)", "Other"];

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
      send({ from: "DataSpark Support <connect@datasparktech.com>", to: [email], reply_to: Deno.env.get("INBOUND_DOMAIN") ? `ticket+${ref}@${Deno.env.get("INBOUND_DOMAIN")}` : "connect@datasparktech.com",
        subject: `We got your message [${ref}]`,
        html: `<p>Hi ${esc(row.name || "there")},</p><p>Thanks for contacting DataSpark. Your reference is <b>${ref}</b>. A real person will reply ${when}.</p><p>You can reply to this email to add details.</p><p><b>Your message:</b></p><pre style="white-space:pre-wrap;font-family:inherit">${esc(message)}</pre><p>DataSpark Tech LLC<br>connect@datasparktech.com</p>` }),
    ]);
  }
  return json({ ok: true, ref, urgent });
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

  if (b.kind === "site") {
    const { data: site } = await db.from("sites").select("id,client_id").eq("public_key", s(b.key, 40) || "-").maybeSingle();
    if (!site) return json({ error: "Unknown site" }, 404);
    if (!email && !phone) return json({ error: "Please add an email or phone number." }, 400);
    await db.from("client_leads").insert({ client_id: site.client_id, site_id: site.id, name: s(b.name, 120), email, phone, service: s(b.service, 120), message: s(b.message, 5000), fields: details, page: s(b.page, 300) });
    return json({ ok: true });
  }

  const source = SOURCES.includes(b.source) ? b.source : "contact";
  if (!email && !phone) return json({ error: "Please add an email or phone number." }, 400);
  const { data: lead, error } = await db.from("leads").insert({
    source, name: s(b.name, 120), business: s(b.business, 160), email, phone, website: s(b.website, 300),
    industry: s(b.industry, 80), city: s(b.city, 80), message: s(b.message, 5000), details,
  }).select("id").single();
  if (error) return json({ error: "Could not save. Please email connect@datasparktech.com." }, 500);
  if (source === "referral") {
    const refEmail = s(b.referrer_email, 200);
    let refClient = null;
    if (refEmail) refClient = (await db.from("clients").select("id").ilike("email", refEmail).maybeSingle()).data;
    await db.from("referrals").insert({ referrer_client_id: refClient?.id || null, referrer_name: s(b.referrer_name, 120), referrer_email: refEmail, lead_id: lead.id, referred_business: s(b.business, 160), referred_contact: [s(b.name, 120), email, phone].filter(Boolean).join(" / ") });
    if (refClient) await db.from("leads").update({ referred_by_client: refClient.id }).eq("id", lead.id);
  }
  return json({ ok: true });
});
