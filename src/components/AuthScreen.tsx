import { Send, ShieldCheck } from 'lucide-react';

const TELEGRAM_BOT_URL = 'https://t.me/Sosok_Auth_Bot?start=auth';

export default function AuthScreen() {
  return (
    <div className="min-h-dvh bg-neutral-950 flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-10">
          <div className="w-16 h-16 rounded-2xl bg-teal-500 flex items-center justify-center mb-4 shadow-lg shadow-teal-500/20">
            <Send size={30} className="text-neutral-950 -ml-0.5 mt-0.5" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-wide">SOSOK</h1>
          <p className="text-neutral-400 mt-2 text-sm text-center">
            Вход и регистрация только через Telegram
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-neutral-900/70 p-5 mb-5">
          <div className="flex items-center gap-2 text-white font-semibold mb-2">
            <ShieldCheck size={18} className="text-teal-400" />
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
          className="w-full flex items-center justify-center gap-2 bg-teal-500 hover:bg-teal-400 active:scale-[0.99] text-neutral-950 font-semibold rounded-xl py-3.5 transition-all"
        >
          <Send size={18} />
          Продолжить через Telegram
        </a>

        <p className="text-center text-xs text-neutral-500 mt-5 leading-5">
          Откроется <span className="text-neutral-300">@Sosok_Auth_Bot</span>. Запустите бота и нажмите «Получить код».
          <br />
          Регистрация по email отключена.
        </p>
      </div>
    </div>
  );
}
