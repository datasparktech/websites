// Checks every live client website and records whether it is up. Scheduled every 30 minutes.
import { admin, json, isCron, denied } from "./mini.ts";

// Our own services, shown on the public status page.
const CORE: { name: string; url: string; body?: unknown }[] = [
  { name: "Main website", url: "https://datasparktech.com/" },
  { name: "Websites", url: "https://websites.datasparktech.com/" },
  { name: "Domains", url: "https://domain.datasparktech.com/" },
  { name: "Client portal", url: "https://websites.datasparktech.com/portal/" },
  { name: "Forms and checkout API", url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/intake`, body: { action: "free_spots" } },
];

// Email the owner when something goes down or comes back (only on a change of state).
async function alertOwner(subject: string, html: string, idem: string) {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idem },
    body: JSON.stringify({ from: "DataSpark Uptime <connect@datasparktech.com>", to: ["connect@datasparktech.com"], subject, html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">${html}<p style="color:#666;font-size:13px">Checked every 30 minutes. Status page: <a href="https://websites.datasparktech.com/status.html">status</a>. Admin: <a href="https://websites.datasparktech.com/portal/admin.html#clients">clients</a>.</p></div>` }) }).catch(() => {});
}
const stamp = () => new Date().toISOString().slice(0, 16);

async function checkCore(db: any) {
  const day = new Date().toISOString().slice(0, 10);
  await Promise.all(CORE.map(async (c) => {
    const t0 = Date.now(); let ok = false, code = 0;
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch(c.url, c.body ? { method: "POST", body: JSON.stringify(c.body), headers: { "Content-Type": "application/json" }, signal: ctl.signal } : { redirect: "follow", signal: ctl.signal, headers: { "User-Agent": "DataSparkUptime/1.0" } });
      clearTimeout(timer); code = r.status; ok = r.status < 400; await r.body?.cancel();
    } catch { ok = false; }
    const ms = Date.now() - t0;
    const { data: prev } = await db.from("status_current").select("ok").eq("service", c.name).maybeSingle();
    if (prev && prev.ok !== ok) await alertOwner(ok ? `Back up: ${c.name}` : `DOWN: ${c.name}`, `<p><b>${c.name}</b> (${c.url}) is ${ok ? "back up" : "not responding"}${code ? ` (HTTP ${code})` : ""}.</p>`, `core-${c.name}-${ok}-${stamp()}`);
    await db.from("status_current").upsert({ service: c.name, ok, code: code || null, ms, checked_at: new Date().toISOString() });
    const { data: d } = await db.from("status_daily").select("checks,ok,avg_ms").eq("service", c.name).eq("day", day).maybeSingle();
    await db.from("status_daily").upsert({ service: c.name, day, checks: (d?.checks || 0) + 1, ok: (d?.ok || 0) + (ok ? 1 : 0), avg_ms: Math.round((((d?.avg_ms || 0) * (d?.checks || 0)) + ms) / ((d?.checks || 0) + 1)) });
  }));
}

Deno.serve(async (req) => {
  if (!(await isCron(req))) return denied();
  const db = admin();
  await checkCore(db).catch(() => {});
  const cutoff = new Date(Date.now() - 10 * 60 * 1000).toISOString(); // ignore repeat triggers within 10 min
  const { data: sites } = await db.from("sites").select("id,client_id,live_url,last_check_ok,checks_total,checks_ok,last_check_at")
    .eq("status", "live").not("live_url", "is", null).or(`last_check_at.is.null,last_check_at.lt.${cutoff}`).limit(200);
  let up = 0, down = 0;
  await Promise.all((sites || []).map(async (s: any) => {
    const t0 = Date.now(); let ok = false, code = 0;
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch(s.live_url, { redirect: "follow", signal: ctl.signal, headers: { "User-Agent": "DataSparkUptime/1.0" } });
      clearTimeout(timer); code = r.status; ok = r.status < 400; await r.body?.cancel();
    } catch { ok = false; }
    ok ? up++ : down++;
    await db.from("sites").update({ last_check_at: new Date().toISOString(), last_check_ok: ok, last_check_code: code || null, last_check_ms: Date.now() - t0,
      checks_total: (s.checks_total || 0) + 1, checks_ok: (s.checks_ok || 0) + (ok ? 1 : 0) }).eq("id", s.id);
    const day = new Date().toISOString().slice(0, 10);
    const { data: d } = await db.from("uptime_daily").select("checks,ok,avg_ms").eq("site_id", s.id).eq("day", day).maybeSingle();
    const ms = Date.now() - t0;
    await db.from("uptime_daily").upsert({ site_id: s.id, day, checks: (d?.checks || 0) + 1, ok: (d?.ok || 0) + (ok ? 1 : 0), avg_ms: Math.round((((d?.avg_ms || 0) * (d?.checks || 0)) + ms) / ((d?.checks || 0) + 1)) });
    if (s.last_check_ok !== null && s.last_check_ok !== ok) {
      await db.from("activity").insert({ client_id: s.client_id, site_id: s.id, action: ok ? "site_back_online" : "site_down", detail: { code } });
      const { data: c } = await db.from("clients").select("business_name,email").eq("id", s.client_id).maybeSingle();
      const who = c?.business_name || c?.email || "a client";
      await alertOwner(ok ? `Back online: ${who}` : `Client site DOWN: ${who}`, `<p>The website for <b>${who}</b> (<a href="${s.live_url}">${s.live_url}</a>) is ${ok ? "back online" : "not responding"}${code ? ` (HTTP ${code})` : " (no response)"}.</p>${ok ? "" : "<p>Check the hosting and DNS. The client has not been emailed; reach out if it stays down.</p>"}`, `site-${s.id}-${ok}-${stamp()}`);
    }
  }));
  return json({ checked: (sites || []).length, up, down });
});
