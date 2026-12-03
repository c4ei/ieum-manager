# IEUM Manager 1.0.0.37 — 함께 만들기(/join)

## 변경
- `public/join.html` 추가, `server.js`에 `/join` 경로 연결
- `lib/site-pages.js`에 페이지 등록(참여 · 보상 그룹), `scripts/site-chrome.mjs`로 상단 바·SEO·메뉴·sitemap 재생성
- 서버 API·DB 변경 없음

## 내용 원칙
- 보상은 실제 기여(노드 운영, 채택된 제보, 활동한 추천 1단계)에만, 공개된 규칙으로
- 가격·수익 약속, 원금 보장, 다단계 추천 보상 없음
- 텔레그램 링크는 채널 개설 뒤 `public/join.html` "커뮤니티" 칸에 넣는다

## 적용
```bash
docker compose build manager && docker compose up -d manager
curl -fsS http://127.0.0.1:8787/join >/dev/null && echo ok
```

## 롤백
이전 이미지로 되돌리거나 이 커밋을 revert 후 다시 빌드한다. DB 영향 없음.
