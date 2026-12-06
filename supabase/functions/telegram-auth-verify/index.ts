import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, X-Client-Info, Apikey',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const CODE_TTL_MS = 10 * 60 * 1000;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(input),
  );

  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function emailForTelegramId(id: string) {
  return `tg_${id}@sosok.internal`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');

    if (!supabaseUrl || !serviceKey || !anonKey) {
      console.error('Missing Supabase environment variables');
      return json({ error: 'Server configuration error' }, 500);
    }

    const { code } = await req.json();

    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return json({ error: 'Введите шестизначный код.' }, 400);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    const codeHash = await sha256Hex(code);

    const { data: record, error: lookupError } = await admin
      .from('telegram_login_codes')
      .select(
        'id, attempts, code_hash, used_at, expires_at, telegram_user_id, telegram_username',
      )
      .eq('code_hash', codeHash)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      console.error('Code lookup failed:', lookupError.message);
      return json({ error: 'Ошибка поиска кода.' }, 500);
    }

    if (!record) {
      return json({
        error: 'Код не найден. Запросите новый код в Telegram.',
      }, 404);
    }

    if (record.used_at) {
      return json({ error: 'Код уже использован. Запросите новый.' }, 410);
    }

    if (
      !record.expires_at ||
      new Date(record.expires_at).getTime() < Date.now() ||
      Date.now() - new Date(record.expires_at).getTime() > CODE_TTL_MS
    ) {
      await admin
        .from('telegram_login_codes')
        .update({ used_at: new Date().toISOString() })
        .eq('id', record.id)
        .is('used_at', null);

      return json({ error: 'Срок действия кода истёк. Запросите новый.' }, 410);
    }

    if ((record.attempts ?? 0) >= 5) {
      return json({ error: 'Слишком много попыток. Запросите новый код.' }, 429);
    }

    const { data: claimed, error: claimError } = await admin
      .from('telegram_login_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', record.id)
      .is('used_at', null)
      .select('id')
      .maybeSingle();

    if (claimError) {
      console.error('Code claim failed:', claimError.message);
      return json({ error: 'Не удалось подтвердить код.' }, 500);
    }

    if (!claimed) {
      return json({ error: 'Код уже использован. Запросите новый.' }, 410);
    }

    const email = emailForTelegramId(String(record.telegram_user_id));

    let userId: string | undefined;

    const { data: existingUsers, error: usersError } =
      await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });

    if (usersError) {
      console.error('User lookup failed:', usersError.message);
      return json({ error: 'Не удалось найти аккаунт.' }, 500);
    }

    userId = existingUsers.users.find((u) => u.email === email)?.id;

    if (!userId) {
      const { data: created, error: createError } =
        await admin.auth.admin.createUser({
          email,
          email_confirm: true,
          user_metadata: {
            username: record.telegram_username ?? `tg_${record.telegram_user_id}`,
            display_name: record.telegram_username ?? 'Пользователь',
            telegram_user_id: record.telegram_user_id,
          },
        });

      if (createError || !created?.user) {
        console.error('User creation failed:', createError?.message);
        return json({ error: 'Не удалось создать аккаунт.' }, 500);
      }

      userId = created.user.id;
    }

    const { data: linkData, error: linkError } =
      await admin.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });

    const tokenHash = linkData?.properties?.hashed_token;

    if (linkError || !tokenHash) {
      console.error('Magic link generation failed:', linkError?.message);
      return json({ error: 'Не удалось создать сессию.' }, 500);
    }

    const verifyRes = await fetch(`${supabaseUrl}/auth/v1/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: anonKey,
      },
      body: JSON.stringify({
        type: linkData.properties.verification_type ?? 'magiclink',
        token_hash: tokenHash,
      }),
    });

    const session = await verifyRes.json();

    if (!verifyRes.ok) {
      console.error('Session verification failed:', verifyRes.status, session);
      return json({ error: 'Не удалось подтвердить вход.' }, 500);
    }

    if (!session?.access_token || !session?.refresh_token) {
      console.error('Session tokens missing');
      return json({ error: 'Сессия не создана.' }, 500);
    }

    return json({
      verified: true,
      session: {
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: session.expires_in ?? 3600,
        user: session.user ?? { id: userId },
      },
    });
  } catch (err) {
    console.error(
      'telegram-auth-verify failed:',
      err instanceof Error ? err.message : 'Unknown error',
    );

    return json({ error: 'Внутренняя ошибка. Попробуйте ещё раз.' }, 500);
  }
});

