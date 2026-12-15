-- 1.0.0.67 양자 위험 보고서(PDF): 끝난 일괄 확인 작업 하나를 유료 보고서로. 결제한 작업은 90일 보관.
ALTER TABLE ieum_proof_orders ADD COLUMN IF NOT EXISTS job_id uuid;
ALTER TABLE ieum_quantum_jobs ADD COLUMN IF NOT EXISTS report_paid_at timestamptz;
ALTER TABLE ieum_proof_ledger DROP CONSTRAINT IF EXISTS ieum_proof_ledger_reason_check;
ALTER TABLE ieum_proof_ledger ADD CONSTRAINT ieum_proof_ledger_reason_check CHECK(reason IN ('deposit','plan','admin','report'));
-- 보고서 결과 지문(CSV 파일 SHA-256)과 그 지문을 공증한 묶음
CREATE TABLE IF NOT EXISTS ieum_quantum_reports(
  job_id uuid PRIMARY KEY REFERENCES ieum_quantum_jobs(id) ON DELETE CASCADE,
  fingerprint text NOT NULL,
  batch_id uuid,
  created_at timestamptz NOT NULL DEFAULT now());
