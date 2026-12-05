import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  MessageCircle,
  LogOut,
  Check,
  CheckCheck,
  ArrowLeft,
  Pencil,
  ShieldCheck,
} from 'lucide-react';
import { supabase, type Message, type Profile } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import Avatar, { useOnline, touchPresence } from '@/components/Avatar';
import { formatChatTime } from '@/lib/format';

interface ChatSummary {
  partner: Profile;
  lastMessage: Message;
  unread: number;
}

interface ChatListProps {
  onOpenChat: (partner: Profile) => void;
  onOpenProfile: () => void;
  onOpenStudio: () => void;
}

export default function ChatList({ onOpenChat, onOpenProfile, onOpenStudio }: ChatListProps) {
  const { session, profile } = useAuth();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Profile[]>([]);
  const [searching, setSearching] = useState(false);
  const online = useOnline(chats.map((c) => c.partner));

  useEffect(() => {
    if (!session) return;
    const userId = session.user.id;
    touchPresence(userId);
    const timer = setInterval(() => touchPresence(userId), 120000);

    const fetchChats = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(500);
      if (error || !data) {
        setLoading(false);
        return;
      }

      const partnerIds = [...new Set(data.map((m) => (m.sender_id === userId ? m.receiver_id : m.sender_id)))];
      const { data: partners } = await supabase.from('profiles').select('*').in('id', partnerIds);
      const partnerMap = new Map((partners ?? []).map((p: Profile) => [p.id, p]));

      const summaries = new Map<string, ChatSummary>();
      const unread = new Map<string, number>();
      for (const m of data as Message[]) {
        if (m.receiver_id === userId && !m.read_at) {
          unread.set(m.sender_id, (unread.get(m.sender_id) ?? 0) + 1);
        }
        const pid = m.sender_id === userId ? m.receiver_id : m.sender_id;
        if (!summaries.has(pid)) summaries.set(pid, { partner: partnerMap.get(pid)!, lastMessage: m, unread: 0 });
      }
      setChats(
        [...summaries.values()]
          .filter((c) => c.partner)
          .map((c) => ({ ...c, unread: unread.get(c.partner.id) ?? 0 }))
      );
      setLoading(false);
    };

    fetchChats();

    const channel = supabase
      .channel('chat-list')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload) => {
          const row = (payload.new ?? payload.old) as Message;
          if (row.sender_id !== userId && row.receiver_id !== userId) return;
          fetchChats();
        }
      )
      .subscribe();

    return () => {
      clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [session]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .neq('id', session!.user.id)
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
        .limit(10);
      setSearchResults(data ?? []);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, session]);

  const myOnline = useMemo(
    () => profile ? Date.now() - new Date(profile.last_seen_at).getTime() < 5 * 60 * 1000 : false,
    [profile]
  );

  return (
    <div className="min-h-dvh bg-neutral-950 flex flex-col">
      <header className="bg-neutral-950/90 backdrop-blur border-b border-neutral-900 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sticky top-0 z-10">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <button onClick={onOpenProfile} aria-label="Мой профиль">
              {profile && <Avatar profile={profile} online={myOnline} />}
            </button>
            <div className="min-w-0">
              <h1 className="text-white font-bold text-lg leading-tight truncate">
                {profile ? profile.display_name : '…'}
              </h1>
              <p className="text-neutral-500 text-xs truncate">
                {profile ? `@${profile.username}` : ''}
              </p>
            </div>
          </div>
          {session?.user.email?.toLowerCase() === (import.meta.env.VITE_STUDIO_ADMIN_EMAIL || '').toLowerCase() && import.meta.env.VITE_STUDIO_ADMIN_EMAIL && (
            <button onClick={onOpenStudio} aria-label="SOSOK Studio" title="SOSOK Studio"
              className="w-10 h-10 rounded-full flex items-center justify-center text-violet-300 hover:bg-violet-500/10 transition-colors">
              <ShieldCheck size={20} />
            </button>
          )}
          <button
            onClick={() => supabase.auth.signOut()}
            aria-label="Выйти"
            className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-500 hover:text-red-400 hover:bg-neutral-900 transition-colors"
          >
            <LogOut size={20} />
          </button>
        </div>
        <div className="relative">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск людей по имени…"
            className="w-full bg-neutral-900 rounded-xl pl-10 pr-4 py-2.5 text-white text-sm placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-violet-500 transition"
          />
        </div>
      </header>

      <main className="flex-1 pb-4">
        {searching && (
          <div className="px-4 pt-4">
            <p className="text-neutral-500 text-xs font-medium uppercase tracking-wider mb-2">Результаты поиска</p>
            {searchResults.length === 0 && (
              <p className="text-neutral-500 text-sm py-4 text-center">Никого не найдено</p>
            )}
            {searchResults.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setQuery('');
                  onOpenChat(p);
                }}
                className="w-full flex items-center gap-3 py-2.5 px-2 -mx-2 rounded-xl hover:bg-neutral-900 transition-colors text-left"
              >
                <Avatar profile={p} />
                <div className="min-w-0">
                  <p className="text-white font-medium truncate">{p.display_name}</p>
                  <p className="text-neutral-500 text-sm truncate">@{p.username}</p>
                </div>
                <MessageCircle size={18} className="ml-auto text-violet-500 shrink-0" />
              </button>
            ))}
          </div>
        )}

        {!searching && (
          <>
            {loading ? (
              <div className="flex items-center justify-center py-20 text-neutral-600 text-sm">Загрузка…</div>
            ) : chats.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 px-8 text-center">
                <div className="w-16 h-16 rounded-full bg-neutral-900 flex items-center justify-center mb-4">
                  <MessageCircle size={28} className="text-neutral-600" />
                </div>
                <p className="text-white font-medium mb-1">Пока нет диалогов</p>
                <p className="text-neutral-500 text-sm">Найдите человека по имени и напишите первым</p>
              </div>
            ) : (
              <ul className="divide-y divide-neutral-900">
                {chats.map((c) => (
                  <li key={c.partner.id}>
                    <button
                      onClick={() => onOpenChat(c.partner)}
                      className="w-full flex items-center gap-3 px-4 py-3.5 hover:bg-neutral-900/60 active:bg-neutral-900 transition-colors text-left"
                    >
                      <Avatar profile={c.partner} online={online.has(c.partner.id)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-white font-medium truncate">{c.partner.display_name}</p>
                          <span className="text-neutral-500 text-xs shrink-0">
                            {formatChatTime(c.lastMessage.created_at)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <p className="text-neutral-500 text-sm truncate">
                            {c.lastMessage.sender_id === session?.user.id && (
                              <span className="inline-flex mr-1 align-[-2px]">
                                {c.lastMessage.read_at ? (
                                  <CheckCheck size={14} className="text-violet-500" />
                                ) : (
                                  <Check size={14} className="text-neutral-500" />
                                )}
                              </span>
                            )}
                            {c.lastMessage.content}
                          </p>
                          {c.unread > 0 && (
                            <span className="bg-violet-500 text-neutral-950 text-xs font-bold rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center shrink-0">
                              {c.unread}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  );
}
