# IEUM Manager 1.0.0.39 — 텔레그램 봇

## 하는 일
| 기능 | 보내는 곳 | 주기 |
|---|---|---|
| 새 릴리스 공지 (`IEUM_TELEGRAM_RELEASE_REPOS`) | 공지 채널 | 30분마다 확인 |
| 일일 리포트 (높이·노드·24시간 거래/블록) | 공지 채널 | 매일 `IEUM_TELEGRAM_DAILY_HOUR_KST`시 |
| `/height` `/status` `/wallet` `/join` `/help` | 명령을 보낸 채팅 | 즉시(채팅당 3초 간격) |
| 장애·복구 알림 | `IEUM_TELEGRAM_ADMIN_CHAT_IDS` | 1분마다, 2회 연속일 때만 |

- 채널 chat id는 `IEUM_TELEGRAM_CHANNEL_URL`(`https://t.me/<이름>`)에서 `@<이름>`으로 만든다.
- 처음 실행하면 기존 릴리스는 기록만 하고 올리지 않는다. 그 뒤 새 태그만 올린다.
- 상태 키: `explorer_state`의 `telegram:releases:<repo>`, `telegram:daily`. DB 스키마 변경 없음.
- 수신은 `getUpdates` 롱폴링. 시작할 때 `deleteWebhook`을 부른다(새 봇 전용).
- 토큰은 로그·응답에 남지 않도록 가린다. 토큰이 없거나 형식이 틀리면 봇은 켜지지 않는다.

## 적용
1. @BotFather → `/newbot` → IEUM 전용 봇 생성(aah 봇 재사용 금지). `/setprivacy` 는 Enable 유지(명령만 받음).
2. 봇을 공지 채널 **관리자**(메시지 게시 권한)로 추가, 토론 그룹에 멤버로 추가.
3. 관리자 본인이 봇에게 `/start` 를 한 번 보낸다(개인 알림 수신용).
4. 서버 `.env`:
```bash
IEUM_TELEGRAM_BOT_TOKEN=<BotFather 토큰>
IEUM_TELEGRAM_ADMIN_CHAT_IDS=<내 chat id>
```
5. 배포:
```bash
sudo docker compose build manager && sudo docker compose up -d --no-deps manager
sleep 5; sudo docker compose logs manager --tail 30 | grep telegram
```
`[telegram] @<봇이름> 시작 · 채널 @ieum_notice · 관리자 1명` 이 보이면 정상.

## 끄기 / 롤백
`.env`에서 `IEUM_TELEGRAM_BOT_TOKEN`을 비우고 `sudo docker compose up -d --no-deps manager`. 코드 롤백은 이전 커밋으로 다시 빌드.
