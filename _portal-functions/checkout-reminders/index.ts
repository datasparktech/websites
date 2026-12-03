// Abandoned checkout reminders. Runs every 30 minutes (cron "checkout-reminders").
// Finds Stripe Checkout sessions started 3-6 hours ago that were never paid, and sends each person ONE friendly
// reminder with a link back (the same checkout if still open, otherwise the page they left from).
// Never reminds: unsubscribed addresses, anyone who paid since, the same email twice within 7 days, invoices,
// renewals, upgrades or card-setup sessions. Logged in public.checkout_reminders.
import { admin, cors, json, isCron, denied } from "./mini.ts";
import { stripe, stripeReady } from "./stripe.ts";

const db = admin();
const SITE = "https://websites.datasparktech.com";
const LOGO = `${SITE}/assets/img/logo-lockup-light.png`;
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const b64u = (s: string) => btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
async function unsubToken(email: string) { // same token as the sales-agent unsubscribe page
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("unsub:" + email.toLowerCase()));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// What they were buying, in plain words. Returns null for sessions we never remind about.
function describe(s: any): { what: string; store: "websites" | "domains" } | null {
  const m = s.metadata || {};
  if (s.mode === "setup") return null;
  if (m.kind === "pay") {
    if (!m.item || m.item === "invoice") return null;
    if (m.item === "flash") return { what: "your $99 website (flash sale)", store: "websites" };
    return { what: m.desc ? String(m.desc).replace(/\s*\(\$.*$/, "") : "your website order", store: "websites" };
  }
  if (m.kind === "domain") {
    if (m.renew || m.auto_renew) return null;
    if (m.transfer) return { what: `the transfer of ${m.domain}`, store: "domains" };
    if (m.domains) return { what: String(m.domains).split(",").slice(0, 3).join(", "), store: "domains" };
    return m.domain ? { what: String(m.domain), store: "domains" } : null;
  }
  if (m.kind === "bundle") return { what: `your website bundle${m.domain ? " for " + m.domain : ""} (domain, hosting and email)`, store: "domains" };
  if (m.kind === "hosting") return { what: "your hosting plan", store: "domains" };
  return null; // hosting_upgrade, autopay, domain_autorenew, anything else
}

function emailHtml(what: string, link: string, unsub: string, open: boolean) {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f4f2fa">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f2fa;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e6e1f3">
<tr><td style="padding:22px 28px;border-bottom:1px solid #eeeaf7"><img src="${LOGO}" width="200" alt="DataSpark Tech" style="display:block;border:0;height:auto"></td></tr>
<tr><td style="padding:22px 28px 8px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#1d1a2b">
<p style="margin:0 0 14px">Hi there,</p>
<p style="margin:0 0 14px">You started checking out for <b>${esc(what)}</b> earlier today but didn't finish. No charge was made.</p>
<p style="margin:0 0 20px">If you got interrupted, you can pick up right where you left off${open ? "" : " (your details may need to be entered again)"}:</p>
<p style="margin:0 0 22px"><a href="${esc(link)}" style="display:inline-block;background:#5B2EC9;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">Finish my order</a></p>
<p style="margin:0 0 14px">Had a question, or something didn't work? Just reply to this email and a real person will help.</p>
<p style="margin:0 0 4px">Thanks,</p><p style="margin:0 0 18px">The DataSpark Tech team</p></td></tr>
<tr><td style="padding:14px 28px;background:#faf9fd;border-top:1px solid #eeeaf7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:1.5;color:#6b6585">
This is a one-time reminder about the order you started. We won't send another. <a href="${esc(unsub)}" style="color:#6b6585">Unsubscribe</a> &middot; DataSpark Tech LLC &middot; connect@datasparktech.com</td></tr>
</table></td></tr></table></body></html>`;
}

async function run(dry: boolean) {
  const now = Math.floor(Date.now() / 1000);
  const list = await stripe("GET", "/checkout/sessions", { "created[gte]": now - 6 * 3600, "created[lte]": now - 3 * 3600, limit: 100, "expand[]": "data.customer" });
  // Anyone who completed any checkout in the last 7 hours counts as "paid since".
  const recent = await stripe("GET", "/checkout/sessions", { "created[gte]": now - 7 * 3600, status: "complete", limit: 100, "expand[]": "data.customer" });
  const mail = (s: any) => String(s.customer_details?.email || (typeof s.customer === "object" ? s.customer?.email : "") || s.customer_email || "").toLowerCase().trim();
  const paidAfter = (email: string, created: number) => (recent.data || []).some((p: any) => mail(p) === email && p.created >= created);
  const out: any[] = [];
  const seen = new Set<string>();
  for (const s of list.data || []) {
    if (s.status === "complete" || s.payment_status === "paid") continue;
    const d = describe(s); if (!d) continue;
    const email = mail(s);
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email) || seen.has(email)) continue;
    seen.add(email);
    const skip = async (why: string) => { out.push({ session: s.id, email, skipped: why }); };
    if (paidAfter(email, s.created)) { await skip("paid since"); continue; }
    const { data: done } = await db.from("checkout_reminders").select("session_id").or(`session_id.eq.${s.id},and(email.eq.${email},sent_at.gte.${new Date(Date.now() - 7 * 864e5).toISOString()})`).limit(1);
    if (done?.length) { await skip("already reminded"); continue; }
    const { data: opt } = await db.from("email_optouts").select("email").eq("email", email).maybeSingle();
    if (opt) { await skip("unsubscribed"); continue; }
    const open = s.status === "open" && !!s.url;
    const link = open ? s.url : String(s.cancel_url || SITE).replace(/([?&])cancelled=1&?/, "$1").replace(/[?&]$/, "");
    const unsub = `${SITE}/unsubscribe.html?e=${b64u(email)}&t=${await unsubToken(email)}`;
    if (dry) { out.push({ session: s.id, email, what: d.what, link: open ? "(open checkout)" : link, would_send: true }); continue; }
    // Claim the session first so two overlapping runs can never send twice.
    const { error: claimErr } = await db.from("checkout_reminders").insert({ session_id: s.id, email, kind: s.metadata?.kind || null, what: d.what });
    if (claimErr) { await skip("claimed by another run"); continue; }
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "DataSpark Tech <connect@datasparktech.com>", to: [email], reply_to: "connect@datasparktech.com",
        subject: `You left something behind: ${d.what}`.slice(0, 150), html: emailHtml(d.what, link, unsub, open),
        text: `Hi there,\n\nYou started checking out for ${d.what} earlier today but didn't finish. No charge was made.\n\nPick up where you left off: ${link}\n\nQuestions? Just reply to this email.\n\nThanks,\nThe DataSpark Tech team\n\nOne-time reminder. Unsubscribe: ${unsub}`,
        headers: { "List-Unsubscribe": `<${unsub}>` }, tags: [{ name: "kind", value: "checkout_reminder" }] }),
    });
    const j = await r.json().catch(() => ({}));
    await db.from("checkout_reminders").update({ sent_at: r.ok ? new Date().toISOString() : null, resend_id: j.id || null, error: r.ok ? null : String(j.message || r.status) }).eq("session_id", s.id);
    out.push({ session: s.id, email, what: d.what, sent: r.ok });
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  if (!(await isCron(req))) return denied();
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  if (!stripeReady()) return json({ error: "Stripe not configured" }, 500);
  try { const results = await run(b.dry === true); return json({ ok: true, checked: results.length, results: results.map((x) => ({ ...x, email: x.email.replace(/^(.).*(@.*)$/, "$1***$2") })) }); }
  catch (e) { return json({ error: String((e as Error).message || e) }, 500); }
});
