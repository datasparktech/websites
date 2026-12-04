// Reads a lead's existing website so the preview starts from their real content.
// Visits the home page plus up to 11 inner pages from its menu (menu, services, pricing, about, contact first), pulls contact details,
// social links, logo and photos from the HTML, then asks Claude to organise the visible text into intake fields.
// Only what the site actually says is used. Reviews/testimonials are never imported.
// Returns intake-style fields (same keys as the preview form) plus images; never throws.

const UA = "Mozilla/5.0 (compatible; DataSparkPreview/1.0; +https://websites.datasparktech.com)";
const SKIP_HOSTS = /(^|\.)(facebook|fb|instagram|yelp|google|g\.page|goo\.gl|linkedin|twitter|x|tiktok|youtube|nextdoor|thumbtack|angi|homeadvisor|bbb|yellowpages|linktr)\./i;
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const attr = (tag: string, name: string) => { const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "i")) || tag.match(new RegExp(`\\b${name}\\s*=\\s*([^\\s>]+)`, "i")); return m ? decode(m[2] ?? m[1]) : ""; };
const abs = (u: string, base: string) => { try { return new URL(u, base).href; } catch { return ""; } };

export type MenuSection = { category: string; items: { name: string; price?: string; description?: string }[] };
export type Imported = { ok: boolean; from?: string; fields: Record<string, string>; services: { name: string; description?: string; price?: string }[]; menu: MenuSection[]; menuKind: "menu" | "prices"; images: { logo?: string; hero?: string; gallery: string[] }; social: Record<string, string>; imported: string[]; note?: string };

export function usableSite(url: unknown): string | null {
  let u = String(url || "").trim(); if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { const h = new URL(u); if (SKIP_HOSTS.test(h.hostname + ".")) return null; return h.origin + (h.pathname === "/" ? "/" : h.pathname); } catch { return null; }
}

async function get(url: string): Promise<{ url: string; html: string } | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(9000) });
    if (!r.ok || !/text\/html/i.test(r.headers.get("content-type") || "text/html")) return null;
    return { url: r.url, html: (await r.text()).slice(0, 600000) };
  } catch { return null; }
}

function visibleText(html: string) {
  return decode(html.replace(/<(script|style|noscript|svg|iframe|template)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr|br|header|footer)>/gi, "\n").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t\f\v]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

function harvest(pages: { url: string; html: string }[]) {
  const out = { title: "", description: "", phone: "", email: "", themeColor: "", logo: "", hero: "", images: [] as string[], social: {} as Record<string, string> };
  const home = pages[0];
  out.title = decode((home.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim().slice(0, 160);
  for (const m of home.html.matchAll(/<meta\b[^>]*>/gi)) {
    const t = m[0], n = (attr(t, "name") || attr(t, "property")).toLowerCase(), c = attr(t, "content");
    if (n === "description" || (n === "og:description" && !out.description)) out.description = c.slice(0, 400);
    if (n === "og:image" && /^https:/.test(abs(c, home.url))) out.hero = abs(c, home.url);
    if (n === "theme-color" && /^#[0-9a-f]{6}$/i.test(c)) out.themeColor = c;
  }
  const seen = new Set<string>();
  for (const p of pages) {
    for (const m of p.html.matchAll(/<a\b[^>]*>/gi)) {
      const href = attr(m[0], "href");
      if (!out.phone && /^tel:/i.test(href)) out.phone = decodeURIComponent(href.slice(4)).replace(/[^\d+()\- .]/g, "").trim();
      if (!out.email && /^mailto:/i.test(href)) out.email = decodeURIComponent(href.slice(7).split("?")[0]).trim().toLowerCase();
      for (const [k, re] of [["facebook", /facebook\.com\/(?!sharer|share)/i], ["instagram", /instagram\.com\//i], ["yelp", /yelp\.com\/biz\//i], ["google", /(g\.page\/|google\.com\/maps|maps\.app\.goo\.gl)/i]] as [string, RegExp][])
        if (!out.social[k] && re.test(href) && /^https:/i.test(href)) out.social[k] = href.split("#")[0];
    }
    for (const m of p.html.matchAll(/<img\b[^>]*>/gi)) {
      const t = m[0], src = abs(attr(t, "src") || attr(t, "data-src") || (attr(t, "srcset").split(/\s+/)[0] || ""), p.url);
      if (!/^https:\/\//i.test(src) || seen.has(src)) continue; seen.add(src);
      const meta = (src + " " + attr(t, "alt") + " " + attr(t, "class") + " " + attr(t, "id")).toLowerCase();
      if (!out.logo && /logo/.test(meta) && !/\.gif(\?|$)/i.test(src)) { out.logo = src; continue; }
      if (/(icon|sprite|pixel|avatar|badge|spinner|loader|emoji|flag|payment|visa|mastercard|\.svg|\.gif|data:)/i.test(meta)) continue;
      const w = Number(attr(t, "width")) || 0; if (w && w < 240) continue;
      out.images.push(src);
    }
  }
  if (!out.email) { const m = pages.map((p) => p.html).join(" ").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i); if (m && !/(example|sentry|wixpress|domain)\./i.test(m[0])) out.email = m[0].toLowerCase(); }
  if (/@(example|domain|email|yourdomain|sentry|wixpress)\./i.test(out.email)) out.email = "";
  if (!out.hero && out.images[0]) out.hero = out.images[0];
  out.images = out.images.filter((x) => x !== out.hero).slice(0, 12);
  return out;
}

async function structure(text: string, facts: string): Promise<any | null> {
  const key = Deno.env.get("ANTHROPIC_API_KEY"); if (!key) return null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: AbortSignal.timeout(75000),
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 12000,
        system: "You turn a small business's existing website text into fields for a new website. Use ONLY facts the text states. Never invent services, prices, years, licenses, awards, reviews or claims. Skip testimonials and reviews entirely. Rewrite descriptions lightly for clarity, but copy names and prices exactly. COMPLETENESS MATTERS: list EVERY service and EVERY menu or price-list item the text contains, in the order shown, with its price exactly as written. Never summarise a list or keep only a few items. If a field isn't stated, use null or an empty list. Reply with only <json>{...}</json>.",
        messages: [{ role: "user", content: `${facts}\n\nWEBSITE TEXT:\n${text}\n\nReturn <json>{"business": string|null, "industry": string|null, "tagline": string|null (under 90 chars), "description": string|null (2-3 sentences), "services": [{"name": string, "description": string, "price": string|null}] (ALL services they list), "about": string|null (their story, up to 120 words), "hours": [{"days": string, "time": string}], "areas": [string] (cities/areas served), "badges": [string] (short facts they state, e.g. "Licensed & insured", "Family owned", max 6), "founded": number|null, "city": string|null, "phone": string|null, "email": string|null, "menu_kind": "menu"|"prices"|null, "menu": [{"category": string, "items": [{"name": string, "price": string|null, "description": string|null}]}] (the COMPLETE food/drink menu or price list, every item, grouped as on the site; empty if none)}</json>` }] }),
    });
    const j = await r.json(); if (!r.ok) return null;
    const t = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
    const m = t.match(/<json>([\s\S]*?)<\/json>/) || t.match(/(\{[\s\S]*\})/); return m ? JSON.parse(m[1]) : null;
  } catch { return null; }
}

export async function importSite(url: string): Promise<Imported> {
  const empty: Imported = { ok: false, fields: {}, services: [], menu: [], menuKind: "prices", images: { gallery: [] }, social: {}, imported: [] };
  const start = usableSite(url); if (!start) return { ...empty, note: "no website, or only a social/directory page" };
  const home = await get(start); if (!home) return { ...empty, from: start, note: "the website didn't load" };
  const host = new URL(home.url).hostname;
  // read every main page of the site (up to 11 inner pages), the ones that hold menus, services and prices first
  const rank = (x: { href: string; text: string }) => { const t = x.href + " " + x.text;
    return /menu|food|drink|dinner|lunch|breakfast|brunch|wine|cocktail/i.test(t) ? 0 : /servic|pricing|prices|rates|packages|treatments|what-we-do|our-work/i.test(t) ? 1 : /about|our-story|who-we-are|team/i.test(t) ? 2 : /contact|location|hours|visit|area/i.test(t) ? 3 : /blog|news|post|privacy|terms|login|cart|account|careers|jobs/i.test(t) ? 9 : 5; };
  const links = [...home.html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: abs(attr(m[0], "href"), home.url).split("#")[0], text: visibleText(m[1]).slice(0, 60) }))
    .filter((l) => { try { const u = new URL(l.href); return u.hostname === host && !/\.(jpg|jpeg|png|gif|zip|mp4)$/i.test(u.pathname) && u.pathname.replace(/\/$/, "") !== new URL(home.url).pathname.replace(/\/$/, ""); } catch { return false; } });
  const pdfMenus = [...new Set(links.filter((l) => /\.pdf$/i.test(new URL(l.href).pathname)).map((l) => l.href))];
  const seenPath = new Set<string>(); const picks: string[] = [];
  for (const l of links.filter((l) => !/\.pdf$/i.test(new URL(l.href).pathname)).sort((a, b) => rank(a) - rank(b))) {
    const k = new URL(l.href).pathname.replace(/\/$/, "").toLowerCase(); if (seenPath.has(k) || rank(l) === 9) continue; seenPath.add(k); picks.push(l.href);
  }
  const inner = (await Promise.all(picks.slice(0, 11).map(get))).filter(Boolean) as { url: string; html: string }[];
  const pages = [home, ...inner];
  const h = harvest(pages);
  const text = pages.map((p) => `--- ${new URL(p.url).pathname} ---\n` + visibleText(p.html)).join("\n").slice(0, 60000);
  const facts = `Site: ${home.url}\nTitle: ${h.title}\nMeta description: ${h.description}\nPhone link: ${h.phone}\nEmail link: ${h.email}`;
  const s = await structure(text, facts);

  const f: Record<string, string> = {};
  let services: Imported["services"] = [], menu: MenuSection[] = [], menuKind: "menu" | "prices" = "prices";
  const set = (k: string, v: unknown) => { const x = typeof v === "string" ? v.trim() : v; if (x) f[k] = String(x); };
  if (s) {
    set("business", s.business); set("industry", s.industry); set("tagline", s.tagline); set("different", s.description); set("story", s.about);
    services = (Array.isArray(s.services) ? s.services : []).filter((x: any) => x?.name).map((x: any) => ({ name: String(x.name).slice(0, 80), description: x.description ? String(x.description) : "", price: x.price ? String(x.price).slice(0, 40) : "" }));
    if (services.length) set("services", services.map((x) => `${x.name}${x.description ? " - " + x.description : ""}`).join("\n"));
    menu = (Array.isArray(s.menu) ? s.menu : []).map((c: any) => ({ category: String(c?.category || "Menu").slice(0, 80), items: (Array.isArray(c?.items) ? c.items : []).filter((i: any) => i?.name).map((i: any) => ({ name: String(i.name).slice(0, 120), price: i.price ? String(i.price).slice(0, 40) : "", description: i.description ? String(i.description).slice(0, 300) : "" })) })).filter((c: MenuSection) => c.items.length);
    menuKind = s.menu_kind === "menu" ? "menu" : "prices";
    if (Array.isArray(s.hours)) set("hours", s.hours.filter((x: any) => x?.days).map((x: any) => `${x.days}: ${x.time || ""}`).join("\n"));
    if (Array.isArray(s.areas)) set("areas", s.areas.slice(0, 20).join(", "));
    if (Array.isArray(s.badges)) set("credentials", s.badges.slice(0, 6).join("\n"));
    if (Number(s.founded) > 1800) set("founded", String(s.founded));
    set("public_phone", s.phone || h.phone); set("public_email", s.email || h.email);
  } else {
    { const t = h.description.split(/(?<=[.!?])\s/)[0] || ""; set("tagline", t.length > 90 ? t.slice(0, 90).replace(/\s+\S*$/, "") : t); } set("different", h.description);
    set("public_phone", h.phone); set("public_email", h.email);
  }
  if (h.themeColor) f.colors = h.themeColor;
  const imported = Object.keys(f).map((k) => ({ business: "name", industry: "industry", tagline: "tagline", different: "description", story: "about", services: "services", hours: "hours", areas: "service areas", credentials: "badges", founded: "year founded", public_phone: "phone", public_email: "email", colors: "brand color" } as Record<string, string>)[k] || k);
  if (h.logo) imported.push("logo"); if (h.hero) imported.push("hero photo"); if (h.images.length) imported.push(`${h.images.length} photos`);
  if (Object.keys(h.social).length) imported.push("social links");
  const nItems = menu.reduce((n, c) => n + c.items.length, 0);
  if (nItems) imported.push(`${menuKind === "menu" ? "menu" : "price list"}: ${nItems} items in ${menu.length} sections`);
  if (services.length && imported.includes("services")) imported[imported.indexOf("services")] = `${services.length} services`;
  const notes = [s ? "" : "text organised without AI (no API key or AI error)", pdfMenus.length ? `their menu/price list may be a PDF (${pdfMenus.slice(0, 2).join(", ")}); add those items by hand` : "", `read ${pages.length} page${pages.length > 1 ? "s" : ""}`].filter(Boolean);
  return { ok: true, from: home.url, fields: f, services, menu, menuKind, images: { logo: h.logo || undefined, hero: h.hero || undefined, gallery: h.images }, social: h.social, imported, note: notes.join("; ") };
}
