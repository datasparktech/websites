// Support desk for the admin portal: read a ticket thread, reply to the customer by branded email, add internal
// notes, log a reply the customer sent by email, and suggest saved replies (Sparky drafts) from the support_answers library. Admins only (two-step verified). Secret: RESEND_API_KEY.
import { admin, cors, json } from "./mini.ts";

const db = admin();
const FROM = "DataSpark Support <connect@datasparktech.com>";
// When INBOUND_DOMAIN is set (e.g. reply.datasparktech.com, receiving in Resend), customer replies route back into the ticket.
const replyTo = (ref: string) => { const d = Deno.env.get("INBOUND_DOMAIN"); return d ? `ticket+${ref}@${d}` : "connect@datasparktech.com"; };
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const who = await requireAdmin(req);
  if (!who) return json({ error: "Admins only (with two-step verification)" }, 403);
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
