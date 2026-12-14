-- 1.0.0.59 공증 API USDT 결제: 주문(주문마다 다른 끝자리 금액)·받은 송금 장부·네트워크별 읽은 위치.
CREATE TABLE IF NOT EXISTS ieum_proof_orders(
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id),
  plan text NOT NULL,
  months integer NOT NULL CHECK(months BETWEEN 1 AND 12),
  network text NOT NULL CHECK(network IN ('polygon','tron')),
  pay_to text NOT NULL,
  amount_units bigint NOT NULL CHECK(amount_units>0),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid','expired','cancelled')),
  tx_hash text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  paid_at timestamptz);
CREATE INDEX IF NOT EXISTS ieum_proof_orders_account ON ieum_proof_orders(account_id,created_at DESC);
-- 기다리는 주문끼리는 같은 네트워크에서 금액이 겹치지 않습니다(금액으로 주문을 찾기 때문).
CREATE UNIQUE INDEX IF NOT EXISTS ieum_proof_orders_pending_amount ON ieum_proof_orders(network,amount_units) WHERE status='pending';
CREATE TABLE IF NOT EXISTS ieum_proof_payments(
  network text NOT NULL CHECK(network IN ('polygon','tron')),
  tx_hash text NOT NULL,
  log_index integer NOT NULL DEFAULT 0,
  from_address text NOT NULL,
  amount_units bigint NOT NULL,
  block_ref text NOT NULL DEFAULT '',
  order_id uuid REFERENCES ieum_proof_orders(id),
  note text NOT NULL DEFAULT '',
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(network,tx_hash,log_index));
CREATE INDEX IF NOT EXISTS ieum_proof_payments_unmatched ON ieum_proof_payments(seen_at DESC) WHERE order_id IS NULL;
CREATE TABLE IF NOT EXISTS ieum_proof_pay_state(
  network text PRIMARY KEY,
  cursor text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now());
