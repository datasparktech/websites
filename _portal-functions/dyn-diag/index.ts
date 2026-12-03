// Retired diagnostic endpoint. Safe to delete in Supabase → Edge Functions.
Deno.serve(() => new Response(JSON.stringify({ error: "Gone" }), { status: 410, headers: { "Content-Type": "application/json" } }));
