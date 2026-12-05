// Admin: turn a lead (or client) into a live preview in about a minute.
//  1) client record (created from the lead if needed)   2) private repo from datasparktech/client-template
//  3) site.config.json prefilled from the lead's intake answers, plus their current website if they have one   4) Cloudflare Pages project, built on every push
//  5) site saved with staging_url (the client is NOT notified until you click "Send preview to client")
// Secrets: GITHUB_TOKEN, CLOUDFLARE_API_TOKEN (Pages: Edit). Optional: CLOUDFLARE_ACCOUNT_ID.
import { admin, cors, json, isCron, denied } from "./mini.ts";
import { importSite, usableSite, type Imported } from "./siteimport.ts";

const ACCT = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") || "545c891bed4be11b4a9f23fceb7d822b";
const OWNER = Deno.env.get("GITHUB_OWNER") || "datasparktech";
const TEMPLATE = Deno.env.get("GITHUB_TEMPLATE_REPO") || "datasparktech/client-template";
const CF_TOKEN = () => Deno.env.get("CLOUDFLARE_API_TOKEN") || Deno.env.get("CLOUDFLARE_API_TOKE") || "";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const slug = (s: string) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\n/g, "")), (c) => c.charCodeAt(0)));
const lines = (v: unknown) => String(v || "").split(/\r?\n|;/).map((x) => x.trim()).filter(Boolean);
const list = (v: unknown) => String(v || "").split(/,|\r?\n|;/).map((x) => x.trim()).filter(Boolean);

const ALL_STYLES = ["aurora", "motion", "luxe", "fresh", "rapid", "climate", "garage", "pulse", "grove", "playful", "artisan", "bistro", "clinic", "ledger", "estate", "gallery"];
// industry kit detection: first match wins (bakery before restaurant, dental before medical)
const KITS: [string, RegExp][] = [
  ["foodtruck", /food ?truck|food trailer|taco truck|street food|mobile kitchen/i],
  ["cafe", /caf[eé]|coffee|bakery|bakehouse|bake|cookie|cupcake|cake|donut|doughnut|dessert|pastr|patisserie|boba|tea house|ice cream|gelato/i],
  ["restaurant", /restaurant|bistro|grill|kitchen|eatery|diner|catering|caterer|pizza|taco|taqueria|sushi|ramen|bbq|barbecue|steakhouse|brasserie|trattoria|cantina|food truck|\bbar\b|pub\b|wings|burger|cuisine/i],
  ["salon", /salon|hair|barber|nail|spa\b|beauty|lash|brow|wax|esthetic|med ?spa|makeup|stylist/i],
  ["realestate", /real estate|realty|realtor|homes for sale|broker|property management|properties/i],
  ["dental", /dent(al|ist)|orthodont|endodont|smile/i],
  ["medical", /clinic|medical|doctor|physician|chiropract|physical therap|urgent care|pediatric|family medicine|health center|wellness center|optometr|dermatolog/i],
  ["fitness", /gym|fitness|personal train|trainer|yoga|pilates|crossfit|martial|boxing|bootcamp|jiu.?jitsu|karate|dance studio/i],
  ["auto", /auto|car repair|mechanic|tire|collision|body shop|detailing|transmission|oil change|smog/i],
  ["cleaning", /clean|maid|janitor|housekeep/i],
  ["landscaping", /lawn|landscap|garden|tree service|tree care|yard|irrigation|sod|mowing|arbor/i],
  ["construction", /construct|builder|build|remodel|renovat|contractor|concrete|framing|roof|foundation|drywall|painting|paint|flooring|cabinet|deck|fence|masonry|siding/i],
  ["homeservices", /plumb|hvac|air cond|\bac\b|heating|furnace|electric|handyman|pest|garage door|pressure wash|power wash|pool|appliance|locksmith|water damage|restoration|septic|chimney|gutter|window/i],
];
const KIT_STYLE: Record<string, string> = { foodtruck: "pulse", restaurant: "bistro", cafe: "artisan", salon: "luxe", construction: "rapid", realestate: "estate", homeservices: "climate", cleaning: "fresh", landscaping: "grove", fitness: "pulse", auto: "garage", dental: "clinic", medical: "clinic" };
const kitFor = (text: string) => (KITS.find(([, re]) => re.test(text)) || [null])[0];
const STYLE_OF: Record<string, [string, string]> = { plumbing: ["aurora", "Plumber"], hvac: ["aurora", "HVACBusiness"], electric: ["aurora", "Electrician"], auto: ["aurora", "AutoRepair"], fitness: ["aurora", "ExerciseGym"],
  roofing: ["motion", "RoofingContractor"], landscaping: ["motion", "HomeAndConstructionBusiness"], salon: ["luxe", "BeautySalon"], restaurant: ["luxe", "Restaurant"], cleaning: ["fresh", "LocalBusiness"], generic: ["motion", "LocalBusiness"] };
const PRESETS: Record<string, { kw: RegExp; theme: [string, string, string]; cta: string; primaryCta: string; services: [string, string][] }> = {
  plumbing: { kw: /plumb|drain|water heater/i, theme: ["#123C69", "#FFB703", "#0B1F33"], cta: "Get a free quote", primaryCta: "call", services: [["Leak repair", "Find and fix leaks fast, before they cause damage."], ["Drain cleaning", "Clogged sinks, tubs and main lines cleared."], ["Water heaters", "Repair and replacement for tank and tankless heaters."]] },
  hvac: { kw: /hvac|air cond|\bac\b|heating|furnace/i, theme: ["#0E4C92", "#38BDF8", "#0B1F33"], cta: "Schedule service", primaryCta: "call", services: [["AC repair", "Fast, honest AC repair when it matters most."], ["Heating", "Furnace and heat pump repair and installation."], ["Maintenance plans", "Tune-ups that prevent breakdowns."]] },
  electric: { kw: /electric/i, theme: ["#1F2937", "#F59E0B", "#111827"], cta: "Get a free quote", primaryCta: "call", services: [["Electrical repair", "Outlets, breakers and wiring fixed safely."], ["Panel upgrades", "Modern, safe electrical panels."], ["Lighting", "Indoor and outdoor lighting installation."]] },
  roofing: { kw: /roof/i, theme: ["#7F1D1D", "#F59E0B", "#1C1917"], cta: "Get a free inspection", primaryCta: "quote", services: [["Roof repair", "Leaks and storm damage fixed fast."], ["Roof replacement", "Quality roofs built to last."], ["Inspections", "Free roof inspections and estimates."]] },
  landscaping: { kw: /lawn|landscap|garden|yard|tree/i, theme: ["#14532D", "#84CC16", "#052E16"], cta: "Get a free estimate", primaryCta: "quote", services: [["Lawn mowing", "Reliable weekly and bi-weekly mowing."], ["Landscape design", "Beautiful, low-maintenance yards."], ["Seasonal cleanups", "Spring and fall cleanups."]] },
  cleaning: { kw: /clean|maid|janitor/i, theme: ["#0E7490", "#22D3EE", "#083344"], cta: "Get a quote", primaryCta: "quote", services: [["Standard cleaning", "Weekly or bi-weekly home cleaning."], ["Deep cleaning", "Top-to-bottom detailed cleaning."], ["Move-in / move-out", "Spotless homes for new beginnings."]] },
  salon: { kw: /salon|hair|barber|nail|spa|beauty|lash|brow/i, theme: ["#6D28D9", "#EC4899", "#1E1B4B"], cta: "Book an appointment", primaryCta: "book", services: [["Haircuts & styling", "Cuts and styles tailored to you."], ["Color", "Color, highlights and balayage."], ["Treatments", "Treatments that keep hair healthy."]] },
  restaurant: { kw: /restaurant|food|cafe|bakery|kitchen|catering|bar|grill|pizza|taco/i, theme: ["#9A3412", "#F59E0B", "#431407"], cta: "See the menu", primaryCta: "call", services: [["Dine in", "Fresh food in a welcoming space."], ["Takeout & delivery", "Your favorites, ready when you are."], ["Catering", "Catering for events of any size."]] },
  auto: { kw: /auto|car|mechanic|tire|collision|detail/i, theme: ["#1F2937", "#EF4444", "#111827"], cta: "Book a repair", primaryCta: "call", services: [["Diagnostics", "Find the problem fast and explain it clearly."], ["Brakes", "Brake inspection, pads and rotors."], ["Maintenance", "Oil changes and scheduled maintenance."]] },
  fitness: { kw: /fitness|gym|trainer|yoga|pilates|crossfit|martial/i, theme: ["#111827", "#22C55E", "#030712"], cta: "Try a free class", primaryCta: "quote", services: [["Personal training", "One-on-one coaching built around you."], ["Group classes", "Energizing classes for every level."], ["Nutrition coaching", "Simple plans that fit your life."]] },
  generic: { kw: /.*/, theme: ["#3B1F87", "#00C2D1", "#0B0920"], cta: "Get in touch", primaryCta: "quote", services: [["Our services", "Tell us what you need and we'll take care of it."]] },
};

function hexes(v: unknown) { return (String(v || "").match(/#[0-9a-f]{6}\b/gi) || []); }

// choice: what the admin typed before building ("Mexican food truck") and the website type they picked (a kit, "none" or "" for auto)
function buildConfig(lead: any, client: any, site: any, tpl: any, styleOverride?: string, imp?: Imported | null, choice: { business?: string; kit?: string } = {}) {
  // intake answers win; the current website fills anything they left blank
  const d: Record<string, any> = { ...(imp?.fields || {}) };
  for (const [k, v] of Object.entries(lead?.details || {})) if (v !== null && v !== undefined && String(v).trim() !== "") d[k] = v;
  const business = String(choice.business || "").trim().slice(0, 120);
  const text = [business, lead?.industry, d.industry, imp?.fields?.industry, client.business_name, imp?.fields?.tagline].join(" ");
  const key = Object.keys(PRESETS).find((k) => k !== "generic" && PRESETS[k].kw.test(text)) || "generic";
  const P = PRESETS[key];
  const name = lead?.details?.business || lead?.business || client.business_name || d.business;
  const city = (list(d.areas)[0] || lead?.city || "").replace(/,?\s*(tx|texas)$/i, "").trim();
  const svcLines = lines(d.services);
  const MAXSVC = 16; // one page per service, up to 16 (the portal editor's limit); the rest go on the prices page
  const split = (l: string) => { const [n, ...rest] = l.split(/\s[-–:]\s|:\s/); return [n.trim(), rest.join(" - ").trim()]; };
  // intake answers win; otherwise the services read from their site (kept whole, so a description with ";" stays one service)
  const svcPairs: string[][] = lead?.details?.services ? lines(lead.details.services).map(split) : imp?.services?.length ? imp.services.map((x) => [x.name, String(x.description || "").replace(/\s+/g, " ").trim()]) : svcLines.length ? svcLines.map(split) : P.services;
  const services = svcPairs.slice(0, MAXSVC)
    .map(([n, desc]) => ({ name: n.slice(0, 80), slug: slug(n), short: (desc || `Professional ${n.toLowerCase()}${city ? " in " + city : ""}.`).slice(0, 200), details: (desc || "").slice(0, 1500) || `Ask us about ${n.toLowerCase()}${city ? " in " + city + " and nearby areas" : ""}. We'll give you a clear price before any work starts.`, price: "" }));
  const cols = hexes(d.colors);
  const hours = lines(d.hours).slice(0, 7).map((h) => { const m = h.match(/^([A-Za-z\- ,&]+?)[:\s]+(\d.*)$/); return m ? { days: m[1].trim(), time: m[2].trim() } : { days: h, time: "" }; });
  const badges = [...list(d.offers), ...lines(d.credentials)].slice(0, 6).map((x) => x.slice(0, 60));
  const areas = list(d.areas).slice(0, 20);
  const cfg = structuredClone(tpl);
  cfg._note = "Prefilled automatically from the intake form" + (imp?.ok ? ` and their current website (${imp.from}): ${imp.imported.join(", ")}` : "") + ". Review everything before sending the preview. Never add reviews the client didn't receive.";
  cfg.business = { ...tpl.business, name, tagline: (d.tagline || `${P.services[0][0]}${city ? " in " + city : ""} you can count on`).slice(0, 200),
    description: (d.different || lead?.message || `${name} serves ${city || "local"} customers with ${services.map((s: any) => s.name.toLowerCase()).slice(0, 3).join(", ")}.`).slice(0, 600),
    phone: d.public_phone || lead?.phone || client.phone || "", email: d.public_email || lead?.email || client.email || "",
    address: { street: "", city: city || "", state: "TX", zip: "" }, showAddress: false, hours: hours.length ? hours : [], yearFounded: Number(d.founded) || undefined,
    badges: badges.length ? badges : ["Free estimates", "Locally owned"], social: { google: /^https:/.test(d.google_profile || "") ? d.google_profile : (imp?.social.google || ""), facebook: imp?.social.facebook || "", instagram: imp?.social.instagram || "", yelp: imp?.social.yelp || "" } };
  cfg.site = { ...tpl.site, domain: "", ctaText: P.cta, primaryCta: /book/i.test(String(d.main_goal)) ? "book" : /quote/i.test(String(d.main_goal)) ? "quote" : P.primaryCta, logo: imp?.images.logo || "", heroImage: imp?.images.hero || "",
    theme: { ...tpl.site.theme, primary: cols[0] || P.theme[0], accent: cols[1] || P.theme[1], dark: P.theme[2] } };
  cfg.services = services;
  cfg.about = { heading: `About ${name}`, text: (d.story || d.different || `${name} is a local business${city ? " serving " + city : ""}. We treat every customer like a neighbor and stand behind our work.`).slice(0, 2000), image: "" };
  cfg.serviceAreas = areas.length ? areas : (city ? [city] : []);
  cfg.reviews = []; delete cfg.reviewSummary; cfg.gallery = (imp?.images.gallery || []).slice(0, 12).map((src) => ({ src, alt: `${name} photo` }));
  cfg.faq = (tpl.faq || []).slice(0, 0);
  cfg.contactForm = { ...tpl.contactForm, portalKey: site.public_key };
  cfg.demo = false;
  cfg.noindex = true; // hidden from Google until "Launch SEO" in admin sets the real domain
  cfg.analytics = { googleAnalyticsId: "" };
  const [style, bizType] = STYLE_OF[key] || STYLE_OF.generic;
  // industry kit: business-specific home page (menu, team, booking, listings...). Missing details show as labeled
  // sample content on the preview and are removed automatically at launch (see the template README).
  const kitType = choice.kit === "none" ? null : choice.kit && KIT_STYLE[choice.kit] ? choice.kit : kitFor(text);
  cfg.site.style = ALL_STYLES.includes(String(styleOverride)) ? styleOverride : (kitType ? KIT_STYLE[kitType] : style);
  if (kitType) {
    const kit: Record<string, unknown> = { type: kitType, ...(business ? { business } : {}) };
    const ownSvc = !!(lead?.details?.services || imp?.services?.length || svcLines.length);
    if (imp?.menu?.length) kit.menu = imp.menu.slice(0, 4).map((c) => ({ category: String(c.category || "").slice(0, 60), items: c.items.slice(0, 8).map((i) => ({ name: String(i.name).slice(0, 80), price: i.price ? String(i.price).slice(0, 30) : "", desc: String(i.description || "").slice(0, 140) })) }));
    else if (["salon", "auto"].includes(kitType) && ownSvc) kit.menu = [{ category: "", items: services.map((x: any, i: number) => ({ name: x.name, desc: x.short, price: imp?.services?.[i]?.price || "" })) }];
    if (kitType === "realestate" && areas.length) kit.titles = { areas: "Neighborhoods we know" };
    cfg.kit = kit;
  } else delete cfg.kit;
  cfg.seo = { ...(tpl.seo || {}), businessType: bizType };
  // their published prices on service cards (only from their own site, never invented)
  if (imp?.services?.length && !lead?.details?.services) cfg.services.forEach((x: any, i: number) => { const s = imp.services[i]; if (s && s.name.slice(0, 80) === x.name && s.price) x.price = s.price; });
  // their own pages, rebuilt as modern pages (every page we could read), + full menu/price list + a photo gallery
  const e = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
  const keepPages = (((tpl.custom || {}).pages || []) as any[]).filter((p: any) => !p.imported && !["menu", "prices", "gallery"].includes(p.slug));
  const outPages: any[] = [];
  const used = new Set<string>(["index", "thanks", "404", "services", "styles", "site", ...keepPages.map((p: any) => p.slug)]);
  const uniq = (t: string) => { let b = slug(t).replace(/^-+|-+$/g, "").slice(0, 40) || "page", x = b, i = 2; while (used.has(x)) x = `${b}-${i++}`; used.add(x); return x; };
  const allImgs = imp?.images.gallery || [];
  const shownImgs = new Set<string>();
  const ctaBand = (title: string) => `<section class="ds-cta"><div class="wrap"><h2>${e(title)}</h2><p>${e(name)}${city ? " · " + e(city) : ""}. Call or send a request and we'll get back to you soon.</p><div class="ctas"><a class="btn btn-main" href="{{cta_link}}">{{cta_text}}</a><a class="btn btn-alt" href="{{phone_link}}">Call {{phone}}</a></div></div></section>`;
  for (const p of imp?.pages || []) {
    const isGal = p.kind === "gallery";
    const imgs = p.images.filter((u) => u !== cfg.site.logo);
    const heroImg = isGal ? "" : imgs[0] || "";
    const secImgs = imgs.slice(1);
    let n = 0;
    const secs = p.sections.map((x, i) => {
      const img = !isGal && secImgs[i] ? secImgs[i] : "";
      if (img) shownImgs.add(img);
      const txt = `<div>${x.heading ? `<h2>${e(x.heading)}</h2>` : ""}${x.body ? x.body.split(/\n{2,}/).map((t) => `<p>${e(t)}</p>`).join("") : ""}${x.bullets.length ? `<ul class="checks">${x.bullets.map((b) => `<li>${e(b)}</li>`).join("")}</ul>` : ""}</div>`;
      return `<section class="ds-sec${n++ % 2 ? " alt" : ""}${img ? (i % 2 ? " flip" : "") : " no-img"}"><div class="wrap">${txt}${img ? `<div class="ds-media"><img src="${e(img)}" alt="${e(name + " - " + (x.heading || p.title))}" loading="lazy" decoding="async"></div>` : ""}</div></section>`;
    }).join("\n");
    if (heroImg) shownImgs.add(heroImg);
    const rest = isGal ? allImgs : secImgs.slice(p.sections.length);
    const strip = rest.length ? `<section class="ds-sec${n++ % 2 ? " alt" : ""} no-img"><div class="wrap"><div>${isGal ? "" : "<h2>Photos</h2>"}<div class="${isGal ? "ds-gallery" : "ds-strip"}">${rest.slice(0, isGal ? 80 : 12).map((u) => `<a href="${e(u)}" data-lb><img src="${e(u)}" alt="${e(name + " photo")}" loading="lazy" decoding="async"></a>`).join("")}</div></div></div></section>` : "";
    const faqs = p.faqs.length ? `<section class="ds-sec${n++ % 2 ? " alt" : ""} no-img"><div class="wrap"><div class="ds-faq"><h2>Questions</h2>${p.faqs.map((f) => `<details><summary>${e(f.q)}</summary><p>${e(f.a)}</p></details>`).join("")}</div></div></section>` : "";
    const html = `<div class="ds-page"><section class="ds-hero${heroImg ? "" : " no-img"}"><div class="wrap"><div><span class="ds-kicker">${e(name)}</span><h1>${e(p.title)}</h1>${p.intro ? `<p>${e(p.intro)}</p>` : ""}<div class="ctas"><a class="btn btn-main" href="{{cta_link}}">{{cta_text}}</a><a class="btn btn-alt" href="{{phone_link}}">Call {{phone}}</a></div></div>${heroImg ? `<img src="${e(heroImg)}" alt="${e(name + " - " + p.title)}" decoding="async">` : ""}</div></section>\n${secs}\n${strip}\n${faqs}\n${ctaBand(p.kind === "form" ? "Ready to place an order?" : "Have a question?")}</div>`;
    const sl = /^about/i.test(p.navLabel) || p.kind === "about" ? (used.has("about") ? uniq(p.navLabel) : (used.add("about"), "about")) : isGal && !used.has("gallery") ? (used.add("gallery"), "gallery") : uniq(p.navLabel || p.title);
    outPages.push({ slug: sl, title: p.title, navLabel: p.navLabel, description: (p.intro || `${p.title} at ${name}`).slice(0, 160), nav: true, imported: true, html });
  }
  // menu order: what they sell first, then about/gallery/info, forms and policies last
  const RANK: Record<string, number> = { products: 0, services: 0, menu: 0, about: 2, gallery: 3, areas: 4, faq: 5, other: 5, form: 7, policy: 8 };
  const kindOf = new Map((imp?.pages || []).map((p) => [p.title, p.kind]));
  outPages.sort((a, b) => (RANK[kindOf.get(a.title) || "other"] ?? 5) - (RANK[kindOf.get(b.title) || "other"] ?? 5));
  // full menu / price list -> its own page, every item (plus services that didn't fit as service pages)
  const sections = [...(imp?.menu || [])];
  const extra = (imp?.services || []).slice(MAXSVC);
  if (extra.length) sections.push({ category: "More services", items: extra.map((x) => ({ name: x.name, price: x.price, description: x.description })) });
  if (sections.length) {
    const isMenu = imp?.menuKind === "menu";
    const html = `<style>.ds-menu{width:100%;max-width:980px;margin:0 auto;box-sizing:border-box;padding:clamp(110px,12vw,150px) 22px 80px}.ds-menu h1{margin:0 0 8px}.ds-menu .lead{opacity:.75;margin:0 0 40px}.ds-menu section{margin:0 0 44px}.ds-menu h2{font-size:clamp(22px,2.6vw,30px);margin:0 0 16px;padding-bottom:10px;border-bottom:2px solid var(--p,currentColor)}.ds-menu ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:4px 40px}.ds-menu li{padding:12px 0;border-bottom:1px dashed rgba(127,127,127,.3)}.ds-menu .row{display:flex;gap:12px;align-items:baseline}.ds-menu .row b{font-weight:600}.ds-menu .row i{flex:1;border-bottom:1px dotted rgba(127,127,127,.5);transform:translateY(-4px)}.ds-menu .row span{font-weight:700;white-space:nowrap}.ds-menu p{margin:4px 0 0;opacity:.72;font-size:15px}</style>
<div class="ds-menu"><h1>${isMenu ? "Our menu" : "Services & prices"}</h1><p class="lead">${isMenu ? "Ask about today's specials." : "Call or send a request for an exact quote."}</p>
${sections.map((c) => `<section><h2>${e(c.category)}</h2><ul>${c.items.map((i) => `<li><div class="row"><b>${e(i.name)}</b><i></i>${i.price ? `<span>${e(i.price)}</span>` : ""}</div>${i.description ? `<p>${e(i.description)}</p>` : ""}</li>`).join("")}</ul></section>`).join("\n")}
<p style="margin-top:30px"><a class="btn btn-main" href="{{cta_link}}">{{cta_text}}</a></p></div>`;
    const sl = isMenu ? "menu" : "prices"; used.add(sl);
    outPages.push({ slug: sl, title: isMenu ? "Menu" : "Prices", navLabel: isMenu ? "Menu" : "Prices", description: `${isMenu ? "Menu" : "Services and prices"} at ${name}${city ? " in " + city : ""}.`, nav: !cfg.kit?.menu, imported: true, html });
  }
  // every photo from their site on one gallery page (unless one of their pages already is the gallery)
  if (allImgs.length >= 6 && !outPages.some((p) => p.slug === "gallery")) {
    outPages.push({ slug: "gallery", title: "Gallery", navLabel: "Gallery", description: `Photos from ${name}${city ? " in " + city : ""}.`, nav: true, imported: true,
      html: `<div class="ds-page"><section class="ds-hero no-img"><div class="wrap"><div><span class="ds-kicker">${e(name)}</span><h1>Gallery</h1><p>A look at our work. Tap any photo to see it larger.</p></div></div></section><section class="ds-sec no-img"><div class="wrap"><div><div class="ds-gallery">${allImgs.slice(0, 80).map((u) => `<a href="${e(u)}" data-lb><img src="${e(u)}" alt="${e(name + " photo")}" loading="lazy" decoding="async"></a>`).join("")}</div></div></div></section>${ctaBand("Like what you see?")}</div>` });
  }
  if (outPages.length || keepPages.length !== (((tpl.custom || {}).pages || []) as any[]).length) cfg.custom = { ...(tpl.custom || {}), pages: [...keepPages, ...outPages] };
  return { cfg, preset: key, style: cfg.site.style };
}

async function gh(path: string, init: RequestInit = {}) {
  const r = await fetch("https://api.github.com" + path, { ...init, headers: { Authorization: `Bearer ${Deno.env.get("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json", ...(init.headers || {}) } });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
}
async function cf(path: string, init: RequestInit = {}) {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCT}` + path, { ...init, headers: { Authorization: `Bearer ${CF_TOKEN()}`, "Content-Type": "application/json", ...(init.headers || {}) } });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) };
}

type Built = { ok: true; client: any; site: any; lead: any; repo: string; staging: string; preset: string; style: string; imp: Imported | null } | { ok: false; error: string; status: number; repo?: string; site_id?: string };

async function build(db: any, b: any, actor: string | null): Promise<Built> {
  // 1) lead + client
  let lead: any = null, client: any = null;
  if (b.lead_id) lead = (await db.from("leads").select("*").eq("id", b.lead_id).single()).data;
  const cid = b.client_id || lead?.client_id;
  if (cid) client = (await db.from("clients").select("*").eq("id", cid).single()).data;
  if (!client && lead) {
    if (!lead.email) return { ok: false, status: 400, error: "The lead needs an email address first (they sign in with it)." };
    const { data: ex } = await db.from("clients").select("*").ilike("email", lead.email).limit(1);
    client = ex?.[0] || (await db.from("clients").insert({ business_name: lead.business || lead.name || lead.email, contact_name: lead.name, email: lead.email, phone: lead.phone, website: lead.website, status: "lead", source: (lead.source || "").replace("_", " "), notes: lead.message ? "From lead: " + lead.message : null }).select().single()).data;
    await db.from("leads").update({ client_id: client.id }).eq("id", lead.id);
  }
  if (!client) return { ok: false, status: 400, error: "Pick a lead or client" };
  if (!lead) lead = (await db.from("leads").select("*").eq("client_id", client.id).order("created_at", { ascending: false }).limit(1).maybeSingle()).data;

  // 1b) if they already have a website, read it so the preview starts from their real content (best effort).
  //     Runs while GitHub copies the template, so it adds little or no time.
  const current = usableSite(lead?.website) ? lead.website : usableSite(client.website) ? client.website : null;
  const impP: Promise<Imported | null> = current ? importSite(current).catch(() => null) : Promise.resolve(null);

  // 2) repo from template
  const base = slug(b.repo_name || client.business_name) || "client-site";
  let repoName = base, rr: any = null;
  for (let i = 0; i < 4; i++) {
    rr = await gh(`/repos/${TEMPLATE}/generate`, { method: "POST", body: JSON.stringify({ owner: OWNER, name: repoName, private: true, description: `Website for ${client.business_name} - built by DataSpark Tech LLC` }) });
    if (rr.ok) break;
    if (rr.status === 422) { repoName = `${base}-${Math.random().toString(36).slice(2, 6)}`; continue; }
    return { ok: false, status: 400, error: `GitHub said ${rr.status}: ${rr.j.message || ""}` };
  }
  if (!rr?.ok) return { ok: false, status: 400, error: "Couldn't create a unique repo name" };
  const repo = rr.j.full_name as string;

  // 3) site row (gets public_key for the contact form + visitor stats)
  const { data: site, error: se } = await db.from("sites").insert({ client_id: client.id, name: b.site_name || "Main website", repo, status: "preview", plan: ["starter", "care", "pro"].includes(b.plan) ? b.plan : "care", host: "cloudflare" }).select().single();
  if (se) return { ok: false, status: 500, error: se.message };

  // 4) wait for GitHub to finish copying, then read the template config
  let file: any = null;
  for (let i = 0; i < 15 && !file; i++) { await sleep(1500); const f = await gh(`/repos/${repo}/contents/site.config.json`); if (f.ok) file = f.j; }
  if (!file) return { ok: false, status: 504, error: "GitHub is still copying the template. Try again in a minute.", repo, site_id: site.id };
  const imp = await impP;
  const { cfg, preset, style } = buildConfig(lead, client, site, JSON.parse(unb64(file.content)), b.style, imp, { business: b.business_type, kit: b.kit });
  if (lead && b.business_type && !lead.industry) await db.from("leads").update({ industry: String(b.business_type).slice(0, 120) }).eq("id", lead.id);

  // 5) Cloudflare Pages project connected to the repo
  let project = slug(repoName).slice(0, 55), pages: any = null;
  for (let i = 0; i < 3; i++) {
    pages = await cf("/pages/projects", { method: "POST", body: JSON.stringify({
      name: project, production_branch: "main",
      build_config: { build_command: "node build.js", destination_dir: "dist", root_dir: "" },
      source: { type: "github", config: { owner: OWNER, repo_name: repoName, production_branch: "main", pr_comments_enabled: false, deployments_enabled: true, production_deployments_enabled: true } },
    }) });
    if (pages.ok) break;
    const msg = JSON.stringify(pages.j.errors || []);
    if (/already exists|8000002/i.test(msg)) { project = `${slug(repoName).slice(0, 48)}-${Math.random().toString(36).slice(2, 6)}`; continue; }
    await db.from("sites").update({ notes: "Cloudflare setup failed: " + msg.slice(0, 300) }).eq("id", site.id);
    return { ok: false, status: 400, error: "Cloudflare said: " + ((pages.j.errors || [])[0]?.message || pages.status) + ". The repo was created; you can connect it manually.", repo, site_id: site.id };
  }
  const sub = pages.j.result?.subdomain || `${project}.pages.dev`;
  const staging = `https://${sub}`;

  // 6) push the prefilled config (this commit triggers the first build)
  const put = await gh(`/repos/${repo}/contents/site.config.json`, { method: "PUT", body: JSON.stringify({ message: imp?.ok ? `Prefill site from intake form and ${imp.from}` : "Prefill site from intake form", content: b64(JSON.stringify(cfg, null, 2) + "\n"), sha: file.sha }) });
  if (!put.ok) await cf(`/pages/projects/${project}/deployments`, { method: "POST" });

  await db.from("sites").update({ staging_url: staging, pages_project: project, hosting_project: project, content: cfg }).eq("id", site.id);
  if (lead) await db.from("leads").update({ stage: "preview_building" }).eq("id", lead.id);
  await db.from("tasks").insert({ client_id: client.id, site_id: site.id, title: `Review & polish preview for ${client.business_name}, then send it`, due_date: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), priority: "high" });
  await db.from("activity").insert({ client_id: client.id, site_id: site.id, actor, action: actor ? "preview_launched" : "preview_auto_built", detail: { repo, staging, preset, style, imported: imp ? { from: imp.from || current, fields: imp.imported, note: imp.note || null } : null } });
  return { ok: true, client, site, lead, repo, staging, preset, style, imp };
}

// ---------- re-import an existing preview from the client's current website ----------
// Re-reads their site (all pages, logo, photos), rebuilds site.config.json on top of the current one (keeps the chosen style
// and anything the template didn't import), brings the repo's build.js up to the latest template, and commits.
declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;
async function reimport(db: any, b: any, actor: string | null) {
  const { data: site } = await db.from("sites").select("*").eq("id", String(b.site_id || "")).maybeSingle();
  if (!site?.repo) return { ok: false, error: "Site not found or it has no repo" };
  const { data: client } = await db.from("clients").select("*").eq("id", site.client_id).single();
  const { data: lead } = await db.from("leads").select("*").eq("client_id", site.client_id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const current = usableSite(b.website) ? b.website : usableSite(lead?.website) ? lead.website : usableSite(client?.website) ? client.website : null;
  if (!current) return { ok: false, error: "No website to import from (add it to the lead or client)" };
  const imp = await importSite(current);
  if (!imp.ok) return { ok: false, error: "Couldn't read " + current + ": " + (imp.note || "") };
  const f = await gh(`/repos/${site.repo}/contents/site.config.json`);
  if (!f.ok) return { ok: false, error: "Couldn't read the repo config" };
  const cur = JSON.parse(unb64(f.j.content));
  const { cfg } = buildConfig(lead, client, site, cur, cur.site?.style, imp);
  cfg.site.theme = cur.site?.theme || cfg.site.theme;
  // existing previews keep their layout: a kit is only kept (with any newly imported menu) if the preview already had one
  if (cur.kit) cfg.kit = { ...cur.kit, ...(cfg.kit?.menu ? { menu: cfg.kit.menu } : {}) }; else delete cfg.kit;
  const tb = await gh(`/repos/${TEMPLATE}/contents/build.js`), rb = await gh(`/repos/${site.repo}/contents/build.js`);
  if (tb.ok && rb.ok && tb.j.sha !== rb.j.sha) await gh(`/repos/${site.repo}/contents/build.js`, { method: "PUT", body: JSON.stringify({ message: "Update to the latest site template", content: String(tb.j.content).replace(/\n/g, ""), sha: rb.j.sha }) });
  const put = await gh(`/repos/${site.repo}/contents/site.config.json`, { method: "PUT", body: JSON.stringify({ message: `Re-import content, pages and photos from ${imp.from}`, content: b64(JSON.stringify(cfg, null, 2) + "\n"), sha: f.j.sha }) });
  if (!put.ok) return { ok: false, error: "GitHub didn't accept the new config: " + (put.j.message || put.status) };
  await db.from("sites").update({ content: cfg }).eq("id", site.id);
  await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, actor, action: "preview_reimported", detail: { from: imp.from, imported: imp.imported, note: imp.note || null, pages: (cfg.custom?.pages || []).map((p: any) => p.slug) } });
  return { ok: true, staging_url: site.staging_url, imported: imp.imported, note: imp.note, pages: (cfg.custom?.pages || []).map((p: any) => p.title) };
}

// ---------- automatic drafts ----------
// Called by cron. Picks ONE new website lead (preview form, instant preview, free website), builds its preview,
// and puts it in Approvals. Nothing is sent to the prospect until the owner clicks "Send preview".
// Timer-only (x-cron-secret). It only acts on eligible leads, once per lead, max AUTO_PER_DAY a day.
const AUTO_PER_DAY = 6;
async function auto(db: any) {
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await db.from("activity").select("id", { count: "exact", head: true }).eq("action", "preview_auto_built").gte("created_at", since);
  if ((count || 0) >= AUTO_PER_DAY) return json({ ok: true, skipped: "daily limit reached" });
  const { data: cands } = await db.from("leads").select("id,email,business,source,details,created_at")
    .eq("stage", "new").is("client_id", null).not("email", "is", null).not("business", "is", null)
    .in("source", ["preview_form", "free_site"]).gte("created_at", new Date(Date.now() - 3 * 864e5).toISOString())
    .order("created_at", { ascending: true }).limit(20);
  let lead: any = null;
  for (const c of cands || []) {
    if (c.details?.auto_preview) continue;
    if (String(c.business || "").trim().length < 2) continue;
    const { data: out } = await db.from("email_optouts").select("email").ilike("email", c.email).maybeSingle();
    if (out) continue;
    const { data: ex } = await db.from("clients").select("id, sites(id)").ilike("email", c.email).limit(1);
    if (ex?.[0]?.sites?.length) { await db.from("leads").update({ details: { ...(c.details || {}), auto_preview: { at: new Date().toISOString(), status: "skipped", why: "already has a site" } } }).eq("id", c.id); continue; }
    lead = c; break;
  }
  if (!lead) return json({ ok: true, skipped: "no eligible leads" });
  const mark = (x: any) => db.from("leads").update({ details: { ...(lead.details || {}), auto_preview: { at: new Date().toISOString(), ...x } } }).eq("id", lead.id);
  await mark({ status: "building" });
  const r = await build(db, { lead_id: lead.id, style: lead.details?.design_style }, null);
  if (!r.ok) {
    await mark({ status: "failed", error: r.error.slice(0, 300) });
    return json({ ok: false, lead_id: lead.id, error: r.error });
  }
  await mark({ status: "built", site_id: r.site.id, staging: r.staging });
  const from = lead.details?.origin === "instant_preview" ? "the instant preview tool" : lead.source === "free_site" ? "the free website form" : "the preview form";
  await db.from("approval_queue").insert({
    kind: "preview_send", title: `Preview ready: ${r.client.business_name}`, target: r.client.email,
    subject: `Your website preview for ${r.client.business_name}`,
    body: `${r.client.business_name} asked for a website on ${from}. I built a first draft automatically from their answers${r.imp?.ok ? ` and their current website (imported: ${r.imp.imported.join(", ")})` : ""} (${r.preset} layout, ${r.style} style). The first build takes 1-2 minutes after this note was created.\n\nCheck the wording, phone and services before sending. Use Edit content on the client page to fix anything. Nothing has been sent to them yet.`,
    context: `Lead from ${from}`, created_by: "auto-preview", status: "pending",
    meta: { site_id: r.site.id, client_id: r.client.id, lead_id: lead.id, staging: r.staging, repo: r.repo },
  });
  return json({ ok: true, lead_id: lead.id, staging_url: r.staging });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const db = admin();
    const b = await req.json().catch(() => ({}));
    if (!Deno.env.get("GITHUB_TOKEN")) return json({ error: "GITHUB_TOKEN secret is not set" }, 400);
    if (!CF_TOKEN()) return json({ error: "CLOUDFLARE_API_TOKEN secret is not set. Add it in Supabase → Edge Functions → Secrets." }, 400);
    if (b.action === "auto") return (await isCron(req)) ? await auto(db) : denied();
    if (b.action === "reimport" && await isCron(req)) {
      const job = reimport(db, b, null).then((r) => r.ok ? null : db.from("activity").insert({ action: "preview_reimport_failed", detail: { site_id: b.site_id, error: r.error } }));
      if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) { EdgeRuntime.waitUntil(job); return json({ ok: true, started: true }); }
      await job; return json({ ok: true });
    }
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Not signed in" }, 401);
    const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).single();
    let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
    if (prof?.role !== "admin" || aal !== "aal2") return json({ error: "Admins only (with two-step verification)" }, 403);
    if (b.action === "reimport") { const x = await reimport(db, b, u.user.id); return json(x, x.ok ? 200 : 400); }
    const r = await build(db, b, u.user.id);
    if (!r.ok) return json({ error: r.error, repo: r.repo, site_id: r.site_id }, r.status);
    return json({ ok: true, client_id: r.client.id, site_id: r.site.id, repo: r.repo, staging_url: r.staging, preset: r.preset, style: r.style, imported: r.imp ? { ok: r.imp.ok, from: r.imp.from || null, fields: r.imp.imported, note: r.imp.note || null } : null, note: "The first build takes about 1-2 minutes." });
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
