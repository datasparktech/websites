// Public form intake: DataSpark website forms -> CRM leads, client websites -> client lead inbox.
// Spam protection: honeypot field, size limits, and max 8 submissions per IP per 10 minutes.
import { admin, cors, json } from "./mini.ts";

const s = (v: unknown, n = 300) => (typeof v === "string" ? v.trim().slice(0, n) : null) || null;
const SOURCES = ["preview_form", "contact", "audit", "call", "chat", "referral", "free_site"];
const FREE_TOTAL = 10; // free custom websites offer (portfolio launch)
const FREE_TAKEN = ["preview_building", "preview_sent", "approved", "won"];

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
  const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await db.from("intake_log").select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", since);
  if ((count || 0) >= 8) return json({ error: "Too many submissions. Please try again in a few minutes." }, 429);
  await db.from("intake_log").insert({ ip, kind: b.kind || "dataspark" });
  const email = s(b.email, 200), phone = s(b.phone, 40);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter a valid email." }, 400);
  let details = b.details && typeof b.details === "object" ? b.details : {};
  if (JSON.stringify(details).length > 20000) details = { note: "details too large" };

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
