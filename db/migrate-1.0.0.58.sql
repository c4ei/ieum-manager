-- 1.0.0.58 공증 API: 계정(AAH 로그인 단위)·API 키(해시만 저장)·묶음 공증·파일별 증명 경로·월 사용량.
CREATE TABLE IF NOT EXISTS ieum_proof_accounts(
  id uuid PRIMARY KEY,
  owner text NOT NULL UNIQUE,
  display_name text NOT NULL DEFAULT '',
  plan text NOT NULL DEFAULT 'free',
  monthly_quota integer NOT NULL DEFAULT 100 CHECK(monthly_quota>=0),
  plan_until timestamptz,
  disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS ieum_proof_keys(
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id),
  key_hash text NOT NULL UNIQUE CHECK(key_hash ~ '^[0-9a-f]{64}$'),
  prefix text NOT NULL,
  name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz);
CREATE INDEX IF NOT EXISTS ieum_proof_keys_account ON ieum_proof_keys(account_id);
CREATE TABLE IF NOT EXISTS ieum_proof_batches(
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id),
  root text NOT NULL CHECK(root ~ '^0x[0-9a-f]{64}$'),
  schema text NOT NULL,
  item_count integer NOT NULL CHECK(item_count>0),
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','confirmed','failed')),
  tx_hash text,
  uid text,
  block_number bigint,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ieum_proof_batches_account ON ieum_proof_batches(account_id,created_at DESC);
CREATE TABLE IF NOT EXISTS ieum_proof_items(
  batch_id uuid NOT NULL REFERENCES ieum_proof_batches(id),
  idx integer NOT NULL,
  hash text NOT NULL CHECK(hash ~ '^0x[0-9a-f]{64}$'),
  label text NOT NULL DEFAULT '',
  path jsonb NOT NULL DEFAULT '[]',
  PRIMARY KEY(batch_id,idx));
CREATE INDEX IF NOT EXISTS ieum_proof_items_hash ON ieum_proof_items(hash);
CREATE TABLE IF NOT EXISTS ieum_proof_usage(
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id),
  month text NOT NULL CHECK(month ~ '^[0-9]{4}-[0-9]{2}$'),
  used integer NOT NULL DEFAULT 0,
  PRIMARY KEY(account_id,month));
