// PayPal webhook: records payments and enforces plan rules automatically.
//  - Subscription cancelled / suspended / expired / payment failed during the term -> site suspended
//  - Subscription activated or a payment completes -> site restored (only if it was suspended for payment)
//  - Payment dispute opened -> logged for review (the Terms allow suspension)
// Every event is verified with PayPal before anything changes.
import { admin, json, updateRepoConfig } from "./shared.ts";

const PP = Deno.env.get("PAYPAL_API") || "https://api-m.paypal.com";

async function verify(req: Request, raw: string) {
  const id = Deno.env.get("PAYPAL_CLIENT_ID"), secret = Deno.env.get("PAYPAL_CLIENT_SECRET"), hook = Deno.env.get("PAYPAL_WEBHOOK_ID");
  if (!id || !secret || !hook) return { ok: false, why: "PayPal secrets not configured" };
  const tok = await fetch(`${PP}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: "Basic " + btoa(`${id}:${secret}`), "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  }).then((r) => r.json());
  if (!tok.access_token) return { ok: false, why: "PayPal auth failed" };
  const h = (n: string) => req.headers.get(n) || "";
  const res = await fetch(`${PP}/v1/notifications/verify-webhook-signature`, {
    method: "POST",
    headers: { Authorization: `Bearer ${tok.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      auth_algo: h("paypal-auth-algo"), cert_url: h("paypal-cert-url"), transmission_id: h("paypal-transmission-id"),
      transmission_sig: h("paypal-transmission-sig"), transmission_time: h("paypal-transmission-time"),
      webhook_id: hook, webhook_event: JSON.parse(raw),
    }),
  }).then((r) => r.json());
  return { ok: res.verification_status === "SUCCESS", why: res.verification_status };
}

const BAD = ["BILLING.SUBSCRIPTION.CANCELLED", "BILLING.SUBSCRIPTION.SUSPENDED", "BILLING.SUBSCRIPTION.EXPIRED", "BILLING.SUBSCRIPTION.PAYMENT.FAILED"];
const GOOD = ["BILLING.SUBSCRIPTION.ACTIVATED", "BILLING.SUBSCRIPTION.RE-ACTIVATED", "PAYMENT.SALE.COMPLETED"];

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const raw = await req.text();
  const v = await verify(req, raw);
  if (!v.ok) return json({ error: "Unverified", detail: v.why }, 401);

  const ev = JSON.parse(raw), r = ev.resource || {}, type: string = ev.event_type;
  const db = admin();
  const subId: string | undefined = type.startsWith("BILLING.SUBSCRIPTION") ? r.id : r.billing_agreement_id;
  const customId: string = r.custom_id || r.custom || "";

  // find the site: by subscription id first, then by business name in custom_id ("DS-ref | Business")
  let site: any = null;
  if (subId) site = (await db.from("sites").select("*").eq("paypal_subscription_id", subId).maybeSingle()).data;
  const parts = customId.split("|").map((x: string) => x.trim());
  const invRef = parts[2] || "";
  if (!site && parts.length > 1) {
    const biz = parts[1];
    const { data: c } = await db.from("clients").select("id").ilike("business_name", biz).maybeSingle();
    if (c) site = (await db.from("sites").select("*").eq("client_id", c.id).order("created_at").limit(1).maybeSingle()).data;
    if (site && subId && !site.paypal_subscription_id) {
      await db.from("sites").update({ paypal_subscription_id: subId }).eq("id", site.id);
    }
  }

  const amount = r.amount?.value ?? r.amount?.total ?? r.billing_info?.last_payment?.amount?.value ?? null;
  await db.from("payments").upsert({
    client_id: site?.client_id ?? null, site_id: site?.id ?? null, source: "paypal", event_type: type,
    paypal_id: ev.id, amount, status: r.status || r.state || null, raw: ev,
  }, { onConflict: "source,paypal_id,event_type", ignoreDuplicates: true });

  // website payment for a specific invoice (custom_id "ref | Business | DS-2026-0001") -> mark it paid
  if (type === "PAYMENT.CAPTURE.COMPLETED" && /^DS-\d{4}-\d+$/i.test(invRef)) {
    const { data: inv } = await db.from("invoices").select("id,client_id,total,status").ilike("number", invRef).maybeSingle();
    if (inv && inv.status === "due" && Number(amount) >= Number(inv.total) - 0.01) {
      await db.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", inv.id);
      await db.from("payments").update({ invoice_id: inv.id, client_id: inv.client_id }).eq("paypal_id", ev.id).eq("event_type", type);
      await db.from("activity").insert({ client_id: inv.client_id, action: "invoice_paid_online", detail: { invoice: invRef, amount } });
    }
  }
  if (!site) return json({ ok: true, matched: false });
  const log = (action: string, detail: unknown) =>
    db.from("activity").insert({ client_id: site.client_id, site_id: site.id, action, detail });

  if (BAD.includes(type)) {
    const status = type.split(".").pop()!.toLowerCase().replace("payment.failed", "payment_failed");
    const inTerm = !site.term_end || new Date(site.term_end) > new Date();
    await db.from("sites").update({ subscription_status: type.endsWith("FAILED") ? "payment_failed" : status }).eq("id", site.id);
    if (inTerm && site.status === "live") {
      const gh = await updateRepoConfig(site.repo, { suspended: true, suspendedMessage: "This website is temporarily unavailable." }, "Auto-suspend: subscription " + status);
      await db.from("sites").update({ status: "suspended", suspended_reason: "payment", suspended_at: new Date().toISOString() }).eq("id", site.id);
      await log("auto_suspend", { event: type, github: gh });
    }
  } else if (GOOD.includes(type)) {
    await db.from("sites").update({ subscription_status: "active" }).eq("id", site.id);
    if (site.status === "suspended" && site.suspended_reason === "payment") {
      const gh = await updateRepoConfig(site.repo, { suspended: false, suspendedMessage: "" }, "Auto-restore: payment received");
      await db.from("sites").update({ status: "live", suspended_reason: null, suspended_at: null }).eq("id", site.id);
      await log("auto_restore", { event: type, github: gh });
    }
  } else if (type.startsWith("CUSTOMER.DISPUTE")) {
    await log("payment_dispute", { event: type, dispute_id: r.dispute_id, reason: r.reason, amount: r.dispute_amount });
  }
  return json({ ok: true, matched: true });
});
