// Public, cookie-free visit counter for client websites.
// Stores only daily totals, pages and traffic sources. Visitors are counted with a one-way hash
// of (day + site + IP + browser) that rotates daily and is deleted after 2 days. No IPs are stored.
import { admin } from "./mini.ts";

const BOT = /bot|crawl|spider|slurp|preview|monitor|uptime|lighthouse|headless|pagespeed|facebookexternalhit|curl|wget|python|axios|node-fetch/i;
const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\./, "Google"], [/(^|\.)bing\.com$/, "Bing"], [/(^|\.)yahoo\./, "Yahoo"], [/duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, "Facebook"], [/(^|\.)instagram\.com$/, "Instagram"], [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "X / Twitter"],
  [/(^|\.)linkedin\.com$|lnkd\.in$/, "LinkedIn"], [/(^|\.)yelp\.com$/, "Yelp"], [/(^|\.)nextdoor\.com$/, "Nextdoor"], [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)youtube\.com$/, "YouTube"], [/(^|\.)pinterest\./, "Pinterest"], [/(^|\.)reddit\.com$/, "Reddit"],
];
const ok = () => new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*" } });

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type" } });
  if (req.method !== "POST") return ok();
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT.test(ua)) return ok();
  let b: any; try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch { return ok(); }
  const key = String(b.k || "").slice(0, 40);
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(key)) return ok();
  const db = admin();
  const { data: site } = await db.from("sites").select("id,status,live_url,domain").eq("public_key", key).maybeSingle();
  if (!site || site.status !== "live") return ok(); // previews and demos are never counted

  // page path only (no query strings, which can hold personal data)
  let path = String(b.p || "/").split(/[?#]/)[0].slice(0, 200).replace(/\/index\.html$/, "/").replace(/\.html$/, "");
  if (!path.startsWith("/")) path = "/" + path;

  // traffic source from the referrer's hostname (or ?utm_source=)
  let source = "Direct";
  try {
    const utm = String(b.u || "").replace(/[^\w .-]/g, "").slice(0, 40);
    const ref = b.r ? new URL(String(b.r)).hostname.replace(/^www\./, "").toLowerCase() : "";
    const own = [site.live_url, site.domain].filter(Boolean).map((x: string) => { try { return new URL(/^https?:/.test(x) ? x : "https://" + x).hostname.replace(/^www\./, ""); } catch { return x; } });
    if (utm) source = utm.charAt(0).toUpperCase() + utm.slice(1);
    else if (ref && !own.includes(ref)) source = (SOURCES.find(([re]) => re.test(ref)) || [null, ref])[1] as string;
  } catch { /* keep Direct */ }

  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || req.headers.get("cf-connecting-ip") || "";
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Chicago" });
  const h = await sha([day, site.id, ip, ua, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!.slice(-24)].join("|"));
  await db.rpc("track_visit", { p_site: site.id, p_path: path, p_source: source, p_hash: h });
  return ok();
});
