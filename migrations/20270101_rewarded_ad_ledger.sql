-- Additive schema for verified Google Ad Manager rewarded-ad accounting.
CREATE TABLE IF NOT EXISTS public.duel_ad_reward_ledger (
  id bigserial PRIMARY KEY,
  user_id bigint NOT NULL REFERENCES public.duel_users(id) ON DELETE CASCADE,
  provider text NOT NULL CHECK (provider IN ('google_ad_manager')),
  provider_transaction_id text UNIQUE,
  reward_amount integer NOT NULL CHECK (reward_amount = 300),
  status text NOT NULL CHECK (status IN ('pending','credited','rejected','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  credited_at timestamptz,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS duel_ad_reward_ledger_user_created_idx
  ON public.duel_ad_reward_ledger(user_id, created_at DESC);
