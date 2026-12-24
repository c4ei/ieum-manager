-- 1.0.0.98 Threads 이벤트 현황 페이지: 게시물 링크 보관
ALTER TABLE ieum_threads_events ADD COLUMN IF NOT EXISTS permalink text;
UPDATE ieum_threads_events SET permalink='https://www.threads.com/@aah_name/post/DhSQi4UGcH7' WHERE media_id='18018100064996291' AND permalink IS NULL;
