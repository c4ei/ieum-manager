# IEUM Manager 1.0.0.28 — 첫걸음 (웹 지갑 이름 사기 + 첫 IEUM)

처음 온 사람이 혼자서 "웹 지갑 만들기 → 첫 IEUM 받기 → 이름 사기"를 끝낼 수 있게 한다.

## 웹 지갑에서 이름 사기

- `/wallet`의 "이름 사기": 이름 입력 → 기간 선택 → 가격 확인 → "사기"를 눌러야 서명
- 거래는 `/api/names/tx`가 만들고, 서명은 브라우저에서 한다. 계약 호출은 예상 가스에 20% 여유를 둔다.
- "내 이름" 목록에서 "대표 이름으로"를 누르면 `setPrimary` 거래를 보낸다.

## 첫 IEUM 받기 (기본 꺼짐)

| 조건 | 내용 |
|---|---|
| 대상 | 이 사이트 웹 지갑으로 등록된 주소(`ieum_web_wallets`) |
| 빈 지갑만 | 체인 잔액 0, 보낸 거래 0 |
| 주소당 | 평생 1번(`ieum_faucet_claims` 기본키) |
| 같은 IP | 하루 1번(`IEUM_FAUCET_PER_IP_DAY`), 한도 3배 도달 시 WAF 자동 격리 |
| 하루 총량 | 50건(`IEUM_FAUCET_DAILY_MAX`) |
| 금액 | 0.0001 IEUM(`IEUM_FAUCET_AMOUNT`, 1.0.0.31부터 기본값. 가스비가 1 wei라 송금 수억 건에 충분, 10 초과 값은 무시되어 꺼짐) |
| 동결 주소 | 거절 |
| 봇 확인 | `IEUM_WALLET_CAPTCHA=1`이면 Turnstile |

- 지급은 상품권·체험·출석과 같은 지급 지갑, 같은 잠금(210040006), 같은 nonce 예약 규칙을 쓴다.
- nonce SQL은 `lib/payout-nonce.js` 하나로 모았다. 서버와 `scripts/deploy-names.mjs`, `scripts/admin-register-name.mjs`가 함께 쓴다.
- 전송 결과가 불확실하면 `status='uncertain'`으로 남긴다. 체인이 거절하면 기록을 지워 다시 받을 수 있게 한다.
- 감사 로그: `faucet-sent`, `waf-daily-limit`, `waf-quarantine`

### 하루 최대 지출

`IEUM_FAUCET_AMOUNT × IEUM_FAUCET_DAILY_MAX` = 기본 0.0001 × 50 = **하루 최대 0.005 IEUM**.
지급 지갑 잔액과 다른 지급(출석·체험)을 고려해 정한다.

### 한계

- 사람이 IP와 브라우저를 바꿔 가며 받는 것까지 완전히 막지는 못한다. 그래서 금액을 작게, 하루 총량을 고정한다.
- 받은 IEUM은 바로 쓸 수 있는 잔액이다(출석처럼 잠긴 적립이 아님). 남용이 보이면 금액을 줄이거나 끈다.

## 설정 (.env)

```bash
IEUM_FAUCET_ENABLED=0      # 켤 때 1
IEUM_FAUCET_AMOUNT=0.0001
IEUM_FAUCET_DAILY_MAX=50
IEUM_FAUCET_PER_IP_DAY=1
```

## 배포

```bash
npm test
docker compose up -d --build manager
docker compose logs manager | grep "스키마 확인"   # 1.0.0.27, 1.0.0.28
curl -s localhost:8787/api/wallet/config; echo      # faucet.enabled 확인
```

켜기: `.env`에 `IEUM_FAUCET_ENABLED=1` → `docker compose up -d manager`.
확인: 새 웹 지갑 → "첫 IEUM 받기" → 잔액 2 → 6글자 이상 이름 1년(1 IEUM) 사기 → 대표 이름으로.
