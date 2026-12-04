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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const { attempt_id, email_code } = await req.json();
    if (typeof attempt_id !== 'string' || typeof email_code !== 'string') {
      return json({ error: 'Неверный запрос' }, 400);
    }

    const admin = serviceClient();

    const { data: attempt } = await admin
      .from('login_attempts')
      .select('id, user_id, status, created_at, is_new_device')
      .eq('id', attempt_id)
      .maybeSingle();

    if (!attempt) return json({ error: 'Попытка входа не найдена.' }, 404);
    if (attempt.status !== 'pending') return json({ error: 'Сессия входа истекла. Войдите заново.' }, 410);

    const ageMs = Date.now() - new Date(attempt.created_at as string).getTime();
    if (ageMs > 15 * 60 * 1000) {
      await admin
        .from('login_attempts')
        .update({ status: 'expired', updated_at: new Date().toISOString() })
        .eq('id', attempt.id);
      return json({ error: 'Код истёк. Войдите заново.' }, 410);
    }

    const { data: authUser, error: userError } = await admin.auth.admin.getUserById(attempt.user_id as string);
    const email: string | undefined = authUser?.user?.email;
    if (userError || !email) return json({ error: 'Не удалось проверить код.' }, 500);

    // Verify the one-time code against Supabase Auth's built-in OTP. Server-side.
    const verifyRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: Deno.env.get('SUPABASE_ANON_KEY')! },
      body: JSON.stringify({ type: 'email', email, token: email_code }),
    });

    if (!verifyRes.ok) {
      return json({ error: 'Неверный код. Проверьте письмо и попробуйте снова.' }, 401);
    }

    await admin
      .from('login_attempts')
      .update({ status: 'approved', updated_at: new Date().toISOString() })
      .eq('id', attempt.id);

    return json({ verified: true, needs_device_approval: attempt.is_new_device === true });
  } catch (err) {
    console.error('auth-status failed', err instanceof Error ? err.message : err);
    return json({ error: 'Внутренняя ошибка. Попробуйте ещё раз.' }, 500);
  }
});
