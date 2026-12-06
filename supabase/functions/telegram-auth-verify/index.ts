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

const MAX_ATTEMPTS = 5;
const CODE_TTL_MS = 5 * 60 * 1000;

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function emailForTelegramId(telegramUserId: string): string {
  return `tg_${telegramUserId}@sosok.internal`;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const { code } = await req.json();
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return json({ error: 'Введите шестизначный код.' }, 400);
    }

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const codeHash = await sha256Hex(code);

    // The newest still-active code record. Wrong guesses are charged against
    // this record so brute force is bounded even though the client never
    // sends a Telegram user id.
    const { data: newest } = await admin
      .from('telegram_login_codes')
      .select('id, attempts, code_hash, used_at, expires_at, telegram_user_id, telegram_username')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!newest) {
      return json({ error: 'Код не найден. Сначала запросите его в Telegram.' }, 404);
    }

    // Server-side expiry on the actual newest record, so a wrong or stale
    // record never masks the real reason.
    if (newest.used_at) {
      return json({ error: 'Этот код уже использован. Запросите новый в Telegram.' }, 410);
    }
    if (new Date(newest.expires_at as string).getTime() < Date.now()) {
      await admin
        .from('telegram_login_codes')
        .update({ used_at: new Date().toISOString() })
        .eq('id', newest.id)
        .is('used_at', null);
      return json({ error: 'Срок действия кода истёк. Запросите новый в Telegram.' }, 410);
    }

    const record = newest;

    if (record.code_hash !== codeHash) {
      const attempts = (record.attempts ?? 0) + 1;
      if (attempts >= MAX_ATTEMPTS) {
        await admin
          .from('telegram_login_codes')
          .update({ attempts, used_at: new Date().toISOString() })
          .eq('id', record.id);
        return json({ error: 'Слишком много неверных попыток. Запросите новый код в Telegram.' }, 429);
      }
      await admin.from('telegram_login_codes').update({ attempts }).eq('id', record.id);
      return json({ error: 'Неверный код. Проверьте его в Telegram и попробуйте снова.' }, 401);
    }

    // Single-use enforcement: atomic claim; only one request can flip used_at.
    const { data: claimed } = await admin
      .from('telegram_login_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('id', record.id)
      .is('used_at', null)
      .select('id')
      .maybeSingle();

    if (!claimed) {
      return json({ error: 'Этот код уже использован. Запросите новый в Telegram.' }, 410);
    }

    // Find or lazily provision the underlying auth user for this Telegram id.
    const email = emailForTelegramId(record.telegram_user_id as string);

    let userId: string | undefined;
    const { data: existingUsers } = await admin.auth.admin.listUsers();
    userId = existingUsers?.users?.find((u) => u.email === email)?.id;

    if (!userId) {
      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: {
          username: record.telegram_username ?? `tg_${record.telegram_user_id}`,
          display_name: record.telegram_username ?? 'Пользователь',
          telegram_user_id: record.telegram_user_id,
        },
      });
      if (createError || !created?.user) {
        console.error('user provisioning failed', createError?.message);
        return json({ error: 'Не удалось создать аккаунт. Попробуйте ещё раз.' }, 500);
      }
      userId = created.user.id;
    }

    // Issue a one-time magic link for this user and exchange it for a real
    // session server-side. The client receives only the resulting session.
    const { data: linkData, error: linkError } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
    });
    if (linkError || !linkData?.properties?.token) {
      console.error('generateLink failed', linkError?.message);
      return json({ error: 'Не удалось создать сессию. Попробуйте ещё раз.' }, 500);
    }

    const verifyRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: Deno.env.get('SUPABASE_ANON_KEY')! },
      body: JSON.stringify({
        type: linkData.properties.verification_type ?? 'magiclink',
        token: linkData.properties.token,
        email,
      }),
    });
    if (!verifyRes.ok) {
      console.error('verify failed', verifyRes.status);
      return json({ error: 'Не удалось подтвердить вход. Попробуйте ещё раз.' }, 500);
    }
    const session = await verifyRes.json();

    const accessToken: string | undefined = session?.access_token;
    const refreshToken: string | undefined = session?.refresh_token;
    if (!accessToken || !refreshToken) {
      return json({ error: 'Сессия не создана. Попробуйте ещё раз.' }, 500);
    }

    return json({
      verified: true,
      session: {
        access_token: accessToken,
        refresh_token: refreshToken,
        expires_in: session.expires_in ?? 3600,
        user: session.user ?? { id: userId },
      },
    });
  } catch (err) {
    console.error('telegram-auth-verify failed', err instanceof Error ? err.message : err);
    return json({ error: 'Внутренняя ошибка. Попробуйте ещё раз.' }, 500);
  }
});
