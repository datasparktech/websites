// ResellersPanel (duoservers) API helper: places hosting/server orders paid from the reseller wallet.
// Secrets: RESELLERSPANEL_API_PASSWORD (the custom API password set in Reseller Tools > API Password).
// Store name: RESELLERSPANEL_STORE (default store247563). Requires API "Advanced Mode" approval.
import { XMLParser } from "npm:fast-xml-parser@4.4.1";

const API = "https://api.duoservers.com/";
export const rpReady = () => !!Deno.env.get("RESELLERSPANEL_API_PASSWORD");

function flat(obj: unknown, prefix: string, out: [string, string][]) {
  if (obj === undefined || obj === null) return;
  if (Array.isArray(obj)) obj.forEach((v, i) => flat(v, `${prefix}[${i}]`, out));
  else if (typeof obj === "object") for (const [k, v] of Object.entries(obj as Record<string, unknown>)) flat(v, prefix ? `${prefix}[${k}]` : k, out);
  else out.push([prefix, String(obj)]);
}

export async function rp(section: string, command: string, params: Record<string, unknown> = {}) {
  const pass = Deno.env.get("RESELLERSPANEL_API_PASSWORD");
  if (!pass) throw new Error("ResellersPanel API is not connected yet");
  const pairs: [string, string][] = [["auth_username", Deno.env.get("RESELLERSPANEL_STORE") || "store247563"], ["auth_password", pass], ["section", section], ["command", command], ["return_type", "xml"]];
  flat(params, "", pairs);
  const body = new URLSearchParams(pairs);
  const r = await fetch(API, { method: "POST", body, signal: AbortSignal.timeout(45000) });
  const text = await r.text();
  const x = new XMLParser({ ignoreAttributes: true, parseTagValue: true }).parse(text);
  // find the first object carrying error_code anywhere in the response
  const find = (o: any): any => { if (!o || typeof o !== "object") return null; if ("error_code" in o) return o; for (const v of Object.values(o)) { const f = find(v); if (f) return f; } return null; };
  const res = find(x) || x;
  if (Number(res?.error_code ?? 0) !== 0) throw new Error(`ResellersPanel ${command}: ${res.error_msg || "error " + res.error_code}`);
  return res;
}

// Walk any API result and collect {id, name} items.
function items(o: any, acc: any[] = []): any[] {
  if (!o || typeof o !== "object") return acc;
  if (Array.isArray(o)) { o.forEach((v) => items(v, acc)); return acc; }
  const name = o.name ?? o.plan_name ?? o.title, id = o.id ?? o.plan_id ?? o.product_id ?? o.rp_product_id;
  if (name != null && id != null) acc.push({ ...o, _id: Number(id), _name: String(name) });
  for (const v of Object.values(o)) if (v && typeof v === "object") items(v, acc);
  return acc;
}

const LIST_CMD: Record<string, string> = { wordpress: "get_plans", vps: "get_vps", semi: "get_semidedicated", dedicated: "get_dedicated" };
export async function planId(type: string, rpName: string) {
  const res = await rp("products", LIST_CMD[type] || "get_plans", { no_prices: 1, offered: 1 });
  const want = rpName.toLowerCase().replace(/\s+/g, " ").trim();
  const list = items(res);
  const hit = list.find((p) => p._name.toLowerCase().trim() === want) || list.find((p) => p._name.toLowerCase().includes(want) || want.includes(p._name.toLowerCase()));
  if (!hit) throw new Error(`Plan "${rpName}" not found in the ResellersPanel ${type} list (${list.map((p) => p._name).slice(0, 12).join(", ")})`);
  return hit._id;
}

export async function pickOs(type: "vps" | "dedicated") {
  const res = await rp("oses", type === "vps" ? "vps_os" : "dedicated_os", {});
  const list = res.vps_os ?? res.dedicated_os ?? {};
  const imgs: string[] = [];
  for (const [k, v] of Object.entries(list as Record<string, any>)) { if (v && typeof v === "object" && Number(v.active ?? 1) === 1) imgs.push(String(v.image || k)); }
  const os = imgs.find((s) => /ubuntu.*24/i.test(s)) || imgs.find((s) => /ubuntu.*22/i.test(s)) || imgs.find((s) => /ubuntu/i.test(s)) || imgs.find((s) => /debian/i.test(s)) || imgs.find((s) => /alma|rocky/i.test(s));
  if (!os) throw new Error("No supported OS returned by ResellersPanel");
  return os;
}

// Live stock for a dedicated server plan (null when it can't be checked).
export async function dedicatedStock(rpName: string): Promise<number | null> {
  if (!rpReady()) return null;
  try {
    const res = await rp("products", "get_dedicated", { no_prices: 1, offered: 1 });
    const hit = items(res).find((p) => p._name.toLowerCase() === rpName.toLowerCase());
    if (!hit) return 0;
    const st = hit.stock;
    if (st == null) return null;
    let n = 0; const walk = (o: any) => { if (typeof o === "number" || /^\d+$/.test(String(o))) n += Number(o); else if (o && typeof o === "object") Object.values(o).forEach(walk); };
    walk(st); return n;
  } catch { return null; }
}

export async function freeUsername(seed: string) {
  const base = (seed.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^[0-9]+/, "") || "dsclient").slice(0, 10);
  for (let i = 0; i < 6; i++) {
    const u = `${base}${Math.floor(100 + Math.random() * 900)}`;
    try { await rp("validate", "username_free", { text: u }); return u; } catch { /* taken, try again */ }
  }
  throw new Error("Could not find a free ResellersPanel username");
}

export function strongPassword(n = 18) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(n));
  let s = [...b].map((x) => chars[x % chars.length]).join("");
  return s.slice(0, n - 3) + "#7k".split("").sort(() => Math.random() - 0.5).join("");
}
