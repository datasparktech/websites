import { createClient } from "npm:@supabase/supabase-js@2";
export const admin = () => createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
export const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
// Background jobs: the timer sends x-cron-secret (kept in Vault); cron-only actions refuse calls without it.
export async function isCron(req: Request): Promise<boolean> {
  const k = req.headers.get("x-cron-secret") || "";
  if (k.length < 32) return false;
  const { data } = await admin().rpc("cron_ok", { p: k });
  return data === true;
}
// Any signed-in portal user (client or admin), or null.
export async function signedIn(req: Request) {
  const jwt = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!jwt || jwt.split(".").length !== 3) return null;
  const { data } = await admin().auth.getUser(jwt);
  return data?.user || null;
}
export const denied = () => json({ error: "Not allowed" }, 401);
