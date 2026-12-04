/*
# Create profiles and messages tables for SOSOK messenger

1. New Tables
- `profiles`: user profiles for the messenger.
  - `id` (uuid, primary key, references auth.users) — same id as the auth user.
  - `username` (text, unique, not null) — short handle used to find people.
  - `display_name` (text, not null) — name shown in chats.
  - `bio` (text, nullable) — short "about me".
  - `avatar_color` (text, not null) — accent color used for the avatar circle.
  - `last_seen_at` (timestamptz, not null) — when the user was last online.
  - `created_at` (timestamptz, default now).
- `messages`: direct chat messages between two users.
  - `id` (uuid, primary key).
  - `sender_id` (uuid, references profiles) — who sent the message.
  - `receiver_id` (uuid, references profiles) — who receives the message.
  - `content` (text, not null) — the message text.
  - `read_at` (timestamptz, nullable) — set when the receiver reads the message.
  - `created_at` (timestamptz, default now).

2. Security
- Enable RLS on both tables.
- profiles: authenticated users can read all profiles (needed to start chats),
  insert their own profile at sign-up, and update only their own.
- messages: authenticated users can read messages they sent or received,
  send messages as themselves to anyone, and mark received messages as read.
- Grants: SELECT/INSERT/UPDATE to authenticated on both tables, INSERT restricted
  to allowed columns on profiles.
- Trigger: on new signup, auto-create a profiles row.
- Indexes on message pairs and timestamps for fast chat loading.

3. Notes
- Tables were absent; the client asked to use existing tables named profiles and
  messages, so they are created here with the standard shapes.
*/

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE NOT NULL,
  display_name text NOT NULL,
  bio text,
  avatar_color text NOT NULL DEFAULT '#0E9F8A',
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS messages_pair_idx ON public.messages (least(sender_id, receiver_id), greatest(sender_id, receiver_id), created_at);
CREATE INDEX IF NOT EXISTS messages_receiver_idx ON public.messages (receiver_id, created_at);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

GRANT SELECT, UPDATE ON public.profiles TO authenticated;
GRANT INSERT (id, username, display_name, bio, avatar_color) ON public.profiles TO authenticated;
GRANT SELECT, INSERT ON public.messages TO authenticated;
GRANT UPDATE (read_at) ON public.messages TO authenticated;

DROP POLICY IF EXISTS "profiles_select_authenticated" ON public.profiles;
CREATE POLICY "profiles_select_authenticated" ON public.profiles
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "messages_select_participants" ON public.messages;
CREATE POLICY "messages_select_participants" ON public.messages
  FOR SELECT TO authenticated
  USING (auth.uid() = sender_id OR auth.uid() = receiver_id);

DROP POLICY IF EXISTS "messages_insert_own_sender" ON public.messages;
CREATE POLICY "messages_insert_own_sender" ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = sender_id);

DROP POLICY IF EXISTS "messages_update_receiver_read" ON public.messages;
CREATE POLICY "messages_update_receiver_read" ON public.messages
  FOR UPDATE TO authenticated
  USING (auth.uid() = receiver_id)
  WITH CHECK (auth.uid() = receiver_id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data ->> 'username', 'user_' || left(NEW.id::text, 8)),
    COALESCE(NEW.raw_user_meta_data ->> 'username', 'Пользователь')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
