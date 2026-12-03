// Invoices and receipts for every payment.
// - issue (internal, service key) / sync (timer, every 5 minutes): turns each Stripe charge into a paid invoice with the exact
//   line items, discount, tax and payment method from Stripe. The invoice trigger then emails the receipt (PDF attached by
//   send-emails). One document per charge (invoices.stripe_ref is unique), so running twice is safe.
// - pdf (signed in): the invoice or receipt PDF, for the client who owns it or an admin.
// - resend (admin): email the receipt (or the open invoice) again.
import { admin, cors, json, isCron, denied } from "./mini.ts";
import { stripe } from "./stripe.ts";
import { loadDoc, renderPdf, fileName, type Item } from "./doc.ts";

const db = admin();
const r2 = (n: number) => Math.round(n * 100) / 100;
const TAX_RE = /sales tax/i;
const BRANDS: Record<string, string> = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", diners: "Diners Club", jcb: "JCB", unionpay: "UnionPay" };

function methodLabel(ch: any): string | null {
  const d = ch?.payment_method_details; if (!d) return null;
  if (d.type === "card" && d.card) {
    const c = `${BRANDS[d.card.brand] || String(d.card.brand || "Card").replace(/^\w/, (x: string) => x.toUpperCase())} ending ${d.card.last4}`;
    const w = d.card.wallet?.type; return w === "apple_pay" ? `Apple Pay (${c})` : w === "google_pay" ? `Google Pay (${c})` : c;
  }
  return ({ link: "Link", cashapp: "Cash App Pay", amazon_pay: "Amazon Pay", klarna: "Klarna", us_bank_account: `Bank account${d.us_bank_account?.last4 ? " ending " + d.us_bank_account.last4 : ""}` } as Record<string, string>)[d.type] || d.type;
}
function addressLines(a: any): string[] {
  if (!a || !a.line1) return [];
  return [a.line1, a.line2, [a.city, [a.state, a.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", "), a.country && a.country !== "US" ? a.country : ""].filter(Boolean);
}
const fmtDay = (t: number) => new Date(t * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
// "1 × Care Plan (at $39.00 / month)" -> "Care Plan"
const cleanDesc = (s: string) => String(s || "").replace(/^\d+\s*[×x]\s*/, "").replace(/\s*\(at \$[^)]*\)\s*$/, "").trim();

async function findClient(o: { client_id?: string; hosting_id?: string; customer?: string; email?: string; payClient?: string | null }) {
  if (o.client_id) { const { data } = await db.from("clients").select("id").eq("id", o.client_id).maybeSingle(); if (data) return data.id as string; }
  if (o.payClient) return o.payClient;
  if (o.hosting_id) { const { data } = await db.from("hosting_accounts").select("client_id").eq("id", o.hosting_id).maybeSingle(); if (data?.client_id) return data.client_id as string; }
  if (o.customer) { const { data } = await db.from("clients").select("id").eq("stripe_customer_id", o.customer).limit(1); if (data?.[0]) return data[0].id as string; }
  if (o.email) { const { data } = await db.from("clients").select("id").ilike("email", o.email).limit(1); if (data?.[0]) return data[0].id as string; }
  return null;
}
async function payRows(refs: string[]) {
  const { data } = await db.from("payments").select("id,client_id,site_id,invoice_id").eq("source", "stripe").in("paypal_id", refs.filter(Boolean));
  return data || [];
}
async function link(invoiceId: string, refs: string[]) {
  await db.from("payments").update({ invoice_id: invoiceId }).eq("source", "stripe").in("paypal_id", refs.filter(Boolean)).is("invoice_id", null);
}
// An invoice we issued earlier was paid through Stripe: add the payment details to it (its receipt is sent by the trigger).
async function enrich(invoiceId: string, f: { method: string | null; ref: string; bill: any; paid: string }) {
  const { data: inv } = await db.from("invoices").select("id,stripe_ref,bill_to,payment_method,status,paid_at").eq("id", invoiceId).maybeSingle();
  if (!inv) return null;
  const { data: clash } = await db.from("invoices").select("id").eq("stripe_ref", f.ref).neq("id", inv.id).maybeSingle();
  await db.from("invoices").update({ payment_method: inv.payment_method || f.method, stripe_ref: inv.stripe_ref || (clash ? null : f.ref), bill_to: inv.bill_to || f.bill, paid_at: inv.paid_at || f.paid }).eq("id", inv.id);
  return inv.id as string;
}
async function save(row: Record<string, unknown>, refs: string[]) {
  const { data: ex } = await db.from("invoices").select("id").eq("stripe_ref", row.stripe_ref).maybeSingle();
  if (ex) { await link(ex.id, refs); return { id: ex.id, existed: true }; }
  const { data, error } = await db.from("invoices").upsert(row, { onConflict: "stripe_ref", ignoreDuplicates: true }).select("id").maybeSingle();
  if (error) throw error;
  const id = data?.id || (await db.from("invoices").select("id").eq("stripe_ref", row.stripe_ref).single()).data?.id;
  if (id) await link(id, refs);
  return { id, existed: !data };
}

// ---- Checkout session (one-time payments; subscription checkouts are handled through their first Stripe invoice)
async function fromSession(id: string) {
  const s = await stripe("GET", `/checkout/sessions/${id}`, { expand: ["payment_intent.latest_charge"] });
  if (s.mode === "subscription") {
    if (!s.invoice) return { skipped: "subscription not invoiced yet" };
    const r: any = await fromInvoice(typeof s.invoice === "string" ? s.invoice : s.invoice.id);
    if (r?.id || r?.invoice_id) await link(r.id || r.invoice_id, [s.id]); // the checkout's own payment row points at the same document
    return r;
  }
  if (s.status !== "complete" || !["paid", "no_payment_required"].includes(s.payment_status) || !(s.amount_total > 0)) return { skipped: "not paid" };
  const m = s.metadata || {}, pi = s.payment_intent && typeof s.payment_intent === "object" ? s.payment_intent : null, ch = pi?.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
  const refs = [s.id, pi?.id].filter(Boolean) as string[];
  const pays = await payRows(refs);
  const cd = s.customer_details || {};
  const bill = { name: cd.name || undefined, business: m.business || cd.business_name || undefined, email: cd.email || undefined, address: addressLines(cd.address) };
  const paid = new Date((ch?.created || s.created) * 1000).toISOString(), method = methodLabel(ch);
  const existing = m.invoice_id || pays.find((p: any) => p.invoice_id)?.invoice_id;
  if (existing) { const iid = await enrich(existing, { method, ref: s.id, bill, paid }); if (iid) await link(iid, refs); return { invoice_id: iid, enriched: true }; }
  const li = await stripe("GET", `/checkout/sessions/${s.id}/line_items`, { limit: 100 });
  const items: Item[] = []; let tax = 0, discount = 0;
  for (const l of li.data || []) {
    const qty = Number(l.quantity || 1), sub = (l.amount_subtotal || 0) / 100, dis = (l.amount_discount || 0) / 100;
    if (TAX_RE.test(l.description || "")) { tax += (l.amount_total || 0) / 100; continue; }
    items.push({ desc: cleanDesc(l.description) || "Services", qty, unit: r2(l.price?.unit_amount != null ? l.price.unit_amount / 100 : sub / qty), amount: sub });
    discount += dis;
  }
  tax = r2(tax); discount = r2(discount);
  const total = r2((s.amount_total || 0) / 100), amount = r2(total - tax);
  const client = await findClient({ client_id: m.client_id, hosting_id: m.hosting_id, customer: typeof s.customer === "string" ? s.customer : s.customer?.id, email: cd.email, payClient: pays.find((p: any) => p.client_id)?.client_id || null });
  return await save({ client_id: client, site_id: pays.find((p: any) => p.site_id)?.site_id || null, email: cd.email || null, bill_to: bill,
    description: String(m.desc || items.map((i) => i.desc).join(", ") || "Payment").slice(0, 500), items, discount, amount, tax,
    status: "paid", paid_at: paid, source: "stripe", stripe_ref: s.id, payment_method: method }, refs);
}

// ---- Stripe invoice (subscription first payments and renewals)
async function fromInvoice(id: string) {
  const inv = await stripe("GET", `/invoices/${id}`, { expand: ["charge", "lines.data.price.product"] });
  if (inv.status !== "paid" || !(inv.amount_paid > 0)) return { skipped: "not paid or $0" };
  if (!inv.subscription) return { skipped: "one-time invoice (its checkout session is the document)" };
  const ch = inv.charge && typeof inv.charge === "object" ? inv.charge : null;
  const refs = [inv.id, typeof inv.payment_intent === "string" ? inv.payment_intent : inv.payment_intent?.id].filter(Boolean) as string[];
  const pays = await payRows(refs);
  const m = { ...(inv.subscription_details?.metadata || {}), ...(inv.metadata || {}) };
  const bill = { name: inv.customer_name || undefined, business: m.business || undefined, email: inv.customer_email || undefined, address: addressLines(inv.customer_address) };
  const paid = new Date((inv.status_transitions?.paid_at || ch?.created || inv.created) * 1000).toISOString(), method = methodLabel(ch);
  const existing = pays.find((p: any) => p.invoice_id)?.invoice_id;
  if (existing) { const iid = await enrich(existing, { method, ref: inv.id, bill, paid }); if (iid) await link(iid, refs); return { invoice_id: iid, enriched: true }; }
  const items: Item[] = []; let tax = 0, discount = 0;
  for (const l of inv.lines?.data || []) {
    const qty = Number(l.quantity || 1), sub = (l.amount || 0) / 100, dis = (l.discount_amounts || []).reduce((a: number, d: any) => a + (d.amount || 0), 0) / 100;
    const name = (l.price?.product && typeof l.price.product === "object" ? l.price.product.name : "") || cleanDesc(l.description) || "Subscription";
    if (TAX_RE.test(name) || TAX_RE.test(l.description || "")) { tax += sub - dis; continue; }
    items.push({ desc: name, qty, unit: r2(l.price?.unit_amount != null ? l.price.unit_amount / 100 : sub / qty), amount: sub, period: l.period?.start && l.period?.end && l.period.end > l.period.start ? `${fmtDay(l.period.start)} - ${fmtDay(l.period.end)}` : undefined });
    discount += dis;
  }
  tax = r2(Math.max(0, tax)); discount = r2(discount);
  const total = r2(inv.amount_paid / 100), amount = r2(total - tax);
  const client = await findClient({ client_id: m.client_id, hosting_id: m.hosting_id, customer: typeof inv.customer === "string" ? inv.customer : inv.customer?.id, email: inv.customer_email, payClient: pays.find((p: any) => p.client_id)?.client_id || null });
  let site = pays.find((p: any) => p.site_id)?.site_id || m.site_id || null;
  if (!site && inv.subscription) { const { data } = await db.from("sites").select("id").eq("stripe_subscription_id", inv.subscription).maybeSingle(); site = data?.id || null; }
  const renewal = inv.billing_reason === "subscription_cycle";
  return await save({ client_id: client, site_id: site, email: inv.customer_email || null, bill_to: bill,
    description: String((m.desc ? String(m.desc).replace(/\s*\([^)]*\$[^)]*\)\s*$/, "") : items.map((i) => i.desc).join(", ")) + (renewal ? " (renewal)" : "")).slice(0, 500),
    items, discount, amount, tax, status: "paid", paid_at: paid, source: "stripe", stripe_ref: inv.id, payment_method: method }, refs);
}

// ---- off-session PaymentIntents (domain auto-renewals)
async function fromIntent(id: string) {
  const pi = await stripe("GET", `/payment_intents/${id}`, { expand: ["latest_charge"] });
  if (pi.status !== "succeeded" || !(pi.amount_received > 0)) return { skipped: "not paid" };
  if (pi.invoice) return fromInvoice(typeof pi.invoice === "string" ? pi.invoice : pi.invoice.id);
  const ch = pi.latest_charge && typeof pi.latest_charge === "object" ? pi.latest_charge : null;
  const pays = await payRows([pi.id]);
  const { data: p0 } = await db.from("payments").select("note").eq("source", "stripe").eq("paypal_id", pi.id).limit(1);
  const desc = String(pi.description || p0?.[0]?.note || "Payment").replace(/^DataSpark Tech LLC - /, "");
  const total = r2(pi.amount_received / 100), bd = ch?.billing_details || {};
  const client = await findClient({ client_id: pi.metadata?.client_id, customer: typeof pi.customer === "string" ? pi.customer : pi.customer?.id, email: bd.email || pi.receipt_email, payClient: pays.find((p: any) => p.client_id)?.client_id || null });
  return await save({ client_id: client, site_id: null, email: bd.email || pi.receipt_email || null, bill_to: { name: bd.name || undefined, email: bd.email || pi.receipt_email || undefined, address: addressLines(bd.address) },
    description: desc.slice(0, 500), items: [{ desc, qty: 1, unit: total, amount: total }], discount: 0, amount: total, tax: 0,
    status: "paid", paid_at: new Date((ch?.created || pi.created) * 1000).toISOString(), source: "stripe", stripe_ref: pi.id, payment_method: methodLabel(ch) }, [pi.id]);
}

export async function issue(ref: string): Promise<any> {
  if (/^cs_/.test(ref)) return fromSession(ref);
  if (/^in_/.test(ref)) return fromInvoice(ref);
  if (/^pi_/.test(ref)) return fromIntent(ref);
  return { skipped: "unknown reference" };
}

async function who(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt || jwt.split(".").length !== 3) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).maybeSingle();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  return { id: u.user.id, isAdmin: prof?.role === "admin" && aal === "aal2" };
}
async function mayView(w: { id: string; isAdmin: boolean }, clientId: string | null) {
  if (w.isAdmin) return true;
  if (!clientId) return false;
  const { data: c } = await db.from("clients").select("owner_user").eq("id", clientId).maybeSingle();
  if (c?.owner_user === w.id) return true;
  const { data: m } = await db.from("client_members").select("role").eq("client_id", clientId).eq("user_id", w.id).maybeSingle();
  return !!m;
}
const internal = (req: Request) => { const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || ""; return k.length > 20 && (req.headers.get("Authorization") || "") === "Bearer " + k; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any = {}; try { b = await req.json(); } catch { /* */ }
  const action = String(b.action || "");
  try {
    if (action === "issue") {
      if (!internal(req) && !(await isCron(req))) return denied();
      return json({ ok: true, ...(await issue(String(b.ref || ""))) });
    }
    if (action === "sync") {
      if (!(await isCron(req)) && !internal(req)) return denied();
      // Every Stripe payment in the last 14 days that has no invoice yet.
      const { data: list } = await db.from("payments").select("paypal_id").eq("source", "stripe").is("invoice_id", null).gt("amount", 0)
        .gte("created_at", new Date(Date.now() - 14 * 864e5).toISOString()).order("created_at").limit(25);
      const seen = new Set<string>(); const out: any[] = [];
      for (const p of list || []) {
        const ref = String(p.paypal_id || ""); if (!ref || seen.has(ref)) continue; seen.add(ref);
        try { out.push({ ref, ...(await issue(ref)) }); } catch (e) { out.push({ ref, error: String((e as Error).message).slice(0, 200) }); }
      }
      return json({ ok: true, checked: out.length, results: out });
    }

    // PDF from the no-sign-in pay page: the invoice's secret pay token is the key.
    if (action === "pdf" && b.t) {
      const t = String(b.t);
      if (!/^[a-f0-9]{32}$/.test(t)) return json({ error: "Invoice not found" }, 404);
      const { data: inv } = await db.from("invoices").select("id,status").eq("pay_token", t).maybeSingle();
      if (!inv || inv.status === "void") return json({ error: "Invoice not found" }, 404);
      const d = await loadDoc(db, inv.id);
      const receipt = inv.status === "paid";
      const bytes = await renderPdf(d!, { receipt });
      return new Response(bytes as unknown as BodyInit, { headers: { ...cors, "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${fileName(d!, receipt)}"`, "Cache-Control": "private, no-store" } });
    }

    const w = await who(req);
    if (!w) return json({ error: "Please sign in again." }, 401);

    if (action === "pdf") {
      const id = String(b.invoice_id || "");
      const { data: inv } = await db.from("invoices").select("id,client_id,status").eq("id", id).maybeSingle();
      if (!inv || !(await mayView(w, inv.client_id))) return json({ error: "Invoice not found" }, 404);
      if (inv.status === "void") return json({ error: "This invoice was voided." }, 410);
      const d = await loadDoc(db, id);
      const receipt = b.kind === "receipt" ? true : b.kind === "invoice" ? false : inv.status === "paid";
      if (receipt && inv.status !== "paid") return json({ error: "This invoice isn't paid yet." }, 409);
      const bytes = await renderPdf(d!, { receipt });
      return new Response(bytes as unknown as BodyInit, { headers: { ...cors, "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${fileName(d!, receipt)}"`, "Cache-Control": "private, no-store" } });
    }

    if (action === "resend") {
      if (!w.isAdmin) return json({ error: "Admins only (with two-step verification)" }, 403);
      const { data: inv } = await db.from("invoices").select("*").eq("id", String(b.invoice_id || "")).maybeSingle();
      if (!inv || inv.status === "void") return json({ error: "Invoice not found" }, 404);
      const kind = inv.status === "paid" ? "receipt" : "invoice_new";
      const data = { number: inv.number, receipt_number: inv.receipt_number, description: inv.description, total: inv.total, due_date: inv.due_date, paid_at: inv.paid_at, invoice_id: inv.id, method: inv.payment_method };
      const key = `${kind}:${inv.id}:resend:${Date.now()}`;
      let n = 0;
      if (inv.client_id) { const { data: c } = await db.rpc("queue_client_email", { p_client: inv.client_id, p_kind: kind, p_data: data, p_key: key }); n = Number(c || 0); }
      else if (inv.email) { const { error } = await db.from("email_outbox").insert({ client_id: null, to_email: String(inv.email).toLowerCase(), kind, data: { ...data, business: inv.bill_to?.business || inv.bill_to?.name || "your business" }, dedupe_key: key }); n = error ? 0 : 1; }
      if (!n) return json({ error: "No email address on file for this invoice." }, 400);
      try { await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-emails`, { method: "POST", headers: { Authorization: req.headers.get("Authorization") || "", "Content-Type": "application/json" }, body: "{}" }); } catch { /* the 5-minute job sends it */ }
      return json({ ok: true, message: `${kind === "receipt" ? "Receipt" : "Invoice"} emailed (${n} recipient${n > 1 ? "s" : ""}).` });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
