# IEUM Manager 1.0.0.34 · 파일 공증

## 무엇인가
파일의 지문(SHA-256)을 이음체인에 남겨 "이 파일이 그 시점에 있었고, 그 뒤로 바뀌지 않았다"를 누구나 확인하게 합니다.
- 페이지: `/proof` (공증), `/proof/<증명 번호>` (증명서·파일 대조)
- 파일은 서버로 올라가지 않습니다. 브라우저가 지문만 계산하고, 웹 지갑으로 서명합니다.
- 체인에는 지문·공증한 지갑·시각만 남습니다. 파일 이름은 그 브라우저(localStorage)에만 기억합니다.

## 계약 `contracts/IeumAttest.sol`
파일 공증과 다음 단계의 신원 확인을 함께 담는 증명 기록입니다.

| 함수 | 설명 |
|---|---|
| `notarize(fileHash)` | 내 이름으로 파일 공증 (`schema = FILE`) |
| `attest(schema, subject, dataHash, expires)` | 일반 증명(신원 확인 등 다음 버전에서 사용) |
| `revoke(uid)` | 공증한 사람만 철회. 기록은 남고 "철회됨" 표시 |
| `get`, `isValid`, `byHash`, `byAttester`, `bySubject` | 조회(한 번에 최대 100건) |
| `setIssuer(addr, label)`, `setAdmin` | 관리자: 공식 발급자(✔) 표시 |

가스는 공증 1건에 약 25만(가스 가격 1이면 사실상 0 IEUM)입니다. 별도 수수료는 없습니다.

## 배포
```bash
cd ~/www/ieum-manager_8787
docker compose up -d --build manager
docker compose exec -u ieum manager node scripts/deploy-attest.mjs --dry-run   # 지갑·가스 확인
docker compose exec -u ieum manager node scripts/deploy-attest.mjs
# 출력된 주소를 .env 의 IEUM_ATTEST_CONTRACT= 에 넣고
docker compose up -d manager
```
배포 지갑(지급 지갑)이 관리자이자 공식 발급자(IEUM 운영팀)가 됩니다. 계약을 고치면 `node scripts/compile-attest.mjs` 로 `contracts/IeumAttest.json` 을 다시 만듭니다.

## API (GET)
- `/api/proof/status` · `/api/proof/hash/<0x지문>` · `/api/proof/uid/<0x증명번호>` · `/api/proof/account/<주소>`
- `/api/proof/tx?action=notarize&value=<지문>` · `/api/proof/tx?action=revoke&value=<증명번호>` (서명 전 거래 데이터만 만듦)

## 다음
- 1.0.0.35: 신원 확인(이메일 인증을 마친 주소에 "인증됨" 증명 발급, 개인정보는 체인에 남기지 않음)
- 월렛 앱에 "파일 공증" 버튼
