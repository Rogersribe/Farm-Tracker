// Supabase Edge Function: invite-staff
// Deploy:  supabase functions deploy invite-staff
// Only the farm owner can call it. It uses the service-role key (kept server-side, never in the app).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.2';

const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const url = Deno.env.get('SUPABASE_URL')!, anon = Deno.env.get('SUPABASE_ANON_KEY')!, svc = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const caller = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: { user } } = await caller.auth.getUser();
    if (!user) return json({ error: 'Not signed in' }, 401);
    const b = await req.json();
    const { data: isOwner } = await caller.rpc('is_owner', { f: b.farm_id });
    if (!isOwner) return json({ error: 'Only the farm owner can invite staff' }, 403);
    if (!['worker', 'vet'].includes(b.role)) return json({ error: 'Invalid role' }, 400);
    const email = String(b.email || '').trim().toLowerCase();
    if (!email.includes('@')) return json({ error: 'Enter a valid email' }, 400);
    const admin = createClient(url, svc);
    const { error: inviteRowError } = await admin.from('invites').upsert(
      { farm_id: b.farm_id, email, display_name: String(b.name || '').trim(), role: b.role, perms: b.perms ?? {} },
      { onConflict: 'farm_id,email' }
    );
    if (inviteRowError) return json({ error: 'Could not save staff invitation: ' + inviteRowError.message }, 400);
    const { error } = await admin.auth.admin.inviteUserByEmail(email, { data: { display_name: String(b.name || '').trim() }, redirectTo: b.redirectTo });
    if (error) {
      if (/already|registered|exists/i.test(error.message)) {   // person already has an account: attach them to this farm directly
        const r = await admin.rpc('add_member_by_email', { p_farm: b.farm_id, p_email: email, p_name: b.name, p_role: b.role, p_perms: b.perms ?? {} });
        if (r.error) return json({ error: r.error.message }, 400);
        await admin.from('invites').delete().eq('farm_id', b.farm_id).eq('email', email);
        return json({ ok: true, existing: true });
      }
      return json({ error: error.message }, 400);
    }
    return json({ ok: true });
  } catch (e) { return json({ error: String(e) }, 500); }
});
