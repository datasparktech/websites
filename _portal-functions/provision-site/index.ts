// Admin: create a new private client website repo from the template and add the site record.
import { admin, cors, json } from "./mini.ts";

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
  let b: any; try { b = await req.json(); } catch { return json({ error: "Bad request" }, 400); }
  const token = Deno.env.get("GITHUB_TOKEN");
  const owner = Deno.env.get("GITHUB_OWNER") || "datasparktech";
  const template = Deno.env.get("GITHUB_TEMPLATE_REPO") || "datasparktech/client-template";
  const name = String(b.repo_name || "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  if (!name) return json({ error: "Enter a repo name" }, 400);
  if (!token) return json({ error: "GITHUB_TOKEN secret is not set" }, 400);
  const r = await fetch(`https://api.github.com/repos/${template}/generate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" },
    body: JSON.stringify({ owner, name, private: true, description: `Website for ${String(b.site_name || name).slice(0, 100)} - built by DataSpark Tech LLC` }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const hint = r.status === 404 ? "Template repo not found, or the token can't see it." : r.status === 403 ? "The GitHub token needs 'Administration: Read and write' permission." : r.status === 422 ? "A repo with that name already exists." : "";
    return json({ error: `GitHub said ${r.status}. ${hint}`.trim() }, 400);
  }
  const { data: site, error } = await db.from("sites").insert({ client_id: b.client_id, name: b.site_name || "Main website", repo: j.full_name, status: "preview", plan: b.plan || "care", host: "cloudflare" }).select().single();
  if (error) return json({ error: error.message }, 500);
  await db.from("activity").insert({ client_id: b.client_id, site_id: site.id, actor: u.user.id, action: "site_repo_created", detail: { repo: j.full_name } });
  return json({ ok: true, repo: j.full_name, url: j.html_url, site_id: site.id });
});
