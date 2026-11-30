# IEUM Manager 1.0.0.24 — .ieum 이름 서비스

## 구성
- 계약: `contracts/IeumNames.sol` (solc 0.8.28, 산출물 `contracts/IeumNames.json`)
- 한 계약에 레지스트리·등록·리졸버·역방향을 모은 ENS 축소판입니다. 하위 이름(sub.name.ieum)은 아직 없습니다.

| 기능 | 함수 |
|---|---|
| 등록(1~10년, 초과 금액 환불) | `register(name, owner, years)` |
| 갱신(누구나, 유예기간까지) | `renew(name, years)` |
| 주소·텍스트 | `setAddr`, `setText` (소유자) |
| 소유권 이전 | `transfer(name, newOwner)` |
| 대표 이름(역방향) | `setPrimary(name)`, `nameOf(address)` |
| 관리자 | `setReserved`, `adminRegister`(예약어·이전 대상 무료 등록), `setPrices`, `setAdmin` |

## 시간 처리
이음체인은 거래가 없으면 블록이 생기지 않아 `block.timestamp`가 실제 시각보다 늦을 수 있습니다.
- 만료 후 **90일 유예기간**: 기존 연결은 멈추지만 다른 사람은 등록할 수 없고, 누구든 갱신만 가능합니다.
- 등록·갱신 거래 자체가 블록을 만들므로 그 시점의 시각은 정확합니다.

## 트래픽
조회(`resolve`, `nameOf`, `recordOf`)는 `eth_call` 읽기라 블록·거래를 만들지 않습니다. Manager는 결과를 15초 캐시합니다.

## 배포
```bash
cd /home/dev/www/ieum-manager_8787
docker compose up -d --build manager indexer
docker compose exec manager node scripts/deploy-names.mjs --dry-run      # 지갑·가스·가격 확인
docker compose exec manager node scripts/deploy-names.mjs --three 1 --four 0.3 --five 0.1
# 출력된 주소를 .env 의 IEUM_NAMES_CONTRACT= 에 넣고
docker compose up -d manager
```
배포 지갑(지급 지갑)이 계약 관리자이자 등록비 수령 주소가 됩니다. 나중에 `setAdmin`으로 별도 지갑으로 옮길 수 있습니다.

## 사용
- 페이지: `/names` (브라우저 지갑으로 등록, 서버는 키를 받지 않음)
- API: `GET /api/names/lookup?name=`, `GET /api/names/reverse?address=`, `GET /api/names/register-tx?name=&years=&owner=`
