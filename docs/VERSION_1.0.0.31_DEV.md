# 1.0.0.31 개발 놀이터와 스타터 킷

IEUM 체인은 EVM(cancun)이라 Solidity를 그대로 쓴다. 이번 버전은 "설치 없이 바로 해 보기"와 "제대로 개발하기" 두 길을 만든다.

## 1. 웹 놀이터 `/dev`

| 단계 | 내용 |
|---|---|
| 템플릿 | 토큰, 배지, 게임 아이템, 에스크로, 게임 대전 판돈, 빈 계약 |
| 컴파일 | `/dev-worker.js` 안에서 solc 0.8.28(`/vendor/soljson.js`) 실행, 오류·경고 표시 |
| 시뮬레이션 | `eth_estimateGas`로 가스와 되돌림 이유(커스텀 에러 이름)를 배포 전에 확인 |
| 배포 | 웹 지갑 키스토어(`ieum.webwallet.v1`)를 비밀번호로 열어 브라우저에서 서명, legacy 거래 |
| 호출 | ABI로 함수 카드 생성. 읽기는 `eth_call`, 쓰기는 시뮬레이션 후 서명 |
| 기록 | 이벤트 로그 해석, 내 배포 목록(이 브라우저에만 저장) |

보안
- 페이지 CSP는 그대로(`script-src 'self'`). wasm 허용은 워커 응답에만 준다.
- 키는 브라우저 밖으로 나가지 않는다. 5분 미사용 시 잠금, 비밀번호 5회 실패 시 대기.
- 보내기는 기존 공개 RPC 한도(IP당 분당 요청, 하루 보내기 수)를 그대로 따른다.
- 템플릿 파일은 허용 목록 5개만 제공한다.

## 2. 템플릿 (`contracts/templates`)

| 계약 | 핵심 규칙 |
|---|---|
| IeumToken | ERC-20, 소유자만 추가 발행 |
| IeumBadge | ERC-5192 소울바운드, 종류별 1개, 본인 소각, 개인정보 금지 |
| GameItems | ERC-1155, 종류별 공급 한도, 귀속템(거래 불가), 게임 서버 minter, 수신 계약 검사 |
| Escrow | 구매 확정/판매자 환불/중재 비율 분배/기한 초과 시 구매자 환불, 송금 실패 시 `pending` 적립 |
| MatchEscrow | 같은 판돈, 심판 EIP-191 서명(chainId·계약 주소 포함, s 값 검사)으로 정산, 무승부·만료 환불, 수수료 최대 10% |

검증: hardhat 내장 체인(chainId 21004)에서 성공·실패 경로 테스트, 놀이터 E2E(배포→create→deals→expire 되돌림→release, 판돈 계약 배포→resultHash→서명).

## 3. 스타터 킷 (`devkit/`)

- `hardhat/`: solc-js 0.8.28 고정(컴파일러 다운로드 불필요), 템플릿 테스트 5개, `deploy.cjs`(ieum 네트워크는 type 0·gasPrice 1)
- `foundry/`: `foundry.toml`, `anvil --chain-id 21004`, `forge create --legacy`
- `examples/game-server.mjs`: 대전 결과 서명, 아이템 지급
- 템플릿 사본은 원본과 같아야 한다(테스트로 확인)

## 다음 단계 후보

1. 에스크로 화면(거래 만들기·확정·분쟁을 지갑에서 바로)
2. 채팅 + 송금 + 에스크로(메시지는 오프체인 암호화, 돈만 체인)
3. 퀘스트 배지 NFT를 `/learn`과 연결
4. 증명서(attestation) 기반 신원 인증: 체인에는 해시와 발급자 서명만
