// Optional autopay for monthly plans (PayPal subscriptions on the existing Care / Pro plans).
// actions: start  -> returns a PayPal approval link; first charge lands on the next invoice date (no double billing)
//          check  -> called when the client returns from PayPal; turns autopay on once PayPal says ACTIVE
//          cancel -> turns autopay off; the site stays online and goes back to monthly invoices
// Allowed: the client's owner, their "billing" team members, or an admin (with two-step verification).
import { admin, cors, json } from "./mini.ts";

const PP = Deno.env.get("PAYPAL_API") || "https://api-m.paypal.com";
const PLANS: Record<string, string> = { care: "P-8EX61997VU772680CNMFGBNQ", pro: "P-8U941535L5075350SNMFGCNQ" };
const PORTAL = "https://websites.datasparktech.com/portal/";

async function token() {
  const id = Deno.env.get("PAYPAL_CLIENT_ID"), secret = Deno.env.get("PAYPAL_CLIENT_SECRET");
  if (!id || !secret) throw new Error("PayPal is not configured");
  const t = await fetch(`${PP}/v1/oauth2/token`, { method: "POST", headers: { Authorization: "Basic " + btoa(`${id}:${secret}`), "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" }).then((r) => r.json());
  if (!t.access_token) throw new Error("PayPal sign-in failed");
  return t.access_token as string;
}
const pp = async (tok: string, path: string, init: RequestInit = {}) => {
  const r = await fetch(PP + path, { ...init, headers: { Authorization: `Bearer ${tok}`, "Content-Type": "application/json", Accept: "application/json", ...(init.headers || {}) } });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const db = admin();
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Please sign in again." }, 401);
    const b = await req.json().catch(() => ({}));
    const { data: site } = await db.from("sites").select("*").eq("id", String(b.site_id || "")).maybeSingle();
    if (!site) return json({ error: "Website not found" }, 404);
    const { data: client } = await db.from("clients").select("id,business_name,email,owner_user").eq("id", site.client_id).single();
    const { data: prof } = await db.from("profiles").select("role,email").eq("id", u.user.id).single();
    let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
    let allowed = (prof?.role === "admin" && aal === "aal2") || client?.owner_user === u.user.id;
    if (!allowed) {
      const { data: m } = await db.from("client_members").select("role").eq("client_id", site.client_id).eq("user_id", u.user.id).maybeSingle();
      allowed = m?.role === "billing";
    }
    if (!allowed) return json({ error: "Only the account owner or a billing team member can change autopay." }, 403);
    const action = String(b.action || "");
    const tok = await token();

    if (action === "start") {
      if (!PLANS[site.plan]) return json({ error: "Autopay is for monthly plans (Care or Pro)." }, 400);
      if (site.autopay && site.subscription_status === "active") return json({ error: "Autopay is already on." }, 400);
      if (!site.autopay && site.paypal_subscription_id && site.subscription_status === "active") return json({ error: "This plan is already paid automatically through PayPal." }, 400);
      // the monthly billing schedule for this site
      let { data: parent } = await db.from("invoices").select("*").eq("site_id", site.id).eq("recurring", "monthly").neq("status", "void").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!parent) parent = (await db.from("invoices").select("*").eq("client_id", site.client_id).is("site_id", null).eq("recurring", "monthly").neq("status", "void").order("created_at", { ascending: false }).limit(1).maybeSingle()).data;
      if (!parent || !parent.next_issue_date) return json({ error: "Autopay becomes available once your monthly billing has started. Open a request if you need help." }, 400);
      // the PayPal plan price must match this client's monthly total
      const plan = await pp(tok, `/v1/billing/plans/${PLANS[site.plan]}`);
      if (!plan.ok) return json({ error: "Couldn't load the PayPal plan. Please try again later." }, 502);
      const cyc = (plan.j.billing_cycles || []).find((c: any) => c.tenure_type === "REGULAR") || (plan.j.billing_cycles || [])[0];
      const price = Number(cyc?.pricing_scheme?.fixed_price?.value || 0), pct = Number(plan.j.taxes?.percentage || 0);
      const planTotal = plan.j.taxes?.inclusive ? price : Math.round(price * (1 + pct / 100) * 100) / 100;
      const myTotal = Math.round((Number(parent.amount) + Number(parent.tax || 0)) * 100) / 100;
      if (Math.abs(planTotal - myTotal) > 0.02) return json({ error: `Your plan has custom pricing (${"$" + myTotal.toFixed(2)}/month), so autopay needs a quick manual setup. Open a request and we'll set it up for you.` }, 400);

      // first automatic charge = next invoice date, at noon Central (after the daily invoice run)
      const tomorrow = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
      const first = parent.next_issue_date > tomorrow ? parent.next_issue_date : tomorrow;
      const sub = await pp(tok, "/v1/billing/subscriptions", {
        method: "POST", headers: { "PayPal-Request-Id": `autopay-${site.id}-${first}-${Date.now()}` },
        body: JSON.stringify({
          plan_id: PLANS[site.plan], start_time: `${first}T18:00:00Z`,
          custom_id: `autopay | ${client!.business_name} | ${site.id}`.slice(0, 127),
          subscriber: { email_address: (prof?.role === "admin" ? client!.email : u.user.email) || undefined },
          application_context: { brand_name: "DataSpark Tech LLC", shipping_preference: "NO_SHIPPING", user_action: "SUBSCRIBE_NOW",
            return_url: `${PORTAL}?autopay=done#billing`, cancel_url: `${PORTAL}?autopay=cancelled#billing` },
        }),
      });
      if (!sub.ok) return json({ error: "PayPal couldn't start autopay: " + (sub.j.details?.[0]?.description || sub.j.message || sub.status) }, 502);
      const link = (sub.j.links || []).find((l: any) => l.rel === "approve")?.href;
      await db.from("sites").update({ paypal_subscription_id: sub.j.id, subscription_status: "approval_pending", autopay: false }).eq("id", site.id);
      await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, actor: u.user.id, action: "autopay_started", detail: { subscription: sub.j.id, first_charge: first } });
      return json({ ok: true, approve_url: link, first_charge: first });
    }

    if (action === "check") {
      if (!site.paypal_subscription_id) return json({ ok: true, autopay: !!site.autopay, status: site.subscription_status });
      const s = await pp(tok, `/v1/billing/subscriptions/${site.paypal_subscription_id}`);
      if (s.ok && s.j.status === "ACTIVE" && !(site.autopay && site.subscription_status === "active")) {
        await db.from("sites").update({ autopay: true, subscription_status: "active", autopay_since: new Date().toISOString() }).eq("id", site.id);
        await db.rpc("queue_client_email", { p_client: site.client_id, p_kind: "autopay_on", p_data: { plan: site.plan === "pro" ? "Pro" : "Care", first: (s.j.billing_info?.next_billing_time || "").slice(0, 10) || null }, p_key: "apon:" + site.paypal_subscription_id });
        await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, actor: u.user.id, action: "autopay_on", detail: { subscription: site.paypal_subscription_id } });
        return json({ ok: true, autopay: true, status: "active" });
      }
      return json({ ok: true, autopay: !!site.autopay, status: s.j.status || site.subscription_status });
    }

    if (action === "cancel") {
      const subId = site.paypal_subscription_id;
      if (!site.autopay && site.subscription_status !== "approval_pending") return json({ error: "Autopay isn't on for this website." }, 400);
      const wasOn = site.autopay;
      // detach first, so PayPal's "cancelled" event can never suspend the site
      await db.from("sites").update({ autopay: false, paypal_subscription_id: null, subscription_status: "autopay_off" }).eq("id", site.id);
      if (subId) await pp(tok, `/v1/billing/subscriptions/${subId}/cancel`, { method: "POST", body: JSON.stringify({ reason: "Autopay turned off in the DataSpark client portal" }) });
      if (wasOn) await db.rpc("queue_client_email", { p_client: site.client_id, p_kind: "autopay_off", p_data: {}, p_key: "apoff:" + (subId || site.id) });
      await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, actor: u.user.id, action: "autopay_off", detail: { subscription: subId } });
      return json({ ok: true, autopay: false });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
