import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowLeft, Send, Check, CheckCheck } from 'lucide-react';
import { supabase, type Message, type Profile } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import Avatar, { touchPresence } from '@/components/Avatar';
import { formatLastSeen, formatTime } from '@/lib/format';

interface ChatScreenProps {
  partner: Profile;
  onBack: () => void;
}

interface Bubble {
  msg: Message;
  mine: boolean;
  showDay: boolean;
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Сегодня';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Вчера';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
}

export default function ChatScreen({ partner, onBack }: ChatScreenProps) {
  const { session, profile } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [partnerLive, setPartnerLive] = useState(partner);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const userId = session!.user.id;

  useEffect(() => {
    setLoading(true);
    setPartnerLive(partner);

    const load = async () => {
      const { data, error: err } = await supabase
        .from('messages')
        .select('*')
        .or(
          `and(sender_id.eq.${userId},receiver_id.eq.${partner.id}),and(sender_id.eq.${partner.id},receiver_id.eq.${userId})`
        )
        .order('created_at', { ascending: true })
        .limit(200);
      if (!err && data) setMessages(data as Message[]);
      setLoading(false);
    };
    load();

    const markRead = async () => {
      await supabase
        .from('messages')
        .update({ read_at: new Date().toISOString() })
        .eq('receiver_id', userId)
        .eq('sender_id', partner.id)
        .is('read_at', null);
    };
    markRead();
    touchPresence(userId);
    const presenceTimer = setInterval(() => touchPresence(userId), 120000);

    const channel = supabase
      .channel(`chat-${partner.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload) => {
          const row = (payload.new ?? payload.old) as Message;
          const relevant =
            (row.sender_id === userId && row.receiver_id === partner.id) ||
            (row.sender_id === partner.id && row.receiver_id === userId);
          if (!relevant) return;
          if (payload.eventType === 'DELETE') {
            setMessages((prev) => prev.filter((m) => m.id !== row.id));
          } else {
            setMessages((prev) => {
              const exists = prev.some((m) => m.id === row.id);
              if (exists) return prev.map((m) => (m.id === row.id ? row : m));
              return [...prev, row];
            });
            if (row.sender_id === partner.id) markRead();
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${partner.id}`,
        },
        (payload) => {
          setPartnerLive(payload.new as Profile);
        }
      )
      .subscribe();

    return () => {
      clearInterval(presenceTimer);
      supabase.removeChannel(channel);
    };
  }, [partner.id, userId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    setText('');

    const optimistic: Message = {
      id: `temp-${Date.now()}`,
      sender_id: userId,
      receiver_id: partner.id,
      content,
      read_at: null,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimistic]);

    const { data, error: err } = await supabase
      .from('messages')
      .insert({ sender_id: userId, receiver_id: partner.id, content })
      .select()
      .single();

    if (err || !data) {
      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      setText(content);
      setError('Сообщение не отправлено. Попробуйте ещё раз.');
    } else {
      setMessages((prev) => prev.map((m) => (m.id === optimistic.id ? (data as Message) : m)));
    }
    setSending(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const partnerOnline = Date.now() - new Date(partnerLive.last_seen_at).getTime() < 5 * 60 * 1000;

  const bubbles: Bubble[] = [];
  let lastDay = '';
  messages.forEach((msg) => {
    const day = new Date(msg.created_at).toDateString();
    bubbles.push({ msg, mine: msg.sender_id === userId, showDay: day !== lastDay });
    lastDay = day;
  });

  return (
    <div className="h-dvh bg-neutral-950 flex flex-col">
      <header className="bg-neutral-950/95 backdrop-blur border-b border-neutral-900 px-3 py-2.5 flex items-center gap-2 sticky top-0 z-10">
        <button
          onClick={onBack}
          aria-label="Назад"
          className="w-10 h-10 rounded-full flex items-center justify-center text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors shrink-0"
        >
          <ArrowLeft size={22} />
        </button>
        <Avatar profile={partnerLive} online={partnerOnline} />
        <div className="min-w-0">
          <p className="text-white font-medium truncate">{partnerLive.display_name}</p>
          <p className={`text-xs truncate ${partnerOnline ? 'text-violet-400' : 'text-neutral-500'}`}>
            {formatLastSeen(partnerLive.last_seen_at)}
          </p>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
        {loading && <p className="text-center text-neutral-600 text-sm py-10">Загрузка…</p>}
        {!loading && messages.length === 0 && (
          <div className="flex flex-col items-center justify-center h-full text-center px-8">
            <div className="w-14 h-14 rounded-full bg-neutral-900 flex items-center justify-center mb-4">
              <Send size={24} className="text-neutral-600" />
            </div>
            <p className="text-white font-medium mb-1">Начните диалог</p>
            <p className="text-neutral-500 text-sm">Отправьте первое сообщение {partnerLive.display_name}</p>
          </div>
        )}
        {bubbles.map(({ msg, mine, showDay }) => (
          <div key={msg.id}>
            {showDay && (
              <div className="flex justify-center my-4">
                <span className="bg-neutral-900 text-neutral-400 text-xs rounded-full px-3 py-1">
                  {dayLabel(msg.created_at)}
                </span>
              </div>
            )}
            <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[78%] rounded-2xl px-3.5 py-2 ${
                  mine
                    ? 'bg-violet-600 text-white rounded-br-md'
                    : 'bg-neutral-800 text-neutral-100 rounded-bl-md'
                }`}
              >
                <p className="text-[15px] leading-snug break-words whitespace-pre-wrap">{msg.content}</p>
                <div className="flex items-center justify-end gap-1 mt-0.5">
                  <span className={`text-[11px] ${mine ? 'text-violet-100' : 'text-neutral-500'}`}>
                    {formatTime(msg.created_at)}
                  </span>
                  {mine &&
                    (msg.id.startsWith('temp-') ? null : msg.read_at ? (
                      <CheckCheck size={14} className="text-violet-100" />
                    ) : (
                      <Check size={14} className="text-violet-200/60" />
                    ))}
                </div>
              </div>
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </main>

      <footer className="border-t border-neutral-900 bg-neutral-950 px-3 py-3">
        {error && <p className="text-red-400 text-xs text-center mb-2">{error}</p>}
        <form onSubmit={send} className="flex items-end gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            rows={1}
            placeholder="Сообщение…"
            className="flex-1 resize-none bg-neutral-900 rounded-2xl px-4 py-3 text-white text-[15px] placeholder-neutral-600 focus:outline-none focus:ring-1 focus:ring-violet-500 transition max-h-32"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            aria-label="Отправить"
            className="w-11 h-11 rounded-full bg-violet-500 hover:bg-violet-400 disabled:opacity-40 disabled:hover:bg-violet-500 flex items-center justify-center text-neutral-950 transition-colors shrink-0"
          >
            <Send size={19} className="-ml-0.5 mt-0.5" />
          </button>
        </form>
      </footer>
    </div>
  );
}
