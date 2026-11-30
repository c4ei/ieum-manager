# IEUM Manager 1.0.0.22 · 관리 정책 파일 내구성

## 증상
- 외부 502, 내부 `ERR_EMPTY_RESPONSE`. 로그에 `SyntaxError: Unexpected end of JSON input … loadPolicy`가 반복됩니다.
- 원인: `data/admin-policy.json`이 0바이트가 되어 요청마다 JSON 파싱 오류로 프로세스가 종료됐습니다.
  저장 직후 전원 차단·강제 재부팅이면 내용이 디스크에 기록되기 전에 빈 파일만 남을 수 있습니다.

## 수정
- 읽기: 비었거나 깨진 파일은 `.bak`, 그것도 없으면 기본값으로 동작하고 한 번만 경고를 남깁니다.
- 쓰기: 임시 파일에 쓰고 `fsync` → 현재 정상본을 `.bak`으로 보관 → 교체 → 폴더 `fsync`.
- 요청 처리 오류는 500으로 응답하고 프로세스는 유지합니다.

## 이미 빈 파일이 된 경우 복구
```bash
docker run --rm -v ieum-manager_8787_ieum_manager_data:/d alpine sh -c 'cp -p /d/admin-policy.json /d/admin-policy.json.empty; printf "{}\n" > /d/admin-policy.json; chown 100:101 /d/admin-policy.json; chmod 600 /d/admin-policy.json'
docker compose restart manager
```
WAF 규칙·보상 이벤트·SNS 신청처럼 정책 파일에만 있던 값은 다시 설정해야 합니다. 상품권·체험·출석 기록은 PostgreSQL에 있어 영향이 없습니다.
