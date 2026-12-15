-- 1.0.0.65 양자 위험 주소 감시: 등록 주소를 주기적으로 다시 확인하고 변화가 있으면 이메일·웹훅으로 알림. 알림 기록은 90일 뒤 삭제.
CREATE TABLE IF NOT EXISTS ieum_quantum_watches(
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id),
  address text NOT NULL,
  chain text NOT NULL,
  label text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','quota')),
  notify_email boolean NOT NULL DEFAULT true,
  webhook_url text,
  webhook_secret text,
  billed_month text,
  last_result jsonb,
  last_checked_at timestamptz,
  next_check_at timestamptz NOT NULL DEFAULT now(),
  fail_count integer NOT NULL DEFAULT 0,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS ieum_quantum_watches_addr ON ieum_quantum_watches(account_id,lower(address));
CREATE INDEX IF NOT EXISTS ieum_quantum_watches_due ON ieum_quantum_watches(next_check_at) WHERE status='active';
CREATE TABLE IF NOT EXISTS ieum_quantum_watch_events(
  id bigserial PRIMARY KEY,
  watch_id uuid NOT NULL REFERENCES ieum_quantum_watches(id) ON DELETE CASCADE,
  kind text NOT NULL,
  before jsonb,
  after jsonb,
  result jsonb,
  email_state text NOT NULL DEFAULT 'off' CHECK(email_state IN ('off','pending','sent','failed')),
  webhook_state text NOT NULL DEFAULT 'off' CHECK(webhook_state IN ('off','pending','sent','failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_try_at timestamptz NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ieum_quantum_watch_events_watch ON ieum_quantum_watch_events(watch_id,id DESC);
CREATE INDEX IF NOT EXISTS ieum_quantum_watch_events_todo ON ieum_quantum_watch_events(next_try_at) WHERE email_state='pending' OR webhook_state='pending';
