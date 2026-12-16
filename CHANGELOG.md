# IEUM Manager 변경 내역

## 1.0.0.71 - 2026-12-16

- 공증 배지: `https://iem.aah.name/badge/0x<파일 해시>.svg` 가 "IEUM notarized ✓ 날짜" 배지를 돌려줍니다. 공증 기록이 없거나 철회됐으면 "not found"(회색).
  - 날짜는 묶음 공증(DB) 확정 시각, 없으면 지갑으로 직접 한 체인 기록(철회 제외)에서 읽습니다. 결과는 10분 기억하고 이미지 캐시는 1시간(없음은 10분).
  - `?lang=ko|ja|zh` 로 라벨 언어를 바꿉니다.
- 공증 증명서 화면에 "웹사이트·README에 배지 붙이기"(미리보기, Markdown·HTML 코드 복사)를 추가했습니다. 배지 링크는 `utm_source=badge` 로 들어와 사용 흐름 통계에 출처 badge 로 잡힙니다.
- 새 문구 번역(영·일·중·러), 사전 버전 10071.

## 1.0.0.70 - 2026-12-16

- 짧은 링크 도착지 추가: `start`(시작 가이드 `/start.html`), `explorer`(`/explorer`), `whitepaper`(백서 `/whitepaper.html`). 예) `/go/aah/start`, `/go/threads-1216/whitepaper`.
- 시작 가이드·탐색기·백서 페이지도 사용 흐름 신호를 보내 출처가 집계됩니다(페이지 이름 start·explorer·whitepaper).

## 1.0.0.69 - 2026-12-16

- 검색 유입 페이지: 양자 위협 안내와 주소 양자 위험 확인기를 일본어·중국어로 추가했습니다(`/ja/quantum`, `/zh/quantum`, `/ja/quantum/check`, `/zh/quantum/check`).
  - 서버가 처음부터 그 언어로 보내는 페이지라 검색엔진이 일·중 문장으로 색인합니다. 한·영·일·중 네 페이지가 서로 hreflang 으로 이어지고 sitemap 에도 들어갑니다.
  - FAQ 본문과 FAQPage 구조화 데이터, 확인 결과 문구, 공유 미리보기 제목도 일·중으로 나옵니다.
- 일·중 사용자가 `/quantum`·`/quantum/check`로 오면 영어판 대신 자기 언어 페이지로 보냅니다(러시아어는 영어판). 언어 선택 상자도 양자 페이지끼리 바로 옮겨 갑니다.
- 언어가 정해진 페이지(`/en`·`/ja`·`/zh`)는 사용자 언어 설정으로 html lang 을 바꾸지 않습니다. 복사 버튼 문구도 주소로 정합니다.
- 짧은 링크 도착지에 `ja-check`, `zh-check`를 추가했습니다(예: `/go/threads-ja/ja-check`).

## 1.0.0.68 - 2026-12-16

- 사용 흐름 측정: 방문 → 양자 위험 확인 → 로그인 → 일괄 확인(감시 포함) → 주문 → 결제를 출처별·하루 단위로 셉니다.
  - 브라우저 신호 `POST /api/funnel`(IP당 분당 60회). 결제는 서버가 결제 완료 시점에 계정이 처음 들어온 출처로 셉니다(브라우저에서 보낼 수 없음).
  - 개인정보 없음: IP·계정·주소를 저장하지 않습니다. 방문자 구분은 브라우저 임의 번호의 하루 해시만(2일 뒤 삭제), 하루 개수는 400일 보관.
  - 출처: `utm_source`가 있으면 그것, 없으면 들어온 사이트(쓰레드·aah.name·검색·X·메타·GitHub 등)로 분류하고 처음 출처를 30일 유지합니다.
- 짧은 링크 `/go/<출처>[/<도착>]`: 예) `iem.aah.name/go/threads`(확인기), `/go/aah/api`(공증 API). 도착: check·en-check·api·proof·quantum·home.
- 관리자 `/admin/funnel`(메뉴 "사용 흐름·출처"): 단계별 전환율, 출처별·일별 표, 페이지별 조회, 짧은 링크 복사.
- DB `migrate-1.0.0.68.sql`: `ieum_funnel_daily`, `ieum_funnel_seen`, 계정 `source`.

## 1.0.0.67 - 2026-12-15

- 양자 위험 보고서 PDF(유료): 끝난 일괄 확인 작업 하나를 한국어·영어 PDF로 받습니다.
  - 내용: 작업 정보, 위험도별 막대·위험에 놓인 잔액, 핵심 발견, 위험도별 권고, 주소별 표(위험도·잔액 순), 확인 방법, 결과 확인(지문·공증 QR), 안내.
  - 가격: 주소 100개까지 5 USDT, 1,000개까지 15 USDT, 5,000개까지 39 USDT. 잔액이 충분하면 바로 잔액 결제, 아니면 Polygon·Tron USDT 주문(기존 결제·스캐너 그대로). 결제되면 같은 보고서의 다른 대기 주문은 닫습니다.
  - 결과 지문 = 같은 작업 CSV 파일의 SHA-256. 처음 내려받을 때 IEUM 체인에 공증(시스템 계정, 고객 한도 차감 없음)하고 증명서 링크·QR을 싣습니다. 공증이 안 되면 다음 내려받기 때 다시 시도합니다.
  - API: `POST /api/proof/v1/quantum/jobs/:id/report`(`network`: balance·polygon·tron), `GET …/report?lang=ko|en`(결제 전 402와 가격). 로그인 계정은 `/api/proof/account/quantum/jobs/:id/report`. `GET /api/proof/v1/plans`에 `reports` 가격표.
  - 보고서를 결제한 작업은 7일 대신 90일 보관합니다. 잔액 내역에 "보고서 결제".
- `/proof/api` 일괄 확인 목록에 "PDF 보고서 만들기 · 가격" 버튼과 결제 뒤 한국어·English 받기, API 사용법 안내. 새 문구 4개 언어 번역.
- DB `migrate-1.0.0.67.sql`: 주문 `job_id`, 작업 `report_paid_at`, 장부 사유 `report`, `ieum_quantum_reports`. 의존성 `pdfkit` 추가(한글 글꼴은 기존 Noto Sans KR).

## 1.0.0.66 - 2026-12-15

- 공개 `/rpc` 시뮬레이션 보호: `eth_call`·`eth_estimateGas`가 무한 루프 계약 등으로 노드 CPU와 상태 잠금을 오래 붙잡지 않게 합니다.
  - 가스 상한 800만(`IEUM_RPC_SIM_GAS`). 요청에 gas가 없거나 더 크면 상한으로 맞춥니다(노드 기본값은 블록 한도 3천만).
  - IP당 분당 30회(`IEUM_RPC_SIM_PER_MINUTE`), 서버 전체 동시 2개(`IEUM_RPC_SIM_CONCURRENCY`, 자리가 없으면 최대 3초 기다린 뒤 거절), 묶음 요청 하나에 5개까지(`IEUM_RPC_SIM_PER_BATCH`).
- 테스트넷이 있는 것처럼 쓰인 문구 정리: `/join` "테스트넷에서 써 보고 제보하기" → "써 보고 제보하기"(메인넷 21004에서 첫 IEUM 소액으로), 제목·설명·텔레그램 `/join` 안내의 "테스터·테스트넷 제보" → "사용자 제보·버그 제보". 4개 언어 번역도 함께.

## 1.0.0.65 - 2026-12-15

- 양자 위험 주소 감시(알림): 등록한 비트코인·이더리움 주소를 6시간마다(`IEUM_QUANTUM_WATCH_HOURS`) 다시 확인해 위험도 변화·공개키 노출·잔액 변화를 이메일(로그인 계정 메일)과 웹훅으로 알립니다.
  - API 키: `GET|POST /api/proof/v1/quantum/watches`, `GET|POST|DELETE /api/proof/v1/quantum/watches/:id`, `POST …/:id/test`. AAH 로그인 계정은 `/api/proof/account/quantum/watches`.
  - 요금: 주소 1개 한 달 감시 = 공증 한도 1건(등록할 때, 그리고 새 달마다). 한도가 모자라면 감시를 멈추고 알립니다. 다시 시작할 수 있습니다.
  - 웹훅: https만, 내부망·사설 IP 차단(보내기 직전에도 다시 검사), 리다이렉트 따르지 않음, 5초 제한. `X-IEUM-Signature: sha256=HMAC(서명 키, "타임스탬프.본문")`, `X-IEUM-Timestamp`. 2xx가 아니면 최대 5번 다시 보냅니다.
  - 첫 확인은 기준점이라 알리지 않습니다. 확인 실패는 알리지 않고 15분부터 점점 늦춰 다시 봅니다. 알림 기록은 90일 뒤 지웁니다.
- `/proof/api`: 로그인하면 "양자 위험 주소 감시" 칸(등록·멈추기·다시 시작·테스트 알림·지우기), API 사용법에 감시와 웹훅 서명 확인 안내. 새 문구 4개 언어 번역.
- DB `migrate-1.0.0.65.sql`: `ieum_quantum_watches`·`ieum_quantum_watch_events`. 시작 시 자동 적용.

## 1.0.0.64 - 2026-12-15

- 양자 위험 일괄 확인 API: 비트코인·이더리움 주소 최대 5,000개를 작업으로 받아 공개키 노출·잔액으로 위험도를 확인합니다. 공증 요금제 한도를 함께 씁니다(주소 1개 = 1건).
  - API 키: `POST /api/proof/v1/quantum/jobs`(addresses 배열 또는 줄·쉼표·공백으로 나뉜 글, label), `GET /api/proof/v1/quantum/jobs[/:id]`, `?format=csv`. AAH 로그인 계정은 `/api/proof/account/quantum/jobs`.
  - 형식이 틀린 주소는 빼고(최대 50개 알림), 대소문자만 다른 같은 주소는 하나로 셉니다.
  - 공개 블록체인 API 한도에 맞춰 2초마다 3개씩 처리합니다(`IEUM_QUANTUM_BULK_PER_TICK`). 실패하면 3번까지 다시 시도하고, 끝내 확인하지 못한 주소는 사용량을 돌려줍니다.
  - 작업과 결과는 7일 뒤 자동으로 지웁니다.
- `/proof/api`: 로그인하면 "양자 위험 일괄 확인" 칸(붙여 넣기 → 진행 막대·위험도별 개수 → CSV 받기), API 사용법에 일괄 확인과 GitHub Action(`c4ei/ieum-notarize-action@v1`) 안내를 더했습니다.
- 메뉴 "양자 위험 주소 확인"과 새 문구 4개 언어 번역.
- DB `migrate-1.0.0.64.sql`: `ieum_quantum_jobs`·`ieum_quantum_items`. 시작 시 자동 적용.

## 1.0.0.63 - 2026-12-15

- 양자 위험 확인 결과 공유: 결과 아래 "결과 공유"(휴대폰 공유 창)·X·Telegram·링크 복사. 공유 링크에는 주소를 넣지 않고 위험도(`?r=high` 등)만 담습니다. 이 링크로 들어오면 SNS 미리보기 제목이 위험도에 맞게 바뀝니다(정해진 값만 받음). 계약 지갑(판단 불가)은 공유 버튼을 숨깁니다.
- 예시 주소 "이더리움 재단"(0xde0B…, 실제로는 계약 지갑이라 판단 불가)을 vitalik.eth로 바꿨습니다.
- 모바일(390px) 화면 넘침 고침: CSP(`style-src 'self'`)가 인라인 style을 막아 `/aah` 입력줄, `/guilds.html` 긴 주소가 넘치고 첫 화면 검증자 막대 너비가 적용되지 않던 문제. 인라인 style을 CSS 파일·CSSOM으로 옮겼고, 공개 페이지에 인라인 style이 다시 들어오지 않도록 테스트를 더했습니다.

## 1.0.0.62 - 2026-12-15

- 양자 위험 주소 확인 도구 `/quantum/check`(한국어)·`/en/quantum/check`(영어, 일본어·중국어·러시아어는 영어판으로).
  - 비트코인(1·3·bc1q·bc1p)·이더리움(0x) 주소를 넣으면 공개키가 이미 체인에 드러났는지와 잔액으로 위험도(높음·보통·낮음·걸린 돈 없음·판단 불가)를 보여 줍니다.
  - 비트코인: 주소 형식·체크섬(Base58Check, bech32/bech32m)을 직접 검사하고, Esplora API(mempool.space → blockstream.info)로 받은·보낸 횟수와 잔액을 읽습니다. 보낸 적이 있으면 공개키 노출, Taproot는 항상 노출로 봅니다.
  - 이더리움: nonce>0이면 공개키 노출, 코드가 있으면 계약 지갑(판단 불가), EIP-7702 위임 계정은 일반 계정으로 봅니다(eth.drpc.org → 1rpc.io).
  - 개인정보: 주소는 DB·로그에 남기지 않고, 접속 기록(URL)에 남지 않도록 POST 본문으로만 받습니다. 같은 주소는 5분만 메모리에 캐시합니다. IP당 분당 20회.
  - SEO: 페이지별 WebApplication·FAQPage 구조화 데이터, hreflang(ko/en), sitemap·IndexNow 목록에 추가. `/quantum`·`/en/quantum`에서 확인 도구로 가는 버튼을 넣었습니다.
- 새 환경 변수(선택) `IEUM_QUANTUM_BTC_API`·`IEUM_QUANTUM_ETH_RPC`.

## 1.0.0.61 - 2026-12-15

- 공증 API 결제를 쉽게:
  - **지갑으로 바로 결제**: 주문 화면의 버튼을 누르면 MetaMask(Polygon)·TronLink(Tron) 결제 창이 받는 주소·금액이 채워진 채 열립니다. 고객 지갑이 USDT `transfer`를 서명해 보내고, 서버는 여전히 키가 없습니다. Polygon 네트워크가 지갑에 없으면 추가를 요청합니다.
  - **결제 QR**: Polygon은 EIP-681(`ethereum:<USDT>@137/transfer?address=…&uint256=…`)로 휴대폰 지갑에서 바로 결제 화면이 열리고, Tron은 받는 주소를 담습니다. 휴대폰에 지갑이 없으면 "MetaMask 앱에서 열기" 링크를 보여 줍니다.
- **충전식 잔액**: 들어온 USDT는 계정 잔액에 쌓이고 요금제 가격만큼 빠집니다. 모든 증감은 장부(`ieum_proof_ledger`)에 남고 내 계정에 "잔액 내역"으로 보입니다.
  - 금액이 딱 맞지 않아도 ±5%(최소 2 USDT) 안의 기다리는 주문이 한 계정뿐이면 그 주문으로 연결합니다(거래소 출금 수수료 대비).
  - 모자라면 남은 금액(+새 끝자리)으로 주문 금액을 바꾸고 60분 더 기다립니다. 남으면 잔액으로 남습니다.
  - 잔액이 요금제 가격 이상이면 "잔액으로 결제"로 바로 켭니다. 주문을 만들 때도 잔액만큼 뺀 금액만 보내면 됩니다.
  - 관리자 `POST /api/admin/proof/payments/assign`(network·txHash·accountId): 주인을 못 찾은 입금을 계정 잔액에 넣고, 기다리는 주문이 있으면 이어서 채웁니다.
- DB `migrate-1.0.0.61.sql`: 계정 `balance_units`, 주문 `price_units`·네트워크 `balance`, 입금 `account_id`, `ieum_proof_ledger`. 시작 시 자동 적용.

## 1.0.0.60 - 2026-12-15

- USDT 결제 Polygon 확인 고침: 148에서 기본 RPC(publicnode)에 연결되지 않아 Polygon 입금 확인이 실패하고 있었습니다(Tron은 정상).
  - 기본 RPC를 `https://polygon.drpc.org,https://1rpc.io/matic`로 바꾸고, `IEUM_PAY_POLYGON_RPC`에 쉼표로 여러 개를 주면 앞에서부터 쓰고 실패하면 다음 것으로 넘어갑니다.
  - 무료 RPC의 `eth_getLogs` 범위 제한(drpc 100, 1rpc 50블록)에 맞춰 한 번에 50블록씩, 30초마다 최대 8조각(400블록)까지 읽어 밀린 블록을 따라잡습니다. `IEUM_PAY_POLYGON_SPAN`·`IEUM_PAY_POLYGON_CHUNKS`로 조절합니다.
  - 관리자 결제 상태에 남은 블록 수(`behind`)를 보여 줍니다.
- IndexNow 기본 목록에 `/proof`·`/proof/api`를 더했습니다.

## 1.0.0.59 - 2026-12-14

- 공증 API USDT 결제(Polygon·Tron): `/proof/api` 내 계정에서 요금제(스타터·비즈니스)·기간(1·3·6·12개월)·네트워크를 고르면 결제 주문을 만듭니다.
  - 서버는 받는 주소만 압니다(`IEUM_PAY_POLYGON_ADDRESS`, `IEUM_PAY_TRON_ADDRESS`). 키는 없습니다. 주소를 비우면 그 네트워크 결제는 꺼집니다.
  - 주문마다 끝자리(0.0001~0.0999 USDT)가 다른 금액을 정하고, 기다리는 주문끼리는 같은 네트워크에서 금액이 겹치지 않습니다. 주문은 60분 동안 유효하고, 늦게 온 입금도 24시간 안이면 받아 줍니다.
  - 30초마다 Polygon은 USDT Transfer 로그(확정 30블록 후, 기본 RPC publicnode), Tron은 TronGrid의 확정된 TRC-20 입금을 읽습니다. 받은 송금은 모두 장부(`ieum_proof_payments`)에 남고, 금액이 맞는 주문이 없으면 "금액이 맞는 주문 없음"으로 표시해 관리자가 처리합니다.
  - 결제가 확인되면 요금제·한도·기한이 바로 바뀝니다. 같은 요금제는 남은 기한 뒤에 30일×개월을 붙이고, 다른 요금제는 지금부터 셉니다.
  - 관리자 `GET /api/admin/proof/payments`: 네트워크별 마지막 확인 상태, 주문·입금 목록.
- 내 계정 요금제 옆에 기한을 보여 줍니다.
- 이름·키 입력칸이 좁던 모바일 배치를 고쳤습니다.
- DB `migrate-1.0.0.59.sql`: `ieum_proof_orders`·`ieum_proof_payments`·`ieum_proof_pay_state`. 시작 시 자동 적용.

## 1.0.0.58 - 2026-12-14

- 파일 공증 API·요금제 `/proof/api`: 파일은 보내지 않고 SHA-256 지문만 받아 서비스 지갑(ieum1, ML-DSA)이 IeumAttest에 대신 기록합니다.
  - AAH 로그인으로 공증 계정을 만들고 API 키(`ipk_…`, 계정당 3개, 서버에는 sha256만 저장)를 발급합니다. 키는 만들 때 한 번만 보여 줍니다.
  - REST: `POST /api/proof/v1/notarize`, `GET /api/proof/v1/usage`·`batches[/:id]`(키 필요), `GET /api/proof/v1/plans`(서비스 지갑 주소 포함)·`verify/:hash`·`qr`(공개). 키당 분당 60회.
  - 여러 파일(최대 1,000개)은 머클 루트 하나로 묶어 거래 1건으로 기록합니다(스키마 `ieum.file.batch.v1`). 파일 1개는 기존 파일 스키마로 기록해 `/proof`에서도 보입니다.
  - 요금제: 무료 매달 100건 · 스타터 19 USDT 2,000건 · 비즈니스 99 USDT 20,000건 · 엔터프라이즈 문의. 사용량은 파일 수, 한국 시간 기준 달별. 결제(USDT)는 다음 버전에서 붙이고, 지금은 관리자 `/api/admin/proof/accounts`로 요금제를 바꿉니다.
  - 보내지 못한 묶음은 5분 뒤 실패 처리하고 사용량을 돌려줍니다.
- 공증 증명서 `/proof/cert?hash=…`: 공증 시각·지문·계정·거래·블록·머클 경로·QR을 보여 주고 PDF로 저장(인쇄)합니다. 브라우저에서 경로를 다시 검증하고, 파일을 넣어 일치하는지 확인합니다. 검색 제외(noindex).
- `/proof` 조회에 묶음 공증 기록과 증명서 링크를 더했습니다.
- 새 화면 문구 네 언어 번역.
- DB `migrate-1.0.0.58.sql`: `ieum_proof_accounts`·`keys`·`batches`·`items`·`usage`. 시작 시 자동 적용.
- 새 환경 변수 `IEUM_PROOF_PQ_SEED`(공증 서비스 지갑 시드, 별도 지갑 권장). 없으면 공증 API는 "준비되지 않음"으로 응답하고 나머지 기능은 그대로입니다.

## 1.0.0.57 - 2026-12-13

- 다국어 보강: 로그인 후·데이터가 있을 때만 보이던 문구와 서버 안내·오류 문구(지갑·출석·이름·안전거래·길드·체험·상품권·탐색기 경고)를 사전에 더했습니다(약 1,700문구). 배우기 퀘스트 제목·설명, 투명성 단계(초기·성장·자립), 안전거래 상태, 이름 가격표 글자 수도 번역됩니다.
- 언어 자동 선택: 처음 방문하면 브라우저 선호 언어 목록(navigator.languages)에서 지원하는 첫 언어를 고릅니다. 없으면 영어.

## 1.0.0.56 - 2026-12-12

- 다국어: 공개 페이지를 한국어·English·日本語·中文·Русский로 볼 수 있습니다(aah.name과 같은 다섯 언어).
  - 오른쪽 위(휴대전화는 오른쪽 아래) 언어 선택. 처음에는 브라우저 언어를 따르고, `?lang=ja`처럼 주소로도 고를 수 있습니다.
  - `public/i18n.js`가 화면의 한국어 문구를 `public/i18n/<언어>.js` 사전으로 바꿉니다(약 1,500문구). 숫자·해시·주소는 `{n}`, 이름·오류처럼 바뀌는 글자는 `{s}`, 문장 속 링크·굵은 글씨는 `⟦A⟧` 자리표로 맞춰 어순이 다른 언어에서도 문장을 다시 짭니다. 번역은 글자로만 넣고 HTML로 해석하지 않습니다.
  - 날짜는 고른 언어 형식으로, 확인·알림 창 문구도 바꿉니다.
  - 백서는 한국어가 아니면 영어판을, 양자 안내(`/quantum`)는 일본어·중국어·러시아어에서 영어판(`/en/quantum`)을 보여 줍니다.
  - 새 문구를 넣으면 네 언어 사전에 같은 키로 함께 넣어야 합니다. `test/i18n.test.js`가 키·자리표가 맞는지 검사합니다.
- 투명성 대시보드의 갱신 시각 문구를 날짜와 나눠 번역되게 했습니다.

## 1.0.0.55 - 2026-12-11

- 웹 지갑 `/wallet`을 양자내성 ieum1 계정으로 전환: 체인 v10부터 0x 서명의 0x→0x 송금이 거절돼 웹 지갑 보내기가 막혀 있었습니다.
  - 복구 문구에서 ieum1(ML-DSA-44) 키를 유도합니다. 규칙이 IEUM Wallet 앱(`ieum-wallet src/pq.ts`)과 같아 같은 문구면 같은 ieum1 주소가 나옵니다.
  - 보내기는 ieum1 서명으로 `ieum_sendSignedTransaction`을 씁니다. 받는 사람은 ieum1·0x 주소·이름.ieum 모두 됩니다. 수수료는 `ieum_feeQuote`의 바이트 요금으로 계산합니다.
  - "옮길 잔액" 카드: 예전 0x 주소 잔액을 ieum1으로 옮기기(v10 이후에도 허용되는 0x 송금), 계약용 주소(별칭) 잔액 합치기.
  - 이름 사기·대표 이름은 ieum1 계정의 계약 호출(PqEvm)로 하고 이름은 계약용 주소가 가집니다. 예전 0x 주소의 이름은 "새 주소로 옮기기"로 보냅니다(0x 계약 호출이 막히는 v12 전까지).
  - 서명 라이브러리는 `public/vendor/ieum-pq.js`(`lib/pq-browser.js` 묶음, `scripts/build-pq-bundle.mjs`)로 직접 제공합니다. CDN을 쓰지 않습니다.
- 공개 `/rpc`에 `ieum_feeQuote`·`ieum_sendSignedTransaction`을 열었습니다. 서명 거래 전송은 기존 하루 거래 한도(`IEUM_RPC_SEND_PER_IP_DAY`)를 함께 씁니다.
- 웹 지갑 등록·첫 IEUM이 ieum1 주소를 받습니다. 예전 0x 웹 지갑과 짝인 ieum1 등록은 하루 지갑 생성 한도를 쓰지 않고, 짝인 0x가 이미 첫 IEUM을 받았으면 다시 주지 않습니다.
- `/learn` 진행 확인이 ieum1 주소를 받습니다(이름은 계약용 주소 기준).
- DB `migrate-1.0.0.55.sql`: `ieum_web_wallets`·`ieum_faucet_claims` 주소 검사에 ieum1 허용. 시작 시 자동 적용.

## 1.0.0.54 - 2026-12-11

- AAH → IEUM 이관 청구 페이지 `/aah`를 추가했습니다(1 AAH = 1 IEUM, 스냅샷 높이 기준). AAH 0x 지갑으로 "받을 ieum1 주소"에 서명하면 청구되고, 지급 전에는 다시 서명해 주소를 바꿀 수 있습니다. 체인은 바꾸지 않습니다.
- API: `GET /api/aah-migration`(현황), `GET /api/aah-migration/<0x>`(받을 양·청구 상태), `GET /api/aah-migration/message`, `POST /api/aah-migration/claim`.
- 재단 주소·키 노출 주소·계약 주소는 청구 대상에서 뺍니다(`snapshots/aah-exclude.json`). 스냅샷 파일(`snapshots/aah-snapshot.json`)이 없으면 페이지는 "준비 중"으로 보입니다.
- `scripts/aah-snapshot-build.mjs`: `aah-survey.py` 결과로 스냅샷 파일 생성. `scripts/aah-migration-pay.mjs`: 미지급 청구를 서명 재검증 후 미리보기, `--send`로 지급 지갑에서 지급하고 거래 해시 기록.
- DB `migrate-1.0.0.54.sql`: `aah_migration_claims` 표.

## 1.0.0.53 - 2026-12-11

- 백서 위험 고지에 재단 물량 운용 원칙을 넣었습니다: 용도 제한, 1년 사용량 재단 배분의 10%(2,100,000 IEUM) 이하, 사용 시 공지·거래 해시 공개. 계약 락업(타임락)은 다음 계획에 추가했습니다.
- 거버넌스에 운영자 3인 역할(체인·노드 운영 / 지갑·보안 / 커뮤니티·공시)을 적었습니다. 실명은 적지 않습니다.
- `llms.txt` 공개 위험 문구와 KO/EN 마크다운 원고를 같은 내용으로 맞췄습니다.

## 1.0.0.52 - 2026-12-10

- 백서를 거래소 제출본(빗썸 2026-12-09)과 맞췄습니다. 계정 ML-DSA-44, 검증자 4대·이중서명 5% 페널티·매일 0시 정산, 공개 노드 보상 세부(하루 한 몫·대역 2대·풀 1,000 IEUM·가중치 1.5배), 수수료·위임 해제 7일, 잔액·nonce 이월.
- "왜 지금인가"(구글 큐비트 추정, 노출 BTC, BIP-360, NSA 권고)와 출처, 거버넌스, 지나온 길·다음 계획을 추가했습니다.
- 위험 고지에 외부 감사 미수행, 재단 락업 미설정, 법인 부재, 격자 암호 연구 동향을 명시했습니다.
- 비트코인 서명 표기를 ECDSA·Schnorr로 바로잡았습니다(Ed25519 삭제).
- 홈페이지 백서(iem.aah.name/whitepaper.html)를 최신 공식판으로 명시하고 다른 사본보다 우선한다고 적었습니다(백서·docs·llms.txt).

## 1.0.0.51 - 2026-12-10

- 길드 생성 결제 수신 주소를 옛 0x 재단지갑에서 양자내성 재단 주소(ieum1qxz6…776y6)로 바꿨습니다. 메인넷 전환 뒤 0x 계정은 ieum1으로만 송금할 수 있어 옛 주소로는 결제가 불가능했습니다.
- 길드 생성 시 보낸 지갑으로 ieum1 주소도 받습니다(0x 계정도 계속 허용).
- 길드 화면의 재단 주소·입력 안내를 ieum1 기준으로 고쳤습니다.

## 1.0.0.50 - 2026-12-10

- 백서: "비트코인 등 기존 암호화폐의 양자 취약점을 보완한 양자내성 암호화폐" 포지셔닝을 제목·첫 문단·SEO 제목/설명·JSON-LD에 반영. "가장 안전한" 같은 단정 대신 근거(위협별 비교표)와 한계(절대 안전 아님)를 함께 적는다.
- 백서 새 절: 기존 암호화폐 보완 비교표(쇼어·HNDL·해시·BIP-360), 노드 참여와 보상(100 IEUM 위임·7일·80% 가동·검증자 3곳 서명), 스마트 계약(ieum1 양자내성 서명 거래), 로드맵 이음 스크립트. 체인 README 내용 기준.
- 백서 FAQ 6문항(국문·영문) 본문과 FAQPage JSON-LD를 `lib/whitepaper-content.js` 한곳에서 관리.
- AI 검색용 `/llms.txt` 추가(핵심 사실·문서·소스 링크).

## 1.0.0.49 - 2026-12-10

- 백서(국문·영문)를 양자내성 메인넷 기준 v1.0 · 2026.12로 갱신: 암호 방식 절(거래 ML-DSA·FIPS 204, 블록 ML-DSA-65, 노드 통신 X25519+ML-KEM-768, 노드 업데이트 ML-DSA 이중 서명), 주소 ieum1(0x는 ieum1로 옮기는 송금만), 2026-12-06 새 원장·이월 70,099.997 IEUM, 공급 구조(최대 210,000,000 / 재단 21,000,000 / 노드 보상 188,929,900.003, 2040년 말까지 연 단위 반감). 0x·secp256k1·"Ethereum 계열 주소" 설명 제거. 위험 고지는 그대로.
- 유통량을 총발행 − 재단(`Bal_Foundation`) − 잠김으로 계산(`lib/supply.js`). 체인 `Bal_Utong_All`은 재단 보유분을 포함해 유통이 21,070,099.997로 보이던 문제. 탐색기 홈과 투명성 대시보드에 함께 적용.
- 투명성 대시보드 재단 지갑을 `ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6`로 바꾸고 공급량에 재단 보유 칸을 추가.

## 1.0.0.48 - 2026-12-09

- 관리 스크립트를 ieum1 지급 지갑(`IEUM_PAYOUT_PQ_SEED`) 서명으로 전환: `deploy-names`, `admin-register-name`, `deploy-escrow`, `deploy-attest`, `escrow-smoke`, `fund-test-wallet`. 계약 배포·호출은 체인 v11 `PqEvm` 거래로 보내고, 옛 0x 키(`IEUM_VOUCHER_PRIVATE_KEY`)는 더 이상 쓰지 않는다. v12(바이트 요금) 이후에도 동작한다.
- 공통 도구 `lib/admin-chain.js`: 지급 잠금(210040006)과 `nextPayoutNonce`를 지급 기능과 같이 쓰고, 가스는 `eth_estimateGas` × 1.2에 바이트 요금만큼을 더해 잡는다(gasPrice 1 gwei 이상, 쓰고 남은 가스는 체인이 돌려줌). 오류의 64자리 hex는 가린다.
- 계약 배포 가스 추정은 임의 주소로 한다. 노드의 추정은 별칭 nonce(항상 0)로 계약 주소를 계산해, 같은 별칭의 두 번째 배포부터 주소가 겹쳐 실패했다.
- `lib/pq-payout.js`: `signPqEvm`(action tag 10), `pqEvmAlias`(Core `pq_evm_address`와 같은 식). Core 서명 벡터로 시험.
- `payout-pq.mjs status`가 계약용 0x 주소(별칭)의 쌓인 잔액을 보여 주고, `sweep [--send]`로 그 잔액(이름 사용료 등)을 ieum1 잔액으로 합친다(빈 계약 거래 1건).
- `admin-register-name`·`fund-test-wallet`은 ieum1 주소도 받는다(이름 소유자는 그 계정의 계약용 0x 주소로 등록). `escrow-smoke`는 임시 ieum1 지갑 2개로 점검하고 남은 잔액을 별칭까지 합쳐 돌려놓는다.
- 로컬 4노드 시험망(v11 높이 1, v12 높이 15)에서 위 스크립트 전부와 sweep을 실제로 돌려 확인했다.

## 1.0.0.47 - 2026-12-09

- `payout-pq.mjs migrate`: `.env`의 옛 지급 키가 `0x` 없이 저장돼 있으면 서명 단계에서 실패하고, ethers 오류 메시지에 키가 그대로 찍히던 문제를 고침. 키 앞 `0x`를 붙여 읽고, 스크립트 오류 출력에서 64자리 hex를 가린다

## 1.0.0.46 - 2026-12-09

- 지급 지갑을 양자내성 ieum1(ML-DSA-44)로 전환. 체인 v10(높이 10)부터 0x 서명의 0x→0x 송금과 웹 적립(GrantAccrual)이 거절돼 상품권·체험·출석 적립·첫 IEUM 지급이 실패하던 문제를 고친다. v12(높이 100)부터는 0x EVM 거래도 모두 거절된다
- `IEUM_PAYOUT_PQ_SEED`(64자리 hex)가 있으면 지급 거래를 ieum1으로 서명해 `ieum_sendSignedTransaction`으로 보낸다. 서명 규칙은 ieum-wallet `src/pq.ts`·Core `src/pq.rs`와 같고, Core 서명 벡터로 확인한다(`lib/pq-payout.js`, `lib/payout-wallet.js`). 값이 없으면 1.0.0.45와 같은 0x 경로
- 수수료: `ieum_feeQuote`의 바이트당 요금으로 계산하고 50% 여유를 둔다(바닥 요금에서 ieum1 송금 약 0.0000115 IEUM, 최소 21,000 wei)
- 상품권·체험·출석 적립은 받는 주소로 `ieum1…`도 받는다(0x도 그대로). 첫 IEUM은 웹 지갑(0x) 주소 그대로
- DB `migrate-1.0.0.46.sql`: 네 지급 테이블에 `payout_from` 열, nonce 유일 조건을 (지급 주소, nonce)로 변경, 출석 주소 검사에 ieum1 추가. 시작할 때 19→27→28→46 순서로 적용
- `scripts/payout-pq.mjs`: 두 지갑 상태 보기, 옛 0x 지급 지갑 잔액을 ieum1으로 옮기기(`migrate`는 계획만, `--send`로 실제 전송)
- 옛 0x 지갑으로 계약을 배포·호출하는 운영 스크립트(`deploy-names` 등)는 v12부터 쓸 수 없다. 이름 사용료가 옛 0x 주소로 들어오면 `payout-pq.mjs migrate --send`로 다시 옮긴다

## 1.0.0.45 - 2026-12-08

- robots.txt: AI 검색 답변용 `OAI-SearchBot`(ChatGPT 검색)·`PerplexityBot`(Perplexity) 그룹을 추가해 허용(`Content-Signal: search=yes,ai-input=yes,ai-train=no`). `/admin`·`/api/` 차단은 그대로
- 학습용 봇(GPTBot, ClaudeBot, Google-Extended 등) 차단은 Cloudflare 관리 robots 그대로 유지. Cloudflare AI 크롤러 차단에서도 두 봇을 허용해야 실제로 들어온다

## 1.0.0.44 - 2026-12-08

- 새 페이지 `/quantum`(한국어)·`/en/quantum`(영어): 비트코인 양자 위협(Q데이), BIP-360, 이음 체인의 ML-DSA(FIPS 204) 적용, 비교표, 지금 할 수 있는 일 버튼 5개, FAQ 7개, 투자 유의, 날짜가 있는 출처. 서로 hreflang(ko·en·x-default)으로 연결
- 구조화 데이터 `TechArticle`·`FAQPage`·`BreadcrumbList`·`SoftwareSourceCode`. FAQ 본문과 JSON-LD는 `lib/quantum-content.js` 한곳에서 만든다. OG 이미지 `og-quantum.png`(1200×630)
- 새 페이지 `/dev/quickstart`: GitHub 저장소 카드 3개(최신 릴리스 태그 `/api/dev/releases`, GitHub API 6시간 캐시, 실패 시 링크만), Ubuntu·Windows 노드 실행(ieum-chain README 명령 그대로), 자주 나는 오류, curl·fetch RPC 예제와 복사 버튼
- 연결: 첫 화면 양자내성 안내에 버튼 3개(양자 위협 자세히, ieum1 지갑 만들기, 개발자 시작하기), 메뉴 "양자내성 안내" 그룹(aah.name 쉬운 설명은 외부 링크), 첫 화면 footer에 탐색기·RPC 키 신청, `/dev`·`/start.html`·`/learn`·백서에서 링크
- 검색엔진: sitemap에 새 주소와 `xhtml:link` hreflang, lastmod 2026-12-08. `GOOGLE_SITE_VERIFICATION`·`BING_SITE_VERIFICATION`·`NAVER_SITE_VERIFICATION`이 있을 때만 소유 확인 메타를 넣는다. `INDEXNOW_KEY`가 있으면 `/<키>.txt`로 공개하고 `scripts/indexnow.mjs`로 바뀐 주소를 알린다(실행은 운영자)
- robots.txt는 그대로(검색 허용, `/admin`·`/api/` 차단)

## 1.0.0.42 - 2026-12-07

- 첫 화면에 "양자 컴퓨터 시대에도 지키는 이음 체인" 안내를 넣었습니다. 실제 적용된 양자내성 암호(ML-DSA, ML-KEM-768 하이브리드, 업데이트 이중 서명)만 적습니다.
- 검색 노출: 첫 화면 제목·설명을 "양자내성 블록체인" 중심으로 바꾸고, 자주 묻는 질문(FAQPage) 구조화 데이터를 추가했습니다. sitemap lastmod 2026-12-07.

## 1.0.0.41 - 2026-12-06

- 탐색기 검색·주소 상세가 양자내성 `ieum1…`(bech32m 64자, ML-DSA) 계정 주소를 받습니다. `/api/explorer/address/ieum1…`, `/address/ieum1…`
- 상품권·이름·안전거래 등 EVM 계약 기능은 계속 0x 주소만 받습니다(EVM은 20바이트 주소만 다룸)

## 1.0.0.40 - 2026-12-06

- IEUM Core 1.0.24.0 PQ 제네시스 전환으로 기본 `expectedGenesisHash`를 `0x4c7eded0…fff4ee`로 변경. 인덱서는 genesis 변경을 감지해 탐색기 DB를 자동 초기화 후 재색인
- 운영 `config.json`에 `expectedGenesisHash`가 있으면 직접 새 값으로 바꿔야 함

## 1.0.0.39 - 2026-12-03

- IEUM 전용 텔레그램 봇(`lib/telegram-bot.js`). `IEUM_TELEGRAM_BOT_TOKEN`이 있을 때만 켜짐
  - 공지 채널: 체인·지갑 새 릴리스 자동 공지(실패 시 30분 뒤 재시도), 매일 KST 9시 일일 리포트(실패 시 5분 뒤 재시도)(높이·노드·24시간 거래)
  - 그룹·개인 채팅 명령: `/height` `/status` `/wallet` `/join` `/help` (시작할 때 `setMyCommands`로 "/" 목록 등록)
  - 관리자 장애 알림: 노드 응답 없음·체인 위험·복구를 `IEUM_TELEGRAM_ADMIN_CHAT_IDS`에게만 전송(2회 연속 확인)
- 시작 시 네트워크 오류는 최대 60초 간격으로 재시도(토큰 오류만 중단)
- 롱폴링 방식이라 웹훅 경로를 열지 않음. 상태는 기존 `explorer_state` 테이블에 저장(DB 변경 없음)

## 1.0.0.38 - 2026-12-03

- `/join` 커뮤니티 칸이 `.env`의 텔레그램 공개 링크(`IEUM_TELEGRAM_CHANNEL_URL`, `IEUM_TELEGRAM_GROUP_URL`)를 읽어 연결(`/api/community`). `https://t.me/...` 형식만 허용
- `.env.example`에 텔레그램 링크와 IEUM 전용 봇 설정 자리(`TELEGRAM_*`, 아직 사용 안 함) 추가

## 1.0.0.37 - 2026-12-03

- 새 페이지 **함께 만들기** `/join`: 저장 제공 노드 운영자·테스트넷 제보자 모집, 1단계 추천 원칙, 커뮤니티 안내
- 수익·가격을 약속하지 않는다는 원칙과 사기 주의 문구를 페이지에 명시
- 전체 메뉴 "참여 · 보상"에 추가, sitemap 반영

## 1.0.0.36 - 2026-12-01

- 탐색기 indexer가 계약 배포 거래(`to`가 null)에서 `transactions.recipient` NOT NULL 오류로 블록 122부터 멈추던 문제를 고쳤습니다. 받는 주소가 없으면 영수증의 생성 계약 주소를 기록합니다.

## 1.0.0.35 - 2026-12-01

- 새 기능 **안전거래(에스크로)** `/escrow`: 구매자가 IEUM을 계약에 맡기고, 받은 뒤 구매확정하면 판매자에게 보냄
- 판매자는 언제든 환불·구매확정 기한 연장, 기한이 지나면 판매자가 대금 받기(자동 구매확정)
- 중재자(운영팀·제3자·없음)를 고르면 구매자가 기한 전 분쟁 신청 → 중재자가 판매자·구매자 몫을 나눠 판정. 중재자도 자기에게는 보낼 수 없음
- 받는 지갑이 송금을 거절하면 계약에 보관 후 직접 찾기(withdraw)
- 판매자·중재자에 `.ieum` 이름 입력 가능, 거래 링크 `/escrow/<번호>` 공유, 내 거래 목록(구매·판매·중재)
- 계약 `contracts/IeumEscrow.sol`, 배포 `scripts/deploy-escrow.mjs`, 컴파일 `scripts/compile-escrow.mjs`, API `/api/escrow/{status,deal,account,party,tx}`
- 환경 변수 `IEUM_ESCROW_CONTRACT`, `IEUM_ESCROW_ARBITER`(운영팀 중재 지갑, 비우면 "운영팀 중재" 선택지 숨김)

## 1.0.0.34 - 2026-12-01

- 새 기능 **파일 공증** `/proof`: 파일 지문(SHA-256)을 브라우저에서 계산해 이음체인에 기록하고, 누구나 증명서 링크(`/proof/<증명 번호>`)에서 같은 파일인지 확인
- 파일은 서버로 올라가지 않고 체인에는 지문·지갑·시각만 남음(파일 이름은 그 브라우저에만 기억)
- 같은 파일의 최초 공증 기록 표시, 이미 내가 공증한 파일은 중복 공증 막음, 공증한 사람만 철회 가능(기록은 "철회됨"으로 남음)
- 계약 `contracts/IeumAttest.sol`: 파일 공증과 앞으로의 신원 확인을 함께 담는 증명 기록, 공식 발급자(✔ IEUM 운영팀) 표시
- 배포 `scripts/deploy-attest.mjs`, 컴파일 `scripts/compile-attest.mjs`, API `/api/proof/{status,hash,uid,account,tx}`
- 전체 메뉴에 "이음 서비스" 그룹 추가

## 1.0.0.33 - 2026-12-01

- 개발 놀이터: 템플릿을 고르면 자동 컴파일(직후 컴파일 버튼이 이전 코드를 컴파일하던 문제), 템플릿을 바꾸면 이전 결과 숨김
- 개발 놀이터: 토큰 계약(`decimals`·`symbol`)이면 `10 DTC`·`10개` 입력을 토큰 단위로 변환, 결과·이벤트 금액도 토큰 기호로 표시(이전에는 IEUM 으로 잘못 표시)
- 개발 놀이터: 지갑 잔액 새로고침 버튼, 거래 완료 후 자동 갱신
- 개발 놀이터: Hardhat 예시의 배포 스크립트 이름을 스타터 킷(`deploy.cjs`)과 맞춤
- 운영: 테스트 지갑 소액 지급 스크립트 `scripts/fund-test-wallet.mjs` (최대 1 IEUM, 지급 지갑 nonce 잠금 공유)

## 1.0.0.32 - 2026-11-30

- 공개 페이지 12곳에 공통 상단 바: 로고(홈), `← 이전`(사이트 안에서 왔으면 뒤로, 아니면 상위 페이지), 현재 위치(브레드크럼), 전체 메뉴(4개 그룹)
- 처음 사용자 추천 순서(시작하기 → 웹 지갑 → 배우기 → 출석 → 이름 → 길드 → SNS 보상 → 상품권 → 투명성 → 개발 놀이터)를 페이지 아래 이전·다음 단계 카드로 안내
- SEO: 페이지별 고유 제목·설명, canonical, Open Graph·Twitter 카드, 공유 이미지(`og-ieum.png`), BreadcrumbList 구조화 데이터, 홈 WebSite 데이터
- sitemap.xml(17개 경로)·robots.txt(`/admin`, `/api/` 제외) 생성, 관리·인쇄 페이지 noindex, 웹 지갑은 검색에 노출
- 접근성: 본문으로 건너뛰기 링크, `aria-current`, Esc로 메뉴 닫기
- 페이지 지도 단일 정의(`lib/site-pages.js`) + 생성 스크립트(`scripts/site-chrome.mjs`), 사이드 메뉴도 같은 정의에서 생성
- 정적 파일 MIME에 png·jpg·webp·ico 추가
- 모바일 가로 넘침 수정: 길드 만들기 입력칸(세로 배치), 개발 놀이터 외부 도구 표(긴 주소 줄바꿈)
- 같은 IP 격리(WAF) 기준을 최소 10회로: 하루 1회인 수도꼭지를 세 번 누르면 그 IP(집·회사 전체)가 사이트 전체에서 1시간 막히던 문제
- WAF 격리가 영원히 풀리지 않던 문제: 격리 중인 IP의 요청이 들어올 때마다 만료 시각을 1시간씩 다시 늘리고 있었음 → 새 공격 패턴일 때만 격리, 기존 격리는 원래 만료 시각에 풀림
- 관리 정책 파일을 읽을 권한이 없을 때(root 로 수정한 경우 등) 사이트 전체가 500 이 되던 문제: 경고 후 백업·기본값으로 계속 동작
- 웹 지갑: 수도꼭지 한도에 걸리면 버튼을 잠가 반복 클릭 방지
- 관리자 화면 스크립트 오류 수정: `admin-nav.js`와 `admin.js`의 전역 변수 `current` 충돌 → `admin-nav.js`를 즉시 실행 함수로 감쌈

## 1.0.0.31 - 2026-11-30

- `/dev` 개발 놀이터: 브라우저에서 Solidity 작성 → 컴파일(solc 0.8.28, 워커) → 시뮬레이션(가스 예상·되돌림 이유) → 웹 지갑으로 배포 → ABI 기반 읽기·쓰기 → 이벤트 로그 → 내 배포 목록
- 입력 편의: `이름.ieum` 주소, `1.5 IEUM` → wei, `+1h` → 지금부터 1시간 뒤(초), 글자 → bytes32 해시
- 32바이트 해시 서명 도구(게임 서버 서명 연습용)
- 컨트랙트 템플릿 5종(`contracts/templates`): 토큰(ERC-20), 양도 불가 배지(ERC-5192), 게임 아이템(ERC-1155, 공급 한도·귀속템), 에스크로(중재·기한 환불), 게임 대전 판돈(심판 서명 정산)
- `devkit/`: Hardhat(오프라인 solc-js, 템플릿 테스트 5개, 배포 스크립트)·Foundry 설정, 게임 서버 예제(결과 서명·아이템 지급)
- 보안: wasm 실행 허용(`wasm-unsafe-eval`)은 컴파일 워커 응답에만, 템플릿 파일은 허용 목록만 제공
- 의존성: `solc` 0.8.28 (`/vendor/soljson.js`로 제공)
- 좌측 메뉴 정리: 처음이라면 / 탐색기 / 참여·보상 / 개발·투명성 4개 그룹, 새 페이지(배우기·웹 지갑·출석·이름·개발 놀이터·투명성) 추가, 화면보다 길면 메뉴만 스크롤, 현재 페이지 표시, 모바일은 메뉴 버튼으로 펼침(`nav.js`)
- 수도꼭지 기본 금액 2 → 0.0001 IEUM (가스비가 1 wei라 첫 사용에 충분)

## 1.0.0.30 - 2026-11-30

- `/transparency` 투명성 대시보드: 공급량, 보상으로 나간 돈(첫 IEUM·출석·체험·상품권), 쓰임에서 들어온 돈(이름 사용료·길드 개설비), 보조율과 단계(보조금·성장·자립), 최근 14일 일별 지급, 지급 지갑 잔액과 예상 남은 기간, 참여 수
- API: `GET /api/transparency` (공개 합계와 공개 주소 잔액만, 60초 캐시)
- `/learn`에서 투명성 대시보드로 연결
- 보상 지급 합계가 100 IEUM 미만이면 단계를 "초기"로 표시(표본이 작아 비율이 크게 흔들림)
- 이름 사용료는 계약에 남지 않고 treasury(지급 지갑)로 바로 가므로, 등록·갱신 거래 금액 합계로 계산(`nameIncome`)
- `/checkin`: 보안 정책에 막히던 인라인 스타일을 CSS 클래스로 옮김

## 1.0.0.29 - 2026-11-30

- `/checkin`: 로그인이 필요할 때 "AAH 로그인 (새 창)" 링크를 보여 주고, 이 창으로 돌아오면 출석 기록을 자동으로 다시 확인
- `/checkin`: 주소 칸이 비어 있으면 웹 지갑 주소를 미리 채움
- `/wallet`: 대표 이름을 바꾼 직후 목록에 "대표" 표시가 바로 반영되도록 수정(서버 15초 캐시 때문에 늦게 바뀌던 문제)

## 1.0.0.28 - 2026-11-30

- 웹 지갑에서 이름 사기: 이름 확인 → 기간·가격 확인 → 서명, 내 이름 목록과 "대표 이름으로"
- 웹 지갑 첫 IEUM 받기(`POST /api/wallet/faucet`, 기본 꺼짐 `IEUM_FAUCET_ENABLED`)
  - 이 웹 지갑으로 등록된, 잔액·거래가 0인 주소에 한 번만
  - 같은 IP 하루 1번(`IEUM_FAUCET_PER_IP_DAY`), 하루 총 50건(`IEUM_FAUCET_DAILY_MAX`), 한 번 2 IEUM(`IEUM_FAUCET_AMOUNT`, 최대 10)
  - 지급 지갑 잠금(210040006)과 nonce 예약 규칙을 그대로 사용, 결과 불확실 시 `uncertain`으로 남김
- 지급 nonce SQL을 `lib/payout-nonce.js` 하나로 모으고 첫 IEUM 지급 테이블을 포함(테이블이 없는 DB에서도 안전)
- 웹 지갑 송금·이름 거래를 공통 서명 함수로 정리, `/learn` 첫 IEUM 퀘스트를 웹 지갑으로 연결
- DB: `db/migrate-1.0.0.28.sql`(`ieum_faucet_claims`), 시작 시 자동 적용

## 1.0.0.27 - 2026-11-30

- `/wallet` 웹 지갑: 브라우저에서 키 생성, 복구 문구 확인 퀴즈, 비밀번호 암호화(scrypt keystore) 저장, 복구 문구 가져오기
- 잔액, 주소·이름.ieum으로 보내기(확인 단계, 수수료·잔액 검사), 5분 자동 잠금, 비밀번호 5회 실패 시 대기, 복구 문구 다시 보기, 암호화 백업 파일, 지갑 지우기
- 서버는 주소만 받는다: `POST /api/wallet/register`, `GET /api/wallet/config`, ethers 브라우저 번들 `/vendor/ethers.umd.min.js`
- IP별 하루 한도(DB 기록): 지갑 생성 `IEUM_WALLET_CREATE_PER_IP_DAY`(기본 5), 공개 `/rpc` 거래 전송 `IEUM_RPC_SEND_PER_IP_DAY`(기본 100). 한도 3배 초과 시 WAF 자동 격리, 관리자 허용 IP는 제외
- 선택: `IEUM_WALLET_CAPTCHA=1`이면 지갑 생성 때 Turnstile 확인
- DB: `db/migrate-1.0.0.27.sql`(`ieum_ip_daily_usage`, `ieum_web_wallets`), 시작 시 자동 적용

## 1.0.0.26 - 2026-11-30

- `/learn` 이음 배우기 페이지: 체인·DB 기록으로 계산하는 퀘스트 9개(입문·소유·함께·기여), 레벨(씨앗~숲)
- 가치의 원천(쓰임·희소성·기여·만들기) 설명과 복리·위험 시뮬레이터(가정값, 예측 아님), 안전 원칙
- API: `/api/learn/progress?address=` (15초 캐시, 읽기 전용)
- `/start.html`에서 배우기 페이지로 연결, 기획 문서 `docs/IEUM_ACADEMY_PLAN.md`

## 1.0.0.25 - 2026-11-30

- 이름 계약 v2: 이름 소유권을 ERC-721 NFT로 발행(지갑에서 보이고 `transferFrom`으로 이전), 만료된 이름은 이전 불가
- 가격을 길이별 5단계로 변경(3·4·5·6·7자 이상, 기본 64/16/4/1/0.25 IEUM/년, 짧을수록 4배씩), 관리자 `setPrices`로 조정
- `/names` 구매 페이지 개편: 지갑 연결·네트워크 추가, 가격표, 기간별 합계, 구매, 내 이름(갱신·주소 연결·대표 이름·보내기)
- 지갑용 공개 RPC `/rpc` 추가: 허용 메서드만 노드로 전달, IP당 분당 제한(`IEUM_PUBLIC_RPC_PER_MINUTE`)
- API: `/api/names/prices`, `/api/names/owned`, `/api/names/tx?action=register|renew|setAddr|setPrimary|setText|transfer`
- 배포 스크립트 `--prices 64,16,4,1,0.25`, 설정 `IEUM_NAMES_FROM_BLOCK`

## 1.0.0.24 - 2026-11-30

- `.ieum` 이름 서비스(IeumNames 계약, ENS 축소판) 추가: 등록·갱신(1~10년)·주소 연결·텍스트·역방향 대표 이름·예약어
- 만료 후 90일 유예기간(거래가 없으면 블록 시각이 늦게 반영되는 이음체인 특성 대응)
- `/names` 페이지와 `/api/names/lookup`·`reverse`·`register-tx` 조회 API(eth_call만 사용, 서버는 서명하지 않음)
- `scripts/deploy-names.mjs`: 지급 지갑으로 배포(지급과 같은 잠금·nonce 규칙), 예약어 등록
- 설정: `IEUM_NAMES_CONTRACT`

## 1.0.0.23 - 2026-11-30

- 인덱서 부하 감소: 새 블록이 있을 때만 블록·잔액을 갱신하고, 블록이 없으면 최대 5분(`INDEX_BALANCE_REFRESH_MS`)마다 한 번만 잔액 확인
- 잔액은 바뀐 주소만 1000건 단위 묶음 쓰기로 기록(매 3초 전체 주소 UPSERT 제거)
- 노드 상태·피어 조회를 30초(`INDEX_NODE_STATUS_MS`) 간격으로 변경
- 수수료 보정 조회는 새 블록이 있을 때만 실행

## 1.0.0.22 - 2026-11-30

- `data/admin-policy.json`이 비거나 깨져도 서버가 종료되지 않고 직전 백업(`.bak`) 또는 기본값으로 동작
- 정책 저장 시 임시 파일을 fsync한 뒤 교체하고, 이전 정상본을 `.bak`으로 보관
- 요청 처리 중 예기치 못한 오류는 500으로 응답하고 로그만 남김(프로세스 종료 방지)
- `.dockerignore` 추가: `.env`·`control`·`node_modules`를 이미지 빌드에서 제외(호스트 에이전트 폴더 권한 때문에 빌드가 실패하던 문제 수정, 비밀값이 이미지에 들어가지 않음)

## 1.0.0.21 - 2026-11-26

- 출석 진행 막대: 적립이 작아도 `0.001 / 100 IEUM (0.01% 미만)`처럼 금액으로 표시하고 막대를 최소 4px로 보이게 함
- 진행률 계산을 소수 넷째 자리까지 정밀하게

## 1.0.0.20 - 2026-11-26

- 출석 적립 기본값 0.1 → 0.001 IEUM
- 웹 보상(출석·미션) 주소당 하루 합계 상한 `IEUM_WEB_ACCRUAL_DAILY_CAP_WEI`(기본 0.01 IEUM)
- `/admin/incidents`에 노드 적립 현황(적립 주소 수, 오늘 적립 주소, 잠긴 적립 합계, 상위 주소) 추가
  - IEUM Chain 1.0.18.0의 `ieum_accrualOverview` 필요, v7부터 새 적립 주소 하루 50개 제한 표시

## 1.0.0.19 - 2026-11-26

- 매일 출석 적립 `/checkin`: AAH 로그인 계정·주소마다 KST 하루 1회, 운영 지갑에서 잠긴 적립 거래(`accrue:`)를 보냄(기본 0.001 IEUM, 웹 보상 합계 주소당 하루 0.01 IEUM까지)
- 담보 진행 막대: 모은 담보·남은 금액·오늘 적립/0.3·최소 남은 일수·동결 여부 (`GET /api/rewards/accrual`)
- 관리자 `/admin/incidents`: 주소 조회, 동결·복구·해제 요청, 확인 문구, 7일 유예 사전 확인, 요청 기록
- 호스트 복구 에이전트에 `chain-event` 요청 추가: 형식 재검사 후 네 노드 `events.json`에 같은 이벤트를 넣고, 실패하면 전부 되돌림
- 상품권·체험·출석 적립이 한 nonce 예약 쿼리를 함께 써서 nonce 충돌 방지
- 시작할 때 `db/migrate-1.0.0.19.sql`을 멱등 적용

## 1.0.0.18 - 2026-08-31

- 0.01 IEUM 체험 신청을 이메일 확인 뒤 지급하는 2단계 흐름으로 변경
- 지급 필수 개인정보 동의와 선택 마케팅 동의를 분리
- 관리자 전용 이메일, 원 IP, Cloudflare 국가 코드, 인증·동의 시각 조회 추가
- 이메일·국가·마케팅 동의 필터, 관심 태그와 대상 설문 초안 관리 추가
- SMTP 설정, 순방향 DB 마이그레이션과 개인정보 운영 지침 추가

## 1.0.0.12 - 2026-08-27

- 상품권 수령 화면에 `지갑이 있어요`와 `지갑이 없어요` 경로 추가
- Windows, macOS, Ubuntu/Linux, 휴대전화 자동 감지 및 수동 선택 제공
- 공식 Light Wallet 우선 다운로드와 Normal Wallet 선택 링크 제공
- 모바일은 PC Wallet 설치·주소 복사·상품권 화면 복귀 절차로 안내
- 상품권 링크 복사, 개인키·복구 문구 금지 경고와 Ubuntu 개발자 실행 안내 추가
- 수령 화면 정적 자산 캐시 버전을 `10012`로 갱신

## 1.0.0.11 - 2026-08-27

- QR 바깥 SVG의 `viewBox`를 제거해 약 60px로 축소되던 원인 수정
- QR을 300×300px로 확대하고 320×320px 흰색 인식 여백 추가
- QR 오류 정정 수준 M과 2모듈 여백을 유지해 인쇄·카메라 스캔 안정성 개선
- 인쇄 정적 자산 캐시 버전을 `10011`로 갱신

## 1.0.0.10 - 2026-08-27

- 누적 발행을 과거 이력을 포함하는 총발행 지표로 명확히 표시
- 폐기·만료를 제외한 유효 발행 금액과 건수 추가
- 폐기 및 만료 금액·건수를 별도 카드로 표시
- 지급 완료·미사용 준비금과 함께 6개 회계 지표를 반응형 3열로 정리
- 관리자 정적 자산 캐시 버전을 `10010`으로 갱신
- 앞면 이미지가 브라우저 캐시에서 먼저 완료돼도 인쇄 버튼이 준비 상태로 전환되도록 보강

## 1.0.0.9 - 2026-08-27

- 새 상품권 교환번호·수령 토큰을 별도 키 기반 AES-256-GCM으로 인증 암호화 보관
- 관리자 인증과 재확인 후에만 보기·재출력하고 조회 횟수·시각·감사 로그 기록
- 미사용 상품권 폐기 시 사유·관리자·시각을 필수 기록하고 목록에서 확인
- 과거 상품권은 비밀 원문이 없음을 명확히 표시하고 임의 복원을 금지
- 상품권 암호화·폐기 이력 DB 마이그레이션과 Docker 환경변수 추가
- Admin·상품권 화면 JS/CSS에 버전 쿼리를 적용해 배포 직후 혼합 캐시 방지

## 1.0.0.8 - 2026-08-27

- QR SVG의 남은 닫는 태그를 제거해 앞면 SVG XML 문법과 인쇄 미표시 문제 수정
- 인쇄용 SVG는 inline, 명시적 SVG 저장은 attachment로 응답 분리
- 앞면 로딩 완료 후에만 인쇄 버튼을 활성화하고 실패 안내 추가
- 상품권 관리자에 한글 상태, IEUM 금액, 검색, 상태 필터, 10건 페이징과 미사용 취소 추가
- 현재 관리자 탭에서 발행한 상품권의 세션 내 재출력 제공
- AAH 관리자 JWT가 확인된 경우에만 메인 좌측에 `/admin/vouchers` Admin 메뉴 표시

## 1.0.0.7 - 2026-08-27

- IEUM Chain `Transaction::id()`와 동일한 원장 거래 해시를 지급 전에 계산
- v1.0.0.6의 keccak 예상 해시를 저장한 `claiming` 상품권을 raw 거래 검증 후 자동 교정
- 감사 로그 쓰기 실패가 API 응답과 Manager 프로세스를 종료하지 않도록 격리
- Docker named volume의 `/app/data`, `/app/logs` 소유권을 시작 시 자동 교정

## 1.0.0.6 - 2026-08-26

- Manager CI의 두 Docker Compose 단계에 상품권 필수 환경변수 추가
- 상품권 지급 전 nonce·서명 raw 거래·예상 거래 해시 영구 저장
- 장애 후 체인 조회 및 동일 raw 거래 재전파를 통한 이중 지급 방지
- 관리자 상품권 화면에 체인 상태 확인·동일 거래 재전파 기능 추가
- Docker 환경변수·DB 마이그레이션·Git/PR/태그 절차 문서화

## 1.0.0.4 - 2026-08-26

- 계정 주소와 64자리 해시·검증자 식별자 오판 방지
- 제네시스 배정 계정의 거래 없음 문구 개선
- 어두운 화면에서 방문 여부와 무관하게 링크 대비 강화
- Top 100, 전체 계정 잔액, 최근 온체인 흐름에 15행 페이징 적용
- Chain·Wallet·Cold Wallet·Manager GitHub 버전 정합성 점검

## 1.0.0.2 - 2026-08-25

- 실제 RPC에서 Chain 버전을 자동 집계하고 노드별 버전 불일치를 표시
- 이벤트 기반 블록을 고정 슬롯 누락으로 오판하던 경고 제거
- 유통량·잠금량 숫자 표시 통일
- 초보자용 Wallet·AAH 구매·일반 노드·PoS 검증자 안내 개선
- 1 AAH = 1 IEUM 구매 신청, 8자리 입금자명 코드, 관리자 입금·지급 확인 추가
- Manager 표시 버전을 package.json에서 자동 생성

## 1.0.0.1 - 2026-08-21

- 거래 영수증의 `gasUsed × effectiveGasPrice`로 실제 수수료를 저장·표시
- 총 발행량을 `21,070,100 IEUM`처럼 천 단위 구분해 표시
- 운영 표시 버전을 `1.0.0.1`로 전환

## 0.3.22 - 2026-08-21

- 관리자 화면에 4개 노드 버전·신원·높이·피어·mempool 통합 Chain Doctor 추가
- 대기 거래가 있는데 높이가 설정 시간 이상 고정되면 위험 상태로 판정
- 위험 상태, 손실 확인, 정확한 확인 문구를 모두 만족할 때만 제한된 복구 요청 생성
- Docker 소켓을 웹 컨테이너에 노출하지 않고 호스트 에이전트가 지정된 4개 노드만 재시작
- 현재 운영 Genesis hash와 버전을 예제 설정에 반영

## 0.3.21 - 2026-08-20

- Explorer 전역의 wei 금액을 공통 IEUM 포맷터로 통합
- 소수점 최대 8자리 반올림 및 불필요한 뒤쪽 0 제거
- 정수 IEUM은 wei를 숨기고 소수 단위 금액만 정확한 wei를 보조 표시
- 블록·주소·거래 화면의 From/To 및 관련 주소를 상세 페이지 링크로 연결

## 0.3.18 - 2026-08-18

- 공개 대시보드의 연결 피어 카드를 AAH 관리자 JWT일 때만 상세 화면 링크로 활성화
- 관리자 전용 `/admin/peers`, `/api/admin/peers` 및 개별 피어 조회 API 추가
- Node ID 기준 고유 피어, IP/포트, 국가, 버전, 높이, 방향, 관측 시각, 수집 노드와 선택적 지갑·토폴로지 정보 표시
- 인덱서 주기 시작 시 이전 외부 피어를 오프라인 처리하여 오래된 온라인 상태 방지
- 좌측 IEUM 로고 클릭 및 키보드 조작 시 첫 페이지로 이동

## 0.3.11 - 2026-08-13

- AAH `.aah.name` 공유 `token` JWT와 동일한 `JWT_SECRET`으로 관리자 SSO 연동
- 비상용 Manager 토큰 로그인은 보조 인증으로 유지
- 관리자 Dashboard, RPC, WAF, 차단 IP, 감사 로그 URL 분리
- 공개 Nodes, Validators, Accounts 상세 화면과 25개 단위 페이지네이션
- LIVE NETWORK 표시 시계는 1초, 네트워크 데이터는 5초 간격 갱신

## 0.3.10 - 2026-08-13

- AAH 관리자 WAF를 참고한 monitor/block, 점수, TTL, IP allow/block 및 자동 격리 UI
- WAF 차단·감시·인증 실패 감사 로그를 관리자 화면에서 조회
- 관리자 정책과 감사 로그를 Docker 영구 볼륨으로 보존
- CI Compose 검증과 이미지 빌드에 비밀이 아닌 전용 placeholder 제공
- CI에서 PostgreSQL을 시작하지 않고 Manager/Indexer 이미지만 빌드 검증

## 0.3.9 - 2026-08-13

- 검증자 서명률은 최소 20개 확정 인증서 전까지 `표본 부족`으로 표시
- genesis와 첫 운영 블록 간격을 평균 블록 시간에서 제외하고 생성·서명 수를 분리
- 관리자 인증, RPC 소스 차단·조회 우선순위, 즉시 재점검, 감사 로그 추가
- 관리자 API WAF, 속도·본문·Origin·메서드·Content-Type 제한 추가

## 0.3.8 - 2026-08-13

- GitHub Actions의 Docker Compose 검증에 CI 전용 `POSTGRES_PASSWORD`를 제공
- 저장소에 포함하지 않는 운영 `.env` 없이도 `docker compose config` 검증이 통과하도록 수정
- 실제 운영 비밀번호와 GitHub Secrets를 사용하지 않는 안전한 구성 검증 방식 적용

## 0.3.3 - 2026-08-12

- 표시 호환 버전을 IEUM Chain v0.22.4로 갱신
- 새 제네시스 해시 감지 시 0번부터 Explorer 재인덱싱하는 v0.3.2 동작 유지
- Chain 생산 통계의 제네시스 구간 제외와 연동

## 0.3.1 - 2026-08-12

- 블록/트랜잭션 해시 판별과 블록 해시 직접 검색 추가
- 블록·트랜잭션 목록의 URL 기반 페이지네이션 추가
- IEUM Chain v0.22.2 `ieum_peerInfo` 토폴로지 수집 연동

## 0.3.0 - 2026-08-12

- PostgreSQL 블록/트랜잭션/주소 인덱서 추가
- 블록 높이, 트랜잭션 해시, 주소 검색 UI와 API 추가
- Top 100 보유 주소, 최근 블록/거래 화면 추가
- 토큰 및 NFT 표준 연동 준비 스키마/API/UI 추가
- 설정 노드 수 자동 확장 및 `ieum_peerInfo` 동적 피어 수집 준비
- PostgreSQL 17, Manager, Indexer Docker Compose 추가
- 체인 코어 후속 요구사항과 운영 문서 추가

## 0.2.0 - 2026-08-12

- IEUM Chain v0.22.1 호환
- 총발행량, 유통량, 잠금 잔액 표시
- 전체 주소 잔액 인덱스 표시
- validator 서명률과 블록 생성 상태 표시
- 서명률 및 블록 지연 경보 추가
- 운영 관제 대시보드 UI 전면 개편

## 0.1.0

- 4개 노드, 지정 지갑, 최근 거래 읽기 전용 관제
# 0.3.19

- 기간 중복을 거부하는 보유·최초 참여 보상 이벤트 관리자 UI/API를 추가했습니다.
- 보유 보상 Chain 설정 생성과 온체인 실제 지급 내역 조회를 추가했습니다.
- 지갑 생성, 첫 송금, 노드 24시간, 오류 신고, SNS 후기 보상 기본안을 추가했습니다.
- IEUM v0.23.5 메인넷 Genesis hash를 반영했습니다.

# 0.3.20

- SNS 자동검증 서버 장애·시간 초과 시 신청을 잃지 않고 관리자 검토 대기 상태로 보존합니다.
- 거절된 신청을 포함해 AAH 계정·지갑·SNS 계정·게시물 URL별 최초 1회 정책을 강제합니다.
- `/rewards.html`에 AAH 로그인 사용자용 0.01 IEUM SNS 참여 신청과 내 상태 조회 화면을 추가했습니다.
- 자동 승인과 장애 대기 전환 회귀 테스트를 추가했습니다.
# 1.0.0.13

- 교환번호 포함 PNG 상품권 다운로드와 이해하기 쉬운 버튼명·설명 추가
- 이름·예산 보충·기간·중복 및 대량요청 방어·CAPTCHA·즉시 중지를 지원하는 체험 명함 캠페인 추가
# 1.0.0.14

- 모든 `/admin/*` 화면의 좌측 메뉴를 하나의 공통 메뉴로 통합
- Dashboard의 긴 운영 목록을 항목별 10건 페이징으로 개선
- 블로그·SNS 게시용 QR 포함 체험 명함 PNG와 지갑 보유 여부 안내 추가
# 1.0.0.15

- QR 체험 명함의 한글을 Noto Sans KR 윤곽선으로 변환해 Docker 글꼴과 무관하게 정상 출력
- 체험 페이지와 QR 명함에 한국어/English 전환 추가
- Dashboard에 AAH 관리자 JWT 인증 유형과 계정을 명확히 표시
# 1.0.0.16

- 지갑 소유 확인 체크박스를 왼쪽 체크박스·오른쪽 문장 구조로 수정
- CAPTCHA 로딩·완료·만료·키 미설정·스크립트 차단 상태 안내 추가
- CAPTCHA 완료 전 지급 버튼 비활성화 및 오류 위치 자동 안내
# 1.0.0.17

- Docker Compose CI 검증과 이미지 빌드에 체험 캠페인 fingerprint 키 placeholder 추가
- 체험 링크에 캠페인별 Open Graph, Twitter Card, canonical 및 Schema.org JSON-LD 추가
- AAH 관리자 JWT의 서명·권한·만료·손상 토큰 회귀 테스트 추가
