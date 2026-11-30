# IEUM Manager 1.0.0.25 — .ieum 이름 구매 페이지

## 무엇이 바뀌었나
- **소유 = NFT**: 이름을 사면 ERC-721 토큰(`IEUM Names / IEUMNAME`)이 내 지갑으로 발행됩니다. tokenId는 `uint256(keccak256(이름))`.
- **가격(1년, 기본값)** — 짧을수록 4배씩 비쌉니다.

| 길이 | 3자 | 4자 | 5자 | 6자 | 7자 이상 |
|---|---|---|---|---|---|
| IEUM/년 | 64 | 16 | 4 | 1 | 0.25 |

  관리자는 `setPrices([...])`로 바꿀 수 있습니다. 2자 이하는 살 수 없습니다.
- **페이지 `/names`**: 지갑 연결 → (처음이면) 네트워크 추가 → 검색 → 기간 선택 → 구매. 내 이름에서 갱신·주소 연결·대표 이름·보내기.
- **공개 RPC `/rpc`**: 지갑이 이음체인에 붙을 수 있도록 읽기·원시 거래 전송 메서드만 노드로 넘깁니다. 서명·관리 메서드(`eth_sendTransaction`, `personal_*`, `admin_*`, `ieum_*`)는 막습니다.

## 재배포(v1 계약은 버림 — 등록된 이름이 없을 때만)
```bash
cd /home/dev/www/ieum-manager_8787
docker compose up -d --build manager indexer
docker compose exec manager node scripts/deploy-names.mjs --dry-run
docker compose exec manager node scripts/deploy-names.mjs --prices 64,16,4,1,0.25
# 출력대로 .env 의 IEUM_NAMES_CONTRACT, IEUM_NAMES_FROM_BLOCK 수정
docker compose up -d manager
```

## 지갑 네트워크(수동 추가 시)
- 네트워크 이름: IEUM Chain · 체인 ID: 21004 · 통화: IEUM
- RPC URL: `https://<매니저 도메인>/rpc`

## 아직 없는 것
- 만료 직후 프리미엄 경매(ENS의 가격 감소 경매), 커밋-공개 방식 선점 방지, 하위 이름(sub.name.ieum)
