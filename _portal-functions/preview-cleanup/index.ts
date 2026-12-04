// Preview clean-up: a preview that gets no response within 14 days is removed from GitHub and Cloudflare.
// The 14 days start when the preview was sent to the lead (or when it was built, if it was never sent).
// Any response stops the clock for good: an email reply, the lead marked approved/won, a portal sign-in, a signed
// agreement, a payment, a request or support ticket, or the client no longer being a lead (see preview_cleanup_candidates()).
// Day 10: the owner gets a heads-up email listing what will be removed, with time to press "Keep".
// Day 14 (and at least 3 days after the heads-up): site.config.json is saved to preview_archive, the GitHub repo is deleted
// (GitHub keeps deleted repos restorable for 90 days), the Cloudflare Pages project is deleted, the site is marked
// 'expired' and the lead 'lost'.
// Test mode until the secret PREVIEW_CLEANUP_LIVE is "1": it only reports what it would warn about and remove; no emails, no changes.
// Actions: run (timer) | report, keep {site_id, days?}, unkeep {site_id}, remove_now {site_id}, check (admin, aal2)
// Secrets: GITHUB_TOKEN (needs delete_repo / Administration: write), CLOUDFLARE_API_TOKEN (Pages: Edit), RESEND_API_KEY.
import { admin, cors, json, isCron } from "./mini.ts";

const db = admin();
const ACCT = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") || "545c891bed4be11b4a9f23fceb7d822b";
const CF_TOKEN = () => Deno.env.get("CLOUDFLARE_API_TOKEN") || Deno.env.get("CLOUDFLARE_API_TOKE") || "";
const OWNER_EMAIL = Deno.env.get("OWNER_EMAIL") || "connect@datasparktech.com";
const WARN_DAYS = 10, REMOVE_DAYS = 14, MIN_NOTICE_DAYS = 3;
const DAY = 864e5;
const live = () => Deno.env.get("PREVIEW_CLEANUP_LIVE") === "1";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const day = (d: string | Date) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Chicago" });

async function gh(path: string, init: RequestInit = {}) {
  const r = await fetch("https://api.github.com" + path, { ...init, headers: { Authorization: `Bearer ${Deno.env.get("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", ...(init.headers || {}) } });
  return { ok: r.ok, status: r.status, headers: r.headers, j: r.status === 204 ? {} : await r.json().catch(() => ({})) };
}
async function cf(path: string, init: RequestInit = {}) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCT}` + path, { ...init, headers: { Authorization: `Bearer ${CF_TOKEN()}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
}

type Cand = { site_id: string; client_id: string; business: string; email: string; repo: string; pages_project: string | null; staging_url: string | null;
  clock_start: string; sent: boolean; last_response: string | null; response_kind: string | null; keep_until: string | null; warned_at: string | null };

async function plan() {
  const { data, error } = await db.rpc("preview_cleanup_candidates");
  if (error) throw new Error(error.message);
  const now = Date.now();
  const rows = (data || []).map((c: Cand) => {
    const age = Math.floor((now - Date.parse(c.clock_start)) / DAY);
    const kept = !!c.keep_until && Date.parse(c.keep_until) > now;
    const removeOn = new Date(Math.max(Date.parse(c.clock_start) + REMOVE_DAYS * DAY, c.warned_at ? Date.parse(c.warned_at) + MIN_NOTICE_DAYS * DAY : 0));
    let state: "responded" | "kept" | "remove" | "warn" | "waiting" = "waiting";
    if (c.response_kind) state = "responded";
    else if (kept) state = "kept";
    else if (age >= REMOVE_DAYS && c.warned_at && now >= removeOn.getTime()) state = "remove";
    else if (age >= WARN_DAYS) state = "warn";
    return { ...c, age, state, remove_on: c.response_kind || kept ? null : removeOn.toISOString() };
  });
  return rows;
}

async function remove(c: Cand, actor: string | null) {
  // 1) keep the latest content so the preview can be rebuilt
  let config: unknown = null;
  const f = await gh(`/repos/${c.repo}/contents/site.config.json`);
  if (f.ok && f.j.content) { try { config = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(f.j.content).replace(/\n/g, "")), (x) => x.charCodeAt(0)))); } catch { /* */ } }
  if (!config) { const { data: s } = await db.from("sites").select("content").eq("id", c.site_id).maybeSingle(); config = s?.content || null; }

  // 2) Cloudflare first (it builds from the repo). A project with many deployments must have them removed first.
  let cfRes = "no project";
  if (c.pages_project) {
    let d = await cf(`/pages/projects/${c.pages_project}`, { method: "DELETE" });
    if (!d.ok && d.status !== 404) {
      for (let page = 0; page < 10; page++) {
        const l = await cf(`/pages/projects/${c.pages_project}/deployments?per_page=25`);
        const ids = (l.j.result || []).map((x: any) => x.id);
        if (!ids.length) break;
        for (const id of ids) await cf(`/pages/projects/${c.pages_project}/deployments/${id}?force=true`, { method: "DELETE" });
      }
      d = await cf(`/pages/projects/${c.pages_project}`, { method: "DELETE" });
    }
    cfRes = d.ok ? "deleted" : d.status === 404 ? "already gone" : `failed ${d.status}: ${(d.j.errors || [])[0]?.message || ""}`;
  }

  // 3) GitHub (restorable for 90 days under GitHub Settings > Repositories > Deleted repositories)
  const g = await gh(`/repos/${c.repo}`, { method: "DELETE" });
  const ghRes = g.ok ? "deleted" : g.status === 404 ? "already gone" : `failed ${g.status}: ${g.j.message || ""}`;
  const done = !/^failed/.test(ghRes) && !/^failed/.test(cfRes);

  await db.from("preview_archive").insert({ site_id: c.site_id, client_id: c.client_id, business: c.business, repo: c.repo, pages_project: c.pages_project, staging_url: c.staging_url, config, github_result: ghRes, cloudflare_result: cfRes });
  if (done) {
    await db.from("sites").update({ status: "expired", preview_removed_at: new Date().toISOString(), notes: `Preview removed ${new Date().toISOString().slice(0, 10)}: no response in ${REMOVE_DAYS} days. Content saved in preview_archive.` }).eq("id", c.site_id);
    await db.from("leads").update({ stage: "lost", lost_reason: `No response to the preview in ${REMOVE_DAYS} days (preview removed)` }).eq("client_id", c.client_id).in("stage", ["new", "contacted", "preview_building", "preview_sent"]);
    await db.from("tasks").update({ status: "done" }).eq("site_id", c.site_id).then(() => {}, () => {});
  }
  await db.from("activity").insert({ client_id: c.client_id, site_id: c.site_id, actor, action: done ? "preview_removed" : "preview_remove_failed", detail: { repo: c.repo, pages_project: c.pages_project, github: ghRes, cloudflare: cfRes } });
  return { business: c.business, repo: c.repo, github: ghRes, cloudflare: cfRes, done };
}

async function mail(subject: string, html: string, key: string) {
  const k = Deno.env.get("RESEND_API_KEY");
  if (!k) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${k}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify({ from: "DataSpark Portal <connect@datasparktech.com>", to: [OWNER_EMAIL], subject, html: `<div style="font-family:system-ui,sans-serif;max-width:620px;color:#1d1a2b">${html}<p style="color:#6b6585;font-size:13px;margin-top:22px">To keep one, move the lead to Approved or mark that they replied in the admin portal, or ask Claude to keep it. Deleted GitHub repos can be restored for 90 days (GitHub &gt; Settings &gt; Repositories &gt; Deleted repositories), and each preview's content is saved in the portal.</p></div>` }) }).catch(() => {});
}

async function run() {
  const rows = await plan();
  const isLive = live();
  const warn = rows.filter((r) => r.state === "warn" && !r.warned_at);
  const due = rows.filter((r) => r.state === "remove");
  const today = new Date().toISOString().slice(0, 10);
  const removed: any[] = [];

  if (!isLive) return { live: false, would_warn: warn.map((r) => r.business), would_remove: rows.filter((r) => !r.response_kind && r.state !== "kept" && r.age >= REMOVE_DAYS).map((r) => r.business), removed };
  if (warn.length) {
    if (isLive) await db.from("sites").update({ preview_warned_at: new Date().toISOString() }).in("id", warn.map((r) => r.site_id));
    const li = warn.map((r) => `<li><b>${esc(r.business)}</b>: ${r.sent ? "sent" : "built, never sent,"} ${day(r.clock_start)}, no response yet. Removed on or after <b>${day(r.remove_on!)}</b>. <a href="${esc(r.staging_url || "#")}">Preview</a></li>`).join("");
    await mail(`${isLive ? "" : "[Test mode] "}${warn.length} preview${warn.length > 1 ? "s" : ""} will be removed in ${REMOVE_DAYS - WARN_DAYS} days`,
      `<h2>Previews with no response</h2><p>These previews have had no response for ${WARN_DAYS} days. Unless you keep them or the lead responds, their GitHub repo and Cloudflare project will be deleted.</p><ul>${li}</ul>${isLive ? "" : "<p><b>Test mode:</b> nothing will actually be removed until auto-removal is switched on.</p>"}`,
      `preview-warn-${today}`);
  }
  if (isLive) for (const r of due) removed.push(await remove(r, null));

  if (isLive && removed.length) {
    const li = removed.map((x) => `<li><b>${esc(x.business)}</b> (${esc(x.repo)}): GitHub ${esc(x.github)}, Cloudflare ${esc(x.cloudflare)}</li>`).join("");
    await mail(`Removed ${removed.length} expired preview${removed.length > 1 ? "s" : ""}`, `<h2>Previews removed</h2><p>No response in ${REMOVE_DAYS} days:</p><ul>${li}</ul>`, `preview-removed-${today}`);
    await db.from("notifications").insert({ audience: "admin", kind: "preview", title: `Removed ${removed.length} expired preview${removed.length > 1 ? "s" : ""}`, body: removed.map((x) => x.business).join(", ") }).then(() => {}, () => {});
  }
  return { live: true, warned: warn.map((r) => r.business), removed };
}

async function isAdmin(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  const { data: p } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  return p?.role === "admin" && aal === "aal2" ? u.user : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const b = await req.json().catch(() => ({}));
    const action = String(b.action || "report");
    const cron = await isCron(req);
    if (action === "run") { if (!cron) return json({ error: "Not allowed" }, 401); return json({ ok: true, ...(await run()) }); }

    const user = cron ? null : await isAdmin(req);
    if (!cron && !user) return json({ error: "Not allowed" }, 401);
    if (action === "report") return json({ ok: true, live: live(), rules: { warn_days: WARN_DAYS, remove_days: REMOVE_DAYS }, previews: await plan() });
    if (action === "check") {
      const g = await gh("/orgs/datasparktech");
      const r = await gh("/user");
      const c = await cf("/pages/projects?per_page=1");
      return json({ ok: true, live: live(), github: { status: r.status, scopes: r.headers.get("x-oauth-scopes"), org_admin: g.j?.plan ? "visible" : g.status }, cloudflare: { status: c.status, ok: c.ok } });
    }
    const siteId = String(b.site_id || "");
    if (action === "keep" || action === "unkeep") {
      const days = Math.min(Math.max(Number(b.days) || 14, 1), 365);
      const until = action === "keep" ? new Date(Date.now() + days * DAY).toISOString() : null;
      await db.from("sites").update({ preview_keep_until: until, preview_warned_at: null }).eq("id", siteId);
      return json({ ok: true, keep_until: until });
    }
    if (action === "remove_now") {
      const c = (await plan()).find((r) => r.site_id === siteId);
      if (!c) return json({ error: "That site isn't a preview with a repo" }, 404);
      if (c.response_kind && !b.force) return json({ error: `This lead responded (${c.response_kind}). Pass force to remove anyway.` }, 409);
      return json({ ok: true, ...(await remove(c, user?.id || null)) });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, (e as any).status || 500);
  }
});
