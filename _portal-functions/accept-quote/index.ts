// Client accepts (e-signs) or declines a quote. Accepting creates the invoice automatically.
import { admin, cors, json } from "./mini.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = admin();
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return json({ error: "Please sign in again." }, 401);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const { data: qt } = await db.from("quotes").select("*, clients(owner_user)").eq("id", b.quote_id).single();
  if (!qt) return json({ error: "Quote not found" }, 404);
  const { data: mem } = await db.from("client_members").select("id").eq("client_id", qt.client_id).eq("user_id", u.user.id).maybeSingle();
  if (qt.clients?.owner_user !== u.user.id && !mem) return json({ error: "Quote not found" }, 404);
  if (qt.status !== "sent") return json({ error: "This quote is " + qt.status + "." }, 409);
  if (qt.valid_until && qt.valid_until < new Date().toISOString().slice(0, 10)) { await db.from("quotes").update({ status: "expired" }).eq("id", qt.id); return json({ error: "This quote has expired. Please ask us for a new one." }, 409); }
  if (b.action === "decline") {
    await db.from("quotes").update({ status: "declined", decline_reason: String(b.reason || "").slice(0, 500) || null }).eq("id", qt.id);
    await db.from("activity").insert({ client_id: qt.client_id, site_id: qt.site_id, actor: u.user.id, action: "quote_declined", detail: { number: qt.number } });
    return json({ ok: true });
  }
  const name = String(b.name || "").trim().slice(0, 120);
  if (name.length < 3 || !b.agree) return json({ error: "Type your full name and tick the box to accept." }, 400);
  const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || null;
  const { data: inv, error } = await db.from("invoices").insert({ client_id: qt.client_id, site_id: qt.site_id, description: qt.title + " (" + qt.number + ")", amount: qt.subtotal, tax: qt.tax, due_date: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), source: "quote" }).select().single();
  if (error) return json({ error: error.message }, 500);
  await db.from("quotes").update({ status: "accepted", accepted_name: name, accepted_at: new Date().toISOString(), accepted_ip: ip, accepted_ua: (req.headers.get("user-agent") || "").slice(0, 400), invoice_id: inv.id }).eq("id", qt.id);
  await db.from("activity").insert({ client_id: qt.client_id, site_id: qt.site_id, actor: u.user.id, action: "quote_accepted_signed", detail: { number: qt.number, signer: name, ip } });
  return json({ ok: true, invoice: { number: inv.number, total: inv.total } });
});
