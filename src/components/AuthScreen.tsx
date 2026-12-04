import { useState } from 'react';
import { Send, ShieldCheck } from 'lucide-react';
import TelegramCodeScreen from '@/components/TelegramCodeScreen';

const TELEGRAM_BOT_URL = 'https://t.me/Sosok_Auth_Bot?start=auth';

export default function AuthScreen() {
  const [stage, setStage] = useState<'start' | 'code'>('start');

  if (stage === 'code') return <TelegramCodeScreen onBack={() => setStage('start')} />;

  return (
    <div className="min-h-dvh bg-neutral-950 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-10">
          <div className="w-16 h-16 rounded-2xl bg-violet-500 flex items-center justify-center mb-4 shadow-lg shadow-violet-500/25">
            <Send size={30} className="text-neutral-950 -ml-0.5 mt-0.5" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-wide">SOSOK</h1>
          <p className="text-neutral-400 mt-2 text-sm text-center">
            Вход и регистрация только через Telegram
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/70 p-5 mb-5">
          <div className="flex items-center gap-2 text-white font-semibold mb-2">
            <ShieldCheck size={18} className="text-violet-400" />
            Защита аккаунта
          </div>
          <p className="text-sm leading-6 text-neutral-400">
            Подтвердите, что вы владеете Telegram-аккаунтом. Бот SOSOK Auth Bot выдаст одноразовый код для входа.
          </p>
        </div>

        <a
          href={TELEGRAM_BOT_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setTimeout(() => setStage('code'), 800)}
          className="w-full flex items-center justify-center gap-2 bg-violet-500 hover:bg-violet-400 active:scale-[0.99] text-neutral-950 font-semibold rounded-xl py-3.5 transition-all"
        >
          <Send size={18} />
          Продолжить через Telegram
        </a>

        <button
          onClick={() => setStage('code')}
          className="w-full text-center text-xs text-neutral-500 hover:text-neutral-300 mt-5 leading-5 transition-colors"
        >
          Уже получили код? Ввести код подтверждения
        </button>
      </div>
    </div>
  );
}
