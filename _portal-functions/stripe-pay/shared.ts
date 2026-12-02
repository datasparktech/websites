// Shared helpers for DataSpark Tech portal edge functions.
import { createClient } from "npm:@supabase/supabase-js@2";

export const admin = () =>
  createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ---------- content whitelist: only these fields can be changed from the portal ----------
const str = (v: unknown, max = 500) => (typeof v === "string" ? v.slice(0, max) : undefined);
const arr = <T>(v: unknown, max: number, map: (x: any) => T | undefined): T[] | undefined =>
  Array.isArray(v) ? (v.slice(0, max).map(map).filter((x) => x !== undefined) as T[]) : undefined;
const url = (v: unknown) => {
  const s = str(v, 1000);
  if (s === undefined) return undefined;
  if (s === "") return "";
  return /^https:\/\//i.test(s) ? s : undefined;
};
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const prune = (o: Record<string, unknown>) => {
  Object.keys(o).forEach((k) => (o[k] === undefined ? delete o[k] : null));
  return o;
};

// Design choices a client may change from the portal editor.
const STYLES = ["aurora", "motion", "luxe", "fresh", "rapid", "climate", "garage", "pulse", "grove", "playful", "artisan", "bistro", "clinic", "ledger", "estate", "gallery"];
const SECTIONS = ["about", "gallery", "reviews", "areas", "faq"];

export function sanitizeContent(c: any): Record<string, unknown> {
  c = c && typeof c === "object" ? c : {};
  const b = c.business || {};
  const out: Record<string, unknown> = {};
  out.business = prune({
    name: str(b.name, 120),
    tagline: str(b.tagline, 200),
    description: str(b.description, 600),
    phone: str(b.phone, 40),
    email: str(b.email, 120),
    showAddress: typeof b.showAddress === "boolean" ? b.showAddress : undefined,
    address: b.address && typeof b.address === "object"
      ? prune({ street: str(b.address.street, 120), city: str(b.address.city, 80), state: str(b.address.state, 40), zip: str(b.address.zip, 20) })
      : undefined,
    hours: arr(b.hours, 10, (h) => (h && str(h.days, 40) !== undefined ? { days: str(h.days, 40)!, time: str(h.time, 60) || "" } : undefined)),
    badges: arr(b.badges, 8, (x) => str(x, 60)),
    social: b.social && typeof b.social === "object"
      ? prune({ google: url(b.social.google), facebook: url(b.social.facebook), instagram: url(b.social.instagram), yelp: url(b.social.yelp) })
      : undefined,
  });
  if (c.site) {
    const hex = (v: unknown) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined);
    const theme = c.site.theme && typeof c.site.theme === "object" ? prune({ primary: hex(c.site.theme.primary), accent: hex(c.site.theme.accent) }) : undefined;
    out.site = prune({
      ctaText: str(c.site.ctaText, 60), heroImage: url(c.site.heroImage), logo: url(c.site.logo),
      style: typeof c.site.style === "string" && STYLES.includes(c.site.style) ? c.site.style : undefined,
      theme: theme && Object.keys(theme).length ? theme : undefined,
      hide: Array.isArray(c.site.hide) ? c.site.hide.filter((x: unknown) => typeof x === "string" && SECTIONS.includes(x)) : undefined,
    });
  }
  out.services = arr(c.services, 12, (s) => {
    const name = str(s?.name, 80);
    if (!name) return undefined;
    return { name, slug: slug(str(s.slug, 60) || name), short: str(s.short, 200) || "", details: str(s.details, 1500) || "", price: str(s.price, 40) || "" };
  });
  if (c.about) out.about = prune({ heading: str(c.about.heading, 120), text: str(c.about.text, 2000), image: url(c.about.image) });
  out.serviceAreas = arr(c.serviceAreas, 30, (x) => str(x, 60));
  out.gallery = arr(c.gallery, 24, (g) => (url(g?.src) ? { src: url(g.src)!, alt: str(g.alt, 140) || "" } : undefined));
  out.faq = arr(c.faq, 15, (f) => (str(f?.q, 200) ? { q: str(f.q, 200)!, a: str(f.a, 1000) || "" } : undefined));
  return prune(out);
}

// deep merge: objects merge, arrays and scalars replace
export function merge(base: any, patch: any): any {
  if (Array.isArray(patch) || typeof patch !== "object" || patch === null) return patch;
  const out = { ...(base && typeof base === "object" && !Array.isArray(base) ? base : {}) };
  for (const [k, v] of Object.entries(patch)) out[k] = merge(out[k], v);
  return out;
}

// ---------- GitHub: update site.config.json in the client's repo (triggers a rebuild on the host) ----------
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));

export async function updateRepoConfig(repo: string | null, patch: Record<string, unknown>, message: string) {
  const token = Deno.env.get("GITHUB_TOKEN");
  if (!repo) return { pushed: false, reason: "Site has no GitHub repo set." };
  if (!token) return { pushed: false, reason: "GITHUB_TOKEN secret is not set yet." };
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return { pushed: false, reason: "Repo must look like owner/name." };
  const api = `https://api.github.com/repos/${repo}/contents/site.config.json`;
  const h = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal" };
  const cur = await fetch(api, { headers: h });
  if (!cur.ok) return { pushed: false, reason: `GitHub read failed (${cur.status}).` };
  const file = await cur.json();
  const next = merge(JSON.parse(unb64(file.content)), patch);
  const put = await fetch(api, {
    method: "PUT",
    headers: { ...h, "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: b64(JSON.stringify(next, null, 2) + "\n"), sha: file.sha }),
  });
  if (!put.ok) return { pushed: false, reason: `GitHub write failed (${put.status}).` };
  return { pushed: true };
}
