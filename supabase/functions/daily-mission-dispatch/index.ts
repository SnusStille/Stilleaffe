// Supabase Edge Function (Deno) — The Daily Mission Dispatcher
// Anropas av Supabase pg_cron eller webhook och delegerar säkert till Next.js /api/missions/cron
// med exakt Europe/Stockholm-kontroll och atomiskt DB-lås.

const APP_URL = Deno.env.get('LABEL_LAB_URL') || 'https://stilleaffe.vercel.app';
const CRON_SECRET = Deno.env.get('CRON_SECRET') || '';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }
  const auth = req.headers.get('authorization') || '';
  if (!CRON_SECRET || auth !== `Bearer ${CRON_SECRET}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
  }

  const upstream = await fetch(`${APP_URL}/api/missions/cron`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${CRON_SECRET}`,
      'Content-Type': 'application/json',
    },
  });
  const text = await upstream.text();
  return new Response(text, {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  });
});
