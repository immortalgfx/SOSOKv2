import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, Send, ShieldCheck, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';

const TELEGRAM_BOT_URL = 'https://t.me/Sosok_Auth_Bot?start=auth';
const CODE_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;
const CODE_TTL_SECONDS = 600;

interface CodeScreenProps {
  onBack: () => void;
}

export default function TelegramCodeScreen({ onBack }: CodeScreenProps) {
  const [digits, setDigits] = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [ttl, setTtl] = useState(CODE_TTL_SECONDS);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputs.current[0]?.focus();
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCooldown((v) => (v > 0 ? v - 1 : 0));
      setTtl((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const setDigit = (index: number, value: string) => {
    setDigits((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleChange = (index: number, raw: string) => {
    setError(null);
    const value = raw.replace(/\D/g, '');
    if (!value) {
      setDigit(index, '');
      return;
    }
    if (value.length > 1) {
      // Paste or fast entry: distribute across cells.
      const chars = value.slice(0, CODE_LENGTH - index).split('');
      setDigits((prev) => {
        const next = [...prev];
        chars.forEach((ch, offset) => {
          next[index + offset] = ch;
        });
        return next;
      });
      const last = Math.min(index + chars.length, CODE_LENGTH - 1);
      inputs.current[last]?.focus();
      return;
    }
    setDigit(index, value);
    if (index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputs.current[index - 1]?.focus();
      setDigit(index - 1, '');
      e.preventDefault();
    }
    if (e.key === 'ArrowLeft' && index > 0) inputs.current[index - 1]?.focus();
    if (e.key === 'ArrowRight' && index < CODE_LENGTH - 1) inputs.current[index + 1]?.focus();
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, CODE_LENGTH);
    if (!pasted) return;
    setDigits((prev) => {
      const next = [...prev];
      pasted.split('').forEach((ch, i) => {
        next[i] = ch;
      });
      return next;
    });
    inputs.current[Math.min(pasted.length, CODE_LENGTH - 1)]?.focus();
  };

  const confirm = async () => {
    const code = digits.join('');
    if (code.length !== CODE_LENGTH || checking) return;
    setChecking(true);
    setError(null);

    try {
    const url = 'https://twgcbhrbzlgckcbxhfqp.supabase.co/functions/v1/telegram-auth-verify';
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
         Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({ code }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.session?.access_token) {
        setError(body?.error ?? 'Не удалось подтвердить код. Попробуйте ещё раз.');
        setDigits(Array(CODE_LENGTH).fill(''));
        inputs.current[0]?.focus();
        setChecking(false);
        return;
      }
      // Establish the Supabase session client-side from server-issued tokens.
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: body.session.access_token,
        refresh_token: body.session.refresh_token,
      });
      if (sessionError) {
        setError('Не удалось открыть сессию. Попробуйте ещё раз.');
        setChecking(false);
        return;
      }
   } catch (err) {
  console.error('Telegram auth request failed:', err);
  setError(
    err instanceof Error
      ? `Ошибка запроса: ${err.message}`
      : 'Не удалось отправить запрос.'
  );
  setChecking(false);
}
};
  const requestNewCode = () => {
    if (cooldown > 0) return;
    setCooldown(RESEND_COOLDOWN_SECONDS);
    setTtl(CODE_TTL_SECONDS);
    setDigits(Array(CODE_LENGTH).fill(''));
    setError(null);
    inputs.current[0]?.focus();
    window.open(TELEGRAM_BOT_URL, '_blank', 'noopener');
  };

  const mm = Math.floor(ttl / 60);
  const ss = ttl % 60;
  const codeComplete = digits.every((d) => d !== '');

  return (
    <div className="min-h-dvh bg-neutral-950 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <button
          onClick={onBack}
          aria-label="Назад"
          className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors mb-6"
        >
          <ArrowLeft size={22} />
        </button>

        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-violet-500 flex items-center justify-center mb-4 shadow-lg shadow-violet-500/25">
            <Send size={30} className="text-neutral-950 -ml-0.5 mt-0.5" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-wide">Введите код подтверждения</h1>
          <p className="text-neutral-400 mt-2 text-sm text-center leading-6">
            Откройте чат с <span className="text-violet-300">@Sosok_Auth_Bot</span> в Telegram,
            отправьте полученный шестизначный код сюда.
          </p>
        </div>

        <div className="flex justify-center gap-2 mb-4" onPaste={handlePaste}>
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => {
                inputs.current[index] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={CODE_LENGTH}
              value={digit}
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              aria-label={`Цифра ${index + 1}`}
              className={`w-12 h-14 rounded-xl bg-neutral-900 border text-center text-xl font-bold text-white focus:outline-none transition-all ${
                error
                  ? 'border-red-500/60'
                  : digit
                    ? 'border-violet-500/70 shadow-md shadow-violet-500/10'
                    : 'border-neutral-800 focus:border-violet-500'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-xl px-4 py-3 mb-4 text-center">
            {error}
          </div>
        )}

        <p className="text-center text-xs text-neutral-500 mb-6">
          {ttl > 0 ? (
            <>
              Код действует ещё{' '}
              <span className="text-neutral-300 tabular-nums">
                {mm}:{String(ss).padStart(2, '0')}
              </span>
            </>
          ) : (
            'Срок действия кода истёк. Запросите новый.'
          )}
        </p>

        <button
          onClick={confirm}
          disabled={!codeComplete || checking}
          className="w-full flex items-center justify-center gap-2 bg-violet-500 hover:bg-violet-400 active:scale-[0.99] disabled:opacity-40 disabled:hover:bg-violet-500 text-neutral-950 font-semibold rounded-xl py-3.5 transition-all mb-3"
        >
          <ShieldCheck size={18} />
          {checking ? 'Проверяем…' : 'Подтвердить код'}
        </button>

        <button
          onClick={requestNewCode}
          disabled={cooldown > 0}
          className="w-full flex items-center justify-center gap-2 border border-neutral-800 hover:border-neutral-700 hover:bg-neutral-900 disabled:opacity-40 text-neutral-300 font-medium rounded-xl py-3.5 transition-colors text-sm"
        >
          <RefreshCw size={16} />
          {cooldown > 0 ? `Новый код через ${cooldown} с` : 'Запросить новый код'}
        </button>

        <p className="text-center text-xs text-neutral-500 mt-5 leading-5">
          Если код не пришёл, откройте бота заново и отправьте ему любую цифру — он пришлёт новый.
        </p>
      </div>
    </div>
  );
}
