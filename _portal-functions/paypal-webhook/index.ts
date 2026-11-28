// PayPal webhook: records payments and enforces plan rules automatically.
//  - Subscription cancelled / suspended / expired / payment failed during the term -> site suspended
//  - Subscription activated or a payment completes -> site restored (only if it was suspended for payment)
//  - Payment dispute opened -> logged for review (the Terms allow suspension)
//  - Optional autopay (turned on in the client portal) never suspends: it falls back to monthly invoices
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
  if (!site && parts.length > 1 && parts[0] !== "autopay") {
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
  const mail = (kind: string, data: unknown, key: string) =>
    db.rpc("queue_client_email", { p_client: site.client_id, p_kind: kind, p_data: data, p_key: key });

  // ---- optional autopay (turned on from the client portal): never suspends; falls back to invoices ----
  if (site.autopay || site.subscription_status === "approval_pending") {
    if (type === "BILLING.SUBSCRIPTION.ACTIVATED" || type === "BILLING.SUBSCRIPTION.RE-ACTIVATED") {
      await db.from("sites").update({ autopay: true, subscription_status: "active", autopay_since: site.autopay_since || new Date().toISOString() }).eq("id", site.id);
      await mail("autopay_on", { plan: site.plan === "pro" ? "Pro" : "Care", first: (r.billing_info?.next_billing_time || r.start_time || "").slice(0, 10) || null }, "apon:" + subId);
      await log("autopay_on", { subscription: subId });
    } else if (type === "PAYMENT.SALE.COMPLETED") {
      await db.from("sites").update({ subscription_status: "active" }).eq("id", site.id);
      // pay the oldest open monthly invoice for this site; if PayPal charged before the invoice exists, record a paid one
      const { data: open } = await db.from("invoices").select("id,total,number").eq("site_id", site.id).eq("status", "due").eq("source", "recurring").order("due_date").limit(1).maybeSingle();
      let invId = open?.id;
      if (open && Number(amount) >= Number(open.total) - 0.02) {
        await db.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("id", open.id);
      } else if (!open) {
        const { data: parent } = await db.from("invoices").select("*").eq("site_id", site.id).eq("recurring", "monthly").neq("status", "void").order("created_at", { ascending: false }).limit(1).maybeSingle();
        const total = Number(amount || 0), tax = parent ? Number(parent.tax || 0) : Math.round(total / 1.066 * 0.066 * 100) / 100;
        const { data: ni } = await db.from("invoices").insert({ client_id: site.client_id, site_id: site.id, description: parent?.description || "Monthly website plan (autopay)",
          amount: Math.round((total - tax) * 100) / 100, tax, due_date: new Date().toISOString().slice(0, 10), status: "paid", paid_at: new Date().toISOString(), source: "autopay", recurring_parent: parent?.id || null }).select("id,number,description,total,paid_at").single();
        if (ni) { invId = ni.id; await mail("receipt", { number: ni.number, description: ni.description, total: ni.total, paid_at: ni.paid_at, autopay: true }, "paid:" + ni.id); }
        // the next scheduled invoice was effectively paid early: push the schedule forward one month
        if (parent?.next_issue_date && new Date(parent.next_issue_date + "T12:00:00").getTime() - Date.now() < 5 * 864e5) {
          const n = new Date(parent.next_issue_date + "T12:00:00"); n.setMonth(n.getMonth() + 1);
          await db.from("invoices").update({ next_issue_date: n.toISOString().slice(0, 10) }).eq("id", parent.id);
        }
      }
      if (invId) await db.from("payments").update({ invoice_id: invId }).eq("paypal_id", ev.id).eq("event_type", type);
      if (site.status === "suspended" && site.suspended_reason === "payment") {
        const gh = await updateRepoConfig(site.repo, { suspended: false, suspendedMessage: "" }, "Auto-restore: autopay payment received");
        await db.from("sites").update({ status: "live", suspended_reason: null, suspended_at: null }).eq("id", site.id);
        await log("auto_restore", { event: type, github: gh });
      }
    } else if (type === "BILLING.SUBSCRIPTION.PAYMENT.FAILED") {
      await db.from("sites").update({ subscription_status: "payment_failed" }).eq("id", site.id);
      await mail("autopay_failed", {}, "apfail:" + subId + ":" + new Date().toISOString().slice(0, 10));
      await log("autopay_payment_failed", { subscription: subId });
    } else if (["BILLING.SUBSCRIPTION.CANCELLED", "BILLING.SUBSCRIPTION.SUSPENDED", "BILLING.SUBSCRIPTION.EXPIRED"].includes(type)) {
      const wasOn = site.autopay;
      await db.from("sites").update({ autopay: false, paypal_subscription_id: null, subscription_status: "autopay_off" }).eq("id", site.id);
      if (wasOn) await mail("autopay_off", {}, "apoff:" + subId);
      await log("autopay_off", { event: type, subscription: subId });
    }
    return json({ ok: true, matched: true, autopay: true });
  }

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
