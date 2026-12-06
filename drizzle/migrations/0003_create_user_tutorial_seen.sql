CREATE TABLE public.user_tutorial_seen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  tutorial_key text NOT NULL,
  seen_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_tutorial_seen_user_key_unique UNIQUE (user_id, tutorial_key)
);

GRANT SELECT, INSERT ON public.user_tutorial_seen TO authenticated;
GRANT ALL ON public.user_tutorial_seen TO service_role;

ALTER TABLE public.user_tutorial_seen ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own tutorial records"
  ON public.user_tutorial_seen FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own tutorial records"
  ON public.user_tutorial_seen FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);