-- 1.0.0.97 Threads 이벤트: 답글 시각(하루 답글 수 제한용)
ALTER TABLE ieum_threads_claims ADD COLUMN IF NOT EXISTS replied_at timestamptz;
