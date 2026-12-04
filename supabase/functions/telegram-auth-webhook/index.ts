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

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    // Telegram sends secret_token in the URL path when setWebhook uses a secret.
    const url = new URL(req.url);
    const provided = url.searchParams.get('token');
    const expected = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')!;
    if (!expected || !provided || provided !== expected) {
      return json({ ok: false }, 401);
    }

    const update = await req.json();
    const msg = update.message ?? update.callback_query?.message;
    const chatId = msg?.chat?.id?.toString();
    const text: string = update.message?.text ?? '';

    if (!chatId || !text) return json({ ok: true });

    // /start auth or any 6-digit message is treated as a login code request.
    const codeMatch = text.match(/\b(\d{6})\b/);
    if (!codeMatch) {
      if (text.startsWith('/start')) {
        await fetch(`https://api.telegram.org/bot${Deno.env.get('TELEGRAM_BOT_TOKEN')}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: 'Отправьте полученный в приложении код для входа в SOSOK.',
          }),
        });
      }
      return json({ ok: true });
    }

    const code = codeMatch[1];
    const codeHash = await sha256Hex(code);
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Expire stale codes, then store the new hashed code for this Telegram user.
    await admin
      .from('telegram_login_codes')
      .update({ used_at: new Date().toISOString() })
      .eq('telegram_user_id', chatId)
      .is('used_at', null)
      .lt('expires_at', new Date().toISOString());

    await admin.from('telegram_login_codes').insert({
      code_hash: codeHash,
      telegram_user_id: chatId,
      telegram_username: update.message?.from?.username ?? null,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });

    await fetch(`https://api.telegram.org/bot${Deno.env.get('TELEGRAM_BOT_TOKEN')}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: `Код принят. Вернитесь в SOSOK и введите его в течение 10 минут.`,
      }),
    });

    return json({ ok: true });
  } catch (err) {
    console.error('telegram-auth-webhook failed', err instanceof Error ? err.message : err);
    return json({ ok: false }, 500);
  }
});

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
