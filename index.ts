import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function serviceClient(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function bearerUser(req: Request): Promise<string | null> {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return null;
  const admin = serviceClient();
  const { data } = await admin.auth.getUser(token);
  return data?.user?.id ?? null;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const userId = await bearerUser(req);
    if (!userId) return json({ error: 'Требуется вход в аккаунт.' }, 401);

    const { device_token, attempt_id } = await req.json();
    if (typeof device_token !== 'string' || device_token.length < 32) {
      return json({ error: 'Неверный запрос' }, 400);
    }

    const admin = serviceClient();
    const deviceHash = await sha256Hex(device_token);

    if (typeof attempt_id === 'string') {
      const { data: attempt } = await admin
        .from('login_attempts')
        .select('id, user_id, status, device_label')
        .eq('id', attempt_id)
        .maybeSingle();
      if (!attempt || attempt.user_id !== userId) {
        return json({ error: 'Попытка входа не найдена.' }, 404);
      }
      if (attempt.status !== 'approved') {
        return json(
          { error: attempt.status === 'denied' ? 'Вход был отклонён.' : 'Вход ещё не подтверждён.' },
          409
        );
      }
      await admin
        .from('login_attempts')
        .update({ status: 'completed', updated_at: new Date().toISOString() })
        .eq('id', attempt.id);
    }

    // Trust this browser for future logins; only the SHA-256 hash is stored.
    const { data: existing } = await admin
      .from('devices')
      .select('id')
      .eq('user_id', userId)
      .eq('device_hash', deviceHash)
      .maybeSingle();

    if (!existing) {
      await admin.from('devices').insert({ user_id: userId, device_hash: deviceHash });
    } else {
      await admin.from('devices').update({ last_used_at: new Date().toISOString() }).eq('id', existing.id);
    }

    return json({ trusted: true });
  } catch (err) {
    console.error('auth-device failed', err instanceof Error ? err.message : err);
    return json({ error: 'Внутренняя ошибка. Попробуйте ещё раз.' }, 500);
  }
});
