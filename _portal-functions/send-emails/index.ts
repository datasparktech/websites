// Sends queued client emails through Resend. Runs every 5 minutes (pg_cron) and is safe to call any time:
// rows are claimed atomically, so nothing is sent twice. Needs the RESEND_API_KEY secret.
import { admin, json, isCron, signedIn, denied } from "./mini.ts";
import { loadDoc, renderPdf, fileName, toBase64 } from "./doc.ts";

// Invoice and receipt emails carry the PDF.
const DOC_KINDS = ["invoice_new", "invoice_autopay", "invoice_reminder", "invoice_overdue", "receipt"];
// Emails that ask for payment: they get a "Pay now" button to the invoice's own pay page (no sign-in), and are skipped if it was paid in the meantime.
const PAY_KINDS = ["invoice_new", "invoice_reminder", "invoice_overdue"];

const PORTAL = "https://websites.datasparktech.com/portal/";
const FROM = "DataSpark Tech LLC <connect@datasparktech.com>";
const BRAND = "#5b2bd6";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: unknown) => "$" + Number(n || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const date = (d: unknown) => d ? new Date(String(d).length <= 10 ? d + "T12:00:00" : String(d)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Chicago" }) : "";
const num = (n: unknown) => Number(n || 0).toLocaleString("en-US");

const UNSUB = "https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/nl-unsub";
async function unsubLink(client: string, email: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`nl:${client}:${email.toLowerCase()}`));
  const t = [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${UNSUB}?c=${client}&e=${encodeURIComponent(email.toLowerCase())}&t=${t}`;
}
// Marketing-style emails to people who aren't clients yet use the shared opt-out list (email_optouts).
async function optoutLink(email: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("unsub:" + email.toLowerCase()));
  const t = [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  const e = btoa(email.toLowerCase()).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return `https://websites.datasparktech.com/unsubscribe.html?e=${e}&t=${t}`;
}
async function partnerDash(code: string) { // same token as intake partner_stats
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode("partner:" + code));
  const k = [...new Uint8Array(sig)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `https://websites.datasparktech.com/partners.html?code=${encodeURIComponent(code)}&k=${k}`;
}
const PROSPECT_KINDS = ["instant_preview", "instant_nudge"];
const SITE = "https://websites.datasparktech.com";
const safeUrl = (u: unknown) => /^https:\/\/websites\.datasparktech\.com\//.test(String(u || "")) ? String(u) : SITE + "/instant-preview.html";
// Plain text from the client -> safe paragraphs with clickable links.
const paras = (t: string) => String(t || "").trim().split(/\n{2,}/).map((p) => esc(p).replace(/(https?:\/\/[^\s<]+?)([.,;:!?)]*)(?=\s|<|$)/g, `<a href="$1" style="color:${BRAND}">$1</a>$2`).replace(/\n/g, "<br>"));

type Mail = { subject: string; title: string; lines: string[]; button?: [string, string]; facts?: [string, string][]; optional?: boolean; client?: boolean; brand?: string; unsub?: string; unsubPost?: string };

const payTo = (d: any) => /^https:\/\/websites\.datasparktech\.com\/invoice\.html\?t=[a-f0-9]{32}$/.test(String(d.pay_url || "")) ? String(d.pay_url) : PORTAL + "#billing";

function build(kind: string, d: any): Mail | null {
  const biz = d.business || "your business";
  const inv: [string, string][] = [["Invoice", d.number || "-"], ["For", d.description || "-"], ["Amount", money(d.total)]];
  switch (kind) {
    case "invoice_new": return { subject: `New invoice ${d.number || ""} - ${money(d.total)} due ${date(d.due_date)}`, title: "You have a new invoice",
      lines: [`Here's your latest invoice from DataSpark Tech for ${esc(biz)}.`, `It's due on <b>${date(d.due_date)}</b>. ${d.pay_url ? "Pay in a minute by card, Apple Pay or Google Pay with the button below. No sign-in needed." : "You can pay online by card, Apple Pay or Google Pay in your client portal."} The invoice is attached as a PDF.`],
      facts: [...inv, ["Due", date(d.due_date)]], button: [d.pay_url ? `Pay ${money(d.total)} now` : "View & pay invoice", payTo(d)] };
    case "invoice_autopay": return { subject: `Invoice ${d.number || ""} - ${money(d.total)} (paid automatically)`, title: "Your monthly invoice",
      lines: ["Your monthly plan invoice is ready. <b>You're on autopay, so there's nothing to do</b>: your card will be charged automatically and we'll send a receipt."],
      facts: inv, button: ["View billing", PORTAL + "#billing"] };
    case "invoice_reminder": return { subject: `Reminder: invoice ${d.number || ""} is due ${date(d.due_date)}`, title: "Friendly reminder",
      lines: [`Invoice ${esc(d.number)} for ${money(d.total)} is due in 3 days, on <b>${date(d.due_date)}</b>.`, "Tip: turn on autopay in your portal and you'll never need to think about this again."],
      facts: [...inv, ["Due", date(d.due_date)]], button: [d.pay_url ? `Pay ${money(d.total)} now` : "Pay now", payTo(d)] };
    case "invoice_overdue": return { subject: `Overdue: invoice ${d.number || ""} (${money(d.total)})`, title: "Your invoice is overdue",
      lines: [`Invoice ${esc(d.number)} for ${money(d.total)} was due on <b>${date(d.due_date)}</b> and is now ${num(d.days_late)} day${d.days_late == 1 ? "" : "s"} late.`,
        "Please pay it soon to keep your website online without interruption. If you've already paid or something's wrong, just reply to this email."],
      facts: [...inv, ["Was due", date(d.due_date)]], button: [d.pay_url ? `Pay ${money(d.total)} now` : "Pay now", payTo(d)] };
    case "receipt": return { subject: `Receipt ${d.receipt_number || ""}: ${money(d.total)} paid - DataSpark Tech`.replace("Receipt :", "Receipt:"), title: "Payment received - thank you!",
      lines: [`We received your payment${d.autopay ? " (autopay)" : ""}. Your receipt is attached as a PDF; keep it for your records.`],
      facts: [...(d.receipt_number ? [["Receipt", esc(d.receipt_number)] as [string, string]] : []), ["For", esc(d.description || "-")], ["Amount paid", money(d.total)], ["Paid on", date(d.paid_at)], ...(d.method ? [["Paid with", esc(d.method)] as [string, string]] : [])],
      button: ["View billing history", PORTAL + "#billing"] };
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
        ? [`Your domain <b>${esc(d.domain)}</b> expires on <b>${date(d.expires_on)}</b>. Renew it in your portal in a few clicks, or turn on auto-renew there so it never lapses.`,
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
    case "new_lead": return { subject: `New lead from your website${d.name ? ": " + d.name : ""}`, title: "You have a new lead 🎉",
      lines: [`Someone just reached out through the ${esc(biz)} website. Reply soon: people who hear back within an hour are far more likely to book.`,
        ...(d.message ? [`<i>"${esc(String(d.message).slice(0, 600))}"</i>`] : [])],
      facts: [["Name", esc(d.name || "-")], ["Email", d.email ? `<a href="mailto:${esc(d.email)}">${esc(d.email)}</a>` : "-"], ["Phone", d.phone ? `<a href="tel:${esc(String(d.phone).replace(/[^\d+]/g, ""))}">${esc(d.phone)}</a>` : "-"], ["Service", esc(d.service || "-")]],
      button: ["See all my leads", PORTAL + "#leads"] };
    case "review_request": return { subject: `Quick favor from ${biz}?`, title: `Thanks for choosing ${esc(biz)}!`, client: true,
      lines: [`Hi${d.name ? " " + esc(String(d.name).split(" ")[0]) : ""},`, `Thank you for your business. If you were happy with our work, would you mind leaving us a quick Google review? It takes about a minute and really helps a small local business like ours.`,
        "If anything wasn't right, just reply to this email and we'll make it right."],
      button: ["Leave a review", esc(String(d.review_url || ""))] };
    case "newsletter": return { subject: String(d.subject || "News").slice(0, 150), title: esc(d.subject || ""), client: true, lines: paras(d.body) };
    case "client_invoice": {
      const items: [string, string][] = (Array.isArray(d.items) ? d.items : []).slice(0, 30).map((it: any) => [`${esc(it.desc)}${Number(it.qty) !== 1 ? ` × ${esc(it.qty)}` : ""}`, money(Number(it.qty) * Number(it.price))]);
      const pay = /^https:\/\//i.test(String(d.pay_link || "")) ? String(d.pay_link) : "";
      return { subject: `Invoice ${d.number} from ${biz} - ${money(d.total)}`, title: `Invoice ${esc(d.number)}`, client: true,
        lines: [`Hi${d.customer ? " " + esc(String(d.customer).split(" ")[0]) : ""},`, `Here's your invoice from ${esc(biz)} for <b>${money(d.total)}</b>${d.due_date ? `, due <b>${date(d.due_date)}</b>` : ""}.`,
          ...(d.notes ? [esc(d.notes).replace(/\n/g, "<br>")] : []), pay ? "You can pay securely online with the button below." : "Questions about this invoice? Just reply to this email."],
        facts: [...items, ...(Number(d.tax) ? [["Subtotal", money(d.subtotal)], [`Tax (${esc(d.tax_rate)}%)`, money(d.tax)]] as [string, string][] : []), ["<b>Total</b>", `<b>${money(d.total)}</b>`]],
        button: pay ? ["Pay online", esc(pay)] : undefined };
    }
    case "order_update": return { subject: `Update on your ${String(d.service || "order").slice(0, 80)}: ${String(d.step || "").slice(0, 60)}`, title: "Your order moved forward",
      lines: [`Good news: your <b>${esc(d.service || "order")}</b> is now at <b>${esc(d.step || "the next step")}</b> (step ${esc(d.n || "")} of ${esc(d.total || 4)}).`, ...(d.note ? paras(d.note) : []), "You can follow every step in your portal under Add services."],
      facts: (d.steps || []).map((x: string, i: number) => [i < Number(d.n || 0) ? "✓" : String(i + 1), i + 1 === Number(d.n || 0) ? `<b>${esc(x)}</b>` : esc(x)]) as [string, string][],
      button: ["See my order", PORTAL + "#services"] };
    case "request_reply": return { subject: `Re: ${String(d.subject || "your request").slice(0, 120)}`, title: "We replied to your request",
      lines: [`<b>${esc(d.subject || "Your request")}</b>`, ...paras(d.body), "You can reply or see the whole conversation in your portal under Requests & support."],
      button: ["Open my requests", PORTAL + "#requests"] };
    case "instant_preview": return { subject: `Your website preview for ${biz}`, title: "Here's the website preview you made",
      lines: [`Thanks for trying our instant preview for <b>${esc(biz)}</b>. Here's your link, so you can look again or show it to a partner:`,
        "Want the real thing? We'll swap in your own services, photos, colors and reviews, set up Google, and launch it on your domain. Through December 31 the full build is $99 (normally $350), then $39/month for hosting, updates and support. You see the finished site before it goes live.",
        `Ready? <a href="${SITE}/flash-sale.html?biz=${encodeURIComponent(biz)}&email=${encodeURIComponent(d.email || "")}#claim" style="color:${BRAND}">Claim your $99 website</a>, or just reply with any questions.`],
      button: ["See my preview", safeUrl(d.link)] };
    case "instant_nudge": return { subject: `Still thinking about a website for ${biz}?`, title: "Your preview is still here",
      lines: [`A couple of days ago you made a website preview for <b>${esc(biz)}</b>. It's saved here whenever you want another look.`,
        "If it helps, reply with your services, the areas you serve and a few photos, and we'll build your real custom preview within 24 hours, free. You only pay if you love it.",
        "No pressure at all. This is the only reminder we'll send."],
      button: ["See my preview", safeUrl(d.link)] };
    case "checkin_30": return { optional: true, subject: `How's your new website doing, ${biz}?`, title: "A quick 30-day check-in",
      lines: [`Your website has been live for about a month. How is it going?`,
        "Need a change, a new photo or a price update? Open a request in your portal and we'll take care of it.",
        "Happy with it? Two quick ways to help: ask your own customers for Google reviews with the Review booster in your portal, and if you know another business owner who needs a website, share your referral link. You earn $50 for every one who signs up."],
      button: ["Open my portal", PORTAL] };
    case "checkin_90": return { optional: true, subject: `3 months in: ideas to get more from your website`, title: "Your 90-day website check-in",
      lines: [`Your website for <b>${esc(biz)}</b> has been live for about three months. A few ideas to get more calls from it:`,
        "<b>Google Profile care ($29/month):</b> we post updates, reply to reviews and send you a monthly Google Maps report, so more nearby customers find you.",
        "<b>Pro plan ($59/month):</b> take payments and bookings right on your site.",
        "<b>Logo & brand kit ($99):</b> a polished logo, colors and social media images that match your site.",
        "Interested in any of these, or just have a question? Reply to this email or open a request in your portal."],
      button: ["Open my portal", PORTAL] };
    case "partner_welcome": return { subject: "Welcome to the DataSpark referral partner program", title: `Welcome aboard, ${esc(d.name || "partner")}!`,
      lines: ["Thanks for joining. Here's your personal referral link. Share it with any small business that needs a website:",
        `<b>${esc(d.link || "")}</b>`,
        "When someone you refer becomes a paying client, you earn $50. We email you each time a referral comes in, and pay out monthly by PayPal or check once the client has paid.",
        "Questions? Just reply to this email."],
      button: ["See your partner page", safeUrl(d.dash)] };
    case "partner_referral": return { subject: `New referral: ${biz}`, title: "You sent us a new referral 🎉",
      lines: [`Hi ${esc(String(d.name || "there").split(" ")[0])}, <b>${esc(biz)}</b> just reached out to us through your partner link. Thank you!`,
        "We'll take good care of them. When they become a paying client, you earn $50 and we'll email you."],
      button: ["See my referrals", safeUrl(d.dash)] };
    case "partner_earned": return { subject: `You earned ${money(d.amount || 50)}: ${biz} is now a client`, title: `You earned ${money(d.amount || 50)}!`,
      lines: [`Good news: <b>${esc(biz)}</b>, who you referred, is now a paying DataSpark client.`,
        "We pay partner rewards monthly by PayPal or check. If we don't have your details yet, just reply with your PayPal email, or the name and mailing address for the check."],
      button: ["See my referrals", safeUrl(d.dash)] };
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
<p style="margin:0 0 14px;font-weight:800;font-size:18px;color:${BRAND}">${esc(m.brand || "DataSpark Tech")}</p>
<div style="background:#fff;border-radius:16px;padding:28px 26px;box-shadow:0 2px 10px rgba(30,20,60,.06)">
<h1 style="margin:0 0 14px;font-size:22px;line-height:1.3">${m.title}</h1>
${m.lines.map((l) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6">${l}</p>`).join("")}
${facts}${btn}
${m.client ? "" : `<p style="margin:18px 0 0;font-size:14px;color:#6b6780">Questions? Just reply to this email.</p>`}
</div>
${m.client ? `<p style="font-size:12px;color:#8a869b;line-height:1.6;margin:16px 6px">Sent by ${esc(m.brand)}. You received this because you're a customer or contacted ${esc(m.brand)}. ${m.unsub ? `<a href="${m.unsub}" style="color:#8a869b">Unsubscribe</a>` : "Reply to opt out."}</p>`
  : m.brand && m.brand !== "DataSpark Tech" ? `<p style="font-size:12px;color:#8a869b;line-height:1.6;margin:16px 6px">${esc(m.brand)}<br>${foot.replace(/DataSpark Tech/g, esc(m.brand))}</p>`
  : `<p style="font-size:12px;color:#8a869b;line-height:1.6;margin:16px 6px">DataSpark Tech LLC · Dallas, TX · <a href="mailto:connect@datasparktech.com" style="color:#8a869b">connect@datasparktech.com</a><br>${m.unsub ? `You're getting this because you made a preview on our website. <a href="${m.unsub}" style="color:#8a869b">Unsubscribe</a>` : foot}</p>`}
</div></body></html>`;
}
const text = (m: Mail) => [m.title, "", ...m.lines.map((l) => l.replace(/<[^>]+>/g, "")), ...(m.facts || []).map(([k, v]) => `${k}: ${v.replace(/<[^>]+>/g, "")}`), "", m.button ? `${m.button[0]}: ${m.button[1]}` : "", "", m.client ? (m.unsub ? `Unsubscribe: ${m.unsub}` : "") : (m.brand && m.brand !== "DataSpark Tech" ? m.brand : "DataSpark Tech LLC · connect@datasparktech.com" + (m.unsub ? `\nUnsubscribe: ${m.unsub}` : ""))].join("\n");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  if (!(await isCron(req)) && !(await signedIn(req))) return denied();
  const key = Deno.env.get("RESEND_API_KEY");
  const db = admin();
  if (!key) {
    const { count } = await db.from("email_outbox").select("id", { count: "exact", head: true }).eq("status", "queued");
    return json({ ok: false, configured: false, queued: count || 0, error: "RESEND_API_KEY secret is not set" });
  }
  const { data: rows, error } = await db.rpc("claim_emails", { p_n: 40 });
  if (error) return json({ ok: false, error: error.message }, 500);
  let sent = 0, failed = 0;
  // White-label (reseller) clients: their brand replaces DataSpark in client emails.
  const ids = [...new Set((rows || []).map((r: any) => r.client_id).filter(Boolean))];
  const brands: Record<string, string> = {};
  if (ids.length) { const { data: cs } = await db.from("clients").select("id,white_label,brand_name").in("id", ids); for (const c of cs || []) if (c.white_label && c.brand_name) brands[c.id] = c.brand_name; }
  for (const row of rows || []) {
    if (String(row.kind).startsWith("partner_") && row.data?.code) row.data = { ...row.data, dash: await partnerDash(String(row.data.code)) };
    // Invoice emails: load the document first so the button can go straight to that invoice's pay page.
    let doc: Awaited<ReturnType<typeof loadDoc>> = null;
    if (DOC_KINDS.includes(row.kind)) {
      try {
        let id = row.data?.invoice_id;
        if (!id && row.data?.number) id = (await db.from("invoices").select("id").eq("number", row.data.number).maybeSingle()).data?.id;
        doc = id ? await loadDoc(db, id) : null;
        if (doc && doc.status === "due" && doc.pay_link) row.data = { ...row.data, pay_url: doc.pay_link };
        // the receipt is queued the moment the invoice is marked paid, a few seconds before the card details arrive from Stripe
        if (doc && row.kind === "receipt") row.data = { ...row.data, method: row.data?.method || doc.payment_method || undefined, receipt_number: row.data?.receipt_number || doc.receipt_number || undefined };
        if (doc && doc.status === "paid" && PAY_KINDS.includes(row.kind)) { await db.from("email_outbox").update({ status: "skipped", last_error: "already paid" }).eq("id", row.id); continue; }
      } catch (e) { console.error("doc", row.id, e); }
    }
    const m = build(row.kind, row.data || {});
    if (m) {
      const biz = String(row.data?.business || "Your business").replace(/[<>"]/g, "").slice(0, 60);
      m.brand = m.client ? biz : (brands[row.client_id] || "DataSpark Tech");
      if (!m.client && m.brand !== "DataSpark Tech") { const rb = (x: string) => x.replace(/DataSpark Tech( LLC)?|DataSpark/g, esc(m.brand!)); m.subject = m.subject.replace(/DataSpark Tech( LLC)?|DataSpark/g, m.brand!); m.title = rb(m.title); m.lines = m.lines.map(rb); }
      if (row.kind === "newsletter" && row.client_id) m.unsub = await unsubLink(row.client_id, row.to_email);
      if (PROSPECT_KINDS.includes(row.kind)) {
        const { data: opt } = await db.from("email_optouts").select("email").eq("email", String(row.to_email).toLowerCase()).maybeSingle();
        if (opt) { await db.from("email_outbox").update({ status: "skipped", last_error: "unsubscribed" }).eq("id", row.id); continue; }
        m.unsub = await optoutLink(row.to_email);
        m.unsubPost = m.unsub.replace(/^https:\/\/websites\.datasparktech\.com\/unsubscribe\.html\?e=/, "https://toptsrkvtjckqjeiplfa.supabase.co/functions/v1/sales-agent?unsub=");
      }
    }
    if (!m) { await db.from("email_outbox").update({ status: "skipped", last_error: "unknown kind" }).eq("id", row.id); continue; }
    let attachments: { filename: string; content: string }[] | undefined;
    if (DOC_KINDS.includes(row.kind)) {
      try {
        if (doc && doc.status !== "void") { const receipt = row.kind === "receipt"; attachments = [{ filename: fileName(doc, receipt), content: toBase64(await renderPdf(doc, { receipt })) }]; }
      } catch (e) { console.error("pdf", row.id, e); } // send the email anyway; the PDF is also in the portal
    }
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": row.id },
        body: JSON.stringify({ from: m.brand !== "DataSpark Tech" ? `${m.brand!.replace(/[<>"]/g, "").slice(0, 60)} <connect@datasparktech.com>` : FROM, to: [row.to_email], reply_to: m.client && row.data?.reply_to ? row.data.reply_to : "connect@datasparktech.com", subject: m.subject, html: html(m), text: text(m),
          ...(m.unsub ? { headers: { "List-Unsubscribe": `<${m.unsubPost || m.unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } } : {}),
          ...(attachments ? { attachments } : {}),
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
