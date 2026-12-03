# IEUM Manager 1.0.0.35 · 안전거래(에스크로)

개인 간 거래에서 "돈을 보냈는데 물건이 안 오는" 문제를 이음체인 계약이 막아 줍니다.

## 흐름

1. **구매자**: `/escrow`에서 판매자 지갑(또는 `이름.ieum`), 금액, 구매확정 기한(3·7·14·30일), 중재자를 고르고 IEUM을 맡깁니다.
2. 만들어진 거래 링크 `/escrow/<번호>`를 판매자에게 보냅니다.
3. **판매자**: 대금이 맡겨진 걸 확인하고 물건·서비스를 보냅니다.
4. **구매자**: 받은 뒤 **구매확정** → 판매자에게 바로 송금됩니다.

| 누가 | 할 수 있는 일 |
|---|---|
| 구매자 | 구매확정(분쟁 중에도 가능), 기한 전 분쟁 신청(중재자가 있을 때) |
| 판매자 | 환불(언제든), 기한 연장, 기한이 지나면 대금 받기(자동 구매확정) |
| 중재자 | 분쟁 중일 때만 판매자 몫을 정해 판정(나머지는 구매자에게) |

- 수수료 없음. 가스만 듭니다(만들기 약 25만, 구매확정 약 7만 가스).
- 중재자도 맡긴 돈을 자기에게 보낼 수 없습니다.
- 받는 지갑이 송금을 거절하면 계약에 보관되고 "보관금 찾기"로 받습니다.
- 거래 제목·주소·금액은 체인에 공개됩니다(개인정보 입력 금지 안내).

## 배포

```bash
cd ~/www/ieum-manager_8787
docker compose exec -u ieum manager node scripts/deploy-escrow.mjs --dry-run
docker compose exec -u ieum manager node scripts/deploy-escrow.mjs
```

출력된 주소를 `.env`에 넣습니다.

```
IEUM_ESCROW_CONTRACT=0x…
IEUM_ESCROW_ARBITER=0x…   # 운영팀이 웹 지갑으로 판정할 지갑(선택)
```

`IEUM_ESCROW_ARBITER`를 비우면 화면에서 "IEUM 운영팀" 중재 선택지가 숨겨집니다.
지급(payout) 지갑은 서버에만 있어서 화면에서 판정할 수 없으므로, **판정용 지갑은 따로** 만들어 웹 지갑에 넣어 두세요.

```bash
docker compose up -d manager
```

## 운영팀 중재

중재 지갑으로 웹 지갑을 열고 `/escrow` → "내 거래"에서 분쟁 중인 거래를 열면 판정 칸이 보입니다.
분쟁 알림 기능은 아직 없으니 "내 거래"를 가끔 확인하세요.

## 계약

`contracts/IeumEscrow.sol` (solc 0.8.28, optimizer 200, cancun)

- `create(seller, arbiter, duration, title)` payable → 거래 번호(1부터)
- `release`, `refund`, `claim`, `dispute`, `resolve(id,toSeller)`, `extend(id,more)`, `withdraw`
- `get(id)`, `dealsOf(addr,start,limit)`(구매·판매·중재 모두, 최대 100), `pending(addr)`
- 기한 1시간~365일, 제목 80바이트 이하, 재진입 방지, 송금 실패 시 보관
