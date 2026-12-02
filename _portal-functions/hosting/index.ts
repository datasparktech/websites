// DataSpark hosting: lets hosting customers deploy their own static site from the client portal.
// Flow: upload_url (signed Storage URL for a ZIP) -> browser uploads -> deploy (unzip, Cloudflare Pages Direct Upload).
// Also: list, connect_domain, domain_status, move_request, admin_list.
// Static sites go to Cloudflare Pages (one Direct Upload project per account). WordPress accounts are fulfilled by our team.
import { admin, cors, json } from "./mini.ts";
import { unzipSync } from "npm:fflate@0.8.2";
import { blake3 } from "npm:@noble/hashes@1.4.0/blake3";
import { bytesToHex } from "npm:@noble/hashes@1.4.0/utils";

const db = admin();
const ACCT = Deno.env.get("CLOUDFLARE_ACCOUNT_ID") || "545c891bed4be11b4a9f23fceb7d822b";
const CF_TOKEN = () => Deno.env.get("CLOUDFLARE_API_TOKEN") || Deno.env.get("CLOUDFLARE_API_TOKE") || "";
const BUCKET = "hosting-uploads";
const LIMITS: Record<string, { files: number; mb: number; domains: number }> = {
  free: { files: 300, mb: 25, domains: 0 }, starter: { files: 1500, mb: 100, domains: 1 }, business: { files: 5000, mb: 250, domains: 3 }, pro: { files: 15000, mb: 500, domains: 10 },
};
const SKIP = /(^|\/)(\.git|node_modules|\.wrangler|__MACOSX|functions)(\/|$)|(^|\/)\.DS_Store$|(^|\/)(_worker\.js|_routes\.json)$/;
const TYPES: Record<string, string> = { html: "text/html", htm: "text/html", css: "text/css", js: "application/javascript", mjs: "application/javascript", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon", txt: "text/plain", xml: "application/xml", pdf: "application/pdf", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wasm: "application/wasm", map: "application/json", webmanifest: "application/manifest+json" };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

async function cf(path: string, init: RequestInit = {}, token?: string, accountScoped = true) {
  const base = accountScoped ? `https://api.cloudflare.com/client/v4/accounts/${ACCT}` : "https://api.cloudflare.com/client/v4";
  const headers: Record<string, string> = { Authorization: `Bearer ${token || CF_TOKEN()}` };
  if (!(init.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const r = await fetch(base + path, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> || {}) } });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok && j.success !== false, status: r.status, j };
}
const cfErr = (r: any) => (r.j?.errors || [])[0]?.message || `Cloudflare ${r.status}`;

function b64(u: Uint8Array) {
  let s = ""; const CH = 0x8000;
  for (let i = 0; i < u.length; i += CH) s += String.fromCharCode(...u.subarray(i, i + CH));
  return btoa(s);
}

async function who(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt) return null;
  const { data: u } = await db.auth.getUser(jwt);
  if (!u?.user) return null;
  let aal = ""; try { aal = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).aal; } catch { /* */ }
  const { data: prof } = await db.from("profiles").select("role,email").eq("id", u.user.id).single();
  return { id: u.user.id, email: (prof?.email || u.user.email || "").toLowerCase(), isAdmin: prof?.role === "admin" && aal === "aal2" };
}
async function myAccounts(w: any) {
  const { data: cl } = await db.from("clients").select("id").eq("owner_user", w.id);
  const ids = (cl || []).map((c: any) => c.id);
  const { data: mem } = await db.from("client_members").select("client_id").eq("user_id", w.id);
  (mem || []).forEach((m: any) => ids.push(m.client_id));
  const q = db.from("hosting_accounts").select("*").order("created_at", { ascending: false });
  const { data } = ids.length ? await q.or(`client_id.in.(${ids.join(",")}),email.eq.${w.email}`) : await q.eq("email", w.email);
  return data || [];
}
async function account(w: any, id: string) {
  if (w.isAdmin) return (await db.from("hosting_accounts").select("*").eq("id", id).maybeSingle()).data;
  return (await myAccounts(w)).find((a: any) => a.id === id) || null;
}

async function ensureProject(a: any) {
  if (a.pages_project) return a.pages_project as string;
  let name = `ds-${slug(a.business || a.name || a.email.split("@")[0]) || "site"}`.slice(0, 50);
  for (let i = 0; i < 4; i++) {
    const r = await cf("/pages/projects", { method: "POST", body: JSON.stringify({ name, production_branch: "main" }) });
    if (r.ok) {
      const sub = r.j.result?.subdomain || `${name}.pages.dev`;
      await db.from("hosting_accounts").update({ pages_project: name, pages_url: `https://${sub}` }).eq("id", a.id);
      a.pages_project = name; a.pages_url = `https://${sub}`;
      return name;
    }
    if (/already|exists|8000002|8000007/i.test(JSON.stringify(r.j.errors || []))) { name = `${name.slice(0, 44)}-${Math.random().toString(36).slice(2, 6)}`; continue; }
    throw new Error("Couldn't create the hosting project: " + cfErr(r));
  }
  throw new Error("Couldn't find a free project name. Please try again.");
}

async function deployZip(a: any, zip: Uint8Array) {
  const lim = LIMITS[a.tier] || LIMITS.free;
  if (zip.length > lim.mb * 1024 * 1024) throw new Error(`That ZIP is over your plan's ${lim.mb} MB limit.`);
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(zip); } catch { throw new Error("That file isn't a valid ZIP."); }
  let paths = Object.keys(files).filter((p) => !p.endsWith("/") && !SKIP.test(p));
  // strip a single top-level folder ("mysite/index.html" -> "index.html")
  const tops = new Set(paths.map((p) => p.split("/")[0]));
  if (tops.size === 1 && paths.every((p) => p.includes("/"))) {
    const t = [...tops][0] + "/"; const nf: Record<string, Uint8Array> = {};
    for (const p of paths) nf[p.slice(t.length)] = files[p];
    files = nf; paths = Object.keys(nf);
  }
  if (!paths.some((p) => /^index\.html?$/i.test(p))) throw new Error("Your ZIP needs an index.html at the top level.");
  if (paths.length > lim.files) throw new Error(`Your plan allows ${lim.files} files; this ZIP has ${paths.length}.`);
  const special: Record<string, Uint8Array> = {};
  for (const sp of ["_redirects", "_headers"]) if (files[sp]) { special[sp] = files[sp]; paths = paths.filter((p) => p !== sp); }
  for (const p of paths) if (files[p].length > 25 * 1024 * 1024) throw new Error(`${p} is over 25 MB, which is the per-file limit.`);

  const project = await ensureProject(a);
  // 1) upload token
  let t = await cf(`/pages/projects/${project}/upload-token`);
  if (!t.ok) t = await cf(`/pages/projects/${project}/upload-token`, { method: "POST" });
  const jwt = t.j.result?.jwt;
  if (!jwt) throw new Error("Couldn't start the upload: " + cfErr(t));
  // 2) hash + upload assets
  const manifest: Record<string, string> = {}, assets: { key: string; value: string; type: string }[] = [];
  for (const p of paths) {
    const base = p.split("/").pop() || "", dot = base.lastIndexOf(".");
    const rawExt = dot > 0 ? base.slice(dot + 1) : "", ext = rawExt.toLowerCase(), v = b64(files[p]);
    const key = bytesToHex(blake3(new TextEncoder().encode(v + rawExt))).slice(0, 32);
    manifest["/" + p] = key;
    if (!assets.find((x) => x.key === key)) assets.push({ key, value: v, type: TYPES[ext] || "application/octet-stream" });
  }
  const miss = await cf("/pages/assets/check-missing", { method: "POST", body: JSON.stringify({ hashes: assets.map((x) => x.key) }) }, jwt, false);
  const missing = new Set<string>(miss.ok ? miss.j.result || [] : assets.map((x) => x.key));
  const todo = assets.filter((x) => missing.has(x.key));
  let batch: typeof todo = [], size = 0;
  const flush = async () => {
    if (!batch.length) return;
    const r = await cf("/pages/assets/upload", { method: "POST", body: JSON.stringify(batch.map((x) => ({ key: x.key, value: x.value, metadata: { contentType: x.type }, base64: true }))) }, jwt, false);
    if (!r.ok) throw new Error("Upload failed: " + cfErr(r));
    batch = []; size = 0;
  };
  for (const x of todo) { if (batch.length >= 500 || size + x.value.length > 40e6) await flush(); batch.push(x); size += x.value.length; }
  await flush();
  await cf("/pages/assets/upsert-hashes", { method: "POST", body: JSON.stringify({ hashes: assets.map((x) => x.key) }) }, jwt, false);
  // 3) deployment
  const fd = new FormData();
  fd.append("manifest", JSON.stringify(manifest));
  fd.append("branch", "main");
  for (const [k, v] of Object.entries(special)) fd.append(k, new Blob([v as unknown as BlobPart], { type: "text/plain" }), k);
  const d = await cf(`/pages/projects/${project}/deployments`, { method: "POST", body: fd });
  if (!d.ok) throw new Error("Deployment failed: " + cfErr(d));
  await db.from("hosting_accounts").update({ last_upload_at: new Date().toISOString(), uploads: (a.uploads || 0) + 1, updated_at: new Date().toISOString() }).eq("id", a.id);
  return { files: paths.length, url: a.pages_url, deployment_url: d.j.result?.url };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const w = await who(req);
    if (!w) return json({ error: "Please sign in again." }, 401);
    const b = await req.json().catch(() => ({}));
    const action = String(b.action || "");

    if (action === "list") {
      const rows = await myAccounts(w);
      return json({ ok: true, accounts: rows.map((a: any) => ({ ...a, limits: LIMITS[a.tier] })) });
    }
    if (action === "admin_list") {
      if (!w.isAdmin) return json({ error: "Admins only" }, 403);
      const { data } = await db.from("hosting_accounts").select("*").order("created_at", { ascending: false }).limit(500);
      return json({ ok: true, accounts: data || [] });
    }
    if (action === "admin_update") {
      if (!w.isAdmin) return json({ error: "Admins only" }, 403);
      const patch: Record<string, unknown> = {};
      for (const k of ["status", "notes", "pages_url", "domain"]) if (k in b) patch[k] = b[k];
      await db.from("hosting_accounts").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", String(b.id));
      return json({ ok: true });
    }

    const a = await account(w, String(b.account_id || ""));
    if (!a) return json({ error: "Hosting account not found" }, 404);
    if (a.status === "cancelled") return json({ error: "This hosting plan is cancelled. Choose a plan to reactivate it." }, 403);

    if (action === "upload_url" || action === "deploy") {
      if (a.type !== "static") return json({ error: "WordPress sites are managed in your WordPress dashboard. Our team sends your login by email." }, 400);
      if (a.status !== "active") return json({ error: "Your plan isn't active yet. If you just paid, wait a minute and refresh." }, 403);
      if (!CF_TOKEN()) return json({ error: "Uploads are being set up. Please try again later or email domains@datasparktech.com." }, 503);
    }
    if (action === "upload_url") {
      const path = `${a.id}/${Date.now()}.zip`;
      const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error) throw error;
      return json({ ok: true, path, token: data.token, signed_url: data.signedUrl });
    }
    if (action === "deploy") {
      const path = String(b.path || "");
      if (!path.startsWith(a.id + "/")) return json({ error: "Bad upload path" }, 400);
      const { data: blob, error } = await db.storage.from(BUCKET).download(path);
      if (error || !blob) return json({ error: "Upload not found. Please try again." }, 404);
      try {
        const res = await deployZip(a, new Uint8Array(await blob.arrayBuffer()));
        return json({ ok: true, ...res });
      } finally {
        await db.storage.from(BUCKET).remove([path]).catch(() => {});
      }
    }
    if (action === "connect_domain") {
      const lim = LIMITS[a.tier] || LIMITS.free;
      if (!lim.domains) return json({ error: "Custom domains start on the Starter plan." }, 403);
      if (!a.pages_project) return json({ error: "Upload your site first, then connect your domain." }, 400);
      const domain = String(b.domain || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
      if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) return json({ error: "Enter a domain like yourbusiness.com" }, 400);
      const cur = await cf(`/pages/projects/${a.pages_project}/domains`);
      const count = (cur.j.result || []).length;
      if (count >= lim.domains && !(cur.j.result || []).find((d: any) => d.name === domain)) return json({ error: `Your plan includes ${lim.domains} custom domain${lim.domains > 1 ? "s" : ""}. Upgrade for more.` }, 403);
      const r = await cf(`/pages/projects/${a.pages_project}/domains`, { method: "POST", body: JSON.stringify({ name: domain }) });
      if (!r.ok && !/already/i.test(cfErr(r))) return json({ error: cfErr(r) }, 400);
      if (!a.domain) await db.from("hosting_accounts").update({ domain }).eq("id", a.id);
      const target = (a.pages_url || "").replace("https://", "");
      return json({ ok: true, domain, dns: [{ type: "CNAME", name: domain.split(".").length > 2 ? domain.split(".")[0] : "www", value: target }, { type: "CNAME (or ALIAS / flattening) for the root", name: "@", value: target }],
        note: "If your domain is with DataSpark Domains, reply to your welcome email and we'll set these records for you." });
    }
    if (action === "domain_status") {
      if (!a.pages_project) return json({ ok: true, domains: [] });
      const r = await cf(`/pages/projects/${a.pages_project}/domains`);
      return json({ ok: true, domains: (r.j.result || []).map((d: any) => ({ name: d.name, status: d.status, ssl: d.certificate_authority ? d.status : null, error: d.verification_data?.error_message || null })) });
    }
    if (action === "move_request") {
      if (a.tier === "free") return json({ error: "Free site moves are included on paid plans." }, 403);
      const details = String(b.details || "").slice(0, 2000);
      await db.from("hosting_accounts").update({ wants_move: true, move_details: details }).eq("id", a.id);
      await db.from("tasks").insert({ client_id: a.client_id, title: `Move hosting site for ${a.business || a.email} (${a.type} ${a.tier})`, due_date: new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10), priority: "high" }).then(() => {}, () => {});
      const key = Deno.env.get("RESEND_API_KEY");
      if (key) await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: "DataSpark Domains <domains@datasparktech.com>", to: ["connect@datasparktech.com"], subject: `Site move requested: ${a.email}`, html: `<p>${a.type} ${a.tier} hosting for ${a.email}.</p><pre style="white-space:pre-wrap">${details.replace(/</g, "&lt;")}</pre>` }) }).catch(() => {});
      return json({ ok: true });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: (e as Error).message || "Something went wrong" }, 500);
  }
});
