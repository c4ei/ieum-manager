-- 1.0.0.78 계약·증거 보관: 파일은 저장하지 않고 SHA-256 지문·서명 기록만 둔다.
CREATE TABLE IF NOT EXISTS ieum_contracts(
  id uuid PRIMARY KEY,
  public_id text NOT NULL UNIQUE,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id) ON DELETE CASCADE,
  title text NOT NULL,
  doc_name text NOT NULL DEFAULT '',
  doc_hash text NOT NULL CHECK(doc_hash ~ '^0x[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','completed','cancelled')),
  units integer NOT NULL DEFAULT 20,
  month text NOT NULL,
  manifest jsonb,
  manifest_hash text,
  batch_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  cancelled_at timestamptz);
CREATE INDEX IF NOT EXISTS ieum_contracts_account ON ieum_contracts(account_id,created_at DESC);
CREATE TABLE IF NOT EXISTS ieum_contract_signers(
  id uuid PRIMARY KEY,
  contract_id uuid NOT NULL REFERENCES ieum_contracts(id) ON DELETE CASCADE,
  idx integer NOT NULL,
  is_creator boolean NOT NULL DEFAULT false,
  name text NOT NULL,
  email text NOT NULL DEFAULT '',
  token_hash text UNIQUE,
  signed_at timestamptz,
  signed_name text,
  ip_hash text,
  user_agent text,
  last_sent_at timestamptz,
  UNIQUE(contract_id,idx));
CREATE TABLE IF NOT EXISTS ieum_vault_folders(
  id uuid PRIMARY KEY,
  public_id text NOT NULL UNIQUE,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ieum_vault_folders_account ON ieum_vault_folders(account_id,created_at DESC);
CREATE TABLE IF NOT EXISTS ieum_vault_items(
  id uuid PRIMARY KEY,
  folder_id uuid NOT NULL REFERENCES ieum_vault_folders(id) ON DELETE CASCADE,
  hash text NOT NULL CHECK(hash ~ '^0x[0-9a-f]{64}$'),
  label text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  taken_at timestamptz,
  batch_id uuid,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS ieum_vault_items_folder ON ieum_vault_items(folder_id,created_at);
