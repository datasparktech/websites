// Resend inbound webhook (event email.received). Customer replies to ticket emails arrive at
// ticket+DS-XXXXXX@<INBOUND_DOMAIN>; we verify the Svix signature, fetch the message from Resend's Receiving API,
// strip the quoted history, add it to the ticket thread, reopen the ticket and alert the team.
// Secrets: RESEND_INBOUND_KEY (full-access key, only this function uses it; falls back to RESEND_API_KEY), RESEND_WEBHOOK_SECRET (whsec_...), INBOUND_DOMAIN.
import { admin, json } from "./mini.ts";

const db = admin();
const TEAM = "connect@datasparktech.com";
const FROM = "DataSpark Support <connect@datasparktech.com>";
const ADMIN = "https://websites.datasparktech.com/portal/admin.html#support";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function verify(req: Request, body: string): Promise<boolean> {
  const secret = Deno.env.get("RESEND_WEBHOOK_SECRET");
  if (!secret) return false;
  const id = req.headers.get("svix-id"), ts = req.headers.get("svix-timestamp"), sigs = req.headers.get("svix-signature");
  if (!id || !ts || !sigs) return false;
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false;
  const raw = Uint8Array.from(atob(secret.replace(/^whsec_/, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  const expected = btoa(String.fromCharCode(...mac));
  return sigs.split(" ").some((s) => {
    const v = s.split(",")[1] || "";
    if (v.length !== expected.length) return false;
    let d = 0; for (let i = 0; i < v.length; i++) d |= v.charCodeAt(i) ^ expected.charCodeAt(i);
    return d === 0;
  });
}

// Keep only the new part of the reply: cut at the usual "On ... wrote:" / quoted-history markers.
export function stripQuoted(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const l of lines) {
    if (/^\s*On .{3,200}wrote:\s*$/i.test(l) || /^-{2,}\s*(Original Message|Your message)\s*-{2,}/i.test(l) ||
      /^\s*From:\s.*DataSpark/i.test(l) || /^\s*_{10,}\s*$/.test(l) || /^\s*Sent from my /i.test(l)) break;
    if (/^\s*>/.test(l)) continue;
    out.push(l);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
const htmlToText = (h: string) => h.replace(/<(br|\/p|\/div|\/li)[^>]*>/gi, "\n").replace(/<blockquote[\s\S]*?<\/blockquote>/gi, "").replace(/<[^>]+>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

async function send(key: string, msg: Record<string, unknown>) {
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(msg) }).catch(() => {});
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: true });
  const body = await req.text();
  if (!(await verify(req, body))) return json({ error: "bad signature" }, 401);
  const ev = JSON.parse(body || "{}");
  if (ev.type !== "email.received" || !ev.data?.email_id) return json({ ok: true, ignored: true });
  const key = Deno.env.get("RESEND_API_KEY")!; // sending (team alerts, forwards)
  const readKey = Deno.env.get("RESEND_INBOUND_KEY") || key; // reading received mail needs a full-access key

  const r = await fetch(`https://api.resend.com/emails/receiving/${ev.data.email_id}`, { headers: { Authorization: `Bearer ${readKey}` } });
  const m = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: `could not read email: ${m.message || r.status}` }, 502); // Resend retries the webhook

  const from = String(m.from || ev.data.from || "").toLowerCase().replace(/^.*</, "").replace(/>.*$/, "").trim();
  const to: string[] = [...(m.to || ev.data.to || []), ...(m.received_for || [])].map(String);
  const subject = String(m.subject || ev.data.subject || "");
  const ref = (to.join(" ").match(/ticket\+(DS-[A-Z0-9]{4,10})@/i)?.[1] || subject.match(/\[(DS-[A-Z0-9]{4,10})\]/i)?.[1] || "").toUpperCase();
  const full = String(m.text || (m.html ? htmlToText(m.html) : "")).trim();
  const msg = (stripQuoted(full) || full).slice(0, 8000);
  const files = (m.attachments || []).map((a: any) => a.filename).filter(Boolean);

  // Customer emails for a client's AI support assistant (forwarded to assist+<token>@<INBOUND_DOMAIN>).
  const assist = to.join(" ").match(/assist\+([a-f0-9]{8,20})@/i);
  if (assist) {
    const hv = (k: string) => { const h = m.headers || {}; if (Array.isArray(h)) { const f = h.find((x: any) => String(x.name || "").toLowerCase() === k); return f ? String(f.value || "") : ""; } return String(h[k] || h[k.toLowerCase()] || ""); };
    const auto = /auto-(replied|generated)/i.test(hv("auto-submitted")) || /bulk|junk|list|auto_reply/i.test(hv("precedence")) || !!hv("list-unsubscribe") || !!hv("x-autoreply") || !!hv("x-autorespond");
    const rawFrom = String(m.from || ev.data.from || "");
    const r2 = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/client-chat`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
      body: JSON.stringify({ action: "email_in", to: `assist+${assist[1]}@x`, from, from_name: rawFrom.includes("<") ? rawFrom.replace(/<.*$/, "").replace(/"/g, "").trim() : "", subject, text: msg + (files.length ? `\n\n[The customer attached: ${files.join(", ")}]` : ""), message_id: m.message_id || hv("message-id") || null, email_id: ev.data.email_id, auto }) });
    const j2 = await r2.json().catch(() => ({}));
    return json({ ok: true, assistant: j2 });
  }

  const { data: t } = ref ? await db.from("support_tickets").select("id,ref,email,status,topic").eq("ref", ref).maybeSingle() : { data: null };
  if (!t) {
    // Not tied to a ticket: forward to the team inbox so nothing is lost.
    await send(key, { from: FROM, to: [TEAM], reply_to: from || TEAM, subject: `Fwd (no ticket): ${subject}`.slice(0, 200),
      text: `From: ${m.headers?.from || from}\nTo: ${to.join(", ")}\n\n${full}`.slice(0, 20000) });
    return json({ ok: true, forwarded: true });
  }

  // Dedupe on Resend's email id (webhooks can be delivered more than once).
  const { data: dup } = await db.from("support_replies").select("id").eq("email_id", ev.data.email_id).maybeSingle();
  if (dup) return json({ ok: true, duplicate: true });

  const sameSender = from && t.email && from === String(t.email).toLowerCase();
  const note = (sameSender ? "" : `[Sent from ${from || "unknown address"}, not the ticket's email]\n`) + (files.length ? `[Attachments: ${files.join(", ")}. Open in Resend > Emails > Receiving]\n` : "");
  await db.from("support_replies").insert({ ticket_id: t.id, kind: "customer", body: (note + msg).trim() || "(empty message)", author: from || t.email, email_id: ev.data.email_id });
  await db.from("support_tickets").update({ status: "open", updated_at: new Date().toISOString() }).eq("id", t.id);

  await send(key, { from: FROM, to: [TEAM], reply_to: from || TEAM, subject: `Customer replied [${t.ref}] ${t.topic || ""}`.trim(),
    html: `<p style="font-family:Arial,sans-serif"><b>${esc(from)}</b> replied to ticket <b>${esc(t.ref)}</b>${t.status === "closed" ? " (it was closed and is now reopened)" : ""}.</p>
<blockquote style="font-family:Arial,sans-serif;border-left:3px solid #5b2bd6;margin:0;padding:6px 12px;white-space:pre-wrap">${esc(msg.slice(0, 3000))}</blockquote>
<p style="font-family:Arial,sans-serif"><a href="${ADMIN}">Open the ticket in the admin portal</a> to reply.</p>` });
  return json({ ok: true, ticket: t.ref });
});
