// Retired diagnostic endpoint (Dynadot API access confirmed working on 2026-12-02).
Deno.serve(() => new Response(JSON.stringify({ ok: true, retired: true }), { headers: { "Content-Type": "application/json" } }));
