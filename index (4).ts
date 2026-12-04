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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    // Only an already authenticated device may approve or reject a login.
    const userId = await bearerUser(req);
    if (!userId) return json({ error: 'Требуется вход в аккаунт.' }, 401);

    const { attempt_id, decision } = await req.json();
    if (typeof attempt_id !== 'string' || (decision !== 'approved' && decision !== 'denied')) {
      return json({ error: 'Неверный запрос' }, 400);
    }

    const admin = serviceClient();

    const { data: attempt } = await admin
      .from('login_attempts')
      .select('id, user_id, status, device_label, created_at')
      .eq('id', attempt_id)
      .maybeSingle();

    if (!attempt) return json({ error: 'Попытка не найдена.' }, 404);
    if (attempt.user_id !== userId) return json({ error: 'Нет доступа к этой попытке.' }, 403);
    if (attempt.status !== 'pending') return json({ error: 'Эта попытка уже обработана.' }, 409);

    const ageMs = Date.now() - new Date(attempt.created_at as string).getTime();
    if (ageMs > 15 * 60 * 1000) {
      await admin
        .from('login_attempts')
        .update({ status: 'expired', updated_at: new Date().toISOString() })
        .eq('id', attempt.id);
      return json({ error: 'Попытка истекла.' }, 410);
    }

    await admin
      .from('login_attempts')
      .update({ status: decision, updated_at: new Date().toISOString() })
      .eq('id', attempt.id);

    await admin.from('messages').insert({
      sender_id: userId,
      receiver_id: userId,
      content:
        decision === 'approved'
          ? `Вы подтвердили вход с устройства «${attempt.device_label}».`
          : `Вы отклонили вход с устройства «${attempt.device_label}». Если это были не вы, смените пароль.`,
      kind: 'security',
      meta: { attempt_id: attempt.id, type: 'login_decision', decision },
    });

    return json({ ok: true, decision });
  } catch (err) {
    console.error('auth-decide failed', err instanceof Error ? err.message : err);
    return json({ error: 'Внутренняя ошибка. Попробуйте ещё раз.' }, 500);
  }
});
