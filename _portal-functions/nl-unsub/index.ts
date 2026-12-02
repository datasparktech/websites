// One-click unsubscribe for client newsletters. Link (signed) comes from send-emails; GET shows a confirmation page,
// POST (List-Unsubscribe-Post from mail apps) unsubscribes silently. Opt-outs are per business.
import { admin } from "./mini.ts";

async function token(client: string, email: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`nl:${client}:${email}`));
  return [...new Uint8Array(sig)].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const page = (title: string, msg: string, status = 200) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="margin:0;background:#f1eff7;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1a2b"><div style="max-width:460px;margin:12vh auto;background:#fff;border-radius:16px;padding:32px 28px;box-shadow:0 2px 10px rgba(30,20,60,.06)">
<h1 style="font-size:22px;margin:0 0 10px">${title}</h1><p style="font-size:15px;line-height:1.6;margin:0">${msg}</p></div></body></html>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

Deno.serve(async (req) => {
  const u = new URL(req.url);
  const c = u.searchParams.get("c") || "", e = (u.searchParams.get("e") || "").toLowerCase(), t = u.searchParams.get("t") || "";
  if (!/^[0-9a-f-]{36}$/.test(c) || !e.includes("@") || t !== await token(c, e)) return page("Link not valid", "This unsubscribe link is incomplete or expired. Reply to the email and ask to be removed.", 400);
  const db = admin();
  await db.from("newsletter_optouts").upsert({ client_id: c, email: e }, { onConflict: "client_id,email" });
  if (req.method === "POST") return new Response("ok");
  const { data: cl } = await db.from("clients").select("business_name").eq("id", c).maybeSingle();
  return page("You're unsubscribed", `${esc(e)} won't get newsletters from ${esc(cl?.business_name || "this business")} anymore.`);
});
