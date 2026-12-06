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

function generateCode(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 1000000).padStart(6, '0');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    const provided = url.searchParams.get('token');
    const expected = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');

    if (!expected) {
      // No secret configured in Supabase: every update would be untrusted.
      console.error('TELEGRAM_WEBHOOK_SECRET is not configured');
      return json({ ok: false }, 500);
    }
    if (!provided || provided !== expected) {
      return json({ ok: false }, 401);
    }

    const update = await req.json();
    const message = update.message;
    const chatId = message?.chat?.id?.toString();
    const telegramUserId = message?.from?.id?.toString();
    const text = message?.text;

    if (!chatId || !telegramUserId || typeof text !== 'string') {
      return json({ ok: true });
    }

    // Only private chats are allowed.
    if (message.chat.type !== 'private' || chatId !== telegramUserId) {
      return json({ ok: true });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');

    if (!supabaseUrl || !serviceKey || !botToken) {
      console.error('Missing required environment variables');
      return json({ ok: false }, 500);
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const code = generateCode();
    const codeHash = await sha256Hex(code);
    const now = new Date().toISOString();

    // Invalidate previous unused codes for this Telegram account.
    const { error: expireError } = await admin
      .from('telegram_login_codes')
      .update({ used_at: now })
      .eq('telegram_user_id', telegramUserId)
      .is('used_at', null);

    if (expireError) {
      console.error('Could not invalidate previous codes:', expireError.message);
      return json({ ok: false }, 500);
    }

    // Store only the hash, never the plain code.
    const { error: insertError } = await admin
      .from('telegram_login_codes')
      .insert({
        code_hash: codeHash,
        telegram_user_id: telegramUserId,
        telegram_username: message.from.username ?? null,
        attempts: 0,
        expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
      });

    if (insertError) {
      console.error('Could not save login code:', insertError.message);
      return json({ ok: false }, 500);
    }

    const telegramResponse = await fetch(
      `https://api.telegram.org/bot${botToken}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text:
            `Твой код для входа в SOSOK:\n\n${code}\n\n` +
            'Код действует 5 минут и может быть использован только один раз. ' +
            'Никому не сообщай его.',
        }),
      },
    );

    const telegramResult = await telegramResponse.json();

    if (!telegramResponse.ok || !telegramResult.ok) {
      console.error('Telegram could not send the code');
      await admin
        .from('telegram_login_codes')
        .update({ used_at: new Date().toISOString() })
        .eq('code_hash', codeHash);

      return json({ ok: false }, 500);
    }

    return json({ ok: true });
  } catch (err) {
    console.error(
      'telegram-auth-webhook failed:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return json({ ok: false }, 500);
  }
});

