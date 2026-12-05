import { useState, type FormEvent } from 'react';
import { ArrowLeft, Check, AtSign, User } from 'lucide-react';
import { supabase, type Profile } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import Avatar from '@/components/Avatar';

const COLORS = ['#0E9F8A', '#E8590C', '#D64545', '#3B82F6', '#EAB308', '#9333EA', '#EC4899', '#22C55E'];

const USERNAME_RE = /^[a-zA-Z0-9_]{3,24}$/;

interface ProfileScreenProps {
  onBack: () => void;
}

export default function ProfileScreen({ onBack }: ProfileScreenProps) {
  const { profile, session } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.display_name ?? '');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [color, setColor] = useState(profile?.avatar_color ?? COLORS[0]);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  if (!profile || !session) return null;

  const cleanUsername = username.trim().toLowerCase();

  const validate = (): string | null => {
    const name = displayName.trim();
    if (name.length < 1) return 'Введите имя.';
    if (!USERNAME_RE.test(cleanUsername)) {
      return 'Имя пользователя: 3–24 символа, только латинские буквы, цифры и _';
    }
    return null;
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    setError(null);
    setStatus('saving');

    if (cleanUsername !== profile.username) {
      const { data: taken } = await supabase
        .from('profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .neq('id', session.user.id)
        .maybeSingle();
      if (taken) {
        setError('Это имя пользователя уже занято.');
        setStatus('idle');
        return;
      }
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        display_name: displayName.trim(),
        username: cleanUsername,
        bio: bio.trim() || null,
        avatar_color: color,
      })
      .eq('id', session.user.id);

    if (updateError) {
      const conflict = updateError.message.includes('duplicate key');
      setError(conflict ? 'Это имя пользователя уже занято.' : 'Не удалось сохранить. Попробуйте ещё раз.');
      setStatus('error');
      return;
    }
    setStatus('saved');
    setTimeout(onBack, 700);
  };

  return (
    <div className="min-h-dvh bg-neutral-950">
      <header className="border-b border-neutral-900 px-3 py-2.5 flex items-center gap-2 sticky top-0 bg-neutral-950/95 backdrop-blur z-10 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <button
          onClick={onBack}
          aria-label="Назад"
          className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
        >
          <ArrowLeft size={22} />
        </button>
        <h1 className="text-white font-semibold text-lg">Мой профиль</h1>
      </header>

      <form onSubmit={save} className="px-4 py-6 max-w-md mx-auto space-y-6">
        <div className="flex flex-col items-center gap-3">
          <Avatar profile={{ display_name: displayName || profile.username, avatar_color: color }} size="xl" />
          <p className="text-neutral-500 text-sm">@{profile.username}</p>
        </div>

        <div>
          <label htmlFor="display-name" className="block text-sm text-neutral-300 mb-1.5">
            Никнейм
          </label>
          <div className="relative">
            <User size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              id="display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={50}
              className="w-full bg-neutral-900 border border-neutral-800 rounded-xl pl-10 pr-4 py-3 text-white placeholder-neutral-600 focus:outline-none focus:border-violet-500 transition-colors"
            />
          </div>
          <p className="text-neutral-500 text-xs mt-1.5">Как вас будут видеть в чатах и в шапке приложения</p>
        </div>

        <div>
          <label htmlFor="username" className="block text-sm text-neutral-300 mb-1.5">
            Имя пользователя
          </label>
          <div className="relative">
            <AtSign size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              maxLength={24}
              spellCheck={false}
              autoComplete="off"
              className={`w-full bg-neutral-900 border rounded-xl pl-10 pr-4 py-3 text-white placeholder-neutral-600 focus:outline-none transition-colors ${
                error && error.includes('Имя пользователя')
                  ? 'border-red-500/60'
                  : 'border-neutral-800 focus:border-violet-500'
              }`}
            />
          </div>
          <p className="text-neutral-500 text-xs mt-1.5">Уникальное имя для поиска: латиница, цифры и _, 3–24 символа</p>
        </div>

        <div>
          <label htmlFor="bio" className="block text-sm text-neutral-300 mb-1.5">
            О себе
          </label>
          <textarea
            id="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={3}
            maxLength={160}
            placeholder="Пара слов о вас…"
            className="w-full bg-neutral-900 border border-neutral-800 rounded-xl px-4 py-3 text-white placeholder-neutral-600 focus:outline-none focus:border-violet-500 transition-colors resize-none"
          />
        </div>

        <div>
          <p className="block text-sm text-neutral-300 mb-2">Цвет аватара</p>
          <div className="flex flex-wrap gap-3">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                aria-label={`Цвет ${c}`}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-transform ${
                  color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-neutral-950 scale-105' : 'hover:scale-105'
                }`}
                style={{ backgroundColor: c }}
              >
                {color === c && <Check size={16} className="text-neutral-950" />}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-xl px-4 py-3">
            {error}
          </div>
        )}
        {status === 'saved' && (
          <div className="bg-violet-500/10 border border-violet-500/30 text-violet-400 text-sm rounded-xl px-4 py-3 text-center">
            Сохранено!
          </div>
        )}

        <button
          type="submit"
          disabled={status === 'saving' || (displayName === profile.display_name && cleanUsername === profile.username && bio === (profile.bio ?? '') && color === profile.avatar_color)}
          className="w-full bg-violet-500 hover:bg-violet-400 disabled:opacity-50 text-neutral-950 font-semibold rounded-xl py-3 transition-colors"
        >
          {status === 'saving' ? 'Сохранение…' : 'Сохранить'}
        </button>
      </form>
    </div>
  );
}
