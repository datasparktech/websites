// Minimal Stripe REST helper (no SDK). Uses the STRIPE_SECRET_KEY edge-function secret.
// Events are verified by fetching them back from Stripe, so no webhook signing secret is needed.

const API = "https://api.stripe.com/v1";

export const stripeReady = () => !!Deno.env.get("STRIPE_SECRET_KEY");

// Stripe wants form encoding with bracketed keys: line_items[0][price_data][currency]=usd
function encode(obj: unknown, prefix = "", out: string[] = []): string[] {
  if (obj === undefined || obj === null) return out;
  if (Array.isArray(obj)) obj.forEach((v, i) => encode(v, `${prefix}[${i}]`, out));
  else if (typeof obj === "object") for (const [k, v] of Object.entries(obj as Record<string, unknown>)) encode(v, prefix ? `${prefix}[${k}]` : k, out);
  else out.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(obj))}`);
  return out;
}

export async function stripe(method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, unknown>, idem?: string) {
  const key = Deno.env.get("STRIPE_SECRET_KEY");
  if (!key) throw new Error("Online payments are being set up. Please try again shortly or email connect@datasparktech.com.");
  // Our Checkout adds its own Texas sales tax line, so opt out of Stripe Managed Payments (merchant of record),
  // which the account has on by default and which rejects our sessions.
  if (method === "POST" && path === "/checkout/sessions" && params && params.mode !== "setup" && !("managed_payments" in params)) params = { ...params, managed_payments: { enabled: false } };
  const qs = params ? encode(params).join("&") : "";
  const url = API + path + (method === "GET" && qs ? (path.includes("?") ? "&" : "?") + qs : "");
  const r = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/x-www-form-urlencoded", "Stripe-Version": "2024-06-20", ...(idem ? { "Idempotency-Key": idem } : {}) },
    body: method === "GET" ? undefined : qs,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message || `Stripe ${r.status}`);
  return j;
}

export const cents = (n: number) => Math.round(n * 100);

// Find or create a Stripe customer for an email (reuses the newest match).
export async function customerFor(email: string, name?: string, meta: Record<string, string> = {}) {
  const found = await stripe("GET", "/customers", { email, limit: 1 });
  if (found.data?.[0]) return found.data[0].id as string;
  const c = await stripe("POST", "/customers", { email, name: name || undefined, metadata: meta });
  return c.id as string;
}
