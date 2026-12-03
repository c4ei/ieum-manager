# IEUM Manager 1.0.0.38 — 커뮤니티 링크

## 변경
- `lib/community.js`: `IEUM_TELEGRAM_CHANNEL_URL`, `IEUM_TELEGRAM_GROUP_URL`을 읽어 `https://t.me/...` 형식만 내보냄
- `GET /api/community` → `{telegramChannel, telegramGroup}` (없거나 형식이 틀리면 `null`)
- `public/join.js`: 값이 있으면 `/join` 커뮤니티 칸에 링크 표시
- `docker-compose.yml` manager 환경 변수 2개 추가, `.env.example` 갱신
- DB 변경 없음

## 봇 설정(TELEGRAM_*)
`.env.example`에 자리만 있고 아직 manager가 읽지 않는다. aah 봇 토큰을 재사용하면 웹훅이 덮어써질 수 있으므로 @BotFather로 IEUM 전용 봇을 만든다.

## 적용
```bash
# .env 에 두 줄 추가
IEUM_TELEGRAM_CHANNEL_URL=https://t.me/<공지 채널>
IEUM_TELEGRAM_GROUP_URL=https://t.me/<토론 그룹 또는 +초대코드>

sudo docker compose build manager && sudo docker compose up -d --no-deps manager
curl -fsS http://127.0.0.1:8787/api/community
```
링크만 바꿀 때는 빌드 없이 `sudo docker compose up -d --no-deps manager`(환경 변수 재적용)면 된다.

## 롤백
이전 커밋으로 되돌려 다시 빌드. 추가한 `.env` 값은 남아 있어도 무해하다.
