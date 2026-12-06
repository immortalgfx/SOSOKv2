import { createClient } from '@supabase/supabase-js';

const url = 'https://twgcbhrbzlgckcbxhfqp.supabase.co';
const anonKey = 'sb_publishable_dDLyfqiVXI6zCYPukRAUkg_wDObsgFp';

export const supabase = createClient(url, anonKey, {
  realtime: { params: { eventsPerSecond: 20 } },
});

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_color: string;
  last_seen_at: string;
  created_at: string;
}

export interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  read_at: string | null;
  created_at: string;
}
