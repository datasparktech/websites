// Business phone lines + AI receptionist (Twilio).
// Twilio webhooks (signed with TWILIO_AUTH_TOKEN, verified here):
//   ?hook=voice   incoming call  -> forward to the owner's cell (mode 'forward'); AI lines are answered by the ElevenLabs agent
//   ?hook=dial    forward result -> if missed: text the caller back, offer voicemail, email the owner
//   ?hook=vm      voicemail recorded -> email the owner
// ElevenLabs post-call webhook (?hook=ai, HMAC with ELEVENLABS_WEBHOOK_SECRET): call summary -> email the owner.
// Admin actions (signed-in admin with two-step verification): status, search_numbers, buy_number, save_line.
// Secrets: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN (required to go live); ELEVENLABS_WEBHOOK_SECRET (AI summaries); RESEND_API_KEY.
import { admin, cors, json } from "./mini.ts";

const db = admin();
const FN = `${Deno.env.get("SUPABASE_URL")}/functions/v1/phone`;
const SID = () => Deno.env.get("TWILIO_ACCOUNT_SID") || "";
const TOKEN = () => Deno.env.get("TWILIO_AUTH_TOKEN") || "";
const ready = () => !!(SID() && TOKEN());
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const xml = (body: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, { headers: { "Content-Type": "text/xml" } });
const e164 = (v: unknown) => { const d = String(v || "").replace(/[^\d+]/g, ""); if (/^\+1\d{10}$/.test(d)) return d; if (/^1\d{10}$/.test(d)) return "+" + d; if (/^\d{10}$/.test(d)) return "+1" + d; return ""; };

async function hmac(alg: "SHA-1" | "SHA-256", key: string, msg: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: alg }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
}
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const hex = (u: Uint8Array) => [...u].map((b) => b.toString(16).padStart(2, "0")).join("");
function same(a: string, b: string) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

// Twilio request validation: HMAC-SHA1(auth token, full URL + sorted POST params), base64.
async function twilioOk(req: Request, url: string, params: URLSearchParams) {
  const sig = req.headers.get("X-Twilio-Signature") || "";
  if (!sig || !TOKEN()) return false;
  const keys = [...new Set([...params.keys()])].sort();
  const data = url + keys.map((k) => k + params.getAll(k).join("")).join("");
  return same(b64(await hmac("SHA-1", TOKEN(), data)), sig);
}

async function twilio(method: "GET" | "POST", path: string, params?: Record<string, string>) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${SID()}${path}`;
  const r = await fetch(method === "GET" && params ? url + "?" + new URLSearchParams(params) : url, {
    method, headers: { Authorization: "Basic " + btoa(`${SID()}:${TOKEN()}`), "Content-Type": "application/x-www-form-urlencoded" },
    body: method === "POST" ? new URLSearchParams(params || {}) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Twilio: ${j.message || r.status}`);
  return j;
}

async function mail(to: string, subject: string, html: string) {
  const key = Deno.env.get("RESEND_API_KEY"); if (!key || !to) return;
  await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "DataSpark Receptionist <connect@datasparktech.com>", to: [to], reply_to: "connect@datasparktech.com", subject,
      html: `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#1d1a2b;max-width:560px">${html}<p style="color:#888;font-size:12px;margin-top:22px">Sent by your DataSpark phone line. Questions? Reply to this email.</p></div>` }) }).catch(() => {});
}
const lineFor = async (to: string) => (await db.from("phone_lines").select("*").eq("number", to).eq("active", true).maybeSingle()).data;
const ownerEmail = async (line: any) => line.notify_email || (line.client_id ? (await db.from("clients").select("email").eq("id", line.client_id).maybeSingle()).data?.email : null) || "connect@datasparktech.com";
const fmt = (n: string) => n.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3");

async function twilioHook(req: Request, hook: string) {
  const raw = await req.text();
  const p = new URLSearchParams(raw);
  if (!(await twilioOk(req, `${FN}?hook=${hook}`, p))) return new Response("Forbidden", { status: 403 });
  const to = p.get("To") || p.get("Called") || "", from = p.get("From") || p.get("Caller") || "", callSid = p.get("CallSid") || "";
  const line = await lineFor(to);
  if (!line) return xml(`<Say>Sorry, this number is not in service.</Say><Hangup/>`);

  if (hook === "voice") {
    await db.from("phone_calls").upsert({ line_id: line.id, call_sid: callSid, from_number: from, to_number: to, status: "ringing" }, { onConflict: "call_sid" });
    const greet = line.greeting ? `<Say voice="Polly.Joanna">${esc(line.greeting)}</Say>` : "";
    if (!line.forward_to) return xml(`${greet}<Say voice="Polly.Joanna">Please leave a message after the tone.</Say><Record maxLength="120" playBeep="true" action="${FN}?hook=vm"/>`);
    return xml(`${greet}<Dial timeout="20" answerOnBridge="true" action="${FN}?hook=dial">${esc(line.forward_to)}</Dial>`);
  }

  if (hook === "dial") {
    const st = p.get("DialCallStatus") || "", dur = Number(p.get("DialCallDuration") || 0);
    if (st === "completed") { await db.from("phone_calls").update({ status: "answered", duration_sec: dur, answered_by: "owner" }).eq("call_sid", callSid); return xml(`<Hangup/>`); }
    let texted = false;
    if (from && line.missed_text) {
      try { await twilio("POST", "/Messages.json", { To: from, From: line.number, Body: line.missed_text.slice(0, 300) }); texted = true; } catch (e) { console.error("sms", e); }
    }
    await db.from("phone_calls").update({ status: "missed", texted_back: texted }).eq("call_sid", callSid);
    await mail(await ownerEmail(line), `Missed call from ${fmt(from)}`, `<p>You missed a call from <b>${esc(fmt(from))}</b> on your ${esc(line.label || "business")} line ${esc(fmt(line.number))}.</p><p>${texted ? "We texted them back automatically so they know you'll call." : "We couldn't text them back (texting may still be pending approval)."}</p><p><a href="tel:${esc(from)}">Call them back</a></p>`);
    return xml(`<Say voice="Polly.Joanna">Sorry we couldn't get to the phone. Please leave a message after the tone, and we'll call you back.</Say><Record maxLength="120" playBeep="true" action="${FN}?hook=vm"/>`);
  }

  if (hook === "vm") {
    const rec = p.get("RecordingUrl") || "";
    await db.from("phone_calls").update({ status: "voicemail", recording_url: rec ? rec + ".mp3" : null }).eq("call_sid", callSid);
    if (rec) await mail(await ownerEmail(line), `New voicemail from ${fmt(from)}`, `<p><b>${esc(fmt(from))}</b> left a voicemail (${esc(p.get("RecordingDuration") || "?")} seconds).</p><p><a href="${esc(rec)}.mp3">Listen to the voicemail</a> (you may be asked to sign in to Twilio).</p><p><a href="tel:${esc(from)}">Call them back</a></p>`);
    return xml(`<Say voice="Polly.Joanna">Thank you. Goodbye.</Say><Hangup/>`);
  }
  return xml(`<Hangup/>`);
}

// ElevenLabs post-call webhook: header "ElevenLabs-Signature: t=<ts>,v0=<hex hmac sha256 of `${t}.${body}`>"
async function aiHook(req: Request) {
  const raw = await req.text(), secret = Deno.env.get("ELEVENLABS_WEBHOOK_SECRET") || "";
  const h = req.headers.get("ElevenLabs-Signature") || "";
  const t = h.match(/t=(\d+)/)?.[1] || "", v = h.match(/v0=([a-f0-9]+)/)?.[1] || "";
  if (!secret || !t || !v || Math.abs(Date.now() / 1000 - Number(t)) > 1800 || !same(hex(await hmac("SHA-256", secret, `${t}.${raw}`)), v)) return new Response("Forbidden", { status: 403 });
  const ev = JSON.parse(raw), d = ev.data || {};
  const agent = d.agent_id || "", meta = d.metadata || {}, phone = meta.phone_call || {};
  const { data: line } = await db.from("phone_lines").select("*").eq("agent_id", agent).maybeSingle();
  if (!line) return json({ ok: true, ignored: "unknown agent" });
  const from = phone.external_number || phone.caller_number || "", summary = d.analysis?.transcript_summary || "";
  const sid = phone.call_sid || d.conversation_id;
  await db.from("phone_calls").upsert({ line_id: line.id, call_sid: sid, from_number: from, to_number: line.number, status: "ai_answered", answered_by: "ai", duration_sec: Number(meta.call_duration_secs || 0), summary: summary.slice(0, 4000) }, { onConflict: "call_sid" });
  await mail(await ownerEmail(line), `Call summary: ${from ? fmt(from) : "new caller"}`, `<p>Your AI receptionist answered a call${from ? ` from <b>${esc(fmt(from))}</b>` : ""} (${Math.round(Number(meta.call_duration_secs || 0) / 60 * 10) / 10} min).</p><p><b>Summary:</b><br>${esc(summary || "No summary available.").replace(/\n/g, "<br>")}</p>${from ? `<p><a href="tel:${esc(from)}">Call them back</a></p>` : ""}`);
  return json({ ok: true });
}

async function adminOnly(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return false;
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).single();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  return prof?.role === "admin" && aal === "aal2";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const hook = new URL(req.url).searchParams.get("hook");
  try {
    if (hook === "ai") return await aiHook(req);
    if (hook) return await twilioHook(req, hook);
    let b: any; try { b = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
    if (!(await adminOnly(req))) return json({ error: "Admins only (with two-step verification)" }, 403);
    if (b.action === "status") return json({ ok: true, twilio: ready(), ai_webhook: !!Deno.env.get("ELEVENLABS_WEBHOOK_SECRET"), voice_url: `${FN}?hook=voice`, ai_url: `${FN}?hook=ai` });
    if (!ready()) return json({ error: "Twilio isn't connected yet. Add TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN in Supabase, Edge Functions, Secrets." }, 400);
    if (b.action === "search_numbers") {
      const area = String(b.area_code || "").replace(/\D/g, "").slice(0, 3);
      const r = await twilio("GET", "/AvailablePhoneNumbers/US/Local.json", { ...(area ? { AreaCode: area } : {}), VoiceEnabled: "true", SmsEnabled: "true", PageSize: "10" });
      return json({ ok: true, numbers: (r.available_phone_numbers || []).map((n: any) => ({ number: n.phone_number, city: n.locality, state: n.region })) });
    }
    if (b.action === "buy_number") {
      const num = e164(b.number); if (!num) return json({ error: "Pick a number" }, 400);
      const r = await twilio("POST", "/IncomingPhoneNumbers.json", { PhoneNumber: num, VoiceUrl: `${FN}?hook=voice`, VoiceMethod: "POST", FriendlyName: String(b.label || "DataSpark line").slice(0, 60) });
      const { data, error } = await db.from("phone_lines").insert({ number: r.phone_number, twilio_sid: r.sid, client_id: b.client_id || null, label: String(b.label || "").slice(0, 80) || null, forward_to: e164(b.forward_to) || null, notify_email: b.notify_email || null }).select().single();
      if (error) return json({ error: error.message }, 500);
      return json({ ok: true, line: data });
    }
    if (b.action === "save_line") {
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if ("forward_to" in b) patch.forward_to = e164(b.forward_to) || null;
      for (const k of ["label", "notify_email", "missed_text", "greeting", "agent_id"]) if (k in b) patch[k] = b[k] ? String(b[k]).slice(0, 500) : null;
      if ("mode" in b) patch.mode = b.mode === "ai" ? "ai" : "forward";
      if ("active" in b) patch.active = !!b.active;
      if ("client_id" in b) patch.client_id = b.client_id || null;
      const { error } = await db.from("phone_lines").update(patch).eq("id", b.id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message || e) }, 500);
  }
});
