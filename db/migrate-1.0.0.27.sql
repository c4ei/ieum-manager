-- 1.0.0.27: IP별 하루 사용 횟수와 웹 지갑 등록 기록. 여러 번 실행해도 안전합니다.
-- 되돌리기: 두 테이블은 다른 테이블이 참조하지 않으므로 DROP TABLE로 지울 수 있습니다.
CREATE TABLE IF NOT EXISTS ieum_ip_daily_usage (
  ip text NOT NULL,
  kind text NOT NULL,
  day date NOT NULL,
  count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (ip,kind,day)
);
CREATE TABLE IF NOT EXISTS ieum_web_wallets (
  address text PRIMARY KEY CHECK(address ~ '^0x[0-9a-f]{40}$'),
  created_ip text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
DELETE FROM ieum_ip_daily_usage WHERE day < current_date - 30;
