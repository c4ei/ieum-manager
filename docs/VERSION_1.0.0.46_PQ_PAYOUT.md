# IEUM Manager 1.0.0.46 — 지급 지갑 ieum1 전환

## 왜

| 체인 높이 | 규칙 | 매니저 영향 |
|---|---|---|
| 10 (v10) | 0x 서명은 ieum1 주소로 보내는 송금과 계약 호출만 | 0x→0x 지급(상품권·체험·첫 IEUM)과 웹 적립(GrantAccrual) 거절 |
| 100 (v12) | 0x 서명의 EVM 거래도 모두 거절, 바이트당 수수료 | 옛 0x 지갑은 ieum1으로 옮기는 송금만 가능 |

그래서 지급 지갑을 ieum1(ML-DSA-44) 계정으로 바꿉니다. ieum1 계정은 모든 거래를 보낼 수 있고, 받는 주소는 0x도 ieum1도 됩니다.

## 동작

- `IEUM_PAYOUT_PQ_SEED`(32바이트 hex)에서 ML-DSA-44 키를 결정적으로 만듭니다. 주소 = `ieum1` + bech32m(버전 1 ‖ SHA3-256("IEUM-PQ-ADDR-V1" ‖ 1 ‖ 공개키)).
- 송금: `{from,to,amount,fee,nonce,signature}`를 `ieum_sendSignedTransaction`으로 보냅니다. 서명 = hex(공개키 ‖ ML-DSA 서명), context `ieum-v1`.
- 출석 적립: `to`=스테이킹 시스템 주소, `action={"type":"grant_accrual","recipient":받는주소}`.
- 거래 ID = sha256(서명 바이트 ‖ 서명 문자열). 노드가 돌려준 해시와 같아야 성공으로 기록합니다.
- 수수료 = ceil((200 + 서명 hex 길이 + action JSON 길이) × 바이트 요금 × (1 − 할인)) × 1.5, 최소 21,000 wei.
- 저장: `payout_raw_tx`에 서명 거래 JSON, `payout_from`에 ieum1 주소. 다음 nonce = max(체인 pending nonce, 같은 `payout_from`의 최대 예약 nonce + 1).
- 상품권 재전파·확인은 0x raw와 ieum1 JSON을 모두 읽습니다. 옛 0x 지갑이 서명한 기록도 운영 지갑 기록으로 인정합니다.
- 값이 없으면 1.0.0.45와 같은 0x 경로(v10 이후 실패)로 동작합니다.

검증: `test/pq-payout.test.js`가 Core 서명 벡터(`ieum-chain tests/fixtures/wallet_signing_vectors.json`)의 주소·0x→ieum1 거래 ID를 그대로 재현합니다. ieum1 송금과 grant_accrual은 Core `verify_transaction`·`check_transaction_protocol(v12)`로 별도 확인했습니다.

## DB

`db/migrate-1.0.0.46.sql`(멱등, 시작할 때 자동 적용)

- `ieum_vouchers`·`ieum_trial_claims`·`ieum_accrual_checkins`·`ieum_faucet_claims`에 `payout_from text`
- 출석·첫 IEUM nonce 유일 인덱스를 `(coalesce(payout_from,''), payout_nonce)`로 교체(새 지갑 nonce는 0부터)
- 출석 주소 CHECK에 ieum1 추가(`NOT VALID`, 기존 행 검사 생략)
- 19·28 마이그레이션은 옛 nonce 인덱스를 더 만들지 않습니다. 시작 순서 19→27→28→46.

되돌리기: 1.0.0.45로 돌아가면 `payout_from` 열은 무시됩니다. 새 지갑 지급 기록이 있으면 옛 nonce 인덱스는 다시 만들 수 없으니 만들지 마세요.

## 운영 순서

1. `.env`에 `IEUM_PAYOUT_PQ_SEED=<openssl rand -hex 32>` 추가(값은 출력하지 말고, 오프라인에 따로 백업).
2. 매니저 다시 빌드·시작.
3. `docker compose exec manager node scripts/payout-pq.mjs status` — 두 지갑 주소·잔액 확인.
4. `... payout-pq.mjs migrate` 계획 확인 → `... migrate --send`로 옛 0x 잔액 전부를 ieum1으로.
5. 상품권 1장(소액)으로 받기 시험.

## 한계

- 옛 0x 지갑으로 계약을 배포·관리하는 스크립트(`deploy-names`, `admin-register-name`, `deploy-escrow`, `deploy-attest`)는 v12부터 쓸 수 없습니다. ieum1 PqEvm 서명으로 옮기는 건 다음 버전에서 합니다. → 1.0.0.48에서 ieum1(PqEvm) 서명으로 바뀌었다.
- 이름 사용료 등이 옛 0x 주소로 계속 들어오면 `migrate --send`를 다시 실행해 옮깁니다.
