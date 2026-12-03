// Weekly business report, emailed to connect@datasparktech.com every Monday morning (cron), plus "needs attention" alerts:
// expiring domains without auto-renew, overdue invoices, failed payments, orders waiting for a manual finish, open tickets.
// POST {} sends the email (at most once per 6 days unless force:true). POST {preview:true} returns the HTML without sending.
import { admin, cors, json, isCron, denied } from "./mini.ts";

const db = admin();
const money = (n: number) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const day = (d: Date) => d.toISOString().slice(0, 10);

async function build() {
  const now = new Date(), since = new Date(Date.now() - 7 * 864e5), prev = new Date(Date.now() - 14 * 864e5);
  const in30 = day(new Date(Date.now() + 30 * 864e5)), today = day(now);
  const q = (p: any) => p.then((r: any) => r.data || []);
  const [leads, prevLeads, pays, prevPays, orders, ticketsNew, ticketsOpen, expiring, overdue, pastDue, failedSites, manual, uptime, newClients, outreach] = await Promise.all([
    q(db.from("leads").select("source,stage").gte("created_at", since.toISOString())),
    q(db.from("leads").select("id").gte("created_at", prev.toISOString()).lt("created_at", since.toISOString())),
    q(db.from("payments").select("amount,note,status").gte("created_at", since.toISOString())),
    q(db.from("payments").select("amount").gte("created_at", prev.toISOString()).lt("created_at", since.toISOString())),
    q(db.from("domain_orders").select("kind,domain,status,total").gte("created_at", since.toISOString()).in("status", ["registered", "transfer_pending", "needs_manual"])),
    q(db.from("support_tickets").select("id").gte("created_at", since.toISOString())),
    q(db.from("support_tickets").select("ref,topic,urgent,created_at").eq("status", "open").order("created_at")),
    q(db.from("domains").select("domain,expires_on,customer_email,auto_renew").lte("expires_on", in30).gte("expires_on", today).eq("auto_renew", false).order("expires_on")),
    q(db.from("invoices").select("number,total,due_date,clients(business_name)").eq("status", "due").lt("due_date", today).order("due_date")),
    q(db.from("hosting_accounts").select("email,plan_name").eq("status", "past_due")),
    q(db.from("sites").select("name,subscription_status").eq("subscription_status", "payment_failed")),
    q(db.from("domain_orders").select("kind,domain,error").eq("status", "needs_manual")),
    q(db.from("status_daily").select("service,checks,ok").gte("day", day(since))),
    q(db.from("clients").select("id").gte("created_at", since.toISOString())),
    q(db.from("outreach").select("status").gte("updated_at", since.toISOString())),
  ]);
  const revenue = pays.filter((p: any) => p.status !== "failed").reduce((t: number, p: any) => t + Number(p.amount || 0), 0);
  const prevRevenue = prevPays.reduce((t: number, p: any) => t + Number(p.amount || 0), 0);
  const bySource: Record<string, number> = {}; leads.forEach((l: any) => { bySource[l.source || "other"] = (bySource[l.source || "other"] || 0) + 1; });
  const won = leads.filter((l: any) => l.stage === "won").length;
  const checks = uptime.reduce((t: number, u: any) => t + u.checks, 0), oks = uptime.reduce((t: number, u: any) => t + u.ok, 0);
  const sent = outreach.filter((o: any) => o.status === "sent").length;
  const delta = (a: number, b: number) => b ? ` <span style="color:${a >= b ? "#0f7a4a" : "#c02a23"};font-size:12px">${a >= b ? "▲" : "▼"} ${Math.abs(Math.round((a - b) / b * 100))}% vs last week</span>` : "";
  const stat = (label: string, value: string, extra = "") => `<td style="padding:14px;border:1px solid #eeeaf7;border-radius:10px;width:33%"><div style="font-size:12px;color:#6b6585">${label}</div><div style="font-size:22px;font-weight:700;color:#1d1a2b">${value}</div>${extra}</td>`;
  const list = (title: string, rows: string[]) => rows.length ? `<h3 style="font-size:15px;margin:22px 0 8px">${title} (${rows.length})</h3><ul style="margin:0;padding-left:18px">${rows.slice(0, 12).map((r) => `<li style="margin:4px 0">${r}</li>`).join("")}${rows.length > 12 ? `<li>and ${rows.length - 12} more</li>` : ""}</ul>` : "";
  const attention = [
    list("Open support tickets", ticketsOpen.map((t: any) => `${t.urgent ? "<b>URGENT</b> " : ""}${esc(t.ref)} · ${esc(t.topic)} · opened ${esc(String(t.created_at).slice(0, 10))}`)),
    list("Orders waiting for you to finish", manual.map((o: any) => `${esc(o.kind)} ${esc(o.domain)}: ${esc(String(o.error || "").slice(0, 90))}`)),
    list("Overdue invoices", overdue.map((i: any) => `${esc(i.number)} · ${esc(i.clients?.business_name || "")} · ${money(Number(i.total))} · due ${esc(i.due_date)}`)),
    list("Failed payments", [...pastDue.map((h: any) => `Hosting: ${esc(h.plan_name)} · ${esc(h.email)}`), ...failedSites.map((s: any) => `Website plan: ${esc(s.name)}`)]),
    list("Domains expiring in 30 days without auto-renew", expiring.map((d: any) => `${esc(d.domain)} · ${esc(d.expires_on)}${d.customer_email ? " · " + esc(d.customer_email) : ""}`)),
  ].join("");
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;max-width:640px;margin:0 auto;color:#1d1a2b;font-size:14.5px;line-height:1.55">
<img src="https://websites.datasparktech.com/assets/img/logo-lockup-light.png" width="190" alt="DataSpark" style="display:block;margin:6px 0 10px">
<h2 style="margin:0 0 4px;font-size:20px">Your week at DataSpark</h2><p style="margin:0 0 16px;color:#6b6585">${day(since)} to ${today}</p>
<table role="presentation" cellspacing="8" style="width:100%;border-collapse:separate"><tr>${stat("Money in", money(revenue), delta(revenue, prevRevenue))}${stat("New leads", String(leads.length), delta(leads.length, prevLeads.length))}${stat("New clients", String(newClients.length))}</tr>
<tr>${stat("Domain orders", String(orders.length))}${stat("New tickets", String(ticketsNew.length))}${stat("Uptime", checks ? (oks / checks * 100).toFixed(2) + "%" : "n/a")}</tr></table>
${leads.length ? `<p style="margin:14px 0 0"><b>Leads by source:</b> ${Object.entries(bySource).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k.replace(/_/g, " "))} ${v}`).join(" · ")}${won ? ` · <b>${won} won</b>` : ""}</p>` : ""}
${sent ? `<p style="margin:6px 0 0"><b>Cold emails sent:</b> ${sent}</p>` : ""}
${attention ? `<h2 style="font-size:17px;margin:26px 0 0">Needs your attention</h2>${attention}` : `<p style="margin:22px 0 0;padding:12px 14px;background:#e7f6ee;border-radius:10px">Nothing needs your attention. Nice.</p>`}
<p style="margin:26px 0 0"><a href="https://websites.datasparktech.com/portal/admin.html" style="display:inline-block;background:#5B2EC9;color:#fff;padding:10px 16px;border-radius:9px;text-decoration:none;font-weight:600">Open the admin portal</a></p>
<p style="color:#888;font-size:12px;margin-top:20px">Sent automatically every Monday morning.</p></div>`;
  return { html, subject: `Your week: ${money(revenue)} in, ${leads.length} lead${leads.length === 1 ? "" : "s"}${attention ? ", items need attention" : ""}` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  let b: any = {}; try { b = await req.json(); } catch { /* cron */ }
  if ((b.preview || b.force) && req.headers.get("x-ds-key") !== Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return json({ error: "Not allowed" }, 403);
  if (!b.preview && !b.force && !(await isCron(req))) return denied();
  const r = await build();
  if (b.preview) return json({ ok: true, ...r });
  if (!b.force) {
    const { count } = await db.from("agent_log").select("id", { count: "exact", head: true }).eq("action", "weekly_report").gte("created_at", new Date(Date.now() - 6 * 864e5).toISOString());
    if ((count || 0) > 0) return json({ ok: true, skipped: true });
  }
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) return json({ error: "RESEND_API_KEY not set" }, 500);
  const s = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "DataSpark Reports <connect@datasparktech.com>", to: ["connect@datasparktech.com"], subject: r.subject, html: r.html }) });
  await db.from("agent_log").insert({ action: "weekly_report", detail: { status: s.status } });
  return json({ ok: s.ok, status: s.status });
});
