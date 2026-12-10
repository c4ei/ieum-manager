# IEUM Chain 백서

버전 1.0 · 2026.12 (양자내성 메인넷 2026-12-06 기준)

IEUM은 일상 서비스와 디지털 자산을 연결하기 위해 Rust로 구축한 공개 원장이다. PoS 참여, BFT 최종성, ML-DSA 양자내성 서명과 ieum1 주소, JSON-RPC 형식 호환, QUIC 기반 P2P, 독립 노드 검증 및 공개 Explorer를 하나의 운영 가능한 체계로 제공한다.

## 기존 암호화폐를 어떻게 보완하나

IEUM(이음)은 비트코인 등 기존 암호화폐가 쓰는 타원곡선 서명의 양자 취약점을 보완한 양자내성 암호화폐다.

| 위협 | 비트코인 등 기존 방식 | 이음 |
|---|---|---|
| 쇼어 알고리즘으로 개인키 역산 | secp256k1 · Ed25519 서명 → 취약 | ML-DSA(FIPS 204) 격자 기반 서명 → 알려진 양자 공격 없음 |
| 지금 저장하고 나중에 해독(HNDL) | 타원곡선 키 교환 → 취약 | X25519 + ML-KEM-768 하이브리드 |
| 블록·주소 해시 | SHA-256 · Keccak | 그대로 유지(그로버 공격에도 128비트 보안) |
| 전환 시점 | 비트코인 BIP-360은 초안 단계 | 2026-12-06 메인넷부터 기본 적용 |

양자내성 암호는 알려진 양자 공격에 대한 대비이며 절대 안전을 보장하지 않는다.

## 검증 가능한 핵심 사양

- 메인넷 Chain ID: `21004`
- 합의: 가중 검증자 집합의 proposal → prevote → precommit BFT
- 확정 기준: 2/3 초과 투표권의 서명 인증서
- 블록 최소 목표 간격: 코드상 `100ms~15초`, 기본 `5초`
- 백서 운영 프로파일: `100ms~5초`
- 계정/단위: ieum1 주소, ML-DSA 서명(NIST FIPS 204), 18 decimals (`1 IEUM = 10^18 wei`)
- 네트워크: libp2p/QUIC, 영구 Peer ID, 직접 동기화, 인증 snapshot/checkpoint

100ms는 설정 가능한 최소 목표값이며 실제 처리량이나 최종확정 시간의 보장이 아니다. 실제 결과는 검증자 수, 합의 타임아웃, 네트워크 지연과 부하에 좌우된다.

## 암호 방식

| 용도 | 방식 |
|---|---|
| 거래 서명 | ML-DSA (NIST FIPS 204) |
| 검증자 블록 서명 | ML-DSA-65 |
| 노드 간 통신 | X25519 + ML-KEM-768 하이브리드 |
| 노드 업데이트 | ML-DSA 이중 서명 |

기본 주소는 ieum1(양자내성)이다. 옛 서명 방식의 0x 계정은 잔액을 ieum1 주소로 옮기는 송금만 할 수 있다.

## 메인넷 전환 이력

2026-12-06 양자내성 메인넷으로 새 원장을 시작했다. 이전 원장 잔액 70,099.997 IEUM을 이월했으며, 최대 공급량과 분배 구조는 바뀌지 않았다.

## 공급 구조

| 항목 | 수량 |
|---|---|
| 최대 공급 | 210,000,000 IEUM |
| 재단 | 21,000,000 IEUM (10%) |
| 노드 보상 | 188,929,900.003 IEUM (90%), 2040년 말까지 연 단위 반감 |
| 이전 원장 이월 | 70,099.997 IEUM |

재단 주소: `ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6`. 유통량은 총발행 − 재단 − 잠김으로 표시한다.

## 설계 원칙

IEUM은 JSON-RPC 형식(주소는 ieum1, 서명은 ML-DSA), Solana가 강조하는 낮은 지연의 사용자 경험, Cosmos/CometBFT의 명시적인 proposal·prevote·precommit 및 2/3 초과 커밋 원칙을 참고한다. IEUM은 독립 구현이며 다른 체인과 같은 보안 규모, 완전한 EVM 호환, Solana와 동일한 처리량, Cosmos SDK 또는 IBC 지원을 주장하지 않는다.

## 경제와 투명성

IEUM은 가치 이전, 네트워크 수수료, PoS 검증자 참여와 합의 보상, AAH 서비스 경험 연결에 사용된다. Explorer는 총 발행량, 유통량, 잠금 잔액을 체인 RPC에서 조회한다. 최대 공급, 재단 배분, 락업과 보상 정책은 버전이 있는 온체인 설정 및 공개 정책을 기준으로 해야 한다.

가격 상승, 원금, 유동성 또는 보상 지속성을 보장하지 않는다. 이 문서는 투자 권유가 아니다.

## 보안과 공개 위험

검증자 키, 노드 신원 키와 사용자 키를 분리한다. 독립 RPC quorum, BFT 인증서, snapshot 서명과 genesis/버전 일치 검사를 사용한다. 공개 Manager는 읽기 전용으로 운영한다. 초기 검증자 집합의 집중도, 제한된 실전 이력, 외부 보안 감사 필요성 및 시장·규제·유동성 불확실성은 공개 위험이다.

## 로드맵

1. 장애·재합류·재시작·정상 서명 거래 E2E 자동검증 확대
2. 검증자 참여·교체 절차와 집중도·성능 지표 공개
3. 외부 감사, 위협 모델, 버그바운티와 책임 있는 공개 강화
4. Wallet, Cold Wallet, Explorer와 실제 사용처 연결

## 공개 소스

- [IEUM Chain](https://github.com/c4ei/ieum-chain)
- [IEUM Wallet](https://github.com/c4ei/ieum-wallet)
- [IEUM Cold Wallet](https://github.com/c4ei/ieum-cold-wallet)
- [IEUM Manager](https://github.com/c4ei/ieum-manager)

## 기술 참고

- [Ethereum.org — Proof of Stake](https://ethereum.org/developers/docs/consensus-mechanisms/pos/)
- [Solana Docs — Transactions](https://solana.com/docs/core/transactions)
- [Cosmos Docs — CometBFT Specification](https://docs.cosmos.network/cometbft/latest/spec/CometBFT-Spec)
