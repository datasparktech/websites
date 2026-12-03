// Approvals inbox actions (admin with two-step verification only).
// approve an email reply -> sent right away from connect@ via Resend.
// approve a Facebook Page post/reply -> marked approved; the "Publish approved Facebook items" scheduled task posts it via Windsor.ai.
// approve a group post/reply -> marked approved; posted from the owner's browser by Claude.
import { admin, cors, json } from "./mini.ts";

const db = admin();
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

async function sendEmail(to: string, subject: string, body: string, id: string) {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const sig = ["The DataSpark Team", "DataSpark Tech LLC · websites.datasparktech.com"];
  const text = `${body.trim()}\n\n--\n${sig.join("\n")}`;
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1d1a2b;max-width:560px">${body.trim().split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}<p style="margin:22px 0 0;color:#444">--<br><b>The DataSpark Team</b><br>DataSpark Tech LLC · <a href="https://websites.datasparktech.com" style="color:#5b2bd6">websites.datasparktech.com</a></p></div>`;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "Idempotency-Key": `approval-${id}` },
    body: JSON.stringify({ from: "The DataSpark Team <connect@datasparktech.com>", to: [to], reply_to: "connect@datasparktech.com", subject, text, html, tags: [{ name: "kind", value: "approved_reply" }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${r.status} ${j.message || ""}`);
  return j.id as string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).single();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  if (prof?.role !== "admin" || aal !== "aal2") return json({ error: "Admins only (with two-step verification)" }, 403);

  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const { data: it } = await db.from("approval_queue").select("*").eq("id", b.id).single();
  if (!it) return json({ error: "Item not found" }, 404);
  if (it.status !== "pending" && !(b.action === "retry" && it.status === "failed")) return json({ error: `Already ${it.status}` }, 409);
  const now = new Date().toISOString();
  const body = typeof b.body === "string" && b.body.trim() ? b.body : it.body;
  const subject = typeof b.subject === "string" ? b.subject : it.subject;
  const target = typeof b.target === "string" && b.target.trim() ? b.target.trim() : it.target;

  if (b.action === "reject") {
    await db.from("approval_queue").update({ status: "rejected", decided_at: now }).eq("id", it.id);
    return json({ ok: true, status: "rejected" });
  }
  if (b.action !== "approve" && b.action !== "retry") return json({ error: "Unknown action" }, 400);

  await db.from("approval_queue").update({ body, subject, target, decided_at: now, meta: { ...(it.meta || {}), approved_by: u.user.id, approved_at: now } }).eq("id", it.id);
  if (it.kind === "email_reply") {
    if (!target || !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(target)) return json({ error: "Add a valid email address first" }, 400);
    try {
      const pid = await sendEmail(target, subject || "Re: your website question", body, it.id);
      await db.from("approval_queue").update({ status: "done", done_at: new Date().toISOString(), result: `Sent (${pid})` }).eq("id", it.id);
      return json({ ok: true, status: "done", message: `Email sent to ${target}` });
    } catch (e) {
      await db.from("approval_queue").update({ status: "failed", result: String((e as Error).message).slice(0, 300) }).eq("id", it.id);
      return json({ error: "Sending failed: " + (e as Error).message }, 502);
    }
  }
  if (it.kind === "preview_send") {
    // Same as "Send preview to client" on the client page: setting preview_url emails the client and shows the Approve & sign card.
    const m = it.meta || {};
    const { data: site } = await db.from("sites").select("id,status,staging_url,preview_url").eq("id", m.site_id).maybeSingle();
    if (!site?.staging_url) {
      await db.from("approval_queue").update({ status: "failed", result: "The site or its preview link is missing" }).eq("id", it.id);
      return json({ error: "That preview site no longer exists." }, 404);
    }
    if (site.preview_url !== site.staging_url) await db.from("sites").update({ preview_url: site.staging_url }).eq("id", site.id);
    if (m.client_id) await db.from("leads").update({ stage: "preview_sent" }).eq("client_id", m.client_id).in("stage", ["new", "contacted", "preview_building"]);
    await db.from("tasks").update({ status: "done" }).eq("site_id", site.id).ilike("title", "Review & polish preview%").neq("status", "done");
    await db.from("approval_queue").update({ status: "done", done_at: new Date().toISOString(), result: `Preview sent to ${target || "client"}` }).eq("id", it.id);
    return json({ ok: true, status: "done", message: `Preview sent to ${target || "the client"}. They get an email and an Approve & sign card in their portal.` });
  }
  await db.from("approval_queue").update({ status: "approved" }).eq("id", it.id);
  const when = it.kind.startsWith("fb_") ? "It will be published on your Facebook Page within a few hours." : "Claude will post it in the group from your browser.";
  return json({ ok: true, status: "approved", message: `Approved. ${when}` });
});
