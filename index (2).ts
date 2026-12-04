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

function deviceLabelFromRequest(req: Request): string {
  const ua = req.headers.get('user-agent') ?? 'Неизвестное устройство';
  let browser = 'Браузер';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\//i.test(ua) || /opera/i.test(ua)) browser = 'Opera';
  else if (/chrome\//i.test(ua) && !/edg/i.test(ua)) browser = 'Chrome';
  else if (/safari\//i.test(ua) && !/chrome/i.test(ua)) browser = 'Safari';
  else if (/firefox\//i.test(ua)) browser = 'Firefox';

  let os = '';
  if (/android/i.test(ua)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/windows/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  return os ? `${browser} · ${os}` : browser;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function createLoginAlert(
  admin: SupabaseClient,
  userId: string,
  attemptId: string,
  deviceLabel: string
): Promise<void> {
  await admin.from('messages').insert({
    sender_id: userId,
    receiver_id: userId,
    content: `Обнаружен вход в ваш аккаунт с устройства «${deviceLabel}». Если это вы, подтвердите попытку в чате ниже. Если это не вы — отклоните её и смените пароль.`,
    kind: 'security',
    meta: { attempt_id: attemptId, type: 'login_alert' },
  });
}

const MAX_ATTEMPTS_PER_HOUR = 500;
const ATTEMPT_TTL_MS = 15 * 60 * 1000;

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const { email, password, device_token } = await req.json();
    if (typeof email !== 'string' || typeof password !== 'string') {
      return json({ error: 'Неверный запрос' }, 400);
    }

    const admin = serviceClient();

    // Blunt password guessing: global rate limit on login starts.
    const cutoff = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count } = await admin
      .from('login_attempts')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', cutoff);
    if ((count ?? 0) > MAX_ATTEMPTS_PER_HOUR) {
      return json({ error: 'Слишком много попыток входа. Попробуйте позже.' }, 429);
    }

    // Verify credentials WITHOUT creating a session (no tokens are issued here).
    const verifyRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: Deno.env.get('SUPABASE_ANON_KEY')! },
      body: JSON.stringify({ email, password }),
    });
    if (!verifyRes.ok) {
      return json({ error: 'Неверный email или пароль.' }, 401);
    }
    const verified = await verifyRes.json();
    const userId: string | undefined = verified?.user?.id;
    if (!userId) {
      return json({ error: 'Неверный email или пароль.' }, 401);
    }

    // A device token from a previously completed login marks the browser as known.
    let deviceHash: string | null = null;
    if (typeof device_token === 'string' && device_token.length >= 32) {
      deviceHash = await sha256Hex(device_token);
    }
    let knownDevice = false;
    if (deviceHash) {
      const { data } = await admin
        .from('devices')
        .select('id')
        .eq('user_id', userId)
        .eq('device_hash', deviceHash)
        .maybeSingle();
      knownDevice = Boolean(data);
    }

    const label = deviceLabelFromRequest(req);
    const isNewDevice = !knownDevice;

    // Expire stale pending attempts before creating a new one.
    await admin
      .from('login_attempts')
      .update({ status: 'expired', updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('status', 'pending')
      .lt('created_at', new Date(Date.now() - ATTEMPT_TTL_MS).toISOString());

    const { data: attempt, error: attemptError } = await admin
      .from('login_attempts')
      .insert({ user_id: userId, device_label: label, is_new_device: isNewDevice, status: 'pending' })
      .select('id')
      .single();
    if (attemptError || !attempt) {
      return json({ error: 'Не удалось начать вход. Попробуйте ещё раз.' }, 500);
    }

    // Send the one-time code to the account's email via built-in OTP.
    const otpRes = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: Deno.env.get('SUPABASE_ANON_KEY')! },
      body: JSON.stringify({ email, create_user: false }),
    });
    if (!otpRes.ok) {
      console.error('otp send failed', otpRes.status);
      await admin
        .from('login_attempts')
        .update({ status: 'expired', updated_at: new Date().toISOString() })
        .eq('id', attempt.id);
      return json({ error: 'Не удалось отправить код на почту. Попробуйте ещё раз.' }, 502);
    }

    // Notify already-trusted devices about a login from a new one.
    if (isNewDevice) {
      const { data: trusted } = await admin.from('devices').select('id').eq('user_id', userId).limit(1);
      if ((trusted ?? []).length > 0) {
        await createLoginAlert(admin, userId, attempt.id, label);
      }
    }

    return json({ attempt_id: attempt.id, needs_device_approval: isNewDevice });
  } catch (err) {
    console.error('auth-login failed', err instanceof Error ? err.message : err);
    return json({ error: 'Внутренняя ошибка. Попробуйте ещё раз.' }, 500);
  }
});
