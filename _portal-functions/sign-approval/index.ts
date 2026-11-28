// Client approves their preview and e-signs: records signer, time, IP and browser as evidence.
import { admin, cors, json } from "./mini.ts";

const PLAN: Record<string, string> = {
  starter: "Starter website - $350 one-time + 6.6% Texas sales tax",
  care: "Care plan - $39/month + 6.6% Texas sales tax, 12-month minimum term",
  pro: "Pro plan - $59/month + 6.6% Texas sales tax, 12-month minimum term",
};
const TERMS_VERSION = "T&C November 27, 2026";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = admin();
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return json({ error: "Please sign in again." }, 401);

  let b: any;
  try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const name = String(b.signer_name || "").trim().slice(0, 120);
  const title = String(b.signer_title || "").trim().slice(0, 80);
  const acc = b.accepted || {};
  if (name.length < 3) return json({ error: "Type your full legal name to sign." }, 400);
  if (!acc.terms || !acc.no_refund || !acc.payment_first || (b.plan !== "starter" && !acc.minimum_term)) return json({ error: "Please tick every box to approve." }, 400);

  const { data: site } = await db.from("sites").select("*, clients(*)").eq("id", b.site_id).single();
  if (!site || site.clients?.owner_user !== u.user.id) return json({ error: "Website not found." }, 404);
  if (site.status !== "preview") return json({ error: "This website is not waiting for approval." }, 409);
  const plan = ["starter", "care", "pro"].includes(b.plan) ? b.plan : site.plan;

  const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
  const { data: ap, error } = await db.from("approvals").insert({
    client_id: site.client_id, site_id: site.id, user_id: u.user.id, user_email: u.user.email,
    plan, price_text: PLAN[plan], terms_version: TERMS_VERSION, signer_name: name, signer_title: title || null,
    accepted: { ...acc, statement: "I approve my website preview and agree to the DataSpark Tech LLC Terms & Conditions and Client Service Agreement." },
    ip, user_agent: (req.headers.get("user-agent") || "").slice(0, 400),
  }).select().single();
  if (error) return json({ error: error.message }, 500);

  await db.from("sites").update({ status: "awaiting_payment", plan }).eq("id", site.id);
  await db.from("clients").update({ agreement_signed_on: new Date().toISOString().slice(0, 10), status: "active" }).eq("id", site.client_id);
  await db.from("activity").insert({ client_id: site.client_id, site_id: site.id, actor: u.user.id, action: "preview_approved_signed", detail: { signer: name, plan, ip } });
  return json({ ok: true, approval: { id: ap.id, signed_at: ap.signed_at, plan, price_text: PLAN[plan] } });
});
