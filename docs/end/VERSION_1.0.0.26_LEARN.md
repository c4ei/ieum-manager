# IEUM Manager 1.0.0.26 — 이음 배우기

## 추가

- `/learn` 페이지 (`public/learn.html`, `learn.css`, `learn.js`)
- `lib/learn.js`: 퀘스트 정의(`QUESTS`)와 진행도 계산(`questProgress`)
- `GET /api/learn/progress?address=0x…`: 읽기 전용, 15초 캐시
  - 체인: `eth_getBalance`, `eth_getTransactionCount`, `ieum_accrualStatus`, 이름 계약(보유 이름, 대표 이름)
  - DB: `ieum_accrual_checkins`(sent/confirmed), `guild_members`
  - 한 항목이 실패해도 나머지로 계산한다.
- `/start.html`에서 `/learn`으로 연결
- 기획 문서: `docs/IEUM_ACADEMY_PLAN.md`

## 배포

DB 변경과 새 환경변수는 없다.

```bash
npm test
docker compose up -d --build manager
curl -s "localhost:8787/api/learn/progress?address=0x0000000000000000000000000000000000000001"; echo
```

브라우저에서 `/learn`을 열어 주소를 넣고 확인한다.
