// Daily new-domain scan (timer-only, x-cron-secret). Downloads the free WhoisDS list of newly registered domains
// (domain names only, no owner data), keeps names that look like local service businesses, restaurants, cafes and small online shops, visits each new site and
// records an email address the business publishes on its own site. Those become leads (source prospecting,
// details.origin new_domain_scan); a scheduled Claude task then writes drafts in Zoho Mail for the owner to send.
// Never uses WHOIS/registrant data. Actions: run {date?, limit?} (list stage), check (one batch of site checks;
// pg_cron job domain-scan-checks calls it each minute while rows are queued), report {date?}, probe {domain} (test one site).
import { admin, cors, json, isCron } from "./mini.ts";
import { unzipSync, strFromU8 } from "npm:fflate@0.8.2";

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
const db = admin();
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";

const TLDS = new Set(["com", "net", "co", "us", "biz", "pro", "services", "llc", "company", "business", "info", "org"]);
// trade keyword -> label (checked as substrings of the name without dashes)
const TRADES: [string, string][] = [
  ["plumb", "plumbing"], ["drain", "plumbing"], ["septic", "septic"], ["roof", "roofing"], ["hvac", "HVAC"], ["aircondition", "HVAC"], ["heatingand", "HVAC"], ["cooling", "HVAC"],
  ["electric", "electrical"], ["solar", "solar"], ["landscap", "landscaping"], ["lawn", "lawn care"], ["mowing", "lawn care"], ["treeservice", "tree service"], ["treecare", "tree service"], ["treetrim", "tree service"], ["arbor", "tree service"],
  ["irrigation", "irrigation"], ["sprinkler", "irrigation"], ["pestcontrol", "pest control"], ["exterminat", "pest control"], ["termite", "pest control"],
  ["cleaning", "cleaning"], ["cleaners", "cleaning"], ["maid", "cleaning"], ["janitorial", "cleaning"], ["pressurewash", "pressure washing"], ["powerwash", "pressure washing"], ["carpet", "carpet"],
  ["painting", "painting"], ["painters", "painting"], ["remodel", "remodeling"], ["renovat", "remodeling"], ["construction", "construction"], ["contracting", "contractor"], ["contractor", "contractor"], ["builders", "builder"], ["homebuild", "builder"],
  ["concrete", "concrete"], ["foundation", "foundation repair"], ["fencing", "fencing"], ["fence", "fencing"], ["deck", "decks"], ["poolservice", "pool service"], ["poolcare", "pool service"], ["pools", "pools"],
  ["garagedoor", "garage doors"], ["handyman", "handyman"], ["flooring", "flooring"], ["tile", "tile"], ["cabinet", "cabinets"], ["countertop", "countertops"], ["windowcleaning", "window cleaning"], ["glass", "glass"], ["locksmith", "locksmith"], ["appliance", "appliance repair"],
  ["moving", "moving"], ["movers", "moving"], ["junk", "junk removal"], ["hauling", "hauling"], ["towing", "towing"], ["autorepair", "auto repair"], ["mechanic", "auto repair"], ["autobody", "auto body"], ["collision", "auto body"], ["detailing", "auto detailing"], ["mobiledetail", "auto detailing"], ["tint", "window tint"],
  ["salon", "salon"], ["barber", "barber"], ["nails", "nail salon"], ["nailbar", "nail salon"], ["lashes", "lashes"], ["lash", "lashes"], ["brows", "brows"], ["medspa", "med spa"], ["dayspa", "spa"], ["massage", "massage"], ["esthetic", "esthetics"], ["skincare", "skin care"], ["tattoo", "tattoo"], ["braids", "hair"], ["hairstud", "hair"],
  ["fitness", "fitness"], ["gym", "gym"], ["yoga", "yoga"], ["pilates", "pilates"], ["bootcamp", "fitness"], ["personaltrain", "personal training"], ["martialarts", "martial arts"], ["karate", "martial arts"], ["dance", "dance studio"],
  ["dental", "dental"], ["dentist", "dental"], ["orthodont", "dental"], ["chiropract", "chiropractic"], ["physicaltherapy", "physical therapy"], ["counseling", "counseling"], ["therapy", "therapy"], ["wellness", "wellness"], ["clinic", "clinic"], ["vet", "veterinary"], ["animalhospital", "veterinary"],
  ["petgroom", "pet grooming"], ["grooming", "pet grooming"], ["dogwalk", "pet care"], ["petsit", "pet care"], ["kennel", "pet care"], ["daycare", "child care"], ["childcare", "child care"], ["preschool", "child care"], ["tutor", "tutoring"], ["academy", "academy"],
  ["catering", "catering"], ["bakery", "bakery"], ["cakes", "bakery"], ["cafe", "cafe"], ["coffee", "coffee"], ["restaurant", "restaurant"], ["grill", "restaurant"], ["kitchen", "restaurant"], ["taqueria", "restaurant"], ["tacos", "restaurant"], ["pizza", "restaurant"], ["bbq", "restaurant"], ["barbecue", "restaurant"], ["foodtruck", "food truck"], ["mealprep", "meal prep"],
  ["bistro", "restaurant"], ["eatery", "restaurant"], ["diner", "restaurant"], ["cantina", "restaurant"], ["sushi", "restaurant"], ["ramen", "restaurant"], ["wings", "restaurant"], ["burger", "restaurant"], ["kabob", "restaurant"], ["halal", "restaurant"], ["seafood", "restaurant"], ["crawfish", "restaurant"], ["steakhouse", "restaurant"], ["smokehouse", "restaurant"], ["noodle", "restaurant"], ["curry", "restaurant"], ["biryani", "restaurant"], ["pupuseria", "restaurant"], ["empanada", "restaurant"],
  ["espresso", "coffee"], ["roasters", "coffee"], ["boba", "cafe"], ["teahouse", "cafe"], ["juice", "juice bar"], ["smoothie", "juice bar"], ["donut", "bakery"], ["doughnut", "bakery"], ["cupcake", "bakery"], ["cookies", "bakery"], ["patisserie", "bakery"], ["creamery", "dessert"], ["icecream", "dessert"], ["gelato", "dessert"], ["desserts", "dessert"], ["sweets", "dessert"], ["treats", "dessert"], ["charcuterie", "catering"], ["grazing", "catering"],
  ["apparel", "online store"], ["clothing", "online store"], ["jewelry", "online store"], ["jewelers", "online store"], ["candle", "online store"], ["soap", "online store"], ["giftshop", "online store"], ["gifts", "online store"], ["boutique", "boutique"], ["outfitters", "online store"], ["threads", "online store"], ["tees", "online store"], ["handmade", "online store"], ["crafts", "online store"], ["decor", "online store"], ["beauty", "beauty"], ["cosmetics", "online store"], ["haircare", "online store"], ["petsupply", "online store"], ["plants", "online store"],
  ["photograph", "photography"], ["videograph", "videography"], ["wedding", "weddings"], ["events", "events"], ["eventrental", "event rentals"], ["partyrental", "event rentals"], ["bouncehouse", "event rentals"], ["djservice", "DJ"], ["florist", "florist"], ["flowers", "florist"],
  ["notary", "notary"], ["taxservice", "tax prep"], ["taxprep", "tax prep"], ["bookkeeping", "bookkeeping"], ["accounting", "accounting"], ["cpa", "accounting"], ["insurance", "insurance"], ["realty", "real estate"], ["realtor", "real estate"], ["mortgage", "mortgage"], ["lawfirm", "law firm"], ["attorney", "law firm"], ["lawoffice", "law firm"],
  ["printing", "printing"], ["signs", "signs"], ["embroidery", "embroidery"], ["boutique", "boutique"], ["homecare", "home care"], ["homehealth", "home health"], ["seniorcare", "senior care"], ["staffing", "staffing"], ["trucking", "trucking"], ["welding", "welding"], ["mobile", "mobile service"],
  ["shop", "online store"], ["store", "online store"], // last, so a trade word in the same name wins
];
const DFW = ["dallas", "fortworth", "ftworth", "dfw", "frisco", "plano", "mckinney", "wylie", "sachse", "rowlett", "rockwall", "carrollton", "lewisville", "flowermound", "denton", "grandprairie", "southlake", "colleyville", "euless", "coppell", "farmersbranch", "desoto", "cedarhill", "duncanville", "burleson", "weatherford", "forney", "littleelm", "thecolony", "midlothian", "waxahachie", "northtexas", "ntx"];
const OTHER_GEO = ["texas", "tx", "houston", "austin", "sanantonio", "elpaso", "waco", "tyler", "lubbock", "amarillo", "corpuschristi", "killeen", "college"];
const BAD = /(casino|bet|slot|loan|crypto|coin|nft|token|porn|xxx|sex|escort|viagra|cbd|vape|pharma|replica|hack|proxy|vpn|ai[0-9]|gpt|bit|airdrop|trading|forex|invest|stock|shop[0-9]|[0-9]{3,}|^xn--)/;
const DFW_AREA = /\b\(?(214|469|972|945|817|682|940)\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;
const DFW_TEXT = /\b(dallas|fort worth|dfw|frisco|plano|mckinney|prosper|celina|princeton|wylie|garland|mesquite|rowlett|rockwall|richardson|carrollton|lewisville|flower mound|denton|irving|grand prairie|arlington|mansfield|keller|southlake|grapevine|coppell|addison|lancaster|desoto|cedar hill|burleson|forney|little elm|the colony|midlothian|waxahachie|allen|anna|melissa|murphy|sachse)\s*,?\s*(tx|texas)\b|\b(dallas|fort worth|dfw)\b/i;
const PARKED = /(domain (is )?(for sale|parked|registered)|this domain|buy this domain|parkingcrew|sedoparking|sedo\.com|afternic|dan\.com|hugedomains|godaddy\.com\/domainsearch|domain name is for sale|coming soon|under construction|website is coming|launching soon|future home of|parked free|this page is parked|namecheap\.com|domain has been registered|site not found|account suspended|default web page|welcome to nginx|apache2 ubuntu default|index of \/)/i;
const BAD_EMAIL = /(example\.|sentry|wixpress|godaddy|domainsbyproxy|privacy|whois|registrar|namecheap|cloudflare|squarespace|wix\.com|weebly|shopify|wordpress|gravatar|schema\.org|w3\.org|jquery|\.(png|jpe?g|gif|svg|webp|css|js)$|@2x|noreply|no-reply|donotreply|abuse@|postmaster@|hostmaster@|webmaster@|admin@|root@|test@|user@|email@|name@|your@|you@|info@domain|filler|lorem)/i;
const STATES = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
const FOREIGN = /\b(australia|new zealand|canada|qu[eé]bec|ontario|british columbia|united kingdom|england|scotland|ireland|uae|dubai|abu dhabi|saudi|qatar|m[eé]xico|espa[nñ]a|spain|portugal|india|nigeria|ghana|kenya|south africa|philippines|pakistan|bangladesh|germany|deutschland|france|italia|italy|netherlands|perth|sydney|melbourne|brisbane|toronto|montr[eé]al|vancouver|calgary|london|manchester)\b/i;
const NOT_LOCAL = /(manufacturer|wholesale|factory|supplier|exporter|software|for mac|for windows|download the app|directory|marketplace|compare .{0,30}(near|in your|by city)|find (a|an|the best|local)|top \d+ |lenders in|leads for|affiliate|dropshipping)/i;
const FREEMAIL = /@(gmail|yahoo|outlook|hotmail|icloud|aol|live|msn|proton|protonmail|ymail|me)\.(com|net)$/i;

const TRADE_RE = new RegExp(TRADES.map(([k]) => k).join("|"));
const TRADE_MAP = new Map(TRADES.map(([k, v]) => [k, v] as [string, string]));
const DFW_RE = new RegExp(DFW.join("|")), GEO_RE = new RegExp(OTHER_GEO.join("|"));
function score(domain: string) {
  const dot = domain.lastIndexOf("."), tld = domain.slice(dot + 1);
  if (!TLDS.has(tld)) return null;
  const name = domain.slice(0, dot);
  if (name.includes(".") || name.length < 5 || name.length > 32 || BAD.test(name)) return null;
  const n = name.replace(/-/g, "");
  const m = n.match(TRADE_RE);
  if (!m) return null;
  const t = [m[0], TRADE_MAP.get(m[0]) || m[0]];
  let s = 10;
  const dfw = DFW_RE.test(n);
  if (dfw) s += 12; else if (GEO_RE.test(n)) s += 5;
  if (/(llc|inc|co$|services|pros|solutions|company|group)$/.test(n)) s += 3;
  if (tld === "com") s += 3;
  if ((name.match(/-/g) || []).length > 2) s -= 4;
  return { trade: t[1], score: s, dfw };
}

async function getText(url: string, ms = 7000) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,*/*" }, redirect: "follow", signal: AbortSignal.timeout(ms) });
    if (!r.ok) return null;
    const ct = r.headers.get("content-type") || "";
    if (ct && !/html|text/i.test(ct)) return null;
    return { url: r.url, html: (await r.text()).slice(0, 150_000) };
  } catch { return null; }
}
const decode = (s: string) => s.replace(/&#64;|&#x40;/gi, "@").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&#46;/g, ".");
function emailsIn(html: string, domain: string) {
  const h = decode(html);
  const found = new Set<string>();
  for (const m of h.matchAll(/mailto:([^"'?\s>]+)/gi)) found.add(decodeURIComponent(m[1]).toLowerCase().trim());
  for (const m of h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,10}/gi)) found.add(m[0].toLowerCase());
  const root = domain.toLowerCase();
  const ok = [...found].filter((e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) && !BAD_EMAIL.test(e) && (e.endsWith("@" + root) || e.endsWith("." + root) || FREEMAIL.test(e)));
  ok.sort((a, b) => (b.endsWith("@" + root) ? 1 : 0) - (a.endsWith("@" + root) ? 1 : 0));
  return ok;
}
function textOf(html: string) { return decode(html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim(); }

async function check(domain: string) {
  const out: any = { status: "no_site" };
  let page = await getText(`https://${domain}/`); if (!page) page = await getText(`http://${domain}/`);
  if (!page) return out;
  const host = (() => { try { return new URL(page!.url).hostname.replace(/^www\./, ""); } catch { return domain; } })();
  const text = textOf(page.html);
  out.title = ((page.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "").replace(/\s+/g, " ").trim().slice(0, 140);
  out.description = (((page.html.match(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)/i) || [])[1]) || "").slice(0, 300);
  if (host !== domain && !host.endsWith("." + domain)) { out.status = "parked"; out.note = "redirects to " + host; return out; }
  if (text.length < 200 || PARKED.test(text.slice(0, 4000)) || PARKED.test(out.title)) { out.status = "parked"; return out; }
  let emails = emailsIn(page.html, domain), src = "home page";
  if (!emails.length) {
    for (const p of ["contact", "contact-us", "contactus", "about"]) {
      const c = await getText(`https://${domain}/${p}`, 6000);
      if (c) { emails = emailsIn(c.html, domain); if (emails.length) { src = "/" + p + " page"; break; } }
    }
  }
  const phone = (text.match(/\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/) || [])[0] || null;
  out.phone = phone;
  let cm: RegExpMatchArray | null = null;
  for (const m of text.matchAll(/\b([A-Z][a-zA-Z]+(?: [A-Z][a-zA-Z]+)?),\s?(Texas|[A-Z]{2})\b/g)) { if (m[2] === "Texas" || STATES.has(m[2])) { cm = m; break; } }
  out.city = cm ? `${cm[1].replace(/^(Address|Located in|Serving|Based in)\s+/i, "")}, ${cm[2] === "Texas" ? "TX" : cm[2]}` : null;
  const lang = ((page.html.match(/<html[^>]*\slang=["']?([a-zA-Z-]+)/i) || [])[1] || "en").toLowerCase();
  const usPhone = !!phone && /^\(?[2-9]\d{2}\)?[\s.-]?[2-9]\d{2}[\s.-]?\d{4}$/.test(phone.trim());
  out.us = !lang.startsWith("es") && !lang.startsWith("fr") && !lang.startsWith("pt") && !lang.startsWith("de") && !FOREIGN.test(out.title + " " + text.slice(0, 6000)) && (!!cm || usPhone);
  out.local = !NOT_LOCAL.test(out.title + " " + out.description + " " + text.slice(0, 1500));
  const otherState = out.city && !/, TX$/.test(out.city);
  out.dfw = !otherState && (DFW_TEXT.test(text) || (phone ? DFW_AREA.test(phone) : false));
  if (!emails.length) { out.status = "no_email"; return out; }
  if (!out.us) { out.status = "skipped"; out.note = "not a US business"; out.email = emails[0]; return out; }
  if (!out.local) { out.status = "skipped"; out.note = "not a local service business"; out.email = emails[0]; return out; }
  out.status = "lead"; out.email = emails[0]; out.email_source = `${src} of ${domain}`;
  return out;
}

async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>) {
  const res: R[] = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]); } }));
  return res;
}

const BATCH = 10;
// stage 1: download the list, keep the best-scoring business-like names (status 'new')
async function list(date: string, limit: number) {
  const url = `https://www.whoisds.com//whois-database/newly-registered-domains/${btoa(date + ".zip")}/nrd`;
  const r = await fetch(url, { headers: { "User-Agent": UA, Referer: "https://www.whoisds.com/newly-registered-domains" }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`list download failed (${r.status}) for ${date}`);
  const files = unzipSync(new Uint8Array(await r.arrayBuffer()));
  const names = Object.values(files).map((f) => strFromU8(f)).join("\n").split(/\r?\n/);
  const scored: { domain: string; trade: string; score: number; dfw: boolean }[] = [];
  for (const raw of names) { const d = raw.trim().toLowerCase(); if (!d) continue; const x = score(d); if (x) scored.push({ domain: d, ...x }); }
  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  for (let i = 0; i < scored.length; i += 500) { const { data: ex } = await db.from("domain_candidates").select("domain").in("domain", scored.slice(i, i + 500).map((x) => x.domain)); (ex || []).forEach((x: any) => seen.add(x.domain)); }
  const top = scored.filter((x) => !seen.has(x.domain)).slice(0, limit);
  for (let i = 0; i < top.length; i += 300) {
    await db.from("domain_candidates").upsert(top.slice(i, i + 300).map((c) => ({ domain: c.domain, list_date: date, score: c.score, trade: c.trade, dfw: c.dfw, status: "new" })), { onConflict: "domain", ignoreDuplicates: true });
  }
  await db.from("agent_log").insert({ lead_id: null, action: "domain_scan", detail: { date, stage: "list", listed: names.length, matched: scored.length, queued: top.length } });
  return { listed: names.length, matched: scored.length, queued: top.length };
}
// stage 2: check up to BATCH queued sites per call (each call is its own run with its own CPU budget)
async function checkBatch(date: string, round: number) {
  // parallel runs start at different offsets, then claim atomically (only rows still 'new' come back)
  const off = (round % 30) * BATCH;
  let { data: pick } = await db.from("domain_candidates").select("domain").eq("status", "new").order("list_date", { ascending: false }).order("score", { ascending: false }).range(off, off + BATCH - 1);
  if (!pick?.length && off) ({ data: pick } = await db.from("domain_candidates").select("domain").eq("status", "new").order("list_date", { ascending: false }).order("score", { ascending: false }).limit(BATCH));
  if (!pick?.length) return 0;
  const { data: rows } = await db.from("domain_candidates").update({ status: "skipped", note: "checking" }).in("domain", pick.map((r: any) => r.domain)).eq("status", "new").select("domain,trade,score,dfw,list_date");
  if (!rows?.length) return 0;
  const results = await pool(rows, 5, async (c: any) => ({ c, r: await check(c.domain) }));
  for (const { c, r: x } of results) {
    const row: any = { status: x.status, email: x.email || null, email_source: x.email_source || null, title: x.title || null, description: x.description || null, phone: x.phone || null, city: x.city || null, dfw: (c.dfw && !(x.city && !/, TX$/.test(x.city))) || !!x.dfw, note: x.note || null, checked_at: new Date().toISOString() };
    if (x.status === "lead") {
      const biz = (x.title || "").split(/\s[|\-\u2013\u2014:]\s/)[0].trim().slice(0, 80) || c.domain;
      const { data: dup } = await db.from("leads").select("id").or(`email.eq.${x.email},website.ilike.%${c.domain}%`).limit(1);
      const { data: opt } = await db.from("email_optouts").select("email").eq("email", x.email).maybeSingle();
      if (dup?.length || opt) { row.status = "skipped"; row.note = opt ? "unsubscribed" : "already a lead"; }
      else {
        const { data: lead } = await db.from("leads").insert({ source: "prospecting", stage: "new", business: biz, email: x.email, phone: x.phone || null, website: "https://" + c.domain, city: x.city || null, industry: c.trade,
          message: `New domain ${c.domain} registered ${c.list_date}. ${row.dfw ? "Looks like a DFW business. " : ""}Site title: ${x.title || "-"}`,
          details: { origin: "new_domain_scan", domain: c.domain, list_date: c.list_date, dfw: row.dfw, email_source: x.email_source, trade: c.trade, has_website: true } }).select("id").single();
        if (lead) row.lead_id = lead.id;
      }
    }
    await db.from("domain_candidates").update(row).eq("domain", c.domain);
  }
  const { count } = await db.from("domain_candidates").select("domain", { count: "exact", head: true }).eq("status", "new").eq("list_date", rows[0].list_date);
  if (!count) await summary(rows[0].list_date);
  return rows.length;
}
async function summary(date: string) {
  const { data } = await db.from("domain_candidates").select("status,lead_id").eq("list_date", date);
  const t: Record<string, number> = {}; let leads = 0;
  (data || []).forEach((x: any) => { t[x.status] = (t[x.status] || 0) + 1; if (x.lead_id) leads++; });
  await db.from("agent_log").insert({ lead_id: null, action: "domain_scan", detail: { date, stage: "done", leads, tally: t } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await isCron(req))) return json({ error: "Not allowed" }, 401);
  const b = await req.json().catch(() => ({}));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const limit = Math.min(Math.max(Number(b.limit) || 200, 10), 500);
  const round = Number(b.round) || 0;
  if (b.action === "probe" && typeof b.domain === "string") return json({ ok: true, domain: b.domain, result: await check(b.domain.toLowerCase().trim()) });
  if (b.action === "report") {
    const { data } = await db.from("domain_candidates").select("status").eq("list_date", date);
    const t: Record<string, number> = {}; (data || []).forEach((x: any) => t[x.status] = (t[x.status] || 0) + 1);
    return json({ ok: true, date, tally: t });
  }
  const job = (async () => {
    try {
      if (b.action === "check") await checkBatch(date, round);
      else await list(date, limit);
    } catch (e) { await db.from("agent_log").insert({ lead_id: null, action: "domain_scan_failed", detail: { date, stage: b.action || "run", round, error: String((e as Error)?.message || e) } }); }
  })();
  if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) EdgeRuntime.waitUntil(job); else await job;
  return json({ ok: true, started: true, date, action: b.action || "run" });
});
