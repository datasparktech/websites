// Timer/admin-only helper: download image files from URLs and commit them into a client site repo in one commit.
// Used to move a client's own photos (or free-license stock) off third-party hosts into their site.
// POST (x-cron-secret) {repo: "datasparktech/<site>", files: [{url, path}], message?}  -> {ok, sha, files:[{path,bytes,type}|{path,error}]}
import { json, isCron, cors } from "./mini.ts";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";
async function gh(path: string, init: RequestInit = {}) {
  const r = await fetch("https://api.github.com" + path, { ...init, headers: { Authorization: `Bearer ${Deno.env.get("GITHUB_TOKEN")}`, Accept: "application/vnd.github+json", "User-Agent": "dataspark-portal", "Content-Type": "application/json" } });
  return { ok: r.ok, status: r.status, j: await r.json().catch(() => ({})) as any };
}
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!(await isCron(req))) return json({ error: "Not allowed" }, 401);
  const b = await req.json().catch(() => ({}));
  const repo = String(b.repo || "");
  if (!/^datasparktech\/[a-z0-9-]+$/.test(repo)) return json({ error: "bad repo" }, 400);
  const files = (Array.isArray(b.files) ? b.files : []).slice(0, 30);
  const out: any[] = [], tree: any[] = [];
  for (const f of files) {
    const path = String(f.path || "");
    if (!/^assets\/[a-z0-9._\/-]+$/i.test(path) || path.includes("..")) { out.push({ path, error: "bad path" }); continue; }
    try {
      const r = await fetch(String(f.url), { headers: { "User-Agent": UA, Accept: "image/*,*/*" }, signal: AbortSignal.timeout(25000) });
      const type = r.headers.get("content-type") || "";
      if (!r.ok || !/^image\//.test(type)) { out.push({ path, error: `HTTP ${r.status} ${type}` }); continue; }
      const buf = new Uint8Array(await r.arrayBuffer());
      if (buf.length > 15_000_000) { out.push({ path, error: "too large" }); continue; }
      const blob = await gh(`/repos/${repo}/git/blobs`, { method: "POST", body: JSON.stringify({ content: b64(buf), encoding: "base64" }) });
      if (!blob.ok) { out.push({ path, error: `blob ${blob.status}` }); continue; }
      tree.push({ path, mode: "100644", type: "blob", sha: blob.j.sha });
      out.push({ path, bytes: buf.length, type });
    } catch (e) { out.push({ path, error: String((e as Error).message).slice(0, 100) }); }
  }
  if (!tree.length) return json({ ok: false, files: out });
  const info = await gh(`/repos/${repo}`); const branch = info.j.default_branch || "main";
  const ref = await gh(`/repos/${repo}/git/ref/heads/${branch}`); const parent = ref.j.object.sha;
  const pc = await gh(`/repos/${repo}/git/commits/${parent}`);
  const t = await gh(`/repos/${repo}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: pc.j.tree.sha, tree }) });
  const c = await gh(`/repos/${repo}/git/commits`, { method: "POST", body: JSON.stringify({ message: String(b.message || "Add site images"), tree: t.j.sha, parents: [parent], author: { name: "DataSpark Tech", email: "connect@datasparktech.com" } }) });
  const up = await gh(`/repos/${repo}/git/refs/heads/${branch}`, { method: "PATCH", body: JSON.stringify({ sha: c.j.sha }) });
  return json({ ok: up.ok, sha: c.j.sha, files: out });
});
