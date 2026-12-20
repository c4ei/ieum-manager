-- 1.0.0.95 기업 양자 위험 진단 상담 신청
CREATE TABLE IF NOT EXISTS ieum_audit_leads (
  id bigserial PRIMARY KEY,
  company text NOT NULL,
  email text NOT NULL,
  size text NOT NULL DEFAULT '',
  message text NOT NULL DEFAULT '',
  ip_hash text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ieum_audit_leads_created_idx ON ieum_audit_leads(created_at DESC);
