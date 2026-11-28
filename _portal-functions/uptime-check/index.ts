// Checks every live client website and records whether it is up. Scheduled every 30 minutes.
import { admin, json } from "./mini.ts";

Deno.serve(async () => {
  const db = admin();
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
    }
  }));
  return json({ checked: (sites || []).length, up, down });
});
