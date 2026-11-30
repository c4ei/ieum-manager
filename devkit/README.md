# IEUM 스타터 킷

IEUM 체인은 이더리움과 같은 **EVM(cancun)** 이라 Solidity 계약과 Hardhat·Foundry·Remix 를 그대로 씁니다.
설치 없이 해 보려면 웹 놀이터 **https://iem.aah.name/dev** 부터 시작하세요.

| 항목 | 값 |
|---|---|
| RPC URL | `https://iem.aah.name/rpc` |
| Chain ID | `21004` |
| 통화 | IEUM (18자리) |
| EVM / 컴파일러 | cancun / solc 0.8.28 검증 |
| 거래 | legacy(type 0), gasPrice `1` wei 권장 |
| 한도 | 공개 RPC는 IP당 분당 요청 수, 하루 보내기 수 제한이 있어요 |

## 템플릿

| 파일 | 내용 | 쓰임 |
|---|---|---|
| `IeumToken.sol` | ERC-20 토큰 | 커뮤니티·게임 재화 |
| `IeumBadge.sol` | 양도 불가 배지(ERC-5192) | 퀘스트 완료, 자격 증명(개인정보는 넣지 않음) |
| `GameItems.sol` | ERC-1155 아이템 | 게임 아이템, 공급 한도, 귀속템 |
| `Escrow.sol` | 구매자 보호 에스크로 | 중고 거래, 외주, 중재자 분쟁 |
| `MatchEscrow.sol` | 대전 판돈 에스크로 | 1:1 게임, 게임 서버 서명으로 정산 |

외부 import 없이 한 파일씩이라 웹 놀이터에서도 바로 컴파일됩니다.

## Hardhat

```bash
cd hardhat
npm install
npm test                 # 내장 체인(chainId 21004)에서 5개 템플릿 테스트
npm run node             # 다른 터미널: 로컬 체인 http://127.0.0.1:8545
CONTRACT=Escrow npm run deploy:local
```

메인넷 배포(가스비는 거의 0이지만 IEUM 이 조금 필요해요. 웹 지갑 수도꼭지로 받을 수 있어요):

```bash
# 키는 셸 기록에 남지 않게 입력 후 바로 지우거나, 비밀 관리 도구를 쓰세요.
read -s IEUM_DEPLOYER_KEY && export IEUM_DEPLOYER_KEY
CONTRACT=IeumToken ARGS='["Study Coin","STC",1000]' npm run deploy:ieum
```

컴파일러는 npm 의 `solc` 0.8.28(solc-js)을 써서 컴파일러 다운로드 없이도 동작합니다.

## Foundry

```bash
cd foundry
anvil --chain-id 21004                         # 로컬 연습 체인
forge build
export IEUM_RPC_URL=https://iem.aah.name/rpc
forge create src/Escrow.sol:Escrow --rpc-url ieum --legacy --gas-price 1 --interactive --broadcast
cast call <주소> "nextId()(uint256)" --rpc-url ieum
```

## Remix

지갑 확장(예: MetaMask)에 네트워크 추가: 이름 `IEUM`, RPC `https://iem.aah.name/rpc`, Chain ID `21004`, 통화 `IEUM`.
Remix 컴파일러 0.8.28, EVM 버전 cancun, 환경 **Injected Provider** 로 배포합니다.

## 게임 서버 예제

`examples/game-server.mjs`

- `sign`: 대전 결과에 심판 서명 → 플레이어가 `MatchEscrow.settle` 로 제출
- `mint`: 퀘스트 보상 아이템 지급(`GameItems.setMinter` 로 등록된 지갑)

```bash
IEUM_REFEREE_KEY=... node examples/game-server.mjs sign <MatchEscrow> room-77 <승자 주소|draw>
```

## 안전 수칙

- 비밀키·복구 문구는 코드, 저장소, 채팅에 넣지 마세요. 환경 변수나 `--interactive` 입력만 쓰세요.
- 템플릿은 학습용입니다. 큰 금액을 다루기 전에는 별도 감사를 받으세요.
- 배지·증명서에 이름·전화번호 같은 개인정보를 올리지 마세요. 체인 기록은 지울 수 없습니다.
- 법정화폐(원화 등) 교환을 중개하는 서비스는 규제 대상일 수 있어요.
