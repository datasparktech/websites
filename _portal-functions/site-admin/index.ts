// Admin-only actions: publish an approved edit, reject an edit, suspend / unsuspend a site, design style, launch SEO, white-label.
import { admin, cors, json, sanitizeContent, merge, updateRepoConfig } from "./shared.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const db = admin();
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return json({ error: "Not signed in" }, 401);
  const { data: prof } = await db.from("profiles").select("role").eq("id", u.user.id).single();
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  if (prof?.role !== "admin" || aal !== "aal2") return json({ error: "Admins only (with two-step verification)" }, 403);

  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const { action, draft_id, site_id, note, reason } = body || {};
  const log = (client_id: string, sid: string, a: string, detail: unknown) =>
    db.from("activity").insert({ client_id, site_id: sid, actor: u.user!.id, action: a, detail });

  if (action === "publish" || action === "reject") {
    const { data: d } = await db.from("content_drafts").select("*, sites(*)").eq("id", draft_id).single();
    if (!d) return json({ error: "Edit not found" }, 404);
    if (d.status !== "submitted") return json({ error: `Edit is already ${d.status}` }, 409);
    if (action === "reject") {
      await db.from("content_drafts").update({ status: "rejected", admin_note: note || null }).eq("id", d.id);
      return json({ ok: true });
    }
    const clean = sanitizeContent(d.content);
    const gh = await updateRepoConfig(d.sites.repo, clean, `Content update from client portal (${new Date().toISOString().slice(0, 10)})`);
    await db.from("sites").update({ content: merge(d.sites.content, clean), last_published_at: new Date().toISOString() }).eq("id", d.site_id);
    await db.from("content_drafts").update({ status: "published", admin_note: note || (gh.pushed ? null : gh.reason) }).eq("id", d.id);
    return json({ ok: true, github: gh });
  }

  if (action === "suspend" || action === "unsuspend") {
    const { data: s } = await db.from("sites").select("*").eq("id", site_id).single();
    if (!s) return json({ error: "Site not found" }, 404);
    const suspended = action === "suspend";
    const gh = await updateRepoConfig(s.repo, { suspended, suspendedMessage: suspended ? "This website is temporarily unavailable." : "" },
      suspended ? "Suspend site" : "Restore site");
    await db.from("sites").update(suspended
      ? { status: "suspended", suspended_reason: reason || "manual", suspended_at: new Date().toISOString() }
      : { status: "live", suspended_reason: null, suspended_at: null }).eq("id", s.id);
    await log(s.client_id, s.id, suspended ? "manual_suspend" : "manual_unsuspend", { reason, github: gh });
    return json({ ok: true, github: gh });
  }

  // switch the design style of a client site (rebuilds automatically)
  if (action === "style") {
    const style = String(body.style || "");
    if (!["aurora", "motion", "luxe", "fresh", "rapid", "climate", "garage", "pulse", "grove", "playful", "artisan", "bistro", "clinic", "ledger", "estate", "gallery"].includes(style)) return json({ error: "Unknown style" }, 400);
    const { data: s } = await db.from("sites").select("*").eq("id", site_id).single();
    if (!s) return json({ error: "Site not found" }, 404);
    const gh = await updateRepoConfig(s.repo, { site: { style } }, `Switch design style to ${style}`);
    await db.from("sites").update({ content: merge(s.content || {}, { site: { style } }) }).eq("id", s.id);
    await log(s.client_id, s.id, "style_changed", { style, github: gh });
    return json({ ok: true, github: gh });
  }

  // launch SEO: real domain for canonical URLs + sitemap, allow indexing, optional Search Console verification code
  if (action === "launch_seo") {
    const { data: s } = await db.from("sites").select("*").eq("id", site_id).single();
    if (!s) return json({ error: "Site not found" }, 404);
    let dom = String(body.domain || s.live_url || "").trim().replace(/\/$/, "");
    if (dom && !/^https?:\/\//.test(dom)) dom = "https://" + dom;
    if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(dom)) return json({ error: "Enter the live domain, like https://www.example.com" }, 400);
    const verification = String(body.google_verification || "").replace(/.*content="([^"]+)".*/, "$1").trim().slice(0, 100);
    const patch: Record<string, unknown> = { site: { domain: dom }, noindex: false };
    if (verification) patch.seo = { googleVerification: verification };
    const gh = await updateRepoConfig(s.repo, patch, "Launch: set domain and allow search engines");
    await db.from("sites").update({ live_url: s.live_url || dom, content: merge(s.content || {}, patch) }).eq("id", s.id);
    await log(s.client_id, s.id, "seo_launched", { domain: dom, verification: !!verification, github: gh });
    return json({ ok: true, github: gh, sitemap: dom + "/sitemap.xml" });
  }

  // white-label (reseller clients): hide the "Website by DataSpark" footer credit and brand client emails with the reseller's name
  if (action === "white_label") {
    const on = !!body.on, brand = String(body.brand || "").trim().slice(0, 60) || null;
    if (on && !brand) return json({ error: "Enter the brand name to show in emails." }, 400);
    const { data: c } = await db.from("clients").select("id").eq("id", body.client_id).single();
    if (!c) return json({ error: "Client not found" }, 404);
    await db.from("clients").update({ white_label: on, brand_name: brand }).eq("id", c.id);
    const credit = on ? { text: "", url: "" } : { text: "Website by DataSpark Tech LLC", url: "https://websites.datasparktech.com" };
    const { data: ss } = await db.from("sites").select("id,repo,content").eq("client_id", c.id);
    const results = [];
    for (const s of ss || []) {
      const gh = await updateRepoConfig(s.repo, { credit }, on ? "White-label: hide footer credit" : "Restore footer credit");
      await db.from("sites").update({ content: merge(s.content || {}, { credit }) }).eq("id", s.id);
      results.push({ site: s.id, github: gh });
    }
    await log(c.id, (ss || [])[0]?.id || null as any, on ? "white_label_on" : "white_label_off", { brand, results });
    return json({ ok: true, sites: results });
  }

  return json({ error: "Unknown action" }, 400);
});
