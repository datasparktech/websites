// Runs Google PageSpeed Insights (mobile) on our homepage, the demo sites and live client sites.
// Feeds the homepage "proof" stats and each client's Site health page. Scheduled every 3 hours;
// each target is re-checked at most once every ~20 hours, a few at a time.
import { admin, json, isCron, signedIn, denied } from "./mini.ts";

const KEY = Deno.env.get("PSI_KEY") || "AIzaSyAb5H1gIRpo4oR7h1oKF7LLskrtRudGGTw";
const BASE = "https://websites.datasparktech.com";
const FIXED = [
  { kind: "ours", label: "DataSpark homepage", url: BASE + "/" },
  { kind: "demo", label: "Demo: plumbing", url: BASE + "/demos/plumbing/" },
  { kind: "demo", label: "Demo: salon", url: BASE + "/demos/salon/" },
  { kind: "demo", label: "Demo: restaurant", url: BASE + "/demos/restaurant/" },
  { kind: "demo", label: "Demo: landscaping", url: BASE + "/demos/landscaping/" },
];
const TIP_IDS = ["largest-contentful-paint", "render-blocking-resources", "uses-optimized-images", "modern-image-formats", "uses-responsive-images", "offscreen-images",
  "unused-css-rules", "unused-javascript", "server-response-time", "uses-text-compression", "font-display", "meta-description", "document-title", "image-alt",
  "link-text", "crawlable-anchors", "is-crawlable", "color-contrast", "tap-targets", "viewport", "http-status-code", "canonical", "hreflang", "label", "button-name"];
const FRIENDLY: Record<string, string> = {
  "uses-optimized-images": "Compress large images so pages load faster on phones.",
  "modern-image-formats": "Serve images as WebP/AVIF for faster loading.",
  "uses-responsive-images": "Use smaller images on phones.",
  "offscreen-images": "Load below-the-fold images only when needed.",
  "render-blocking-resources": "Reduce scripts/styles that block the first paint.",
  "unused-css-rules": "Remove unused CSS.", "unused-javascript": "Remove unused JavaScript.",
  "server-response-time": "Speed up the server's first response.",
  "meta-description": "Add a meta description so Google shows a good summary.",
  "document-title": "Give every page a clear title.", "image-alt": "Add alt text to images (helps SEO and accessibility).",
  "link-text": "Use descriptive link text instead of 'click here'.", "color-contrast": "Increase text contrast so it's easier to read.",
  "tap-targets": "Make buttons and links easier to tap on phones.", "crawlable-anchors": "Make sure links can be followed by Google.",
};

async function check(t: any) {
  const u = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  u.searchParams.set("url", t.url); u.searchParams.set("strategy", "mobile"); u.searchParams.set("key", KEY);
  for (const c of ["performance", "seo", "accessibility", "best-practices"]) u.searchParams.append("category", c);
  const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 110000);
  try {
    const r = await fetch(u, { headers: { Referer: BASE + "/" }, signal: ctl.signal });
    const j = await r.json();
    if (!r.ok || !j.lighthouseResult) return { ...t, error: j.error?.message || String(r.status) };
    const L = j.lighthouseResult, cat = L.categories, a = L.audits;
    const sc = (k: string) => cat[k]?.score == null ? null : Math.round(cat[k].score * 100);
    const tips = TIP_IDS.filter((id) => a[id] && a[id].score !== null && a[id].score < 0.9 && a[id].scoreDisplayMode !== "notApplicable")
      .slice(0, 6).map((id) => ({ id, title: FRIENDLY[id] || a[id].title, value: a[id].displayValue || null }));
    return { ...t, performance: sc("performance"), seo: sc("seo"), accessibility: sc("accessibility"), best_practices: sc("best-practices"),
      lcp_ms: Math.round(a["largest-contentful-paint"]?.numericValue || 0) || null, cls: a["cumulative-layout-shift"]?.numericValue ?? null,
      tbt_ms: Math.round(a["total-blocking-time"]?.numericValue || 0), tips };
  } catch (e) { return { ...t, error: String(e) }; } finally { clearTimeout(timer); }
}

Deno.serve(async (req) => {
  const db = admin();
  if (req.method === "OPTIONS") return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  const body = await req.json().catch(() => ({}));
  // full runs are timer-only; a single-site re-check needs a signed-in portal user
  if (!(await isCron(req)) && !(body.site_id && await signedIn(req))) return denied();
  const since = new Date(Date.now() - 20 * 3600e3).toISOString();
  const { data: recent } = await db.from("site_quality").select("url").gte("checked_at", since);
  const fresh = new Set((recent || []).map((r: any) => r.url));
  const { data: sites } = await db.from("sites").select("id,name,live_url").eq("status", "live").not("live_url", "is", null);
  let targets: any[] = [...FIXED, ...(sites || []).map((s: any) => ({ kind: "client", label: s.name, url: s.live_url, site_id: s.id }))];
  if (body.site_id) {
    // on-demand re-check of one site (from the portal), at most once an hour
    const { data: last } = await db.from("site_quality").select("checked_at").eq("site_id", body.site_id).order("checked_at", { ascending: false }).limit(1).maybeSingle();
    if (last && Date.now() - new Date(last.checked_at).getTime() < 3600e3) return json({ ok: true, checked: 0, note: "Checked less than an hour ago" });
    targets = targets.filter((t) => t.site_id === body.site_id);
  } else targets = targets.filter((t) => !fresh.has(t.url));
  targets = targets.slice(0, 8);
  const results: any[] = [];
  for (let i = 0; i < targets.length; i += 4) results.push(...await Promise.all(targets.slice(i, i + 4).map(check)));
  const rows = results.filter((r) => !r.error).map(({ error, ...r }) => r);
  if (rows.length) await db.from("site_quality").insert(rows);
  return json({ ok: true, checked: rows.length, failed: results.filter((r) => r.error).map((r) => ({ url: r.url, error: String(r.error).slice(0, 160) })) });
});
