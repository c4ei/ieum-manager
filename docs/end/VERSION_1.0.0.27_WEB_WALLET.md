# IEUM Manager 1.0.0.27 — 웹 지갑

## 사용자 기능 (`/wallet`)

- **새 지갑:** 12단어 복구 문구 표시 → "종이에 적었어요" 확인 → 무작위 3개 단어 퀴즈 → 비밀번호(10자 이상) → 저장
- **가져오기:** 복구 문구(12/24단어)로 복원
- **사용:** 잔액, 주소 복사, 대표 이름 표시, 주소 또는 `이름.ieum`으로 보내기
  - 보내기 전에 받는 사람·실제 주소·금액·수수료를 보여 주고 한 번 더 눌러야 서명한다.
  - 잔액이 금액+수수료보다 적으면 막는다.
- **보안 메뉴:** 복구 문구 다시 보기(비밀번호 재입력, 60초 뒤 사라짐), 암호화 백업 파일 받기, 이 브라우저에서 지우기(비밀번호 재입력)

## 보안 설계

| 항목 | 방식 |
|---|---|
| 키 보관 | 브라우저 `localStorage`에 ethers keystore(scrypt + AES) 형태로만 저장. 평문 키·문구는 저장하지 않음 |
| 서버로 가는 값 | 주소뿐. 서명은 브라우저에서 하고 서명된 거래만 `/rpc`로 보냄 |
| 잠금 | 5분 무활동 자동 잠금, 페이지를 떠나면 메모리에서 지움 |
| 비밀번호 추측 | scrypt 자체가 느림 + 5회 실패부터 30초~8분 대기 |
| 스크립트 | ethers를 CDN이 아닌 서버 자체 경로(`/vendor/ethers.umd.min.js`)로 제공, 기존 CSP(`script-src 'self'`) 유지 |
| 동일 IP 하루 한도 | 지갑 생성 5개, 거래 전송 100건 (환경변수로 조정) |
| 남용 IP | 하루 한도의 3배에 도달하면 WAF 자동 격리(`blockTtlSeconds`, 기본 1시간). 관리자 화면에서 해제 가능, 허용 규칙 IP는 한도 제외 |
| 봇 | 선택: `IEUM_WALLET_CAPTCHA=1`이면 생성 때 Turnstile |
| DB 장애 | 한도를 확인할 수 없으면 막는 쪽(fail-closed) |

### 한계

- 키 생성은 브라우저에서 일어나므로 서버 한도는 "등록·전송"을 막는 것이지, 키 생성 자체를 막지는 않는다.
- 같은 사이트에 XSS가 생기면 웹 지갑도 위험해진다. 새 페이지에 인라인 스크립트·외부 스크립트를 넣지 않는다.
- 같은 공유기·회사망 사용자는 IP를 함께 쓰므로 한도에 함께 걸릴 수 있다. 필요하면 관리자 허용 규칙을 쓴다.

## 설정 (.env)

```bash
IEUM_WALLET_CREATE_PER_IP_DAY=5
IEUM_RPC_SEND_PER_IP_DAY=100
IEUM_WALLET_CAPTCHA=0
```

## 배포

```bash
npm test
docker compose up -d --build manager
docker compose logs manager | grep 1.0.0.27   # "DB 1.0.0.27 스키마 확인 완료"
curl -s localhost:8787/api/wallet/config; echo
```

`/wallet`에서 새 지갑 → 출석으로 IEUM 받기 → 다른 주소로 소액 보내기 순서로 확인한다.
WAF 관리자 화면과 감사 로그에서 `web-wallet-created`, `waf-daily-limit`, `waf-quarantine` 이벤트를 볼 수 있다.
