// Reads a lead's existing website so the preview starts from their real content, and can go further than their site.
// 1) Finds every real page: the links on the home page plus the site's sitemap (blog posts, shop items, legal and login pages skipped), up to 24.
// 2) Pulls contact details, social links, the logo and every photo (full-size originals on Wix/Squarespace, lightbox galleries, background images).
// 3) Asks Claude (in parallel calls) to organise the text into intake fields + services + full menu/price list, and to rewrite each page
//    as clear, modern sections. Only facts the site states are used. Reviews/testimonials are never imported.
// Returns intake-style fields (same keys as the preview form) plus images and pages; never throws.

const UA = "Mozilla/5.0 (compatible; DataSparkPreview/1.0; +https://websites.datasparktech.com)";
const SKIP_HOSTS = /(^|\.)(facebook|fb|instagram|yelp|google|g\.page|goo\.gl|linkedin|twitter|x|tiktok|youtube|nextdoor|thumbtack|angi|homeadvisor|bbb|yellowpages|linktr)\./i;
const SKIP_PATH = /(\/(blog|news|post|posts|article|articles|category|categories|tag|tags|author|feed|rss|product|products|product-page|shop|store|cart|checkout|account|my-account|login|log-in|signin|sign-in|register|privacy|privacy-policy|terms|terms-of-service|terms-and-conditions|cookie-policy|accessibility|sitemap|search|careers|jobs|wp-admin|wp-login|events?|event-details)(\/|$)|\.(jpg|jpeg|png|gif|webp|svg|pdf|zip|mp4|mp3|xml|txt)$)/i;
const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const attr = (tag: string, name: string) => { const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "i")) || tag.match(new RegExp(`\\b${name}\\s*=\\s*([^\\s>]+)`, "i")); return m ? decode(m[2] ?? m[1]) : ""; };
const abs = (u: string, base: string) => { try { return new URL(u, base).href; } catch { return ""; } };

export type MenuSection = { category: string; items: { name: string; price?: string; description?: string }[] };
export type ImportedPage = { path: string; title: string; navLabel: string; kind: string; intro: string; sections: { heading: string; body: string; bullets: string[] }[]; faqs: { q: string; a: string }[]; images: string[] };
export type Imported = { ok: boolean; from?: string; fields: Record<string, string>; services: { name: string; description?: string; price?: string }[]; menu: MenuSection[]; menuKind: "menu" | "prices"; images: { logo?: string; hero?: string; gallery: string[] }; pages: ImportedPage[]; social: Record<string, string>; imported: string[]; note?: string };
export type CrawlPage = { url: string; path: string; title: string; text: string; images: string[] };
export type Crawl = { home: string; pages: CrawlPage[]; logo: string; hero: string; images: string[]; social: Record<string, string>; phone: string; email: string; title: string; description: string; themeColor: string; pdfs: string[] };

export function usableSite(url: unknown): string | null {
  let u = String(url || "").trim(); if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = "https://" + u;
  try { const h = new URL(u); if (SKIP_HOSTS.test(h.hostname + ".")) return null; return h.origin + (h.pathname === "/" ? "/" : h.pathname); } catch { return null; }
}

async function get(url: string, ms = 10000): Promise<{ url: string; html: string } | null> {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/xml" }, redirect: "follow", signal: AbortSignal.timeout(ms) });
    if (!r.ok) return null;
    const ct = r.headers.get("content-type") || "text/html";
    if (!/text\/html|xml/i.test(ct)) return null;
    return { url: r.url, html: (await r.text()).slice(0, 1_500_000) };
  } catch { return null; }
}

function visibleText(html: string) {
  return decode(html.replace(/<(script|style|noscript|svg|iframe|template|head)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|section|article|tr|br|header|footer)>/gi, "\n").replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t\f\v]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
}

// Full-size originals: Wix and Squarespace serve resized copies; their originals are at a predictable address.
function normImg(u: string): string {
  if (!/^https:\/\//i.test(u)) return "";
  let x = u.replace(/&amp;/g, "&");
  const wix = x.match(/^https:\/\/static\.wixstatic\.com\/media\/([^/?#]+)/i); if (wix) return `https://static.wixstatic.com/media/${wix[1]}/v1/fit/w_1600,h_1600,q_85,enc_auto/${wix[1]}`;
  if (/images\.squarespace-cdn\.com/i.test(x)) return x.split("?")[0] + "?format=1500w";
  if (/cdn\.shopify\.com/i.test(x)) x = x.replace(/_(\d+x\d*|\d*x\d+)(?=\.[a-z]+(\?|$))/i, "");
  if (/\/wp-content\/uploads\//i.test(x)) x = x.split("?")[0];
  return x;
}
// candidates are separated by a comma + space (Wix URLs contain bare commas)
const bestSrcset = (ss: string) => { let best = "", bw = 0; for (const part of ss.split(/,\s+/)) { const [u, d] = part.trim().split(/\s+/); const w = parseFloat(d || "1") * (/x$/.test(d || "") ? 1000 : 1); if (u && w >= bw) { best = u; bw = w; } } return best; };
const JUNK = /(icon|sprite|pixel|spacer|blank|avatar|badge|spinner|loader|loading|emoji|flag|payment|visa|mastercard|amex|discover|paypal|btn_|button|facebook|instagram|twitter|yelp|google|pinterest|tiktok|youtube|linkedin|grey circle|gray circle|social|arrow|chevron|star-rating|stars|captcha|\.svg|\.gif|data:)/i;

function pageImages(p: { url: string; html: string }): { list: string[]; tags: { src: string; meta: string; inHeader: boolean; homeLink: boolean }[] } {
  const out: string[] = [], tags: { src: string; meta: string; inHeader: boolean; homeLink: boolean }[] = [];
  const add = (raw: string, meta = "") => {
    const u = normImg(abs(raw, p.url)); if (!u || JUNK.test(u + " " + meta)) return;
    const w = Number((raw.match(/[,/]w_(\d+)/) || [])[1] || 0); if (w && w < 120) return;
    if (!out.includes(u)) out.push(u);
  };
  const headerEnd = (() => { const m = p.html.match(/<\/header>/i); return m ? (m.index || 0) : -1; })();
  for (const m of p.html.matchAll(/<img\b[^>]*>/gi)) {
    const t = m[0], raw = attr(t, "data-src") || attr(t, "data-lazy-src") || bestSrcset(attr(t, "srcset") || attr(t, "data-srcset")) || attr(t, "src");
    if (!raw) continue;
    const meta = (raw + " " + attr(t, "alt") + " " + attr(t, "class") + " " + attr(t, "id")).toLowerCase();
    const before = p.html.slice(Math.max(0, (m.index || 0) - 400), m.index || 0);
    const homeLink = /<a\b[^>]*href=["'](\/|\.\/|https?:\/\/[^"'/]+\/?)["'][^>]*>\s*(<[^a][^>]*>\s*)*$/i.test(before);
    tags.push({ src: normImg(abs(raw, p.url)), meta, inHeader: headerEnd > 0 && (m.index || 0) < headerEnd, homeLink });
    const wa = Number(attr(t, "width")) || 0; if (wa && wa < 120) continue;
    add(raw, meta);
  }
  for (const m of p.html.matchAll(/<source\b[^>]*srcset=["']([^"']+)["'][^>]*>/gi)) add(bestSrcset(decode(m[1])));
  for (const m of p.html.matchAll(/<a\b[^>]*href=["']([^"']+\.(?:jpe?g|png|webp)(?:\?[^"']*)?)["']/gi)) add(decode(m[1]), "lightbox");
  for (const m of p.html.matchAll(/background-image\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) add(decode(m[1]));
  return { list: out, tags };
}

function findLogo(home: { url: string; html: string }, tags: { src: string; meta: string; inHeader: boolean; homeLink: boolean }[]): string {
  // 1) structured data  2) "logo" in the file name/alt/class  3) image linking to the home page  4) first image in the header
  // 5) a file named like the domain (e.g. NDPW.png on northdallaspw.com)  6) large site icon
  for (const m of home.html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    const l = m[1].match(/"logo"\s*:\s*(?:\{[^}]*"url"\s*:\s*)?"([^"]+)"/); if (l) { const u = normImg(abs(l[1], home.url)); if (u) return u; }
  }
  const ok = (t: { src: string }) => t.src && !/\.gif(\?|$)/i.test(t.src) && !/(facebook|instagram|twitter|yelp|google|paypal)/i.test(t.src);
  const named = tags.find((t) => ok(t) && /logo/.test(t.meta)); if (named) return named.src;
  const linked = tags.find((t) => ok(t) && t.homeLink); if (linked) return linked.src;
  const head = tags.find((t) => ok(t) && t.inHeader); if (head) return head.src;
  const label = new URL(home.url).hostname.replace(/^www\./, "").split(".")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
  const subseq = (a: string, b: string) => { let i = 0; for (const ch of b) if (ch === a[i]) i++; return i === a.length; };
  const byName = tags.find((t) => { if (!ok(t)) return false; const stem = decodeURIComponent((t.src.split("/").pop() || "").split(".")[0]).toLowerCase().replace(/[^a-z0-9]/g, ""); return stem.length >= 3 && stem.length <= 14 && subseq(stem, label); });
  if (byName) return byName.src;
  for (const m of home.html.matchAll(/<link\b[^>]*>/gi)) {
    const t = m[0], rel = attr(t, "rel").toLowerCase(), sz = Number((attr(t, "sizes").match(/(\d+)/) || [])[1] || 0);
    if (/apple-touch-icon/.test(rel) || (/icon/.test(rel) && sz >= 180)) { const u = normImg(abs(attr(t, "href"), home.url)); if (u && !/\.ico(\?|$)/i.test(u)) return u; }
  }
  return "";
}

async function sitemapUrls(origin: string, host: string): Promise<string[]> {
  const out: string[] = [];
  const locs = (x: string) => [...x.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => decode(m[1]));
  const root = await get(origin + "/sitemap.xml", 8000) || await get(origin + "/wp-sitemap.xml", 8000);
  if (!root || !/<(urlset|sitemapindex)/i.test(root.html)) return out;
  let urls: string[] = [];
  if (/<sitemapindex/i.test(root.html)) {
    const kids = locs(root.html);
    const pick = [...kids.filter((k) => /page/i.test(k) && !/post|product|blog|event|categor|tag|author/i.test(k)), ...kids.filter((k) => !/post|product|blog|event|categor|tag|author|image|video/i.test(k))].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
    for (const k of pick) { const s = await get(k, 8000); if (s) urls.push(...locs(s.html)); }
  } else urls = locs(root.html);
  for (const u of urls) { try { const x = new URL(u); if (x.hostname.replace(/^www\./, "") === host.replace(/^www\./, "") && !SKIP_PATH.test(x.pathname)) out.push(x.origin + x.pathname); } catch { /* */ } }
  return out;
}

// Reads the whole site (no AI). Shared by the preview builder and Preview Studio.
export async function crawlSite(url: string, maxInner = 24): Promise<Crawl | null> {
  const start = usableSite(url); if (!start) return null;
  const home = await get(start); if (!home) return null;
  const hu = new URL(home.url), host = hu.hostname, homePath = hu.pathname.replace(/\/$/, "");
  const rank = (t: string) => /menu|food|drink|dinner|lunch|breakfast|brunch|wine|cocktail/i.test(t) ? 0 : /servic|pricing|prices|rates|packages|treatments|what-we-do|our-work|cookies|cakes|products|catering/i.test(t) ? 1 : /about|our-story|who-we-are|team/i.test(t) ? 2 : /gallery|portfolio|photos|projects|work/i.test(t) ? 3 : /faq|questions|order|ordering|book|how-it-works|areas|locations/i.test(t) ? 4 : /contact/i.test(t) ? 8 : 5;
  const navLinks = [...home.html.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ href: abs(attr(m[0], "href"), home.url).split("#")[0].split("?")[0], text: visibleText(m[1]).slice(0, 60) }))
    .filter((l) => { try { const u = new URL(l.href); return u.hostname === host && u.pathname.replace(/\/$/, "") !== homePath; } catch { return false; } });
  const pdfs = [...new Set(navLinks.filter((l) => /\.pdf$/i.test(new URL(l.href).pathname)).map((l) => l.href))];
  const seen = new Set<string>(); const picks: { href: string; order: number; r: number }[] = [];
  const push = (href: string, text: string, order: number) => { const u = new URL(href); const k = u.pathname.replace(/\/$/, "").toLowerCase(); if (!k || seen.has(k) || SKIP_PATH.test(u.pathname)) return; seen.add(k); picks.push({ href: u.origin + u.pathname, order, r: rank(href + " " + text) }); };
  navLinks.forEach((l, i) => push(l.href, l.text, i));
  (await sitemapUrls(hu.origin, host)).forEach((u, i) => push(u, "", 1000 + i));
  // contact pages are rebuilt by the template; read them for details but read the content pages first
  const chosen = picks.sort((a, b) => (a.r === 8 ? 1 : 0) - (b.r === 8 ? 1 : 0) || a.order - b.order).slice(0, maxInner);
  const innerRaw = await Promise.all(chosen.map((c) => get(c.href)));
  const inner = innerRaw.map((p, i) => p && new URL(p.url).hostname === host ? { ...p, order: chosen[i].order } : null).filter(Boolean) as { url: string; html: string; order: number }[];
  inner.sort((a, b) => a.order - b.order);
  const all = [home, ...inner];

  const out: Crawl = { home: home.url, pages: [], logo: "", hero: "", images: [], social: {}, phone: "", email: "", title: "", description: "", themeColor: "", pdfs };
  out.title = decode((home.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").trim().slice(0, 160);
  for (const m of home.html.matchAll(/<meta\b[^>]*>/gi)) {
    const t = m[0], n = (attr(t, "name") || attr(t, "property")).toLowerCase(), c = attr(t, "content");
    if (n === "description" || (n === "og:description" && !out.description)) out.description = c.slice(0, 400);
    if (n === "og:image") { const u = normImg(abs(c, home.url)); if (u) out.hero = u; }
    if (n === "theme-color" && /^#[0-9a-f]{6}$/i.test(c)) out.themeColor = c;
  }
  let homeTags: any[] = [];
  for (const p of all) {
    for (const m of p.html.matchAll(/<a\b[^>]*>/gi)) {
      const href = attr(m[0], "href");
      if (!out.phone && /^tel:/i.test(href)) out.phone = decodeURIComponent(href.slice(4)).replace(/[^\d+()\- .]/g, "").trim();
      if (!out.email && /^mailto:/i.test(href)) out.email = decodeURIComponent(href.slice(7).split("?")[0]).trim().toLowerCase();
      for (const [k, re] of [["facebook", /facebook\.com\/(?!sharer|share|tr\?)/i], ["instagram", /instagram\.com\//i], ["yelp", /yelp\.com\/biz\//i], ["google", /(g\.page\/|google\.com\/maps|maps\.app\.goo\.gl)/i], ["tiktok", /tiktok\.com\/@/i]] as [string, RegExp][])
        if (!out.social[k] && re.test(href) && /^https:/i.test(href)) out.social[k] = href.split("#")[0];
    }
    const im = pageImages(p); if (p === home) homeTags = im.tags;
    const path = new URL(p.url).pathname;
    const h1 = visibleText((p.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "").slice(0, 120);
    const title = h1 || decode((p.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").split(/\s[|\-–]\s/)[0].trim().slice(0, 120);
    out.pages.push({ url: p.url, path, title, text: visibleText(p.html).slice(0, 9000), images: im.list.slice(0, 30) });
    for (const u of im.list) if (!out.images.includes(u)) out.images.push(u);
  }
  if (!out.email) { const m = all.map((p) => visibleText(p.html)).join(" ").match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i); if (m) out.email = m[0].toLowerCase(); }
  if (/@(example|domain|email|yourdomain|sentry|wixpress|sentry-next)\./i.test(out.email)) out.email = "";
  out.logo = findLogo(home, homeTags);
  out.images = out.images.filter((x) => x !== out.logo);
  for (const p of out.pages) p.images = p.images.filter((x) => x !== out.logo);
  if (!out.hero || /logo/i.test(out.hero)) out.hero = out.pages[0]?.images[0] || out.images[0] || "";
  out.images = out.images.slice(0, 80);
  return out;
}

async function claude(system: string, user: string, max: number): Promise<any | null> {
  const key = Deno.env.get("ANTHROPIC_API_KEY"); if (!key) return null;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", signal: AbortSignal.timeout(100000),
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: max, system, messages: [{ role: "user", content: user }] }),
    });
    const j = await r.json(); if (!r.ok) return null;
    const t = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
    const m = t.match(/<json>([\s\S]*?)<\/json>/) || t.match(/(\{[\s\S]*\})/); return m ? JSON.parse(m[1]) : null;
  } catch { return null; }
}

const FACT_RULES = "Use ONLY facts the text states. Never invent services, prices, years, licenses, awards, reviews, guarantees or claims. Skip testimonials and reviews entirely.";

function structure(text: string, facts: string) {
  return claude("You turn a small business's existing website text into fields for a new website. " + FACT_RULES + " Rewrite descriptions lightly for clarity, but copy names and prices exactly. COMPLETENESS MATTERS: list EVERY service and EVERY menu or price-list item the text contains, in the order shown, with its price exactly as written. Never summarise a list or keep only a few items. If a field isn't stated, use null or an empty list. Reply with only <json>{...}</json>.",
    `${facts}\n\nWEBSITE TEXT:\n${text}\n\nReturn <json>{"business": string|null, "industry": string|null, "tagline": string|null (under 90 chars), "description": string|null (2-3 sentences), "services": [{"name": string, "description": string, "price": string|null}] (ALL services or product lines they list), "about": string|null (their story, up to 120 words), "hours": [{"days": string, "time": string}], "areas": [string] (cities/areas served), "badges": [string] (short facts they state, e.g. "Licensed & insured", "Family owned", max 6), "founded": number|null, "city": string|null, "phone": string|null, "email": string|null, "menu_kind": "menu"|"prices"|null, "menu": [{"category": string, "items": [{"name": string, "price": string|null, "description": string|null}]}] (the COMPLETE food/drink menu or price list, every item, grouped as on the site; empty if none)}</json>`, 12000);
}

function rewritePages(pages: CrawlPage[], business: string) {
  const body = pages.map((p) => `=== PAGE ${p.path} (title: ${p.title}) ===\n${p.text.slice(0, 6000)}`).join("\n\n");
  return claude("You are rebuilding a small business's website page by page so it reads better and looks more modern than the original. " + FACT_RULES +
    " For each page you get, write a stronger version of the SAME page: a clear title, a short benefit-led intro, and well-organised sections with headings, short paragraphs (max 70 words each) and bullet lists where the original lists things. Keep every concrete detail (products, flavours, options, sizes, prices exactly as written, ordering steps, policies, lead times, service areas). Turn questions-and-answers into faqs. If a page is mostly a form, describe what the form is for and what details people should have ready (kind \"form\"). Skip pages that are only legal text, empty, or duplicates (leave them out). Write in plain, warm, confident language; no hype words. Reply with only <json>{...}</json>.",
    `Business: ${business}\n\n${body}\n\nReturn <json>{"pages":[{"path": string (exactly as given), "title": string (under 60 chars), "nav_label": string (1-3 words), "kind": "about"|"products"|"services"|"menu"|"gallery"|"faq"|"form"|"policy"|"areas"|"other", "intro": string (1-2 sentences), "sections": [{"heading": string, "body": string, "bullets": [string]}] (2-5 sections), "faqs": [{"q": string, "a": string}]}]}</json>`, 9000);
}

export async function importSite(url: string): Promise<Imported> {
  const empty: Imported = { ok: false, fields: {}, services: [], menu: [], menuKind: "prices", images: { gallery: [] }, pages: [], social: {}, imported: [] };
  if (!usableSite(url)) return { ...empty, note: "no website, or only a social/directory page" };
  const c = await crawlSite(url);
  if (!c) return { ...empty, from: usableSite(url) || url, note: "the website didn't load" };
  const text = c.pages.map((p) => `--- ${p.path} ---\n${p.text}`).join("\n").slice(0, 90000);
  const facts = `Site: ${c.home}\nTitle: ${c.title}\nMeta description: ${c.description}\nPhone link: ${c.phone}\nEmail link: ${c.email}`;
  // content pages to rebuild (home and contact are built by the template); 3 parallel calls keep the build fast
  const content = c.pages.slice(1).filter((p) => !/contact/i.test(p.path) && p.text.length > 80);
  const chunks: CrawlPage[][] = []; for (let i = 0; i < content.length; i += 8) chunks.push(content.slice(i, i + 8));
  const [s, ...pageResults] = await Promise.all([structure(text, facts), ...chunks.map((ch) => rewritePages(ch, c.title))]);

  const f: Record<string, string> = {};
  let services: Imported["services"] = [], menu: MenuSection[] = [], menuKind: "menu" | "prices" = "prices";
  const set = (k: string, v: unknown) => { const x = typeof v === "string" ? v.trim() : v; if (x) f[k] = String(x); };
  if (s) {
    set("business", s.business); set("industry", s.industry); set("tagline", s.tagline); set("different", s.description); set("story", s.about);
    services = (Array.isArray(s.services) ? s.services : []).filter((x: any) => x?.name).map((x: any) => ({ name: String(x.name).slice(0, 80), description: x.description ? String(x.description) : "", price: x.price ? String(x.price).slice(0, 40) : "" }));
    if (services.length) set("services", services.map((x) => `${x.name}${x.description ? " - " + x.description : ""}`).join("\n"));
    menu = (Array.isArray(s.menu) ? s.menu : []).map((m: any) => ({ category: String(m?.category || "Menu").slice(0, 80), items: (Array.isArray(m?.items) ? m.items : []).filter((i: any) => i?.name).map((i: any) => ({ name: String(i.name).slice(0, 120), price: i.price ? String(i.price).slice(0, 40) : "", description: i.description ? String(i.description).slice(0, 300) : "" })) })).filter((m: MenuSection) => m.items.length);
    menuKind = s.menu_kind === "menu" ? "menu" : "prices";
    if (Array.isArray(s.hours)) set("hours", s.hours.filter((x: any) => x?.days).map((x: any) => `${x.days}: ${x.time || ""}`).join("\n"));
    if (Array.isArray(s.areas)) set("areas", s.areas.slice(0, 20).join(", "));
    if (Array.isArray(s.badges)) set("credentials", s.badges.slice(0, 6).join("\n"));
    if (Number(s.founded) > 1800) set("founded", String(s.founded));
    set("public_phone", s.phone || c.phone); set("public_email", s.email || c.email);
  } else {
    { const t = c.description.split(/(?<=[.!?])\s/)[0] || ""; set("tagline", t.length > 90 ? t.slice(0, 90).replace(/\s+\S*$/, "") : t); } set("different", c.description);
    set("public_phone", c.phone); set("public_email", c.email);
  }
  if (c.themeColor) f.colors = c.themeColor;

  const byPath = new Map(content.map((p) => [p.path, p]));
  const pages: ImportedPage[] = [];
  for (const r of pageResults) for (const p of (Array.isArray(r?.pages) ? r.pages : [])) {
    const src = byPath.get(String(p?.path || "")); if (!src || !p?.title) continue;
    pages.push({ path: src.path, title: String(p.title).slice(0, 80), navLabel: String(p.nav_label || p.title).slice(0, 28), kind: String(p.kind || "other"), intro: String(p.intro || "").slice(0, 400),
      sections: (Array.isArray(p.sections) ? p.sections : []).filter((x: any) => x?.heading || x?.body).slice(0, 6).map((x: any) => ({ heading: String(x.heading || "").slice(0, 100), body: String(x.body || "").slice(0, 900), bullets: (Array.isArray(x.bullets) ? x.bullets : []).map((b: any) => String(b).slice(0, 200)).slice(0, 14) })),
      faqs: (Array.isArray(p.faqs) ? p.faqs : []).filter((x: any) => x?.q && x?.a).slice(0, 12).map((x: any) => ({ q: String(x.q).slice(0, 200), a: String(x.a).slice(0, 700) })),
      images: src.images });
  }
  pages.sort((a, b) => content.findIndex((p) => p.path === a.path) - content.findIndex((p) => p.path === b.path));
  // pages Claude couldn't rewrite (no API key or an error) still come across with their own text
  if (!pageResults.some((r) => r?.pages)) for (const p of content.slice(0, 24)) pages.push({ path: p.path, title: p.title || p.path.replace(/[\/-]+/g, " ").trim(), navLabel: (p.title || p.path.replace(/[\/-]+/g, " ").trim()).slice(0, 28), kind: "other", intro: "", sections: [{ heading: "", body: p.text.split("\n").filter((l) => l.length > 40).slice(0, 6).join("\n\n").slice(0, 1500), bullets: [] }], faqs: [], images: p.images });

  const imported = Object.keys(f).map((k) => ({ business: "name", industry: "industry", tagline: "tagline", different: "description", story: "about", services: "services", hours: "hours", areas: "service areas", credentials: "badges", founded: "year founded", public_phone: "phone", public_email: "email", colors: "brand color" } as Record<string, string>)[k] || k);
  if (c.logo) imported.push("logo"); if (c.hero) imported.push("hero photo"); if (c.images.length) imported.push(`${c.images.length} photos`);
  if (pages.length) imported.push(`${pages.length} pages (${pages.map((p) => p.navLabel).join(", ")})`);
  if (Object.keys(c.social).length) imported.push("social links");
  const nItems = menu.reduce((n, m) => n + m.items.length, 0);
  if (nItems) imported.push(`${menuKind === "menu" ? "menu" : "price list"}: ${nItems} items in ${menu.length} sections`);
  if (services.length && imported.includes("services")) imported[imported.indexOf("services")] = `${services.length} services`;
  const notes = [s ? "" : "text organised without AI (no API key or AI error)", c.pdfs.length ? `their menu/price list may be a PDF (${c.pdfs.slice(0, 2).join(", ")}); add those items by hand` : "", `read ${c.pages.length} page${c.pages.length > 1 ? "s" : ""}`].filter(Boolean);
  return { ok: true, from: c.home, fields: f, services, menu, menuKind, images: { logo: c.logo || undefined, hero: c.hero || undefined, gallery: c.images }, pages, social: c.social, imported, note: notes.join("; ") };
}
