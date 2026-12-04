// Switches a paid add-on on automatically. A trigger on service_orders calls this (with the cron secret) when an order for
// one of these items becomes paid or included:
//   ordering      -> restaurant online ordering store + "Order online" page on the client's site
//   online_store  -> online store + "Shop" page on the client's site
//   assistant     -> AI support assistant (Sparky) set up from the site content and the client's setup answers, learns the
//                    live website, and is added to the site
// The client gets an email with next steps (connect Stripe / add menu or products / teach the assistant).
// When the subscription ends (status becomes cancelled) the same trigger calls action "deprovision": the add-on is
// switched off and taken off the site, and the data is kept.
// Admins can re-run it from the admin portal: action "provision" with { order_id } and a 2FA admin session.
import { admin, json, cors, isCron } from "./mini.ts";

const db = admin();
const PORTAL = "https://websites.datasparktech.com/portal/";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const box = (title: string, inner: string) => `<div style="background:#f4f2fa;padding:24px 12px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e6e1f3;padding:24px 28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b;line-height:1.55"><img src="https://websites.datasparktech.com/assets/img/logo-lockup-light.png" alt="DataSpark Tech" style="height:30px;margin-bottom:14px"><h2 style="margin:0 0 12px;font-size:20px">${title}</h2>${inner}</div></div>`;
const btn = (href: string, label: string) => `<p style="margin:18px 0 0"><a href="${esc(href)}" style="display:inline-block;background:#5B2EC9;color:#fff;padding:11px 18px;border-radius:9px;text-decoration:none;font-weight:600">${esc(label)}</a></p>`;

async function gh(p: string, init: RequestInit = {}) {
  const r = await fetch("https://api.github.com" + p, { ...init, headers: { Authorization: `Bearer ${Deno.env.get("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" } });
  return { ok: r.ok, j: await r.json().catch(() => ({})) };
}
// Merge a change into the site's site.config.json in its repo (the site rebuilds on push).
async function patchConfig(repo: string | null, fn: (c: any) => void, message: string) {
  if (!repo || !Deno.env.get("GITHUB_TOKEN")) return "no repo";
  const f = await gh(`/repos/${repo}/contents/site.config.json`);
  if (!f.ok) return "config not found";
  const conf = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(f.j.content).replace(/\n/g, "")), (c) => c.charCodeAt(0))));
  fn(conf);
  const bytes = new TextEncoder().encode(JSON.stringify(conf, null, 2) + "\n"); let bin = ""; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const put = await gh(`/repos/${repo}/contents/site.config.json`, { method: "PUT", body: JSON.stringify({ message, content: btoa(bin), sha: f.j.sha }) });
  return put.ok ? "ok" : "push failed: " + (put.j?.message || "");
}
const hostOf = (u: string) => { try { return new URL(/^https?:/.test(u) ? u : "https://" + u).hostname.replace(/^www\./, ""); } catch { return ""; } };

// ---------- assistant knowledge (same rules as client-chat) ----------
function knowledgeFromContent(c: any): string {
  if (!c || typeof c !== "object") return "";
  const b = c.business || {}, L: string[] = [];
  if (b.name) L.push(`Business: ${b.name}`);
  if (b.tagline) L.push(`Tagline: ${b.tagline}`);
  if (b.description) L.push(`About: ${b.description}`);
  if (b.phone) L.push(`Phone: ${b.phone}`);
  if (b.email) L.push(`Email: ${b.email}`);
  const ad = b.address || {};
  if (b.showAddress && ad.street) L.push(`Address: ${[ad.street, ad.city, ad.state, ad.zip].filter(Boolean).join(", ")}`);
  else if (ad.city) L.push(`Based in: ${[ad.city, ad.state].filter(Boolean).join(", ")}`);
  if (Array.isArray(b.hours) && b.hours.length) L.push(`Hours: ${b.hours.map((h: any) => `${h.days}${h.time ? ": " + h.time : ""}`).join("; ")}`);
  if (Array.isArray(c.services) && c.services.length) { L.push("Services:"); for (const s of c.services) L.push(`- ${s.name}${s.price ? ` (${s.price})` : ""}: ${s.details || s.short || ""}`); }
  const areas = c.serviceAreas && (c.serviceAreas.cities || c.serviceAreas.list || c.serviceAreas);
  if (Array.isArray(areas) && areas.length) L.push(`Service areas: ${areas.map((x: any) => typeof x === "string" ? x : x.name).join(", ")}`);
  if (Array.isArray(c.faq) && c.faq.length) { L.push("FAQ:"); for (const f of c.faq) L.push(`Q: ${f.q || f.question}\nA: ${f.a || f.answer}`); }
  return L.join("\n").slice(0, 9000);
}
const decode = (s: string) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&mdash;|&ndash;/g, "-");
async function learnSite(base: string) {
  base = base.replace(/\/$/, ""); if (!base) return null;
  const origin = new URL(base).origin, seen = new Set<string>(), queue = [base + "/"], parts: string[] = [];
  const get = async (u: string) => { try { const r = await fetch(u, { headers: { "User-Agent": "DataSparkAssistant/1.0" }, redirect: "follow", signal: AbortSignal.timeout(8000) }); return r.ok && /html/i.test(r.headers.get("content-type") || "") ? await r.text() : ""; } catch { return ""; } };
  const sm = await get(origin + "/sitemap.xml"); for (const m of (sm || "").matchAll(/<loc>([^<]+)<\/loc>/g)) if (m[1].startsWith(origin)) queue.push(m[1].trim());
  let total = 0;
  while (queue.length && seen.size < 25 && total < 26000) {
    const u = queue.shift()!.replace(/#.*$/, ""); if (seen.has(u) || /\.(pdf|jpg|jpeg|png|gif|webp|svg|zip|mp4)$/i.test(u)) continue; seen.add(u);
    const html = await get(u); if (!html) continue;
    if (seen.size === 1) for (const m of html.matchAll(/href="([^"#?]+)"/g)) { try { const x = new URL(m[1], u).href; if (x.startsWith(origin) && !seen.has(x)) queue.push(x); } catch { /* */ } }
    const title = decode((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim());
    const text = decode(html.replace(/<(script|style|noscript|svg|iframe|template)[\s\S]*?<\/\1>/gi, " ").replace(/<(header|nav|footer)[\s\S]*?<\/\1>/gi, " ").replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section)[^>]*>/gi, "\n").replace(/<li[^>]*>/gi, "- ").replace(/<[^>]+>/g, " "))
      .split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.length > 1).join("\n");
    const chunk = `### ${title || u.replace(origin, "") || "Home"} (${u.replace(origin, "") || "/"})\n${text.slice(0, 3500)}`; parts.push(chunk); total += chunk.length;
  }
  return parts.length ? parts.join("\n\n").slice(0, 28000) : null;
}

async function provision(orderId: string, force = false) {
  const { data: o } = await db.from("service_orders").select("*").eq("id", orderId).maybeSingle();
  if (!o) throw new Error("Order not found");
  if (!["paid", "included", "active"].includes(o.status)) return { skipped: "not paid" };
  if (o.intake?.provisioned_at && !force) return { skipped: "already done" };
  const { data: c } = await db.from("clients").select("id,business_name,email,phone").eq("id", o.client_id).single();
  let siteId = o.site_id;
  if (!siteId) siteId = (await db.from("sites").select("id").eq("client_id", o.client_id).order("created_at").limit(1)).data?.[0]?.id || null;
  const { data: site } = siteId ? await db.from("sites").select("id,client_id,name,repo,domain,live_url,preview_url,staging_url,content").eq("id", siteId).single() : { data: null };
  if (!site) return { skipped: "no site yet", note: "The client has no website yet; set it up from the admin portal once the site exists." };
  const biz = site.content?.business?.name || c.business_name || site.name;
  let result: any = {}, title = "", inner = "";

  if (o.item === "ordering") {
    let { data: s } = await db.from("ro_stores").select("*").eq("site_id", site.id).maybeSingle();
    if (!s) s = (await db.from("ro_stores").insert({ client_id: site.client_id, site_id: site.id, name: biz, settings: { types: { pickup: true }, phone: c.phone || "", notify_emails: [c.email].filter(Boolean),
      hours: { mon: [["11:00", "21:00"]], tue: [["11:00", "21:00"]], wed: [["11:00", "21:00"]], thu: [["11:00", "21:00"]], fri: [["11:00", "22:00"]], sat: [["11:00", "22:00"]], sun: [["11:00", "20:00"]] }, tax_rate: 8.25 } }).select().single()).data;
    else if (!s.active) await db.from("ro_stores").update({ active: true, accepting: true }).eq("id", s.id);
    const page = await patchConfig(site.repo, (conf) => { conf.addons = { ...(conf.addons || {}), ordering: { key: s.public_key, label: "Order online" } }; }, "Turn on online ordering");
    result = { site: site.id, store: s.id, page };
    title = "Your online ordering is ready to set up";
    inner = `<p>Thanks for adding online ordering to <b>${esc(biz)}</b>. Three quick steps and you're taking orders:</p><ol><li><b>Connect Stripe</b> so payments go straight to your bank (about 5 minutes).</li><li><b>Add your menu:</b> sections, items, prices and options.</li><li><b>Check your hours</b>, order types (pickup, delivery, dine-in, catering) and tax.</li></ol><p>An "Order online" button is being added to your website now.</p>${btn(PORTAL + "ordering.html", "Set up online ordering")}`;
  } else if (o.item === "online_store") {
    let { data: s } = await db.from("st_stores").select("*").eq("site_id", site.id).maybeSingle();
    if (!s) s = (await db.from("st_stores").insert({ client_id: site.client_id, site_id: site.id, name: biz, settings: { phone: c.phone || "", email: c.email || "", notify_emails: [c.email].filter(Boolean), shipping: { enabled: true, flat_cents: 0, free_over_cents: 0, tiers: [] }, tax_rate: 8.25, return_days: 30, low_stock: 3 } }).select().single()).data;
    else if (!s.active) await db.from("st_stores").update({ active: true, accepting: true }).eq("id", s.id);
    const page = await patchConfig(site.repo, (conf) => { conf.addons = { ...(conf.addons || {}), store: { key: s.public_key, label: "Shop" } }; }, "Turn on the online store");
    result = { site: site.id, store: s.id, page };
    title = "Your online store is ready to set up";
    inner = `<p>Thanks for adding an online store to <b>${esc(biz)}</b>. Three quick steps and you're selling:</p><ol><li><b>Connect Stripe</b> so payments go straight to your bank (about 5 minutes).</li><li><b>Add your products</b> with photos, prices, sizes or colors, and stock.</li><li><b>Set shipping</b>, pickup or local delivery, and your return policy.</li></ol><p>A "Shop" page is being added to your website now.</p>${btn(PORTAL + "store.html", "Set up my store")}`;
  } else if (o.item === "assistant") {
    const it = o.intake || {};
    let { data: a } = await db.from("site_assistants").select("*").eq("site_id", site.id).maybeSingle();
    const domains = [...new Set([site.domain, site.live_url, site.preview_url, site.staging_url].filter(Boolean).map((x: string) => hostOf(x)).filter(Boolean))];
    const faqs = String(it.faqs || "").split(/\n\s*\n/).map((blk) => { const m = blk.match(/Q:\s*([\s\S]*?)\nA:\s*([\s\S]*)/i); return m ? { q: m[1].trim(), a: m[2].trim() } : null; }).filter(Boolean);
    const extra = ["goal", "services", "hours", "handoff", "languages", "other"].filter((k) => String(it[k] || "").trim()).map((k) => `${k === "goal" ? "Main goal" : k === "services" ? "Services and prices" : k === "hours" ? "Hours and service area" : k === "handoff" ? "When someone wants help" : k === "languages" ? "Languages" : "Other notes"}: ${String(it[k]).trim()}`).join("\n");
    const row: Record<string, unknown> = { site_id: site.id, client_id: site.client_id, enabled: true, name: String(it.name || "Sparky").slice(0, 40), greeting: it.greeting ? String(it.greeting).slice(0, 300) : null,
      color: site.content?.site?.theme?.primary && /^#[0-9a-f]{6}$/i.test(site.content.site.theme.primary) ? site.content.site.theme.primary : "#5b2bd6", allowed_domains: domains,
      knowledge: (knowledgeFromContent(site.content) + (extra ? "\n\nFrom the owner's setup answers:\n" + extra : "")).slice(0, 12000), faqs, lead_email: c.email || null,
      tone: it.tone ? String(it.tone).slice(0, 300) : null, instructions: it.never ? ("Never say or promise: " + String(it.never)).slice(0, 4000) : null,
      handoff: { enabled: true, emails: String(it.handoff_contact || "").match(/[^@\s,;]+@[^@\s,;]+\.[a-z]{2,}/gi)?.slice(0, 3) || [] }, updated_at: new Date().toISOString() };
    if (!a) a = (await db.from("site_assistants").insert(row).select().single()).data;
    else a = (await db.from("site_assistants").update({ enabled: true, allowed_domains: (a.allowed_domains || []).length ? a.allowed_domains : domains }).eq("id", a.id).select().single()).data;
    const base = site.live_url || (site.domain ? "https://" + String(site.domain).replace(/^https?:\/\//, "") : "") || site.preview_url || "";
    const k = await learnSite(base).catch(() => null);
    if (k) await db.from("site_assistants").update({ site_knowledge: k, site_knowledge_at: new Date().toISOString() }).eq("id", a.id);
    const page = await patchConfig(site.repo, (conf) => { conf.assistant = { id: a.id }; }, "Add the AI support assistant");
    result = { site: site.id, assistant: a.id, learned: !!k, page };
    title = `${esc(String(a.name))}, your AI support assistant, is live`;
    inner = `<p>Your assistant has read your website and is being added to <b>${esc(biz)}</b>'s site now. It answers customers 24/7, captures leads and hands off to you when needed.</p><p>Make it even better in a few minutes:</p><ol><li><b>Try it</b> and ask what your customers usually ask.</li><li>Add your <b>top questions and answers</b>, and upload a menu or price list.</li><li>Turn on <b>booking</b> and <b>email replies</b> if you want them.</li></ol><p>300 conversations a month are included; extra conversations are $0.10 each, billed monthly.</p>${btn(PORTAL + "assistant.html", "Open AI support")}`;
  } else return { skipped: "not an add-on" };

  await db.from("service_orders").update({ intake: { ...(o.intake || {}), provisioned_at: new Date().toISOString(), provision: result } }).eq("id", o.id);
  await db.from("activity").insert({ client_id: o.client_id, site_id: site.id, action: "addon_provisioned", detail: { item: o.item, order: o.id, ...result } }).then(() => {}, () => {});
  await db.from("notifications").insert({ audience: "client", client_id: o.client_id, kind: "addon", title: title.replace(/<[^>]+>/g, ""), body: "Open your portal to finish setup.", link: o.item === "ordering" ? "ordering.html" : o.item === "online_store" ? "store.html" : "assistant.html" }).then(() => {}, () => {});
  const key = Deno.env.get("RESEND_API_KEY");
  if (key && c.email) await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": "addon-ready-" + o.id },
    body: JSON.stringify({ from: "DataSpark Tech <connect@datasparktech.com>", to: [c.email], reply_to: "connect@datasparktech.com", subject: title.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&"), html: box(title, inner + `<p style="color:#6b6585;font-size:13px;margin-top:20px">Questions? Just reply to this email.</p>`) }) }).catch(() => {});
  return { ok: true, ...result };
}

// Switch an add-on off after its subscription ends (Stripe ends it at the close of the paid month). The data is kept,
// so buying the add-on again turns everything back on as it was.
async function deprovision(orderId: string) {
  const { data: o } = await db.from("service_orders").select("*").eq("id", orderId).maybeSingle();
  if (!o) throw new Error("Order not found");
  if (o.status !== "cancelled") return { skipped: "order is not cancelled" };
  if (o.intake?.deprovisioned_at) return { skipped: "already switched off" };
  const siteId = o.site_id || o.intake?.provision?.site || (await db.from("sites").select("id").eq("client_id", o.client_id).order("created_at").limit(1)).data?.[0]?.id;
  if (!siteId) return { skipped: "no site" };
  // another paid order for the same add-on keeps it on
  const { data: other } = await db.from("service_orders").select("id,site_id").eq("client_id", o.client_id).eq("item", o.item).in("status", ["paid", "included", "active"]).neq("id", o.id);
  if ((other || []).some((x: any) => !x.site_id || x.site_id === siteId)) return { skipped: "another active order covers it" };
  const { data: site } = await db.from("sites").select("id,client_id,name,repo,plan,content").eq("id", siteId).single();
  const { data: c } = await db.from("clients").select("id,business_name,email").eq("id", o.client_id).single();
  const biz = site?.content?.business?.name || c?.business_name || site?.name || "your business";
  let label = "", page = "";
  if (o.item === "ordering") {
    await db.from("ro_stores").update({ active: false, accepting: false }).eq("site_id", siteId);
    page = await patchConfig(site?.repo, (conf) => { if (conf.addons) delete conf.addons.ordering; }, "Turn off online ordering (subscription ended)");
    label = "Online ordering";
  } else if (o.item === "online_store") {
    await db.from("st_stores").update({ active: false, accepting: false }).eq("site_id", siteId);
    page = await patchConfig(site?.repo, (conf) => { if (conf.addons) delete conf.addons.store; }, "Turn off the online store (subscription ended)");
    label = "Your online store";
  } else if (o.item === "assistant") {
    if (site?.plan === "pro") return { skipped: "included with the Pro plan" };
    await db.from("site_assistants").update({ enabled: false, updated_at: new Date().toISOString() }).eq("site_id", siteId);
    page = await patchConfig(site?.repo, (conf) => { delete conf.assistant; }, "Remove the AI support assistant (subscription ended)");
    label = "AI support";
  } else return { skipped: "not an add-on" };
  await db.from("service_orders").update({ intake: { ...(o.intake || {}), deprovisioned_at: new Date().toISOString() } }).eq("id", o.id);
  await db.from("activity").insert({ client_id: o.client_id, site_id: siteId, action: "addon_switched_off", detail: { item: o.item, order: o.id, page } }).then(() => {}, () => {});
  const key = Deno.env.get("RESEND_API_KEY");
  if (key && c?.email) await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": "addon-off-" + o.id },
    body: JSON.stringify({ from: "DataSpark Tech <connect@datasparktech.com>", to: [c.email], reply_to: "connect@datasparktech.com", subject: `${label} has been switched off`,
      html: box(`${esc(label)} has been switched off`, `<p>Your subscription ended, so ${esc(label.toLowerCase())} is now off on <b>${esc(biz)}</b>'s website.</p><p>Everything you set up is saved: ${o.item === "assistant" ? "your questions and answers, documents and conversation history" : o.item === "ordering" ? "your menu, orders and reports" : "your products, orders and customers"}. If you turn it back on, it picks up right where you left off.</p>${btn(PORTAL + "#services", "Turn it back on")}<p style="color:#6b6585;font-size:13px;margin-top:20px">Questions? Just reply to this email.</p>`) }) }).catch(() => {});
  return { ok: true, switched_off: o.item, page };
}

// Client cancels (or keeps) an add-on from the portal. Stripe keeps it running to the end of the paid month; when the
// subscription ends, the webhook marks the order cancelled and the trigger calls deprovision.
async function clientCancel(req: Request, orderId: string, resume: boolean) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = jwt ? await db.auth.getUser(jwt) : { data: null } as any;
  if (!u?.user) throw new Error("Please sign in again.");
  const { data: o } = await db.from("service_orders").select("*").eq("id", orderId).maybeSingle();
  if (!o || !["ordering", "online_store", "assistant"].includes(o.item)) throw new Error("Order not found");
  const { data: c } = await db.from("clients").select("owner_user").eq("id", o.client_id).single();
  const { data: m } = await db.from("client_members").select("role").eq("client_id", o.client_id).eq("user_id", u.user.id).maybeSingle();
  if (c?.owner_user !== u.user.id && m?.role !== "billing") throw new Error("Only the account owner can cancel add-ons.");
  if (!["paid", "active"].includes(o.status) || !o.stripe_subscription_id) throw new Error(o.status === "included" ? "This is included in your plan." : "This add-on has no active subscription.");
  const key = Deno.env.get("STRIPE_SECRET_KEY"); if (!key) throw new Error("Billing isn't available right now.");
  const r = await fetch(`https://api.stripe.com/v1/subscriptions/${o.stripe_subscription_id}`, { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20" }, body: `cancel_at_period_end=${resume ? "false" : "true"}` });
  const sub = await r.json(); if (!r.ok) throw new Error(sub?.error?.message || "Stripe error");
  const end = sub.cancel_at || sub.current_period_end || sub.items?.data?.[0]?.current_period_end;
  const cancel_at = resume ? null : new Date(end * 1000).toISOString();
  await db.from("service_orders").update({ intake: { ...(o.intake || {}), cancel_at } }).eq("id", o.id);
  await db.from("activity").insert({ client_id: o.client_id, site_id: o.site_id, action: resume ? "addon_resumed" : "addon_cancel_requested", detail: { item: o.item, order: o.id, ends: cancel_at } }).then(() => {}, () => {});
  return { ok: true, cancel_at };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  if (b.action === "client_cancel" || b.action === "client_resume") {
    try { return json(await clientCancel(req, String(b.order_id || ""), b.action === "client_resume")); } catch (e) { return json({ error: String((e as Error).message || e) }, 400); }
  }
  let allowed = await isCron(req);
  if (!allowed) {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = jwt ? await db.auth.getUser(jwt) : { data: null } as any;
    if (u?.user) { const { data: p } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle(); let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ } allowed = p?.role === "admin" && aal === "aal2"; }
  }
  if (!allowed) return json({ error: "Not allowed" }, 401);
  try { return json(b.action === "deprovision" ? await deprovision(String(b.order_id || "")) : await provision(String(b.order_id || ""), !!b.force)); }
  catch (e) { return json({ error: String((e as Error).message || e) }, 400); }
});
