// store-connect: one-click "Connect with Stripe" for hosted stores (Stripe Connect OAuth, Standard accounts).
//
// 1. The store's owner clicks Connect in Admin -> Setup. The store sends them to Stripe with
//    redirect_uri = this function and state = base64url({ o: store origin, n: one-time nonce }).
// 2. GET (Stripe redirects here): we check the origin is one of our hosted stores, exchange the code for the
//    connected account's key with our platform key, park it for at most 10 minutes under a random ticket,
//    and send the owner back to their store with only the ticket in the URL.
// 3. POST { action: "pickup", ticket, nonce } (from the store's server): returns the key once if the nonce
//    matches, then deletes it. The key never appears in a browser.
import { admin, cors, json } from "./shared.ts";

const db = admin();
const STRIPE_KEY = Deno.env.get("STRIPE_SECRET_KEY") || "";
const TTL_MS = 10 * 60_000;

const sha = async (s: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");

function decodeState(state: string): { o: string; n: string } | null {
  try {
    const j = JSON.parse(atob(state.replace(/-/g, "+").replace(/_/g, "/")));
    const o = new URL(String(j.o)).origin;
    if (!o.startsWith("https://") || typeof j.n !== "string" || j.n.length < 32 || j.n.length > 128) return null;
    return { o, n: j.n };
  } catch {
    return null;
  }
}

// Only send people (and keys) back to stores we host.
async function knownStore(origin: string) {
  const host = new URL(origin).host.toLowerCase();
  const { data } = await db.from("hosted_stores").select("url,domain,status").neq("status", "cancelled");
  return (data || []).some((r: any) => {
    try { if (r.url && new URL(r.url).host.toLowerCase() === host) return true; } catch { /* ignore */ }
    const d = String(r.domain || "").toLowerCase();
    return !!d && (host === d || host === "www." + d);
  });
}

const back = (origin: string, q: Record<string, string>) =>
  Response.redirect(`${origin}/api/admin/setup/stripe-connect/callback?${new URLSearchParams(q)}`, 302);

const page = (msg: string, status = 400) =>
  new Response(`<!doctype html><meta charset="utf-8"><title>Stripe connection</title><body style="font:16px system-ui;max-width:520px;margin:15vh auto;padding:0 20px"><h1 style="font-size:22px">Stripe connection</h1><p>${msg}</p></body>`, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  if (req.method === "GET") {
    const u = new URL(req.url);
    const st = decodeState(u.searchParams.get("state") || "");
    if (!st || !(await knownStore(st.o))) return page("This link isn't valid. Go back to your store's Admin → Setup and click Connect with Stripe again.");
    const err = u.searchParams.get("error");
    if (err) return back(st.o, { error: (u.searchParams.get("error_description") || err).slice(0, 200) });
    const code = u.searchParams.get("code");
    if (!code || !STRIPE_KEY) return back(st.o, { error: "Stripe didn't finish the connection. Please try again." });
    const r = await fetch("https://connect.stripe.com/oauth/token", {
      method: "POST",
      headers: { Authorization: `Bearer ${STRIPE_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code }),
    });
    const t = await r.json().catch(() => ({}));
    if (!r.ok || !t.access_token) return back(st.o, { error: String(t.error_description || t.error || "Stripe refused the connection.").slice(0, 200) });
    const ticket = rand();
    await db.from("store_connect_tickets").delete().lt("created_at", new Date(Date.now() - TTL_MS).toISOString());
    const { error } = await db.from("store_connect_tickets").insert({ id: ticket, nonce_hash: await sha(st.n), origin: st.o, access_token: t.access_token, account: t.stripe_user_id || null, livemode: !!t.livemode });
    if (error) return back(st.o, { error: "Couldn't save the connection. Please try again." });
    return back(st.o, { ticket });
  }

  if (req.method === "POST") {
    const b = await req.json().catch(() => ({}));
    if (b.action !== "pickup") return json({ error: "Unknown action" }, 400);
    const ticket = String(b.ticket || ""), nonce = String(b.nonce || "");
    if (!/^[a-f0-9]{48}$/.test(ticket) || nonce.length < 32) return json({ error: "Invalid request" }, 400);
    const { data: row } = await db.from("store_connect_tickets").select("*").eq("id", ticket).maybeSingle();
    if (!row || Date.parse(row.created_at) < Date.now() - TTL_MS) return json({ error: "This connection expired. Please click Connect with Stripe again." }, 410);
    if (row.nonce_hash !== (await sha(nonce))) return json({ error: "This connection belongs to a different sign-in. Please try again." }, 403);
    await db.from("store_connect_tickets").delete().eq("id", ticket);
    return json({ ok: true, access_token: row.access_token, account: row.account, livemode: row.livemode });
  }

  return json({ error: "Method not allowed" }, 405);
});
