-- 1.0.0.82 서명 위치: 계약서 쪽·자리(0~1 비율)와 서명할 사람 순번만 둔다. 파일은 저장하지 않는다.
ALTER TABLE ieum_contracts ADD COLUMN IF NOT EXISTS fields jsonb;
