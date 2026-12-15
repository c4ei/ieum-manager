-- 1.0.0.64 양자 위험 일괄 확인: 작업(공증 요금제 한도를 함께 씀)과 주소별 결과. 7일 뒤 자동 삭제.
CREATE TABLE IF NOT EXISTS ieum_quantum_jobs(
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES ieum_proof_accounts(id),
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','done')),
  total integer NOT NULL CHECK(total>0),
  done_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz);
CREATE INDEX IF NOT EXISTS ieum_quantum_jobs_account ON ieum_quantum_jobs(account_id,created_at DESC);
CREATE INDEX IF NOT EXISTS ieum_quantum_jobs_open ON ieum_quantum_jobs(created_at) WHERE status<>'done';
CREATE TABLE IF NOT EXISTS ieum_quantum_items(
  job_id uuid NOT NULL REFERENCES ieum_quantum_jobs(id) ON DELETE CASCADE,
  idx integer NOT NULL,
  address text NOT NULL,
  result jsonb,
  error text,
  attempts integer NOT NULL DEFAULT 0,
  checked_at timestamptz,
  PRIMARY KEY(job_id,idx));
CREATE INDEX IF NOT EXISTS ieum_quantum_items_todo ON ieum_quantum_items(job_id,idx) WHERE result IS NULL AND error IS NULL;
