import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function emailForTelegramId(id: string): string {
  return `tg_${id}@sosok.internal`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Метод не поддерживается.' }, 405);
  }

  try {
    const { code } = await req.json();

    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return json({ error: 'Введите шестизначный код.' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!supabaseUrl || !serviceKey) {
      console.error('Missing Supabase environment variables');
      return json({ error: 'Ошибка конфигурации сервера.' }, 500);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const codeHash = await sha256Hex(code);

    const { data: record, error: findError } = await admin
      .from('telegram_login_codes')
      .select('id, attempts, used_at, expires_at, telegram_user_id, telegram_username')
      .eq('code_hash', codeHash)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (findError) {
      console.error('Code lookup failed:', findError.message);
      return json({ error: 'Ошибка проверки кода.' }, 500);
    }

    if (!record) {
      return json({
        error: 'Неверный код. Проверьте его в Telegram.',
      }, 401);
    }

    if (record.used_at) {
      return json({
        error: 'Этот код уже использован. Запросите новый.',
      }, 410);
    }

    if (new Date(record.expires_at).getTime() < Date.now()) {
      return json({
        error: 'Срок действия кода истёк. Запросите новый.',
      }, 410);
    }

    if (record.attempts >= 5) {
      return json({
        error: 'Слишком много попыток. Запросите новый код.',
      }, 429);
    }

    const now = new Date().toISOString();

    // Claim the code once. Concurrent requests cannot use it twice.
    const { data: claimed, error: claimError } = await admin
      .from('telegram_login_codes')
      .update({ used_at: now })
      .eq('id', record.id)
      .is('used_at', null)
      .select('id')
      .maybeSingle();

    if (claimError || !claimed) {
      return json({
        error: 'Код уже использован или недействителен. Запросите новый.',
      }, 410);
    }

    const email = emailForTelegramId(record.telegram_user_id);

    // Find the existing account, including users beyond the first page.
    let user = null;

    for (let page = 1; page <= 20; page++) {
      const { data, error } = await admin.auth.admin.listUsers({
        page,
        perPage: 1000,
      });

      if (error) {
        console.error('User lookup failed:', error.message);
        return json({ error: 'Не удалось найти аккаунт.' }, 500);
      }

      user = data.users.find((item) => item.email === email) ?? null;

      if (user || data.users.length < 1000) break;
    }

    // Create an account if this Telegram user is signing in for the first time.
    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          username: record.telegram_username ?? `tg_${record.telegram_user_id}`,
          display_name: record.telegram_username ?? 'Пользователь',
          telegram_user_id: record.telegram_user_id,
        },
      });

      if (error || !data.user) {
        console.error('Account creation failed:', error?.message);
        return json({ error: 'Не удалось создать аккаунт.' }, 500);
      }

      user = data.user;
    }

    // Generate a Supabase magic link and exchange its hash for a session.
    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });

    if (linkError || !linkData?.properties?.hashed_token) {
      console.error('Magic link generation failed:', linkError?.message);
      return json({ error: 'Не удалось создать сессию.' }, 500);
    }

    const { data: authData, error: authError } =
      await admin.auth.verifyOtp({
        token_hash: linkData.properties.hashed_token,
        type: 'magiclink',
      });

    if (authError || !authData.session) {
      console.error('Session creation failed:', authError?.message);
      return json({ error: 'Не удалось открыть сессию. Запросите новый код.' }, 500);
    }

    return json({
      verified: true,
      session: {
        access_token: authData.session.access_token,
        refresh_token: authData.session.refresh_token,
        expires_in: authData.session.expires_in,
        user: authData.session.user,
      },
      profile_hint: {
        username: record.telegram_username ?? null,
      },
    });
  } catch (err) {
    console.error(
      'telegram-auth-verify failed:',
      err instanceof Error ? err.message : 'Unknown error',
    );

    return json({
      error: 'Внутренняя ошибка. Попробуйте ещё раз.',
    }, 500);
  }
});

