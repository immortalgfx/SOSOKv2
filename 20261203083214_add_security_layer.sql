/*
# Add security layer for SOSOK: two-step login, device trust, security bot chat

1. New Tables
- `devices`: one row per trusted (remembered) browser/device per account.
  - `id` (uuid, primary key)
  - `user_id` (uuid, references profiles) — the account the device belongs to.
  - `device_hash` (text, not null) — SHA-256 hash of a random token stored on the
    user's device. The raw token never leaves the browser except during one
    trusted exchange; the database only ever stores the hash.
  - `label` (text) — human-readable description, e.g. "Chrome · iPhone".
  - `created_at`, `last_used_at` (timestamptz)
  - UNIQUE (user_id, device_hash): a device is trusted once per account.
- `login_attempts`: one row per password-correct login awaiting verification.
  - `id` (uuid, primary key)
  - `user_id` (uuid, references profiles)
  - `device_label` (text, not null) — description of the browser attempting login.
  - `is_new_device` (boolean, not null) — true when the device is not yet trusted.
  - `status` (text, not null, check: pending | approved | denied | expired | completed)
    - pending: awaiting the user's email code and/or approval
    - approved: device approval granted (or not needed); email code verified
    - denied: rejected from the SOSOK Security chat
    - expired: not completed within 15 minutes
    - completed: session issued to the requester
  - `created_at`, `updated_at` (timestamptz)

2. Modified Tables
- `messages`: added two nullable columns.
  - `kind` (text, not null, default 'user') — 'user' for ordinary chat messages,
    'security' for system notifications in the SOSOK Security chat.
  - `meta` (jsonb, nullable) — small metadata for security messages, e.g.
    {"attempt_id": "..."} used to attach Confirm/Reject actions. Never contains
    codes, tokens, or passwords.
  Existing rows keep kind='user' and behave exactly as before.

3. New Function
- `handle_new_user()` updated to also seed the SOSOK Security system conversation:
  inserts a welcome 'security' message for every newly registered user
  (sender = receiver = the new user, kind='security').

4. Security
- RLS enabled on `devices` and `login_attempts`; no direct table access for
  anon/authenticated: all reads and writes go through SECURITY DEFINER edge
  functions using the service role. EXECUTE on the helper is revoked from
  PUBLIC/anon and granted to service_role only.
- `messages` RLS unchanged: participants only. Security messages are rows where
  sender_id = receiver_id = the account owner, so they remain private.
- Grants: service_role full CRUD on the two new tables; nothing granted to
  anon/authenticated (deny by default).

5. Notes
- Additive only: no columns dropped, no types changed, no rows deleted.
- No secrets (codes/tokens/passwords) are ever stored in messages.meta or logs;
  one-time email codes live only in Supabase Auth's built-in OTP flow.
*/

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'user',
  ADD COLUMN IF NOT EXISTS meta jsonb;

DO $$ BEGIN
  CREATE TABLE public.devices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    device_hash text NOT NULL,
    label text,
    created_at timestamptz NOT NULL DEFAULT now(),
    last_used_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, device_hash)
  );
EXCEPTION WHEN duplicate_table THEN NULL; END $$;

DO $$ BEGIN
  CREATE TABLE public.login_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    device_label text NOT NULL,
    is_new_device boolean NOT NULL DEFAULT true,
    status text NOT NULL DEFAULT 'pending'
      CHECK (status IN ('pending','approved','denied','expired','completed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );
EXCEPTION WHEN duplicate_table THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS devices_user_idx ON public.devices (user_id);
CREATE INDEX IF NOT EXISTS login_attempts_user_idx ON public.login_attempts (user_id, created_at);

ALTER TABLE public.devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_attempts ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.devices TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.login_attempts TO service_role;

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

  INSERT INTO public.messages (sender_id, receiver_id, content, kind)
  VALUES (
    NEW.id,
    NEW.id,
    'Добро пожаловать в SOSOK! Это системный чат безопасности. Здесь вы получите уведомления о входах в ваш аккаунт и сможете подтверждать или отклонять их. Обычные диалоги отображаются отдельно.',
    'security'
  );
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
