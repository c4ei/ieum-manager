-- 1.0.0.68 사용 흐름 측정: 단계·출처·페이지별 하루 개수. IP·계정·주소는 저장하지 않음(방문자 구분은 하루 해시만, 2일 뒤 삭제).
CREATE TABLE IF NOT EXISTS ieum_funnel_daily(
  day date NOT NULL,
  event text NOT NULL,
  source text NOT NULL,
  page text NOT NULL DEFAULT '-',
  n integer NOT NULL DEFAULT 0,
  u integer NOT NULL DEFAULT 0,
  PRIMARY KEY(day,event,source,page));
CREATE TABLE IF NOT EXISTS ieum_funnel_seen(
  day date NOT NULL,
  key text NOT NULL,
  PRIMARY KEY(day,key));
-- 계정이 처음 들어온 출처(결제를 출처별로 세기 위해). 처음 한 번만 채웁니다.
ALTER TABLE ieum_proof_accounts ADD COLUMN IF NOT EXISTS source text;
