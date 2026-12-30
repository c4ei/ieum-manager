# IEUM Manager

이음 체인(IEUM Chain, chainId 21004)의 **탐색기 · 웹 지갑 · 이음 서비스 · 운영 관제**입니다.
운영 주소: <https://iem.aah.name> · 최신 버전과 변경 내역: [CHANGELOG.md](CHANGELOG.md)

체인은 v12(높이 100)부터 계약 배포·호출을 **ieum1(양자내성, ML-DSA-44) 서명으로만** 받습니다. Manager의 웹 지갑·안전거래·공증은 모두 ieum1로 서명하며, [이음 지갑 크롬 확장](https://github.com/c4ei/ieum-extension)(`window.ieum`)으로도 서명할 수 있습니다.

## 무엇이 있나요

| 구분 | 페이지 | 설명 |
|---|---|---|
| 시작 | `/start.html`, `/wallet`, `/learn`, `/aah` | 시작 안내, 설치 없는 웹 지갑(키는 브라우저에서만), 배우기, AAH → IEUM 이관 |
| 탐색기 | `/`, `/explorer`, `/transactions`, `/accounts`, `/nodes`, `/validators`, `/transparency` | 블록·거래·주소 검색, 보유 순위, 노드·검증자 상태, 발행·보상 투명성 |
| 양자내성 안내 | `/quantum`, `/quantum/check`, `/quantum/audit` (+ en·ja·zh) | 비트코인 양자 위협 설명, 주소 위험 확인, 기업 진단 문의 |
| 참여·보상 | `/checkin`, `/names`, `/guilds.html`, `/rewards.html`, `/event/threads`, `/vouchers.html`, `/trial/…` | 출석(잠긴 적립), `.ieum` 이름, 길드, SNS·Threads 이벤트, 상품권, 첫 체험 |
| 이음 서비스 | `/proof`, `/proof/api`, `/contracts`, `/vault`, `/escrow` | 파일 공증·공증 API, 계약서 서명, 증거 보관함, 안전거래(에스크로) |
| 개발 | `/dev`, `/dev/quickstart` | 브라우저 개발 놀이터, 개발자 빠른 시작. 코드로 배포하려면 [ieum-script](https://github.com/c4ei/ieum-script) SDK·CLI |
| 정책 | `/privacy`, `/terms` | 개인정보처리방침, 이용약관 |
| 관리 | `/admin…` | 노드 관제·Chain Doctor, 상품권·체험·리뷰·사고 처리(관리자 토큰 필요) |

화면은 한국어 원문에 영어·일본어·중국어·러시아어 사전(`public/i18n/`)을 입혀 보여 줍니다.

## 구조

- `server.js` — 웹 서버·API·RPC 프록시(`/rpc`), 지급 작업(상품권·체험·Threads 이벤트 등)
- `indexer.js` — 체인 블록을 PostgreSQL에 색인. 독립 RPC 2곳 이상이 같은 블록을 확인할 때만 진행
- `lib/` — 기능별 모듈, `public/` — 화면, `db/` — 스키마·마이그레이션(시작할 때 자동 적용), `test/` — `node --test`

## 실행 (Docker Compose)

```bash
cp .env.example .env            # 값 채우기(토큰·비밀번호는 저장소에 올리지 않기)
cp config.example.json config.json
docker compose up -d --build    # postgres + manager + indexer
curl -s http://127.0.0.1:8787/api/health
```

- 웹은 `127.0.0.1:8787`에만 붙습니다. 외부 공개는 Caddy 등 TLS 프록시 뒤에 두세요(`deploy/Caddyfile.example`).
- 노드 RPC 포트(8989~8992)는 인터넷에 직접 열지 마세요.
- 지급용 키는 각 기능의 환경 변수 설명(`.env.example`)대로 별도 파일로 주입합니다. 복구 문구·키스토어 비밀번호를 `config.json`이나 저장소에 넣지 마세요.
- 개인정보처리방침의 문의처는 `IEUM_CONTACT_EMAIL`로 설정합니다.

## 개발

```bash
npm ci
npm test
```

변경할 때는 `package.json` 버전, `test/server.test.js`의 버전 확인, `CHANGELOG.md`를 함께 올립니다. 새 한국어 문구는 네 언어 사전에 같은 키로 추가합니다(`test/i18n.test.js`가 검사).

## 관련 저장소

- [ieum-chain](https://github.com/c4ei/ieum-chain) — 체인 노드(Rust, BFT, PQC)
- [ieum-extension](https://github.com/c4ei/ieum-extension) — 이음 지갑 크롬 확장(`window.ieum`)
- [ieum-script](https://github.com/c4ei/ieum-script) — 한글 계약 언어 + ieum1 배포 SDK·CLI
- [ieum-wallet](https://github.com/c4ei/ieum-wallet) — 데스크톱 지갑, [ieum-cold-wallet](https://github.com/c4ei/ieum-cold-wallet) — 오프라인 서명기
- [ieum-notarize-action](https://github.com/c4ei/ieum-notarize-action) — GitHub 릴리스 파일 공증

1.0.0.47 이전의 README 내용은 [docs/README_HISTORY.md](docs/README_HISTORY.md)에 있습니다.

## 라이선스

MIT
