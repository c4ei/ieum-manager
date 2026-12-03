# IEUM Manager 1.0.0.23 — 인덱서 부하 감소

## 문제
인덱서가 블록 변화와 관계없이 3초마다 전체 주소 잔액을 받아 한 건씩 DB에 다시 기록하고, 노드 상태·피어도 매번 조회했습니다.
이음체인은 거래가 없으면 블록이 생기지 않으므로 대부분 같은 데이터를 반복 기록하는 고정 부하였습니다.

## 변경
| 항목 | 이전 | 이후 |
|---|---|---|
| 블록·잔액 갱신 | 3초마다 | 새 블록이 있을 때, 또는 최대 5분마다 |
| 잔액 기록 | 전체 주소 건별 UPSERT | 바뀐 주소만 1000건 묶음 쓰기 |
| 노드 상태·피어 | 3초마다 | 30초마다 |
| 수수료 보정 조회 | 3초마다 | 새 블록이 있을 때만 |

합의 높이 확인(`ieum_finalizedBlock`)은 계속 3초마다 하므로 새 블록은 지금처럼 바로 반영됩니다.

## 설정(선택)
- `INDEX_BALANCE_REFRESH_MS` 기본 300000
- `INDEX_NODE_STATUS_MS` 기본 30000

## 확인
```bash
docker compose up -d --build indexer manager
docker stats --no-stream --format '{{.Name}} {{.NetIO}}' | grep indexer   # 1분 간격으로 두 번 비교
```
