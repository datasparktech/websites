// Sends queued client emails through Resend. Runs every 5 minutes (pg_cron) and is safe to call any time:
// rows are claimed atomically, so nothing is sent twice. Needs the RESEND_API_KEY secret.
import { admin, json } from "./mini.ts";

const PORTAL = "https://websites.datasparktech.com/portal/";
const FROM = "DataSpark Tech LLC <connect@datasparktech.com>";
const BRAND = "#5b2bd6";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: unknown) => "$" + Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const date = (d: unknown) => d ? new Date(String(d).length <= 10 ? d + "T12:00:00" : String(d)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" }) : "";
const num = (n: unknown) => Number(n || 0).toLocaleString("en-US");

type Mail = { subject: string; title: string; lines: string[]; button?: [string, string]; facts?: [string, string][]; optional?: boolean };

function build(kind: string, d: any): Mail | null {
  const biz = d.business || "your business";
  const inv: [string, string][] = [["Invoice", d.number || "-"], ["For", d.description || "-"], ["Amount", money(d.total)]];
  switch (kind) {
    case "invoice_new": return { subject: `New invoice ${d.number || ""} - ${money(d.total)} due ${date(d.due_date)}`, title: "You have a new invoice",
      lines: [`Here's your latest invoice from DataSpark Tech for ${esc(biz)}.`, `It's due on <b>${date(d.due_date)}</b>. You can pay online by card, Apple Pay or Google Pay in your client portal.`],
      facts: [...inv, ["Due", date(d.due_date)]], button: ["View & pay invoice", PORTAL + "#billing"] };
    case "invoice_autopay": return { subject: `Invoice ${d.number || ""} - ${money(d.total)} (paid automatically)`, title: "Your monthly invoice",
      lines: ["Your monthly plan invoice is ready. <b>You're on autopay, so there's nothing to do</b>: your card will be charged automatically and we'll send a receipt."],
      facts: inv, button: ["View billing", PORTAL + "#billing"] };
    case "invoice_reminder": return { subject: `Reminder: invoice ${d.number || ""} is due ${date(d.due_date)}`, title: "Friendly reminder",
      lines: [`Invoice ${esc(d.number)} for ${money(d.total)} is due in 3 days, on <b>${date(d.due_date)}</b>.`, "Tip: turn on autopay in your portal and you'll never need to think about this again."],
      facts: [...inv, ["Due", date(d.due_date)]], button: ["Pay now", PORTAL + "#billing"] };
    case "invoice_overdue": return { subject: `Overdue: invoice ${d.number || ""} (${money(d.total)})`, title: "Your invoice is overdue",
      lines: [`Invoice ${esc(d.number)} for ${money(d.total)} was due on <b>${date(d.due_date)}</b> and is now ${num(d.days_late)} day${d.days_late == 1 ? "" : "s"} late.`,
        "Please pay it soon to keep your website online without interruption. If you've already paid or something's wrong, just reply to this email."],
      facts: [...inv, ["Was due", date(d.due_date)]], button: ["Pay now", PORTAL + "#billing"] };
    case "receipt": return { subject: `Receipt: ${money(d.total)} paid${d.number ? " - " + d.number : ""}`, title: "Payment received - thank you!",
      lines: [`We received your payment${d.autopay ? " (autopay)" : ""}. Keep this email for your records.`],
      facts: [...inv, ["Paid on", date(d.paid_at)]], button: ["View billing history", PORTAL + "#billing"] };
    case "autopay_on": return { subject: "Autopay is on", title: "Autopay is set up",
      lines: [`Your ${esc(d.plan || "monthly")} plan will now be charged to your card automatically${d.first ? `, starting <b>${date(d.first)}</b>` : ""}.`,
        "You'll get a receipt after each payment. You can turn autopay off any time in your portal."], button: ["View billing", PORTAL + "#billing"] };
    case "autopay_failed": return { subject: "Action needed: your autopay payment didn't go through", title: "Your automatic payment failed",
      lines: ["We couldn't charge your card for your monthly payment. We'll retry automatically, but please update your card in your client portal under Billing, then Manage billing.",
        "You can also pay the invoice directly in your portal so your website stays online."], button: ["Open billing", PORTAL + "#billing"] };
    case "autopay_off": return { subject: "Autopay has been turned off", title: "Autopay is off",
      lines: ["Automatic payments for your plan are now off. Your website stays online: you'll get a monthly invoice by email instead, which you can pay in your portal.",
        "Want it back on? It's one click in Billing."], button: ["Open billing", PORTAL + "#billing"] };
    case "preview_ready": return { subject: `Your free website preview is ready - ${biz}`, title: "Your website preview is ready! 🎉",
      lines: [`We've built a preview of your new website for ${esc(biz)}. Take a look, then approve it (or tell us what to change) in your client portal.`],
      facts: d.url ? [["Preview", esc(d.url)]] : undefined, button: ["Review & approve", PORTAL + "#overview"] };
    case "site_live": return { optional: true, subject: `Your website is live! - ${biz}`, title: "Your website is live 🚀",
      lines: [`${esc(d.site || "Your website")} is now live${d.url ? ` at <a href="${esc(/^https?:/.test(d.url) ? d.url : "https://" + d.url)}">${esc(d.url)}</a>` : ""}. Share it everywhere: Google profile, social media, business cards.`,
        "New leads from your contact form will show up in your portal. Need a change? Open a request any time."], button: ["Open your portal", PORTAL] };
    case "site_suspended": return { subject: "Your website is temporarily offline", title: "Your website has been paused",
      lines: [d.reason === "payment" ? "Your website is temporarily offline because a payment is past due. Pay the open invoice in your portal and it comes back automatically, usually within minutes."
        : "Your website is temporarily offline. Please reply to this email or open a request in your portal and we'll help right away."],
      button: [d.reason === "payment" ? "Pay & restore my site" : "Open your portal", PORTAL + (d.reason === "payment" ? "#billing" : "")] };
    case "site_restored": return { subject: "Your website is back online", title: "Your website is back online ✅",
      lines: [`Good news: ${esc(d.site || "your website")} is online again. Thank you!`], button: ["Open your portal", PORTAL] };
    case "domain_renewal": return { subject: `${d.domain} renews in ${d.days} days`, title: "Domain renewal coming up",
      lines: d.store
        ? [`Your domain <b>${esc(d.domain)}</b> expires on <b>${date(d.expires_on)}</b>. It doesn't renew automatically, so renew it in your portal in a few clicks (same price as last year).`,
          "If it expires, any website and email on that domain stop working, and someone else could register it."]
        : d.managed
        ? [`Your domain <b>${esc(d.domain)}</b> expires on ${date(d.expires_on)}. We manage it for you, so we'll renew it${d.price ? ` (${money(d.price)}/year)` : ""}. Just pay the renewal invoice in your portal before then.`]
        : [`Your domain <b>${esc(d.domain)}</b> expires on <b>${date(d.expires_on)}</b>. You bought it yourself, so please renew it with your registrar before then.`,
          "If it expires, your website and any email on that domain stop working. Want us to manage renewals for you? Open a request."],
      button: [d.store ? "Renew my domain" : "View domain details", PORTAL + "#domains"] };
    case "monthly_report": return { optional: true, subject: `Your website report for ${d.month}`, title: `${d.month} at a glance`,
      lines: [`Here's how the ${esc(biz)} website did last month.`],
      facts: [["Visitors", num(d.visitors)], ["Page views", num(d.views)], ["Leads from your website", num(d.leads)], ["Uptime", d.uptime != null ? d.uptime + "%" : "-"]],
      button: ["See the full report", PORTAL + "#report"] };
    case "test": return { subject: "Test email from your DataSpark portal", title: "Client emails are working ✅",
      lines: ["This is a test from the admin portal. If you can read this, client emails are set up correctly."], button: ["Open admin", PORTAL + "admin.html"] };
  }
  return null;
}

function html(m: Mail) {
  const facts = m.facts?.length ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin:18px 0;background:#f6f4fb;border-radius:10px">${m.facts.map(([k, v]) => `<tr><td style="padding:9px 14px;color:#6b6780;font-size:14px">${k}</td><td style="padding:9px 14px;font-size:14px;font-weight:600;text-align:right">${v}</td></tr>`).join("")}</table>` : "";
  const btn = m.button ? `<p style="margin:24px 0 8px"><a href="${m.button[1]}" style="display:inline-block;background:${BRAND};color:#fff;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:999px">${m.button[0]}</a></p>` : "";
  const foot = m.optional ? `You get these updates because you have a website with DataSpark Tech. <a href="${PORTAL}#account" style="color:#6b6780">Turn off update emails</a>.` : "This is a service email about your account.";
  return `<!doctype html><html><body style="margin:0;background:#f1eff7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b">
<div style="max-width:560px;margin:0 auto;padding:28px 16px">
<p style="margin:0 0 14px;font-weight:800;font-size:18px;color:${BRAND}">DataSpark Tech</p>
<div style="background:#fff;border-radius:16px;padding:28px 26px;box-shadow:0 2px 10px rgba(30,20,60,.06)">
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3">${m.title}</h1>
${m.lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6">${l}</p>`).join("")}
${facts}${btn}
<p style="margin:18px 0 0;font-size:14px;color:#6b6780">Questions? Just reply to this email.</p>
</div>
<p style="font-size:12px;color:#8a869b;line-height:1.6;margin:16px 6px">DataSpark Tech LLC · Dallas, TX · <a href="mailto:connect@datasparktech.com" style="color:#8a869b">connect@datasparktech.com</a><br>${foot}</p>
</div></body></html>`;
}
const text = (m: Mail) => [m.title, "", ...m.lines.map((l) => l.replace(/<[^>]+>/g, "")), ...(m.facts || []).map(([k, v]) => `${k}: ${v.replace(/<[^>]+>/g, "")}`), "", m.button ? `${m.button[0]}: ${m.button[1]}` : "", "", "DataSpark Tech LLC · connect@datasparktech.com"].join("\n");

Deno.serve(async () => {
  const key = Deno.env.get("RESEND_API_KEY");
  const db = admin();
  if (!key) {
    const { count } = await db.from("email_outbox").select("id", { count: "exact", head: true }).eq("status", "queued");
    return json({ ok: false, configured: false, queued: count || 0, error: "RESEND_API_KEY secret is not set" });
  }
  const { data: rows, error } = await db.rpc("claim_emails", { p_n: 40 });
  if (error) return json({ ok: false, error: error.message }, 500);
  let sent = 0, failed = 0;
  for (const row of rows || []) {
    const m = build(row.kind, row.data || {});
    if (!m) { await db.from("email_outbox").update({ status: "skipped", last_error: "unknown kind" }).eq("id", row.id); continue; }
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": row.id },
        body: JSON.stringify({ from: FROM, to: [row.to_email], reply_to: "connect@datasparktech.com", subject: m.subject, html: html(m), text: text(m),
          tags: [{ name: "kind", value: row.kind }] }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { sent++; await db.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), provider_id: j.id || null, last_error: null }).eq("id", row.id); }
      else {
        const retry = (r.status === 429 || r.status >= 500) && row.attempts < 5;
        if (!retry) failed++;
        await db.from("email_outbox").update({ status: retry ? "queued" : "failed", last_error: `${r.status} ${j.message || j.name || ""}`.slice(0, 300) }).eq("id", row.id);
      }
    } catch (e) {
      await db.from("email_outbox").update({ status: row.attempts < 5 ? "queued" : "failed", last_error: String(e).slice(0, 300) }).eq("id", row.id);
    }
    await new Promise((res) => setTimeout(res, 550)); // Resend allows 2 requests/second
  }
  return json({ ok: true, configured: true, claimed: (rows || []).length, sent, failed });
});
