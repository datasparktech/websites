// Domain name generator backend: checks up to 40 names in one registrar call (Dynadot api3 search).
// Public, rate-limited per IP. Returns availability and whether the name is premium; prices come from the store config.
import { admin, cors, json } from "./mini.ts";

const db = admin();
const valid = (d: string) => /^(?!-)[a-z0-9-]{1,63}(?<!-)\.[a-z]{2,24}$/.test(d);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const list = [...new Set((Array.isArray(b.domains) ? b.domains : []).map((d: unknown) => String(d || "").toLowerCase().trim()).filter(valid))].slice(0, 40) as string[];
  if (!list.length) return json({ error: "No names to check" }, 400);
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "0";
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip + "|ideas"));
  const h = [...new Uint8Array(d)].slice(0, 10).map((x) => x.toString(16).padStart(2, "0")).join("");
  const { count } = await db.from("agent_log").select("id", { count: "exact", head: true }).eq("action", "domain_ideas").eq("detail->>ip", h).gte("created_at", new Date(Date.now() - 3600e3).toISOString());
  if ((count || 0) > 30) return json({ error: "Too many searches. Try again in a few minutes." }, 429);
  await db.from("agent_log").insert({ action: "domain_ideas", detail: { ip: h, n: list.length, q: String(b.q || "").slice(0, 80) } }).then(() => {}, () => {});
  const key = (Deno.env.get("DYNADOT_API_KEY") || "").trim();
  if (!key) return json({ error: "Domain search is not configured" }, 500);
  const qs = new URLSearchParams({ key, command: "search", show_price: "1", currency: "USD" });
  list.forEach((dom, i) => qs.set(`domain${i}`, dom));
  try {
    const r = await fetch(`https://api.dynadot.com/api3.json?${qs}`, { signal: AbortSignal.timeout(25000) });
    const j = await r.json();
    const top = j.SearchResponse || {};
    if (String(top.ResponseCode) !== "0") throw new Error(String(top.Error || "search failed"));
    const results = (top.SearchResults || []).map((x: any) => {
      const m = String(x.Price || "").match(/([\d.]+)/);
      const cost = m ? Number(m[1]) : null;
      return { domain: String(x.DomainName || "").toLowerCase(), available: String(x.Available).toLowerCase() === "yes" && !(cost != null && cost >= 100), premium: cost != null && cost >= 100 };
    });
    return json({ ok: true, results });
  } catch (e) {
    return json({ error: "Search is taking a short break. Please try again in a minute.", detail: (e as Error).message }, 502);
  }
});
