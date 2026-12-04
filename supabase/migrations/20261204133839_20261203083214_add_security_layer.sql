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