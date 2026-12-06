// Hosted online stores (repo datasparktech/storefront): the link between what customers buy here and their store on Cloudflare.
//
// - order_paid (trigger on service_orders, item store_monthly): pick a store id, record it, and ask GitHub to create the
//   store ("Provision store" workflow, repository_dispatch "store"). The workflow reports back here (action report).
// - order_cancelled (same trigger): the subscription ended, so the store is paused (never deleted).
// - sweep (timer, every 15 minutes): catches missed orders, flags stuck provisioning, and follows billing:
//   payment failed (Stripe's own "payment failed" email is day 1) -> reminder on day 5 -> paused on day 8 -> reopened as soon
//   as the subscription is paid again. Also re-checks custom domains waiting for nameservers.
// - report (from the GitHub workflow, signed with its OIDC identity): store address, owner setup link (emailed to the
//   customer once), pause/reopen confirmations, custom domain status.
// - admin_* (admin portal, 2FA admin session): list stores, create one by hand, pause/reopen/redeploy/connect a domain,
//   resend the setup link, update all stores.
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5.9.6";
import { admin, cors, json, isCron } from "./mini.ts";
import { stripe } from "./stripe.ts";

const db = admin();
const REPO = "datasparktech/storefront";
const GRACE_REMINDER_DAYS = 4; // reminder on day 5
const GRACE_PAUSE_DAYS = 7; // paused on day 8
const ADMIN_TO = "connect@datasparktech.com";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const box = (title: string, inner: string) =>
  `<div style="background:#f4f2fa;padding:24px 12px"><div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e6e1f3;padding:24px 28px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b;line-height:1.55"><img src="https://websites.datasparktech.com/assets/img/logo-lockup-light.png" alt="DataSpark Tech" style="height:30px;margin-bottom:14px"><h2 style="margin:0 0 12px;font-size:20px">${title}</h2>${inner}<p style="margin:22px 0 0;color:#6b6585;font-size:13px">The DataSpark team · connect@datasparktech.com</p></div></div>`;
const btn = (href: string, label: string) =>
  `<p style="margin:18px 0 0"><a href="${esc(href)}" style="display:inline-block;background:#5B2EC9;color:#fff;padding:11px 18px;border-radius:9px;text-decoration:none;font-weight:600">${esc(label)}</a></p>`;
const first = (name: string | null | undefined) => esc(String(name || "").trim().split(/\s+/)[0] || "there");

async function mail(to: string | null | undefined, subject: string, html: string, idem: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key || !to) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": idem.slice(0, 250) },
    body: JSON.stringify({ from: "DataSpark Tech <connect@datasparktech.com>", reply_to: ADMIN_TO, to: [to], subject, html }),
  }).catch(() => null);
  return !!r?.ok;
}

/* ------------------------------------------------------------------ helpers */

function slugify(s: string): string {
  const base = s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&/g, " and ")
    .replace(/\b(llc|inc|ltd|co|corp|company)\b\.?/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 26).replace(/-+$/, "");
  return base.length >= 2 ? base : "store";
}
async function uniqueSlug(name: string): Promise<string> {
  const base = slugify(name);
  for (let i = 0; i < 50; i++) {
    const s = i === 0 ? base : `${base.slice(0, 26)}-${i + 1}`;
    if (["demo", "admin", "www", "api", "store"].includes(s)) continue;
    const { data } = await db.from("hosted_stores").select("id").eq("slug", s).maybeSingle();
    if (!data) return s;
  }
  return `${base.slice(0, 20)}-${crypto.randomUUID().slice(0, 6)}`;
}

async function dispatch(row: any, op: "provision" | "pause" | "reopen" | "domain", extra: Record<string, string> = {}) {
  const token = Deno.env.get("GITHUB_TOKEN");
  if (!token) throw new Error("GITHUB_TOKEN is not set");
  const request = `${op}-${crypto.randomUUID().slice(0, 8)}`;
  const r = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" },
    body: JSON.stringify({ event_type: "store", client_payload: { op, slug: row.slug, name: row.business_name || "", domain: extra.domain || "", request } }),
  });
  if (r.status !== 204) throw new Error(`GitHub refused the ${op} request (${r.status}): ${(await r.text()).slice(0, 200)}`);
  await db.from("hosted_stores").update({ last_op: op, last_op_at: new Date().toISOString(), last_request: request, last_error: null }).eq("id", row.id);
  return request;
}

async function log(row: any, action: string, detail: Record<string, unknown> = {}) {
  await db.from("activity").insert({ client_id: row.client_id ?? null, action, detail: { store: row.slug, ...detail } }).then(() => {}, () => {});
}

/* ------------------------------------------------------------------ orders */

async function orderPaid(orderId: string) {
  const { data: o } = await db.from("service_orders").select("*").eq("id", orderId).maybeSingle();
  if (!o || o.item !== "store_monthly" || !["paid", "included", "active"].includes(o.status)) return { skipped: "not a paid Store plan order" };
  const { data: existing } = await db.from("hosted_stores").select("*").eq("order_id", o.id).maybeSingle();
  if (existing) {
    // Re-subscribed on the same order (rare): reopen if it was paused.
    if (existing.state === "paused") { await dispatch(existing, "reopen"); return { reopening: existing.slug }; }
    return { exists: existing.slug };
  }
  const { data: c } = await db.from("clients").select("id,business_name,contact_name,email").eq("id", o.client_id).maybeSingle();
  const name = (o.intake?.store_name || o.intake?.business || c?.business_name || "My Store").toString().slice(0, 60);
  const slug = await uniqueSlug(name);
  const { data: row, error } = await db.from("hosted_stores").insert({
    slug, client_id: c?.id ?? null, order_id: o.id, business_name: name, owner_email: (o.intake?.email || c?.email || "").toLowerCase() || null, status: "provisioning",
  }).select("*").single();
  if (error) throw new Error(error.message);
  try {
    await dispatch(row, "provision");
  } catch (e) {
    await db.from("hosted_stores").update({ status: "failed", last_error: String((e as Error).message) }).eq("id", row.id);
    await mail(ADMIN_TO, `Store creation couldn't start: ${name}`, box("Store creation couldn't start", `<p>${esc(name)} paid for the Store plan, but GitHub didn't accept the request: ${esc((e as Error).message)}.</p><p>Open Admin → Stores and press <b>Create store</b> to try again.</p>`), `store-dispatchfail-${row.id}`);
    throw e;
  }
  await log(row, "store_provisioning", { order: o.id });
  return { provisioning: slug };
}

async function orderCancelled(orderId: string) {
  const { data: row } = await db.from("hosted_stores").select("*").eq("order_id", orderId).maybeSingle();
  if (!row || row.comped) return { skipped: "no paid store for this order" };
  await db.from("hosted_stores").update({ status: "cancelled", paused_reason: "cancelled", paused_at: new Date().toISOString() }).eq("id", row.id);
  if (row.state !== "paused") await dispatch(row, "pause");
  await mail(row.owner_email, `Your store ${row.business_name} is paused`, box("Your store is paused", `<p>Hi ${first(row.business_name)},</p><p>Your Store plan subscription has ended, so <b>${esc(row.business_name)}</b> now shows shoppers a &ldquo;temporarily closed&rdquo; page.</p><p>Nothing has been deleted: your products, orders, customers and settings are all saved, and you can still sign in to your store&rsquo;s admin. Subscribe again any time and the store reopens straight away.</p>${btn("https://websites.datasparktech.com/online-store.html", "Reopen my store")}`), `store-cancelled-${row.id}`);
  await mail(ADMIN_TO, `Store paused (subscription ended): ${row.business_name}`, box("Store paused", `<p>${esc(row.business_name)} (${esc(row.owner_email)}): Store plan ended, store <b>${esc(row.slug)}</b> paused. Data kept.</p>`), `store-cancelled-a-${row.id}`);
  await log(row, "store_paused", { reason: "cancelled" });
  return { paused: row.slug };
}

/* ------------------------------------------------------------------- sweep */

async function sweep() {
  const out: Record<string, unknown> = { started: 0, failed: 0, billing: [] as string[], domains: 0 };
  // a) paid Store plan orders that never got a store (trigger missed)
  const { data: orders } = await db.from("service_orders").select("id").eq("item", "store_monthly").in("status", ["paid", "included", "active"]).order("created_at", { ascending: false }).limit(50);
  for (const o of orders || []) {
    const { data: r } = await db.from("hosted_stores").select("id").eq("order_id", o.id).maybeSingle();
    if (!r) { try { await orderPaid(o.id); (out.started as number)++; } catch { /* reported by orderPaid */ } }
  }
  // b) provisioning that never reported back
  const stuck = new Date(Date.now() - 45 * 60_000).toISOString();
  const { data: slow } = await db.from("hosted_stores").select("*").eq("status", "provisioning").lt("last_op_at", stuck).is("failure_notified_at", null);
  for (const row of slow || []) {
    await db.from("hosted_stores").update({ status: "failed", last_error: row.last_error || "No result from GitHub after 45 minutes.", failure_notified_at: new Date().toISOString() }).eq("id", row.id);
    await mail(ADMIN_TO, `Store creation needs attention: ${row.business_name}`, box("Store creation needs attention", `<p>Store <b>${esc(row.slug)}</b> for ${esc(row.business_name)} hasn't finished after 45 minutes. Check GitHub → ${REPO} → Actions → Provision store, then press <b>Create store</b> in Admin → Stores to retry.</p>`), `store-stuck-${row.id}-${row.last_request}`);
    (out.failed as number)++;
  }
  // c) billing for paid stores
  const { data: paidStores } = await db.from("hosted_stores").select("*, service_orders(stripe_subscription_id,status)").eq("comped", false).in("status", ["active", "past_due", "paused"]);
  for (const row of paidStores || []) {
    const subId = row.service_orders?.stripe_subscription_id;
    if (!subId) continue;
    let sub: any;
    try { sub = await stripe("GET", `/subscriptions/${subId}`, { "expand[]": "latest_invoice" }); } catch { continue; }
    const st = String(sub?.status || "");
    const now = Date.now();
    if (st === "active" || st === "trialing") {
      if (row.past_due_since || row.status === "past_due" || (row.state === "paused" && row.paused_reason === "payment")) {
        await db.from("hosted_stores").update({ status: "active", past_due_since: null, reminder2_sent_at: null, paused_reason: null }).eq("id", row.id);
        if (row.state === "paused" && row.paused_reason === "payment") {
          await dispatch(row, "reopen");
          await mail(row.owner_email, `${row.business_name} is open again`, box("Your store is open again", `<p>Hi ${first(row.business_name)},</p><p>Thanks, your payment went through. <b>${esc(row.business_name)}</b> is reopening now and shoppers can order again within a few minutes.</p>${row.url ? btn(row.url, "Visit your store") : ""}`), `store-reopen-${row.id}-${sub.latest_invoice?.id || now}`);
          await log(row, "store_reopened", { reason: "paid" });
        }
        (out.billing as string[]).push(`${row.slug}: paid`);
      }
      continue;
    }
    if (["past_due", "unpaid", "incomplete"].includes(st)) {
      const since = row.past_due_since ? Date.parse(row.past_due_since) : now;
      if (!row.past_due_since) await db.from("hosted_stores").update({ past_due_since: new Date(now).toISOString(), status: "past_due" }).eq("id", row.id);
      const days = (now - since) / 86_400_000;
      const payUrl = sub.latest_invoice?.hosted_invoice_url || "https://websites.datasparktech.com/portal/#billing";
      if (days >= GRACE_REMINDER_DAYS && !row.reminder2_sent_at && row.state !== "paused") {
        const pauseOn = new Date(since + (GRACE_PAUSE_DAYS + 1) * 86_400_000).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "America/Chicago" });
        await mail(row.owner_email, `Reminder: your store ${row.business_name} will pause on ${pauseOn}`, box("Your store payment is still due", `<p>Hi ${first(row.business_name)},</p><p>We still couldn&rsquo;t collect this month&rsquo;s Store plan payment for <b>${esc(row.business_name)}</b>. To keep your store open, please update your card and pay before <b>${esc(pauseOn)}</b>. After that, shoppers will see a &ldquo;temporarily closed&rdquo; page until it&rsquo;s paid. Nothing is ever deleted.</p>${btn(payUrl, "Update card and pay")}`), `store-remind2-${row.id}-${row.past_due_since || since}`);
        await db.from("hosted_stores").update({ reminder2_sent_at: new Date().toISOString() }).eq("id", row.id);
        (out.billing as string[]).push(`${row.slug}: reminder`);
      }
      if (days >= GRACE_PAUSE_DAYS && row.state !== "paused") {
        await db.from("hosted_stores").update({ status: "paused", paused_reason: "payment", paused_at: new Date().toISOString() }).eq("id", row.id);
        await dispatch(row, "pause");
        await mail(row.owner_email, `Your store ${row.business_name} is paused`, box("Your store is paused", `<p>Hi ${first(row.business_name)},</p><p>We couldn&rsquo;t collect the Store plan payment for a week, so <b>${esc(row.business_name)}</b> now shows shoppers a &ldquo;temporarily closed&rdquo; page.</p><p>Your products, orders and settings are all safe. As soon as the payment goes through, the store reopens automatically.</p>${btn(payUrl, "Update card and pay")}`), `store-pause-${row.id}-${row.past_due_since || since}`);
        await mail(ADMIN_TO, `Store paused (unpaid): ${row.business_name}`, box("Store paused for non-payment", `<p>${esc(row.business_name)} (${esc(row.owner_email)}): unpaid for ${Math.floor(days)} days, store <b>${esc(row.slug)}</b> paused. It reopens automatically when paid.</p>`), `store-pause-a-${row.id}-${row.past_due_since || since}`);
        await log(row, "store_paused", { reason: "payment" });
        (out.billing as string[]).push(`${row.slug}: paused`);
      }
      continue;
    }
    if (st === "canceled" && row.state !== "paused") {
      const { data: o } = await db.from("service_orders").select("id").eq("stripe_subscription_id", subId).maybeSingle();
      if (o) await orderCancelled(o.id);
    }
  }
  // d) custom domains waiting for nameservers: check again every 6 hours, for up to 14 days
  const sixH = new Date(Date.now() - 6 * 3600_000).toISOString();
  const twoW = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data: waiting } = await db.from("hosted_stores").select("*").eq("domain_status", "pending").gt("domain_requested_at", twoW).or(`domain_checked_at.is.null,domain_checked_at.lt.${sixH}`);
  for (const row of waiting || []) {
    try { await dispatch(row, "domain", { domain: row.domain }); await db.from("hosted_stores").update({ domain_checked_at: new Date().toISOString() }).eq("id", row.id); (out.domains as number)++; } catch { /* next time */ }
  }
  return out;
}

/* ------------------------------------------------------------ GitHub report */

const GH_JWKS = createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
async function fromStorefrontWorkflow(req: Request): Promise<boolean> {
  const tok = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!tok) return false;
  try {
    const { payload } = await jwtVerify(tok, GH_JWKS, { issuer: "https://token.actions.githubusercontent.com", audience: "dataspark-store-hosting" });
    return payload.repository === REPO && payload.ref === "refs/heads/main";
  } catch {
    return false;
  }
}

async function report(r: any) {
  const slug = String(r?.slug || "");
  if (!/^[a-z0-9-]{2,30}$/.test(slug)) return { error: "bad slug" };
  let { data: row } = await db.from("hosted_stores").select("*").eq("slug", slug).maybeSingle();
  if (!row) {
    // A store created by hand from GitHub: track it too (no order, so billing doesn't apply).
    const ins = await db.from("hosted_stores").insert({ slug, business_name: slug, status: "provisioning", comped: true, notes: "Created from GitHub Actions" }).select("*").single();
    row = ins.data;
    if (!row) return { error: "could not record store" };
  }
  const now = new Date().toISOString();
  if (!r.ok) {
    await db.from("hosted_stores").update({ last_error: String(r.error || "failed").slice(0, 1500), ...(r.op === "provision" && row.status === "provisioning" ? { status: "failed" } : {}) }).eq("id", row.id);
    if (!row.failure_notified_at || r.op !== "provision") {
      await mail(ADMIN_TO, `Store ${r.op} failed: ${row.business_name || slug}`, box(`Store ${esc(r.op)} failed`, `<p>Store <b>${esc(slug)}</b>: ${esc(r.error)}</p><p>Retry from Admin → Stores, or check GitHub → ${REPO} → Actions.</p>`), `store-fail-${row.id}-${r.request || now}`);
      await db.from("hosted_stores").update({ failure_notified_at: now }).eq("id", row.id);
    }
    return { ok: true, recorded: "failure" };
  }
  if (r.op === "provision") {
    const upd: Record<string, unknown> = { url: row.domain_status === "connected" && row.url ? row.url : r.url || row.url, worker: r.worker, last_error: null, failure_notified_at: null };
    if (["provisioning", "failed", "queued"].includes(row.status)) upd.status = "active";
    if (r.setupLink) upd.setup_link = r.setupLink;
    await db.from("hosted_stores").update(upd).eq("id", row.id);
    if (r.setupLink && !row.setup_sent_at && row.owner_email) {
      const sent = await mail(row.owner_email, `Your online store is ready: ${row.business_name}`, box("Your online store is ready", `<p>Hi ${first(row.business_name)},</p><p>Your store <b>${esc(row.business_name)}</b> has been created. Open the link below to become its owner: enter your name and email, and we&rsquo;ll email you a sign-in code. Then the setup guide walks you through your store details, design, payments (Stripe), email and shipping.</p>${btn(r.setupLink, "Set up my store")}<p style="margin-top:18px;font-size:13px;color:#6b6585">Keep this link private: the first person to open it becomes the store owner. Your store address for now is <a href="${esc(r.url)}">${esc(String(r.url).replace("https://", ""))}</a>; you can connect your own domain later.</p>`), `store-ready-${row.id}`);
      if (sent) await db.from("hosted_stores").update({ setup_sent_at: now }).eq("id", row.id);
      await mail(ADMIN_TO, `Store created: ${row.business_name}`, box("Store created", `<p>Store <b>${esc(slug)}</b> for ${esc(row.business_name)} (${esc(row.owner_email)}) is live at ${esc(r.url)}. ${sent ? "The setup link was emailed to the customer." : "<b>The setup link email failed</b>: resend it from Admin → Stores."}</p>`), `store-ready-a-${row.id}`);
      await log(row, "store_created", { url: r.url });
    }
    return { ok: true };
  }
  if (r.op === "state") {
    await db.from("hosted_stores").update({ state: r.state, ...(r.state === "paused" ? { paused_at: row.paused_at || now } : { paused_at: null, paused_reason: null }), last_error: null }).eq("id", row.id);
    return { ok: true };
  }
  if (r.op === "domain") {
    const d = r.domain || {};
    const was = row.domain_status;
    const status = d.attached ? "connected" : "pending";
    await db.from("hosted_stores").update({ domain: d.name || row.domain, domain_status: status, domain_nameservers: d.nameservers || null, domain_checked_at: now, ...(d.attached ? { url: r.url } : {}), last_error: null }).eq("id", row.id);
    if (status === "pending" && was !== "pending" && row.owner_email) {
      const ns = (d.nameservers || []).map((n: string) => `<li><code>${esc(n)}</code></li>`).join("");
      await mail(row.owner_email, `One step to connect ${d.name} to your store`, box(`Connect ${esc(d.name)}`, `<p>Hi ${first(row.business_name)},</p><p>To put <b>${esc(row.business_name)}</b> on <b>${esc(d.name)}</b>, sign in where you bought the domain (your registrar) and change its <b>nameservers</b> to:</p><ul>${ns}</ul><p>Remove any other nameservers. It usually takes a few minutes and can take up to 24 hours. We check automatically and email you when your store is live on ${esc(d.name)}.</p><p style="font-size:13px;color:#6b6585">If you use email on this domain, tell us before switching so we can copy your email records over first.</p>`), `store-domain-ns-${row.id}-${d.name}`);
    }
    if (status === "connected" && was !== "connected" && row.owner_email) {
      await mail(row.owner_email, `${d.name} is live`, box(`Your store is live on ${esc(d.name)}`, `<p>Hi ${first(row.business_name)},</p><p><b>${esc(row.business_name)}</b> now opens at <a href="https://${esc(d.name)}">${esc(d.name)}</a>.</p><p>One quick step: in your store&rsquo;s admin, open <b>Setup → Payments</b> and press <b>Set up order notifications</b> again so Stripe uses your new address. If you set up email sending (Resend), add ${esc(d.name)} there too.</p>${btn(`https://${d.name}/admin/setup`, "Open Setup")}`), `store-domain-live-${row.id}-${d.name}`);
      await log(row, "store_domain_connected", { domain: d.name });
    }
    return { ok: true };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------- admin */

async function adminUser(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt || jwt.split(".").length !== 3) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  let aal = "";
  try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  const { data: p } = await db.from("profiles").select("role,email").eq("id", u.user.id).maybeSingle();
  return p?.role === "admin" && aal === "aal2" ? { id: u.user.id, email: p.email || u.user.email } : null;
}

async function adminAction(b: any, who: { email: string }) {
  if (b.action === "admin_list") {
    const { data } = await db.from("hosted_stores").select("*, clients(business_name,email), service_orders(status,stripe_subscription_id,price)").order("created_at", { ascending: false }).limit(500);
    return { ok: true, stores: data || [] };
  }
  if (b.action === "admin_create") {
    const name = String(b.business_name || "").trim().slice(0, 60);
    const email = String(b.owner_email || "").trim().toLowerCase();
    if (name.length < 2) throw new Error("Enter the store or business name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error("Enter the owner's email address.");
    const slug = b.slug && /^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$/.test(b.slug) ? b.slug : await uniqueSlug(name);
    const { data: taken } = await db.from("hosted_stores").select("id").eq("slug", slug).maybeSingle();
    if (taken) throw new Error(`The store id ${slug} is already used.`);
    const { data: row, error } = await db.from("hosted_stores").insert({ slug, business_name: name, owner_email: email, client_id: b.client_id || null, status: "provisioning", comped: true, notes: `Created by ${who.email}${b.note ? ": " + String(b.note).slice(0, 300) : ""}` }).select("*").single();
    if (error) throw new Error(error.message);
    await dispatch(row, "provision");
    await log(row, "store_provisioning", { by: who.email, manual: true });
    return { ok: true, slug };
  }
  if (b.action === "admin_update_all") {
    const token = Deno.env.get("GITHUB_TOKEN");
    const r = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, { method: "POST", headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" }, body: JSON.stringify({ event_type: "update-all-stores" }) });
    if (r.status !== 204) throw new Error(`GitHub refused the request (${r.status})`);
    return { ok: true };
  }
  const { data: row } = await db.from("hosted_stores").select("*").eq("id", String(b.id || "")).maybeSingle();
  if (!row) throw new Error("Store not found.");
  switch (b.action) {
    case "admin_provision":
      if (row.status === "failed" || row.status === "queued") await db.from("hosted_stores").update({ status: "provisioning", failure_notified_at: null }).eq("id", row.id);
      await dispatch(row, "provision");
      return { ok: true };
    case "admin_pause":
      await db.from("hosted_stores").update({ status: "paused", paused_reason: "manual", paused_at: new Date().toISOString() }).eq("id", row.id);
      await dispatch(row, "pause");
      await log(row, "store_paused", { reason: "manual", by: who.email });
      return { ok: true };
    case "admin_reopen":
      await db.from("hosted_stores").update({ status: row.past_due_since ? "past_due" : "active", paused_reason: null }).eq("id", row.id);
      await dispatch(row, "reopen");
      await log(row, "store_reopened", { reason: "manual", by: who.email });
      return { ok: true };
    case "admin_domain": {
      const d = String(b.domain || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
      if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d)) throw new Error("Enter a domain like bloomandthread.com");
      await db.from("hosted_stores").update({ domain: d, domain_status: null, domain_nameservers: null, domain_requested_at: new Date().toISOString(), domain_checked_at: new Date().toISOString() }).eq("id", row.id);
      await dispatch({ ...row, domain: d }, "domain", { domain: d });
      return { ok: true };
    }
    case "admin_resend_link": {
      if (!row.setup_link) throw new Error("This store has no setup link on file (it was created before links were recorded, or by hand).");
      const to = String(b.to || row.owner_email || "").trim().toLowerCase();
      const sent = await mail(to, `Your online store setup link: ${row.business_name}`, box("Your store setup link", `<p>Hi,</p><p>Here&rsquo;s the link to become the owner of <b>${esc(row.business_name)}</b> and finish setting it up. If someone has already used it, sign in at your store&rsquo;s staff page instead.</p>${btn(row.setup_link, "Set up my store")}<p style="font-size:13px;color:#6b6585">Keep this link private: the first person to open it becomes the store owner.</p>`), `store-link-${row.id}-${Date.now()}`);
      if (!sent) throw new Error("The email couldn't be sent.");
      await db.from("hosted_stores").update({ setup_sent_at: new Date().toISOString() }).eq("id", row.id);
      return { ok: true };
    }
    case "admin_note":
      await db.from("hosted_stores").update({ notes: String(b.notes || "").slice(0, 2000), owner_email: b.owner_email ? String(b.owner_email).toLowerCase() : row.owner_email }).eq("id", row.id);
      return { ok: true };
  }
  throw new Error("Unknown action.");
}

/* ------------------------------------------------------------------- serve */

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {};
  try { b = await req.json(); } catch { /* */ }
  try {
    if (b.action === "report") {
      if (!(await fromStorefrontWorkflow(req))) return json({ error: "Not allowed" }, 401);
      return json(await report(b.result));
    }
    if (["order_paid", "order_cancelled", "sweep"].includes(b.action)) {
      if (!(await isCron(req))) return json({ error: "Not allowed" }, 401);
      if (b.action === "order_paid") return json(await orderPaid(String(b.order_id || "")));
      if (b.action === "order_cancelled") return json(await orderCancelled(String(b.order_id || "")));
      return json(await sweep());
    }
    if (String(b.action || "").startsWith("admin_")) {
      const who = await adminUser(req);
      if (!who) return json({ error: "Admins only (sign in with 2-step verification)." }, 403);
      return json(await adminAction(b, who));
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 400);
  }
});
