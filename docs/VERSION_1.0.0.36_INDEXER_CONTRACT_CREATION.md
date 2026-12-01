# IEUM Manager 1.0.0.36 · 계약 배포 거래 색인 수정

## 증상
- 2026-11-25 블록 121 이후 탐색기 블록·거래 목록이 갱신되지 않았습니다.
- indexer 로그: `null value in column "recipient" of relation "transactions" violates not-null constraint`

## 원인
블록 122에 계약 배포 거래가 들어 있었습니다. 배포 거래는 `to`가 null이라 `transactions.recipient`(NOT NULL)에 넣지 못해 같은 블록을 3초마다 재시도하며 멈춰 있었습니다. 체인과 보상 정산은 정상이었습니다.

## 수정
- `lib/indexer-sync.js`의 `transactionRecipient()`가 `tx.to`가 없으면 영수증의 `contractAddress`를 돌려줍니다. 둘 다 없으면 오류로 멈춥니다.
- DB 스키마는 바꾸지 않습니다. 배포 거래는 탐색기에서 생성된 계약 주소로 받는 쪽이 표시됩니다.

## 배포
```bash
cd ~/www/ieum-manager_8787
docker compose build manager indexer && docker compose up -d manager indexer
docker compose logs --tail 20 indexer
```
재시작 후 indexer가 122부터 최신 높이까지 따라잡습니다.
