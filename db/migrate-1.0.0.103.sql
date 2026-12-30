-- 1.0.0.103 첫 외부 노드 이벤트: 잠긴 적립 하루 기록과 지급
CREATE TABLE IF NOT EXISTS ieum_node_event_snapshots (
  address text NOT NULL,
  kst_date date NOT NULL,
  locked_wei numeric(78,0) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (address,kst_date)
);
CREATE TABLE IF NOT EXISTS ieum_node_event_claims (
  address text PRIMARY KEY,
  amount_wei numeric(78,0) NOT NULL,
  node_days integer NOT NULL,
  status text NOT NULL DEFAULT 'paying' CHECK (status IN ('paying','sent','confirmed','uncertain','failed','rejected')),
  payout_nonce bigint,
  payout_raw_tx text,
  payout_hash text UNIQUE,
  payout_from text,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
