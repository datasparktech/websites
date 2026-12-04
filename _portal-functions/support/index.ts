// Support desk for the admin portal: read a ticket thread, reply to the customer by branded email, add internal
// notes, log a reply the customer sent by email, and suggest saved replies (Sparky drafts) from the support_answers library. Admins only (two-step verified). Secret: RESEND_API_KEY.
import { admin, cors, json } from "./mini.ts";

const db = admin();
const FROM = "DataSpark Support <connect@datasparktech.com>";
// When INBOUND_DOMAIN is set (e.g. reply.datasparktech.com, receiving in Resend), customer replies route back into the ticket.
const replyTo = (ref: string) => `ticket+${ref}@${Deno.env.get("INBOUND_DOMAIN") || "reply.datasparktech.com"}`;
const LOGO = "https://websites.datasparktech.com/assets/img/logo-lockup-light.png";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function requireAdmin(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  const { data: prof } = await db.from("profiles").select("role,email").eq("id", u.user.id).single();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  return prof?.role === "admin" && aal === "aal2" ? { id: u.user.id, email: prof.email || u.user.email } : null;
}

// Plain text from the admin -> safe HTML paragraphs, with links made clickable.
function toHtml(text: string) {
  return text.trim().split(/\n{2,}/).map((p) => {
    const linked = esc(p).replace(/(https?:\/\/[^\s<]+?)([.,;:!?)]*)(?=\s|<|$)/g, '<a href="$1" style="color:#5B2EC9;text-decoration:underline">$1</a>$2').replace(/\n/g, "<br>");
    return `<p style="margin:0 0 16px">${linked}</p>`;
  }).join("");
}

function brandedEmail(t: any, bodyHtml: string, quoted: string) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f4f2fa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2fa;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e1f3">
<tr><td style="padding:22px 28px;border-bottom:1px solid #eeeaf7"><img src="${LOGO}" width="210" alt="DataSpark Tech" style="display:block;border:0;height:auto"></td></tr>
<tr><td style="padding:8px 28px 0;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif"><p style="margin:18px 0 0;font-size:12px;letter-spacing:.02em;color:#6b6585">Support request ${esc(t.ref)}${t.topic ? " &middot; " + esc(t.topic) : ""}</p></td></tr>
<tr><td style="padding:14px 28px 6px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1a2b">${bodyHtml}
<p style="margin:0 0 4px">DataSpark Support</p><p style="margin:0 0 18px;color:#6b6585;font-size:13px">DataSpark Tech LLC &middot; <a href="mailto:connect@datasparktech.com" style="color:#5B2EC9">connect@datasparktech.com</a></p></td></tr>
${quoted ? `<tr><td style="padding:0 28px 18px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif"><div style="border-left:3px solid #ddd6f3;padding:4px 0 4px 14px;color:#6b6585;font-size:13px;line-height:1.5"><p style="margin:0 0 6px;font-weight:600">Your message</p>${quoted}</div></td></tr>` : ""}
<tr><td style="padding:16px 28px;background:#faf9fd;border-top:1px solid #eeeaf7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#6b6585">
Reply to this email to continue the conversation, and keep <b>${esc(t.ref)}</b> in the subject.<br>
We reply within 1 business day, Monday to Friday, 9am to 5pm Central. <a href="https://domain.datasparktech.com/help.html" style="color:#5B2EC9">Help center</a> &middot; <a href="https://websites.datasparktech.com/status.html" style="color:#5B2EC9">Service status</a></td></tr>
</table></td></tr></table></body></html>`;
}


// ---------- reply library + Sparky drafts (keyword matching, no AI tokens) ----------
const TOPIC_CAT: Record<string, string> = {
  "Domain": "Domains", "Connect my domain": "Domains", "Premium domain quote": "Domains",
  "Transfer": "Transfers", "Transfer a domain": "Transfers", "Business email": "Email",
  "Hosting": "Hosting", "Site is down (urgent)": "Hosting", "Site move": "Hosting",
  "Website": "Websites", "Online store": "Websites", "Booking": "Websites", "Website care": "Websites",
  "Local SEO": "Marketing", "Google Business Profile": "Marketing", "Branding": "Marketing", "Logo or Google profile": "Marketing",
  "Billing": "Billing", "Reseller program": "Account",
};
const norm = (x: string) => " " + String(x || "").toLowerCase().replace(/[^a-z0-9@.'\- ]+/g, " ").replace(/\s+/g, " ") + " ";
function fill(a: any, t: any) {
  const first = String(t.name || "").trim().split(/\s+/)[0] || "there";
  const body = String(a.body).replace(/\{domain\}/g, t.domain || "your domain").replace(/\{ref\}/g, t.ref).replace(/\{first_name\}/g, first);
  const closing = a.category === "General" ? "" : "\n\nLet me know if you have any other questions.";
  return `Hi ${first},\n\n${body}${closing}`;
}
function rank(answers: any[], t: any, latest: string) {
  const text = norm(`${t.topic || ""} ${latest}`);
  const cat = TOPIC_CAT[t.topic] || "";
  return answers.map((a) => {
    let score = 0;
    for (const k of a.keywords || []) {
      const kw = String(k).toLowerCase().trim(); if (!kw) continue;
      if (kw.includes(" ")) { if (text.includes(" " + kw)) score += 4; }
      else if (text.includes(" " + kw)) score += kw.length > 4 ? 2 : 1.5;
    }
    if (cat && a.category === cat) score += 2;
    if (a.category === "General") score -= 1;
    return { a, score: score + Math.min(1, (a.uses || 0) / 50) };
  }).sort((x, y) => y.score - x.score);
}

const REQ_STATUS: Record<string, string> = { open: "open", in_progress: "answered", done: "closed", declined: "closed" };
async function handleRequest(b: any, who: { id: string; email: string }) {
  const rid = String(b.request_id);
  const { data: rq } = await db.from("requests").select("*, clients(business_name,contact_name,email,phone), sites(name)").eq("id", rid).maybeSingle();
  if (!rq) return json({ error: "Request not found" }, 404);
  const c: any = rq.clients || {};
  const t = { id: rq.id, kind: "request", ref: "REQ-" + String(rq.id).slice(0, 6).toUpperCase(), name: c.contact_name || c.business_name, business: c.business_name, email: c.email, phone: c.phone,
    domain: rq.sites?.name || null, topic: rq.subject, message: rq.body, status: REQ_STATUS[rq.status] || "open", raw_status: rq.status, site: "client portal", created_at: rq.created_at, urgent: false, client_id: rq.client_id };
  if (b.action === "thread") {
    const [{ data: msgs }, { data: lib }] = await Promise.all([
      db.from("request_messages").select("*").eq("request_id", rid).order("created_at"),
      db.from("support_answers").select("id,category,title,keywords,body,uses").eq("active", true).order("category").order("sort"),
    ]);
    if (rq.unread_admin) await db.from("requests").update({ unread_admin: false }).eq("id", rid);
    const replies = [
      ...(rq.admin_reply && !(msgs || []).length ? [{ kind: "reply", body: rq.admin_reply, author: "team", created_at: rq.updated_at }] : []),
      ...(msgs || []).map((m: any) => ({ kind: m.from_admin ? "reply" : "customer", body: m.body, author: m.from_admin ? "team" : c.business_name, created_at: m.created_at })),
    ];
    const lastCust = [...replies].reverse().find((r) => r.kind === "customer");
    const ranked = rank(lib || [], t, String(lastCust?.body || rq.body || ""));
    const library = (lib || []).map((a: any) => ({ id: a.id, category: a.category, title: a.title, draft: fill(a, t) }));
    let picked = ranked.filter((x) => x.score >= 2.5).slice(0, 3);
    if (!picked.length) picked = ranked.filter((x) => x.a.title === "Need more information").slice(0, 1);
    return json({ ok: true, ticket: t, replies, library, suggestions: picked.map((x) => ({ id: x.a.id, title: x.a.title, category: x.a.category, score: Math.round(x.score * 10) / 10 })) });
  }
  if (b.action === "used") {
    const { data: a } = await db.from("support_answers").select("uses").eq("id", Number(b.answer_id)).maybeSingle();
    if (a) await db.from("support_answers").update({ uses: (a.uses || 0) + 1 }).eq("id", Number(b.answer_id));
    return json({ ok: true });
  }
  if (b.action === "status") {
    const st = ({ open: "open", answered: "in_progress", closed: "done", declined: "declined" } as Record<string, string>)[String(b.status)];
    if (!st) return json({ error: "Unknown status" }, 400);
    await db.from("requests").update({ status: st }).eq("id", rid);
    return json({ ok: true, status: st });
  }
  const body = String(b.body || "").trim().slice(0, 10000);
  if (body.length < 2) return json({ error: "Write a message first." }, 400);
  if (b.action === "reply") {
    await db.from("request_messages").insert({ request_id: rid, author: who.id, from_admin: true, body });
    const st = ({ answered: "in_progress", closed: "done", open: "open" } as Record<string, string>)[String(b.status_after)] || "in_progress";
    await db.from("requests").update({ status: st }).eq("id", rid);
    return json({ ok: true, status: st });
  }
  return json({ error: "Internal notes and email logs are for tickets. Use a task for notes on a client request." }, 400);
}

// One-off emails to a lead (someone who contacted us), sent from the admin portal and logged on the lead.
function plainEmail(bodyHtml: string, brand?: string | null, footer?: string) {
  if (brand) return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f4f2fa"><div style="max-width:600px;margin:0 auto;padding:28px 12px"><div style="background:#fff;border-radius:14px;border:1px solid #e6e1f3;padding:24px 28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1a2b"><p style="margin:0 0 16px;font-weight:800;font-size:18px;color:#5B2EC9">${esc(brand)}</p>${bodyHtml}<p style="margin:0">${esc(brand)}</p></div></div></body></html>`;
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f4f2fa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2fa;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e1f3">
<tr><td style="padding:22px 28px;border-bottom:1px solid #eeeaf7"><img src="${LOGO}" width="210" alt="DataSpark Tech" style="display:block;border:0;height:auto"></td></tr>
<tr><td style="padding:22px 28px 6px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1a2b">${bodyHtml}
<p style="margin:0 0 4px">DataSpark Tech</p><p style="margin:0 0 18px;color:#6b6585;font-size:13px"><a href="https://websites.datasparktech.com" style="color:#5B2EC9">websites.datasparktech.com</a> &middot; <a href="mailto:connect@datasparktech.com" style="color:#5B2EC9">connect@datasparktech.com</a></p></td></tr>
<tr><td style="padding:14px 28px;background:#faf9fd;border-top:1px solid #eeeaf7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#6b6585">${footer || "You're receiving this because you contacted DataSpark Tech. Just reply to this email to reach us."}</td></tr>
</table></td></tr></table></body></html>`;
}
async function handleLeadEmail(b: any, who: { id: string; email: string }) {
  const { data: l } = await db.from("leads").select("id,name,business,email,stage,details").eq("id", String(b.lead_id || "")).maybeSingle();
  if (!l) return json({ error: "Lead not found" }, 404);
  if (b.action === "lead_emails") {
    // the whole conversation: emails we sent (portal or Claude's auto-replies) and replies the lead sent to connect@
    const { data } = await db.from("agent_log").select("created_at,action,detail").eq("lead_id", l.id).in("action", ["lead_email", "lead_reply"]).order("created_at", { ascending: true }).limit(60);
    const thread = (data || []).map((x: any) => ({ dir: x.action === "lead_reply" ? "in" : "out", at: x.detail?.received_at || x.created_at, subject: x.detail?.subject || "", body: x.detail?.body || "", by: x.action === "lead_reply" ? (x.detail?.from || l.email) : (x.detail?.by || ""), message_id: x.detail?.message_id || null })).sort((a: any, b: any) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));
    return json({ ok: true, thread, emails: (data || []).filter((x: any) => x.action === "lead_email").reverse() });
  }
  const to = String(l.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to)) return json({ error: "This lead has no valid email address. Add one and save first." }, 400);
  const { data: opt } = await db.from("email_optouts").select("email").eq("email", to).maybeSingle();
  if (opt) return json({ error: "This address unsubscribed, so it can't be emailed." }, 409);
  const subject = String(b.subject || "").trim().slice(0, 200), body = String(b.body || "").trim().slice(0, 10000);
  if (subject.length < 2 || body.length < 2) return json({ error: "Add a subject and a message." }, 400);
  // answering their reply: thread it under their message (Message-ID from the logged reply)
  const irt = /^<[^<>\s]{3,300}>$/.test(String(b.in_reply_to || "")) ? String(b.in_reply_to) : "";
  // branded email: logo header, signature, and a footer with the business address + opt-out line (the draft's own sign-off is dropped)
  const { data: st } = await db.from("agent_settings").select("postal_address").eq("id", 1).maybeSingle();
  const postal = String(st?.postal_address || "").trim();
  const clean = body.replace(/\n+\s*Not interested\?[^\n]*$/i, "").replace(/\n+\s*DataSpark Tech LLC[^\n]*$/i, "").replace(/\n+\s*(The DataSpark (Tech )?team|DataSpark Tech( LLC)?)\s*$/i, "").trim();
  const footer = `DataSpark Tech LLC${postal ? " &middot; " + esc(postal) : ""}<br>Not interested? Just reply \"no thanks\" and we won't email you again.`;
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ error: "Email isn't set up (RESEND_API_KEY)." }, 500);
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "DataSpark Tech <connect@datasparktech.com>", to: [to], reply_to: "connect@datasparktech.com", subject, html: plainEmail(toHtml(clean), null, footer), text: `${clean}\n\nDataSpark Tech\nwebsites.datasparktech.com - connect@datasparktech.com\n\n--\nDataSpark Tech LLC${postal ? " - " + postal : ""}\nNot interested? Just reply "no thanks" and we won't email you again.`, tags: [{ name: "kind", value: "lead_email" }], ...(irt ? { headers: { "In-Reply-To": irt, References: irt } } : {}) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    await db.from("agent_log").insert({ lead_id: l.id, action: "lead_email_failed", detail: { to, subject, error: j.message || r.status, by: who.email } });
    return json({ error: `Email didn't send: ${j.message || r.status}` }, 502);
  }
  await db.from("agent_log").insert({ lead_id: l.id, action: "lead_email", detail: { to, subject, body: body.slice(0, 2000), id: j.id || null, by: who.email, ...(irt ? { in_reply_to: irt } : {}) } });
  if (l.details?.needs_reply) await db.from("leads").update({ details: { ...l.details, needs_reply: false, answered_at: new Date().toISOString() } }).eq("id", l.id);
  if (l.stage === "new") await db.from("leads").update({ stage: "contacted" }).eq("id", l.id);
  return json({ ok: true, id: j.id, to });
}

// One-off email to a client from the admin portal (invoice reminder, portal invite, handover, or a free-form note).
const CLIENT_KINDS: Record<string, string> = { note: "Email", invoice_reminder: "Invoice reminder", portal_invite: "Portal invite", handover: "Handover", outreach: "Sales email" };
// Sales emails (templates in Admin): postal address + one-click unsubscribe, same opt-out list and link as the sales assistant.
const b64u = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function unsubToken(email: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("unsub:" + email.toLowerCase()));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const LEFTOVER = /\{(first_name|business|city|preview_link)\}|\[(Your name|Phone|First name|Business name|Preview link|Mailing address|City|trade)\]/i;
async function handleClientEmail(b: any, who: { id: string; email: string }) {
  const { data: c } = await db.from("clients").select("id,business_name,email,white_label,brand_name").eq("id", String(b.client_id || "")).maybeSingle();
  if (!c) return json({ error: "Client not found" }, 404);
  const to = String(b.to || c.email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(to)) return json({ error: "This client has no valid email address. Add one in Edit client." }, 400);
  const subject = String(b.subject || "").trim().slice(0, 200);
  // the template adds its own sign-off, so drop a trailing "DataSpark Tech (LLC)" line from the text
  const body = String(b.body || "").trim().slice(0, 15000).replace(/\n+\s*(DataSpark Tech( LLC)?|The DataSpark (Tech )?team)\s*$/i, "").trim();
  if (subject.length < 2 || body.length < 2) return json({ error: "Add a subject and a message." }, 400);
  const kind = CLIENT_KINDS[b.kind] ? String(b.kind) : "note";
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return json({ error: "Email isn't set up (RESEND_API_KEY)." }, 500);
  const left = (subject + "\n" + body).match(LEFTOVER);
  if (left) return json({ error: `Fill in ${left[0]} before sending.` }, 400);
  const brand = c.white_label && c.brand_name ? String(c.brand_name).replace(/[<>"]/g, "").slice(0, 60) : null;
  // optional: send the preview with this email (replaces the automatic "preview ready" email)
  let site: any = null;
  if (b.preview_site_id) {
    site = (await db.from("sites").select("id,client_id,staging_url,status,preview_url").eq("id", String(b.preview_site_id)).eq("client_id", c.id).maybeSingle()).data;
    if (!site?.staging_url) return json({ error: "This site has no preview link yet." }, 400);
  }
  let footer = "This is an email about your account with DataSpark Tech. Just reply to reach us.", textFooter = "", headers: Record<string, string> | undefined;
  if (kind === "outreach") {
    const { data: opt } = await db.from("email_optouts").select("email").eq("email", to).maybeSingle();
    if (opt) return json({ error: "This address unsubscribed. It can't get sales emails." }, 409);
    const { data: st } = await db.from("agent_settings").select("postal_address").eq("id", 1).maybeSingle();
    const postal = String(st?.postal_address || "").trim();
    if (!postal) return json({ error: "Add your postal address in Sales assistant > Settings first. US law requires one in sales emails." }, 400);
    const t = await unsubToken(to);
    const link = `https://websites.datasparktech.com/unsubscribe.html?e=${b64u(to)}&t=${t}`;
    footer = `DataSpark Tech LLC &middot; ${esc(postal)}<br>Not interested? <a href="${link}" style="color:#6b6585">Unsubscribe</a> and we won't email you again.`;
    textFooter = `\n\n--\nDataSpark Tech LLC - ${postal}\nNot interested? Unsubscribe here and we won't email again: ${link}`;
    headers = { "List-Unsubscribe": `<${Deno.env.get("SUPABASE_URL")}/functions/v1/sales-agent?unsub=${b64u(to)}&t=${t}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: `${brand || "DataSpark Tech"} <connect@datasparktech.com>`, to: [to], reply_to: "connect@datasparktech.com", subject,
      html: brand && kind === "outreach" ? plainEmail(toHtml(body) + `<p style="margin:18px 0 0;font-size:12px;color:#6b6585">${footer}</p>`, brand) : plainEmail(toHtml(body), brand, footer),
      text: `${body}\n\n${brand || "DataSpark Tech\nwebsites.datasparktech.com - connect@datasparktech.com"}${textFooter}`, tags: [{ name: "kind", value: "client_" + kind }], ...(headers ? { headers } : {}) }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: `Email didn't send: ${j.message || r.status}` }, 502);
  // Logged on the client (shows in the Timeline). Handover text can contain passwords, so its body is never stored.
  await db.from("activity").insert({ client_id: c.id, actor: who.id, action: "email_sent", detail: { kind, label: CLIENT_KINDS[kind], subject, to, by: who.email, id: j.id || null, ...(kind === "handover" ? {} : { body: body.slice(0, 2000) }) } });
  if (site) {
    await db.from("sites").update({ preview_url: site.staging_url, preview_intro_sent_at: new Date().toISOString() }).eq("id", site.id);
    await db.from("leads").update({ stage: "preview_sent" }).eq("client_id", c.id).in("stage", ["new", "contacted", "preview_building"]);
    await db.from("activity").insert({ client_id: c.id, site_id: site.id, actor: who.id, action: "preview_sent", detail: { url: site.staging_url, with_email: subject } });
  }
  if (kind === "invoice_reminder" && b.invoice_id) {
    const { data: inv } = await db.from("invoices").select("id,reminder_count").eq("id", String(b.invoice_id)).eq("client_id", c.id).maybeSingle();
    if (inv) await db.from("invoices").update({ last_reminded_at: new Date().toISOString(), reminder_count: (inv.reminder_count || 0) + 1 }).eq("id", inv.id);
  }
  return json({ ok: true, id: j.id, to });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const who = await requireAdmin(req);
  if (!who) return json({ error: "Admins only (with two-step verification)" }, 403);
  // Client portal requests share this desk (same Sparky drafts and saved replies). A reply is posted to the
  // request thread the client sees in their portal and also emailed to them (request_reply email, queued by a trigger).
  if (b.request_id) return handleRequest(b, who);
  if (b.action === "lead_email" || b.action === "lead_emails") return handleLeadEmail(b, who);
  if (b.action === "client_email") return handleClientEmail(b, who);

  const id = Number(b.ticket_id);
  const { data: t } = await db.from("support_tickets").select("*").eq("id", id).maybeSingle();
  if (!t) return json({ error: "Ticket not found" }, 404);

  if (b.action === "thread") {
    const [{ data }, { data: lib }] = await Promise.all([
      db.from("support_replies").select("*").eq("ticket_id", id).order("created_at"),
      db.from("support_answers").select("id,category,title,keywords,body,uses").eq("active", true).order("category").order("sort"),
    ]);
    const lastCust = [...(data || [])].reverse().find((r: any) => r.kind === "customer");
    const ranked = rank(lib || [], t, String(lastCust?.body || t.message || ""));
    const library = (lib || []).map((a: any) => ({ id: a.id, category: a.category, title: a.title, draft: fill(a, t) }));
    let picked = ranked.filter((x) => x.score >= 2.5).slice(0, 3);
    if (!picked.length) picked = ranked.filter((x) => x.a.title === "Need more information").slice(0, 1);
    const suggestions = picked.map((x) => ({ id: x.a.id, title: x.a.title, category: x.a.category, score: Math.round(x.score * 10) / 10 }));
    return json({ ok: true, ticket: t, replies: data || [], library, suggestions });
  }
  if (b.action === "used") {
    const aid = Number(b.answer_id);
    const { data: a } = await db.from("support_answers").select("uses").eq("id", aid).maybeSingle();
    if (a) await db.from("support_answers").update({ uses: (a.uses || 0) + 1 }).eq("id", aid);
    return json({ ok: true });
  }

  const body = String(b.body || "").trim().slice(0, 10000);
  if (body.length < 2) return json({ error: "Write a message first." }, 400);

  if (b.action === "note" || b.action === "customer") {
    await db.from("support_replies").insert({ ticket_id: id, kind: b.action, body, author: b.action === "note" ? who.email : t.email });
    if (b.action === "customer") await db.from("support_tickets").update({ status: "open", updated_at: new Date().toISOString() }).eq("id", id);
    return json({ ok: true });
  }

  if (b.action === "reply") {
    const key = Deno.env.get("RESEND_API_KEY");
    if (!key) return json({ error: "Email isn't set up (RESEND_API_KEY)." }, 500);
    if (!t.email || !/@/.test(t.email)) return json({ error: "This ticket has no customer email." }, 400);
    // Quote the customer's latest message (their own email reply if logged, otherwise the original ticket).
    const { data: lastCust } = await db.from("support_replies").select("body").eq("ticket_id", id).eq("kind", "customer").order("created_at", { ascending: false }).limit(1).maybeSingle();
    const quotedText = String(lastCust?.body || t.message || "").slice(0, 1500);
    const quoted = esc(quotedText).replace(/\n/g, "<br>");
    const subject = `Re: [${t.ref}] ${t.topic && t.topic !== "New order" ? t.topic : "Your DataSpark request"}`;
    const text = `${body}\n\nDataSpark Support\nDataSpark Tech LLC - connect@datasparktech.com\n\nReference: ${t.ref}. Reply to this email to continue.\n\n--- Your message ---\n${quotedText}`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [t.email], reply_to: replyTo(t.ref), subject, html: brandedEmail(t, toHtml(body), quoted), text, headers: { "X-Entity-Ref-ID": `${t.ref}-${Date.now()}` } }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return json({ error: `Email didn't send: ${j.message || r.status}` }, 502);
    await db.from("support_replies").insert({ ticket_id: id, kind: "reply", body, author: who.email, email_id: j.id || null });
    const status = ["answered", "closed", "open"].includes(b.status_after) ? b.status_after : "answered";
    await db.from("support_tickets").update({ status, last_reply_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", id);
    return json({ ok: true, status, email_id: j.id });
  }

  if (b.action === "preview") {
    return json({ ok: true, html: brandedEmail(t, toHtml(body), esc(String(t.message || "").slice(0, 1500)).replace(/\n/g, "<br>")) });
  }

  return json({ error: "Unknown action" }, 400);
});
