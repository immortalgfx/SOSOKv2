import { useEffect, useState } from 'react';
import { supabase, type Profile } from '@/lib/supabase';
import { formatLastSeen, initials } from '@/lib/format';

interface AvatarProps {
  profile: Pick<Profile, 'display_name' | 'avatar_color'>;
  size?: 'md' | 'lg' | 'xl';
  online?: boolean;
}

export default function Avatar({ profile, size = 'md', online }: AvatarProps) {
  const sizes = {
    md: 'w-12 h-12 text-sm',
    lg: 'w-16 h-16 text-lg',
    xl: 'w-24 h-24 text-3xl',
  };
  const dots = { md: 'w-3 h-3 -right-0.5', lg: 'w-4 h-4 -right-0.5', xl: 'w-5 h-5 right-1' };

  return (
    <div className="relative shrink-0">
      <div
        className={`${sizes[size]} rounded-full flex items-center justify-center font-semibold text-neutral-950 select-none`}
        style={{ backgroundColor: profile.avatar_color }}
      >
        {initials(profile.display_name)}
      </div>
      {online !== undefined && (
        <span
          className={`${dots[size]} ${online ? 'bg-emerald-400' : 'bg-neutral-600'} absolute bottom-0 rounded-full border-2 border-neutral-950`}
        />
      )}
    </div>
  );
}

export function useOnline(profiles: Profile[] | undefined): Set<string> {
  const [online, setOnline] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!profiles || profiles.length === 0) return;
    let active = true;

    const check = async () => {
      const cutoff = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const fresh = new Set(
        profiles.filter((p) => p.last_seen_at > cutoff).map((p) => p.id)
      );
      if (active) setOnline(fresh);
    };

    check();
    const timer = setInterval(check, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [profiles]);

  return online;
}

export async function touchPresence(userId: string) {
  await supabase.from('profiles').update({ last_seen_at: new Date().toISOString() }).eq('id', userId);
}

export { formatLastSeen };
