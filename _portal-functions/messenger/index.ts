// Facebook Messenger webhook for the DataSpark Tech Websites page (facebook.com/DSTwebsites).
// Incoming messages are answered by Sparky (the site-chat function), so Facebook and Google "Chat" visitors
// get the same assistant as the website. Public endpoint (verify_jwt off); requests are checked with Meta's signature.
// Secrets (set in Supabase by the owner): META_APP_SECRET, MESSENGER_PAGE_TOKEN, MESSENGER_VERIFY_TOKEN.
import { admin, json } from "./mini.ts";

const GRAPH = "https://graph.facebook.com/me/messages";
const FN = `${Deno.env.get("SUPABASE_URL")}/functions/v1/site-chat`;
const db = admin();

async function hmacHex(key: string, body: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function shortHash(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("messenger:" + s));
  return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function send(psid: string, payload: Record<string, unknown>) {
  const token = Deno.env.get("MESSENGER_PAGE_TOKEN");
  if (!token) return;
  const r = await fetch(`${GRAPH}?access_token=${encodeURIComponent(token)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ recipient: { id: psid }, ...payload }),
  });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    await db.from("agent_log").insert({ action: "messenger_send_error", detail: { status: r.status, error: j?.error?.message || null } });
  }
}

// Messenger allows 2,000 characters per message; split long replies on paragraph breaks.
function chunks(text: string) {
  const out: string[] = [];
  let cur = "";
  for (const p of text.split(/\n{2,}/)) {
    if ((cur + "\n\n" + p).length > 1900 && cur) { out.push(cur); cur = p; } else cur = cur ? cur + "\n\n" + p : p;
  }
  if (cur) out.push(cur);
  return out.flatMap((c) => c.length > 1900 ? c.match(/[\s\S]{1,1900}/g)! : [c]);
}

async function handle(psid: string, text: string) {
  await send(psid, { sender_action: "typing_on" });
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const session = `fb-${await shortHash(psid)}-${day}`; // one conversation per person per day
  let reply = "";
  try {
    const r = await fetch(FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-ds-channel-key": Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! },
      body: JSON.stringify({ session, message: text, page: "facebook-messenger", channel: "messenger", uid: await shortHash(psid) }),
    });
    const j = await r.json().catch(() => ({}));
    reply = j.reply || "";
  } catch { /* fall through */ }
  if (!reply) reply = "Thanks for your message! Our team will get back to you soon. You can also email connect@datasparktech.com or visit https://websites.datasparktech.com";
  for (const c of chunks(reply)) await send(psid, { messaging_type: "RESPONSE", message: { text: c } });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  // Webhook verification (Meta sends this once when you save the callback URL).
  if (req.method === "GET") {
    const ok = url.searchParams.get("hub.mode") === "subscribe" && Deno.env.get("MESSENGER_VERIFY_TOKEN") &&
      url.searchParams.get("hub.verify_token") === Deno.env.get("MESSENGER_VERIFY_TOKEN");
    return ok ? new Response(url.searchParams.get("hub.challenge") || "", { status: 200 }) : new Response("Forbidden", { status: 403 });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const raw = await req.text();
  const secret = Deno.env.get("META_APP_SECRET");
  const sig = (req.headers.get("x-hub-signature-256") || "").replace(/^sha256=/, "");
  if (!secret || !sig || sig !== await hmacHex(secret, raw)) return new Response("Bad signature", { status: 401 });

  let body: any;
  try { body = JSON.parse(raw); } catch { return new Response("Bad JSON", { status: 400 }); }
  if (body.object !== "page") return new Response("ignored", { status: 200 });

  const jobs: Promise<void>[] = [];
  for (const entry of body.entry || []) {
    for (const ev of entry.messaging || []) {
      const psid = ev.sender?.id;
      if (!psid || ev.message?.is_echo) continue;
      const text = ev.message?.text || ev.postback?.title || "";
      if (text) jobs.push(handle(psid, String(text).slice(0, 1000)));
      else if (ev.message?.attachments) jobs.push(send(psid, { messaging_type: "RESPONSE", message: { text: "Thanks! I can only read text messages here. What can I help you with: a new website, a domain, or hosting?" } }));
    }
  }
  // Reply to Meta right away (it expects 200 within a few seconds) and finish the answers in the background.
  // @ts-ignore EdgeRuntime is provided by Supabase
  if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(Promise.all(jobs));
  else await Promise.all(jobs);
  return new Response("EVENT_RECEIVED", { status: 200 });
});
