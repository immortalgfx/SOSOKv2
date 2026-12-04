/*
# Telegram login codes for SOSOK

1. New Tables
- `telegram_login_codes`: one-time six-digit login codes issued by the SOSOK
  Telegram bot for sign-in.
  - `id` (uuid, primary key)
  - `code_hash` (text, not null) — SHA-256 hash of the six-digit code. The raw
    code is never stored.
  - `telegram_user_id` (text, not null) — Telegram account the code was issued to.
  - `telegram_username` (text, nullable) — Telegram handle, for account naming.
  - `attempts` (integer, not null, default 0) — verification attempts used.
  - `used_at` (timestamptz, nullable) — set on successful verification; a used
    code can never be redeemed again.
  - `expires_at` (timestamptz, not null) — code expiry (10 minutes).
  - `created_at` (timestamptz, default now).

2. Security
- RLS enabled; NO policies and NO grants to anon/authenticated — the table is
  reachable only by edge functions via the service role. Clients can never read
  code hashes or mark codes as used directly.
- Grant to service_role only.

3. Notes
- Additive only: no existing tables are changed, no rows deleted.
- Brute force is mitigated server-side: attempts counter (max 5) and short TTL.
*/

DO $$ BEGIN
  CREATE TABLE public.telegram_login_codes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code_hash text NOT NULL,
    telegram_user_id text NOT NULL,
    telegram_username text,
    attempts integer NOT NULL DEFAULT 0,
    used_at timestamptz,
    expires_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );
EXCEPTION WHEN duplicate_table THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS telegram_login_codes_hash_idx
  ON public.telegram_login_codes (code_hash, created_at);
CREATE INDEX IF NOT EXISTS telegram_login_codes_tg_idx
  ON public.telegram_login_codes (telegram_user_id, created_at);

ALTER TABLE public.telegram_login_codes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.telegram_login_codes TO service_role;