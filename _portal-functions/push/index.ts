// Web push for the portal. Actions:
//   key  -> public VAPID key (creates the key pair on first use; the private key never leaves the database)
//   send -> sends one queued push_outbox row to every subscribed device of its users (called by a DB trigger)
//   test -> sends a test alert to the signed-in user's own devices
import webpush from "npm:web-push@3.6.7";
import { admin, cors, json } from "./mini.ts";

const db = admin();
const SUBJECT = "mailto:connect@datasparktech.com";

async function keys() {
  const { data } = await db.from("push_keys").select("public_key,private_key").eq("id", 1).maybeSingle();
  if (data) return data;
  const k = webpush.generateVAPIDKeys();
  await db.from("push_keys").upsert({ id: 1, public_key: k.publicKey, private_key: k.privateKey }, { onConflict: "id", ignoreDuplicates: true });
  const { data: again } = await db.from("push_keys").select("public_key,private_key").eq("id", 1).single();
  return again!;
}

async function deliver(userIds: string[], payload: { title: string; body?: string | null; url?: string | null }) {
  const k = await keys();
  webpush.setVapidDetails(SUBJECT, k.public_key, k.private_key);
  const { data: subs } = await db.from("push_subscriptions").select("id,endpoint,p256dh,auth").in("user_id", userIds);
  let sent = 0, gone = 0, failed = 0;
  const msg = JSON.stringify({ title: payload.title, body: payload.body || "", url: payload.url || "https://websites.datasparktech.com/portal/" });
  await Promise.all((subs || []).map(async (s: any) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 86400, urgency: "normal" });
      sent++; await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString() }).eq("id", s.id);
    } catch (e: any) {
      // 404/410 = the device unsubscribed or the browser dropped it; forget it
      if (e?.statusCode === 404 || e?.statusCode === 410) { gone++; await db.from("push_subscriptions").delete().eq("id", s.id); }
      else failed++;
    }
  }));
  return { devices: (subs || []).length, sent, gone, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }

  if (b.action === "key") return json({ key: (await keys()).public_key });

  if (b.action === "send") {
    // Only sends what the database queued, once. Safe to call without a login.
    const { data: row } = await db.from("push_outbox").select("*").eq("id", Number(b.id)).is("sent_at", null).maybeSingle();
    if (!row) return json({ ok: true, skipped: true });
    await db.from("push_outbox").update({ sent_at: new Date().toISOString() }).eq("id", row.id).is("sent_at", null);
    const result = await deliver(row.user_ids, row);
    await db.from("push_outbox").update({ result }).eq("id", row.id);
    return json({ ok: true, ...result });
  }

  if (b.action === "test") {
    const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Please sign in again." }, 401);
    const r = await deliver([u.user.id], { title: "Alerts are on", body: "You'll get a notification here when we reply to your requests.", url: "https://websites.datasparktech.com/portal/#requests" });
    if (!r.devices) return json({ error: "This device isn't set up for alerts yet." }, 400);
    return json({ ok: true, ...r });
  }
  return json({ error: "Unknown action" }, 400);
});
