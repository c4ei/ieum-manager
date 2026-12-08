# IEUM Manager 1.0.0.44 — 비트코인 양자 위협 검색 유입과 개발자 빠른 시작

## 새 주소
| 주소 | 파일 | 내용 |
|---|---|---|
| `/quantum` | `public/quantum.html` | 비트코인 양자 위협(Q데이)과 이음 체인 (한국어) |
| `/en/quantum` | `public/en-quantum.html` | 같은 내용 영어판 + 노드 실행·RPC 요약 |
| `/dev/quickstart` | `public/quickstart.html` | GitHub 소스 → 내 PC 노드 실행 → RPC 호출 |
| `/api/dev/releases` | `lib/dev-releases.js` | 저장소 카드용 최신 릴리스 태그(6시간 캐시) |
| `/<INDEXNOW_KEY>.txt` | `lib/seo-verify.js` | IndexNow 키 파일(키가 있을 때만) |

- 제목·설명·hreflang·JSON-LD·sitemap은 `lib/site-pages.js` PAGES → `node scripts/site-chrome.mjs`로 만든다.
- FAQ·출처 목록은 `lib/quantum-content.js`에서 본문과 FAQPage JSON-LD를 함께 만든다. 내용을 고치면 `QUANTUM_MODIFIED`와 `LASTMOD` 날짜를 올리고 `site-chrome.mjs`를 다시 실행한다.
- 영어 페이지는 i18n.js 번역 대신 정적 영어 HTML이다. 상단 바도 영어(Home · Back · 한국어 전환)로 만든다.
- aah.name 쉬운 안내(`https://aah.name/ieum/quantum-safe`)와는 링크만 주고받고 같은 글을 싣지 않는다.

## 빠른 시작 명령의 출처 (c4ei/ieum-chain README, main 29dec63 기준)
| 화면 항목 | README 줄 |
|---|---|
| Ubuntu 빌드 도구·Rust 설치 | 186–191 |
| `git clone …`, `cd ieum-chain` (Windows 소스 빌드 블록에서 가져와 Ubuntu에도 씀) | 246–247 |
| `cargo build --release --locked`, `./target/release/ieum-chain` | 195–198 |
| 처음 실행 때 만들어지는 파일 | 214–221 |
| Windows 릴리스 실행 `.\ieum-chain.exe server` | 230–241 |
| Windows 소스 빌드 | 243–251 |
| 방화벽 `New-NetFirewallRule … 7001` | 253–257 |
| P2P `UDP 7001`, RPC `127.0.0.1:8989` | 150 |
| 키·원장이 없어졌다는 오류와 백업 항목 | 299–313 |
| `node init --new`, `node verify` | 315–337 |

`ieum_getTransfers` 인자(`addresses`, `fromBlock`, `toBlock`, `limit`)는 `src/rpc.rs`의 `transfers_query`에서 확인했다.

## 운영자 설정 (.env, 값은 저장소에 올리지 않는다)
```bash
GOOGLE_SITE_VERIFICATION=   # Google Search Console HTML 태그의 content 값
BING_SITE_VERIFICATION=     # Bing Webmaster msvalidate.01 content 값
NAVER_SITE_VERIFICATION=    # 네이버 서치어드바이저 content 값
INDEXNOW_KEY=               # 8~128자 영문·숫자·- (예: openssl rand -hex 16)
```
값이 비어 있으면 태그·키 파일이 생기지 않는다. 값에는 영문·숫자·`_-.=`만 허용한다.

## 배포 뒤
```bash
sudo docker compose build manager && sudo docker compose up -d --no-deps manager
curl -s https://iem.aah.name/quantum | grep -c 'hreflang'
curl -s https://iem.aah.name/api/dev/releases
node scripts/indexnow.mjs --dry-run   # 키 파일 확인과 보낼 주소만 출력
node scripts/indexnow.mjs             # 실제 전송(api.indexnow.org, 네이버)
```

## 되돌리기
DB 변경이 없다. 이전 이미지로 되돌리면 새 주소만 사라진다. 환경 변수는 비워 두면 영향이 없다.
