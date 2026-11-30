# 1.0.0.32 길찾기와 SEO

사용자가 어디에 있는지, 어디로 갈 수 있는지, 다음에 뭘 하면 되는지 바로 알게 한다.

## 화면

| 요소 | 동작 |
|---|---|
| 로고 | 홈(탐색기) |
| ← 이전 | 사이트 안에서 왔으면 브라우저 뒤로, 바로 들어왔으면 상위 페이지(예: 구매 → 시작하기) |
| 현재 위치 | 홈 › 그룹 › (상위 페이지) › 현재 페이지 |
| 전체 메뉴 | 처음이라면 / 탐색기 / 참여·보상 / 개발·투명성. 바깥 클릭·Esc로 닫힘, 지금 페이지 강조 |
| 추천 순서 | 페이지 아래 "이전 단계 / 다음 단계" 카드 (처음 사용자 10단계) |
| 모바일 | 현재 위치가 두 번째 줄로, 메뉴는 화면 폭 패널 |

## 관리 방법

페이지 정보(경로·그룹·메뉴 이름·제목·설명·추천 순서)는 `lib/site-pages.js` 한 곳에 있다.

```bash
node scripts/site-chrome.mjs          # 상단 바·SEO·사이드 메뉴·sitemap·robots 갱신
node scripts/site-chrome.mjs --check  # 테스트에서 최신인지 확인
```

생성 블록은 HTML 안의 `<!-- seo:start -->`, `<!-- site-bar:start -->`, `<!-- site-next:start -->`, `<!-- side-nav:start -->` 사이에 있으니 직접 고치지 않는다.

## SEO

- 페이지별 제목·설명(30~160자)·canonical·OG·Twitter 카드, 공유 이미지 `/og-ieum.png`(1200×630)
- 구조화 데이터: BreadcrumbList(모든 공개 페이지), WebSite(홈), 백서의 TechArticle 유지
- sitemap 17개 경로, robots 는 `/admin`, `/api/` 제외
- 관리·인쇄·이메일 확인 페이지 noindex. 웹 지갑은 공식 주소를 찾기 쉽게 검색 노출로 바꿈

검색 등록: Google Search Console·네이버 서치어드바이저에 `https://iem.aah.name/sitemap.xml` 제출.
