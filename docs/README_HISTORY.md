# IEUM Manager README 옛 내용 (1.0.0.47 이전)

> 2026-12-30에 첫 화면 README를 새로 쓰면서 옮긴 이전 README입니다. 최신 변경은 [CHANGELOG.md](../CHANGELOG.md)를 보세요.

# IEUM Manager 1.0.0.47

지급 지갑(상품권·체험·출석 적립·첫 IEUM)을 양자내성 ieum1 계정으로 옮겼습니다. `.env`에 `IEUM_PAYOUT_PQ_SEED`를 넣고
`scripts/payout-pq.mjs`로 옛 0x 지갑 잔액을 옮깁니다. [`docs/VERSION_1.0.0.46_PQ_PAYOUT.md`](docs/VERSION_1.0.0.46_PQ_PAYOUT.md)를 참고하세요.

## 이전 1.0.0.45

robots.txt에서 AI 검색 답변용 봇 `OAI-SearchBot`·`PerplexityBot`만 허용합니다(학습용 봇은 계속 차단).

## 이전 1.0.0.44

"비트코인 양자 위협" 검색 유입 페이지 `/quantum`·`/en/quantum`, 개발자 빠른 시작 `/dev/quickstart`,
검색엔진 소유 확인 메타·IndexNow(`scripts/indexnow.mjs`)를 추가했습니다.
[`docs/VERSION_1.0.0.44_QUANTUM_SEO.md`](docs/VERSION_1.0.0.44_QUANTUM_SEO.md)를 참고하세요.

## 이전 1.0.0.42

`/join` 커뮤니티 칸에 텔레그램 공개 링크를 `.env`로 연결합니다.
[`docs/VERSION_1.0.0.39_COMMUNITY_LINKS.md`](docs/VERSION_1.0.0.38_COMMUNITY_LINKS.md)를 참고하세요.

## 이전 1.0.0.37

참여 안내 페이지 `/join`: [`docs/VERSION_1.0.0.37_JOIN.md`](docs/VERSION_1.0.0.37_JOIN.md)

## 이전 1.0.0.36

[`docs/VERSION_1.0.0.36_INDEXER_CONTRACT_CREATION.md`](docs/VERSION_1.0.0.36_INDEXER_CONTRACT_CREATION.md)

## 이전 1.0.0.21

출석 진행 막대의 작은 적립 표시 개선과 사고 대응 호스트 에이전트 설치 순서는
[`docs/VERSION_1.0.0.21_PROGRESS_AGENT.md`](docs/VERSION_1.0.0.21_PROGRESS_AGENT.md)를 참고하세요.

## 이전 1.0.0.20

출석 적립 기본 0.001 IEUM, 웹 보상 주소당 하루 0.01 IEUM 상한, 관리자 노드 적립 현황은
[`docs/VERSION_1.0.0.20_ACCRUAL_LIMITS.md`](docs/VERSION_1.0.0.20_ACCRUAL_LIMITS.md)를 참고하세요.

## 이전 1.0.0.19

매일 출석 적립(`/checkin`)과 관리자 사고 대응·동결/복구 화면(`/admin/incidents`)은
[`docs/VERSION_1.0.0.19_ACCRUAL_INCIDENTS.md`](docs/VERSION_1.0.0.19_ACCRUAL_INCIDENTS.md)를 참고하세요.
IEUM Chain 1.0.17.0 이상과 프로토콜 v6 활성화가 필요합니다.

## 이전 1.0.0.18

체험 지급 이메일 확인, IP·국가 기록, 분리된 마케팅 동의와 고객 타기팅·설문 관리는
[`docs/VERSION_1.0.0.18_TRIAL_EMAIL_AUDIENCE.md`](docs/VERSION_1.0.0.18_TRIAL_EMAIL_AUDIENCE.md)를 참고하세요.

https://iem.aah.name/trial/B3DBDDE1F6BE

<img width="529" height="615" alt="image" src="https://github.com/user-attachments/assets/b5f93a4b-4d87-46ca-ab5c-9b7fa99bea44" />



## 이전 1.0.0.17

최신 CI 환경변수 보완, 체험 링크 미리보기·SEO/AI 메타데이터와 JWT 검증은
[`docs/VERSION_1.0.0.17_TRIAL_METADATA_CI_JWT.md`](docs/VERSION_1.0.0.17_TRIAL_METADATA_CI_JWT.md)를 참고하세요.

상품권 앞면 QR 확대와 카메라 인식성 개선은
[`docs/VERSION_1.0.0.11_VOUCHER_QR.md`](docs/VERSION_1.0.0.11_VOUCHER_QR.md)를 참고하세요.

누적 발행과 유효 발행·폐기·만료 금액 및 건수 분리는
[`docs/VERSION_1.0.0.10_VOUCHER_ACCOUNTING.md`](docs/VERSION_1.0.0.10_VOUCHER_ACCOUNTING.md)를 참고하세요.

상품권 폐기 이력, 관리자 보기·재출력 암호화 보관과 정적 파일 캐시 방지는
[`docs/VERSION_1.0.0.9_VOUCHER_LIFECYCLE.md`](docs/VERSION_1.0.0.9_VOUCHER_LIFECYCLE.md)를 참고하세요.

상품권 앞면 SVG·인쇄 복구, 관리자 상태/검색/페이징, 세션 내 재출력과 JWT 전용 Admin 메뉴는
[`docs/VERSION_1.0.0.8_VOUCHER_PRINT_ADMIN.md`](docs/VERSION_1.0.0.8_VOUCHER_PRINT_ADMIN.md)를 참고하세요.

IEUM Chain 원장 거래 ID 연동, v1.0.0.6 처리 중 상품권 자동 복구와 Docker 로그 권한 자동 교정은
[`docs/VERSION_1.0.0.7_VOUCHER_LEDGER_HASH.md`](docs/VERSION_1.0.0.7_VOUCHER_LEDGER_HASH.md)를 참고하세요.

상품권 지급 거래를 전송 전에 DB에 확정 저장하고 장애 후 동일 거래만 복구하는 방법은
[`docs/VERSION_1.0.0.6_VOUCHER_PAYOUT_RECOVERY.md`](docs/VERSION_1.0.0.6_VOUCHER_PAYOUT_RECOVERY.md)를 참고하세요.

주소 형식 구분, 제네시스 계정 안내, 링크 대비와 15행 목록 페이징은
[`docs/VERSION_1.0.0.4_ADDRESS_LINK_PAGING.md`](docs/VERSION_1.0.0.4_ADDRESS_LINK_PAGING.md)를 참고하세요.

SNS 0.01 IEUM 최초 1회 신청, 자동검증 장애 시 관리자 대기열 보존과 사용자 신청 화면은
Chain Doctor와 제한된 4노드 복구 설치는
[`docs/VERSION_0.3.22_CHAIN_DOCTOR.md`](docs/VERSION_0.3.22_CHAIN_DOCTOR.md)를 참고하세요.
주소 : https://iem.aah.name
WAF 반영

docker compose config >/dev/null
docker compose build --no-cache manager indexer
docker compose up -d --force-recreate manager indexer

docker compose config >/dev/null
docker compose build --no-cache manager
docker compose up -d --force-recreate manager


<img width="1372" height="965" alt="image" src="https://github.com/user-attachments/assets/1b615557-0b61-44dd-abc5-5774311581ce" />

# IEUM Manager 0.3.7

IEUM Chain 운영 관제와 PostgreSQL 기반 블록 익스플로러를 제공하는 읽기 전용 웹입니다. `/start.html`에서 초보자용 Wallet 다운로드, AAH로 IEUM 구매, Chain 노드 실행 안내를 제공합니다.

docker compose up -d --build manager indexer

## v0.3.1 Explorer

- 블록, 트랜잭션 해시, 주소 검색
- 최근 블록·거래와 주소별 송수신 이력
- Top 100 보유 주소
- 토큰/NFT 표준 연동 준비 API와 UI
- 설정 노드 및 향후 `ieum_peerInfo` 피어 자동 발견
- PostgreSQL 17 + Manager + Indexer Docker Compose

Docker 설치가 권장됩니다.

```bash
cp .env.example .env
cp config.example.json config.json
nano .env
nano config.json
docker compose up -d --build
docker compose logs -f indexer
```

상세 변경과 체인 코어 추가 요구사항은 `docs/IEUM_Manager_v0.3.1_Explorer_변경내역.md`를 참고하세요.

## 1차 제공 범위

- 4개 노드 온라인 여부, 높이, 블록 해시, 버전, 피어, 지연, 가동 시간, 메모리풀
- chainId/genesisHash 불일치, 노드 중단, 높이 지연, 동기화, 피어 0 자동 경보
- 지정한 운영 지갑의 잔액과 nonce
- 최근 최대 100개 블록의 거래·잔고 흐름
- 총발행량·유통량·잠금 잔액과 잠금 주소 수
- 전체 주소 잔액 인덱스(화면 표시량 설정 가능, 최대 1,000개)
- validator별 최근 확정 인증서 서명률
- 평균 블록 생성 시간·지연 구간·추정 누락 슬롯
- 브라우저에서 RPC에 직접 접속하지 않는 서버 프록시 구조
- 쓰기/송금/personal RPC가 전혀 없는 읽기 전용 UI

금액은 체인 RPC가 반환하는 10진 문자열 wei를 서버에서 안전하게 변환합니다. 브라우저의 JavaScript 정밀도 손실을 피하며 1 IEUM은 `10^18 wei`입니다.

## 설치

```bash
sudo mkdir -p /opt/ieum-manager
sudo cp -a . /opt/ieum-manager/
cd /opt/ieum-manager
cp config.example.json config.json
nano config.json
npm test
sudo cp deploy/ieum-manager.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ieum-manager
curl http://127.0.0.1:8787/api/health
```

기본 RPC 포트는 단일 서버 4노드 구성인 `8989`, `8990`, `8991`, `8992`입니다. 실제 포트와 지갑 주소를 `config.json`에서 바꾸세요. 주소가 정확한 `0x` + 40자리 16진수일 때만 조회합니다.

## 외부 공개

관리 웹 자체는 `127.0.0.1:8787`에만 바인딩됩니다. `deploy/Caddyfile.example`을 현재 Caddyfile에 반영하고, 반드시 TLS와 `basic_auth` 또는 Cloudflare Access/VPN을 사용하세요.

```bash
caddy hash-password
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

RPC 포트(8989~8992)는 인터넷에 직접 공개하지 마세요. Manager는 조회 전용이므로 validator key, node key, mnemonic, keystore 비밀번호를 설정 파일에 넣지 않습니다.

## 운영 확인

### v0.3.9 관리자 제어

`/admin.html`은 `IEUM_MANAGER_ADMIN_TOKEN`(최소 32자) 인증 뒤에만 관리 API를 사용합니다. 토큰은 저장소나 `config.json`이 아닌 운영 `.env`에서만 주입하세요. 정책은 Manager와 인덱서가 신뢰할 RPC 소스를 차단하거나 조회 우선순위를 정하며 합의 투표권·블록 보상·채굴량은 변경하지 않습니다.

관리 API에는 요청 제한, 16 KiB 본문 제한, 동일 Origin, JSON Content-Type, HTTP 메서드 제한, 반복 인증 실패 15분 차단과 JSONL 감사 로그가 적용됩니다. `IEUM_MANAGER_TRUST_PROXY=1`은 Caddy/Cloudflare 뒤에서만 사용하고 Manager 포트를 인터넷에 직접 공개하지 마세요.

```bash
sudo systemctl status ieum-manager --no-pager
sudo journalctl -u ieum-manager -n 100 --no-pager
curl -s http://127.0.0.1:8787/api/snapshot
```

## v0.22.2 호환 관리 RPC

- `ieum_supplyStatus`
- `ieum_addressBalances`
- `ieum_validatorStatus`
- `ieum_blockProductionStatus`

구형 노드가 섞여 있으면 기본 노드 관제는 유지되고 피어 자동 발견이 제한됩니다. 네 노드를 모두 v0.22.2로 올린 뒤 사용하세요.

## Chain Doctor

관리자 화면은 네 RPC의 운영망 신원, 버전, 높이, 피어와 mempool을 함께 비교합니다.
위험 상태에서만 제한된 복구 요청을 만들 수 있으며 웹 컨테이너에는 Docker 소켓을
연결하지 않습니다. 호스트 복구 에이전트 설치 전에는 진단만 사용할 수 있습니다.

## 다음 단계

Prometheus/Grafana 장기 추세와 Alertmanager 알림을 함께 운영하고, 관리 웹에는 WebAuthn MFA와 역할 권한을 추가하는 것이 다음 단계입니다. 노드 재시작·업데이트·송금 같은 쓰기 기능은 별도 권한과 재인증, 이중 승인 절차가 마련된 후 분리해 추가해야 합니다.

v0.3.5부터 인덱서는 Chain ID, genesis hash, 확정 높이와 블록 해시가 동일한 독립
RPC 2개 이상의 quorum이 없으면 인덱싱을 중단합니다. 인증 snapshot 누락은 운영
화면에 critical 경보로 표시합니다. 자세한 내용은
[`docs/IEUM_Manager_v0.3.5_Quorum_Snapshot_변경내역.md`](docs/IEUM_Manager_v0.3.5_Quorum_Snapshot_변경내역.md)를 참고하세요.

v0.3.6에서는 운영 Chain v0.22.5의 실제 genesis hash를 반영하고 GitHub Actions
CI를 추가했습니다. 적용 전에는
[`docs/IEUM_Manager_v0.3.6_운영_정합성_변경내역.md`](docs/IEUM_Manager_v0.3.6_운영_정합성_변경내역.md)를 확인하세요.

v0.3.7에서는 모든 IEUM 잔액과 Explorer 거래 수량을 소수점 8자리에서 정확히
반올림하고 뒤쪽 0을 제거합니다. 자세한 내용은
[`docs/IEUM_Manager_v0.3.7_IEUM_수량_표시_버그픽스.md`](docs/IEUM_Manager_v0.3.7_IEUM_수량_표시_버그픽스.md)를 확인하세요.
