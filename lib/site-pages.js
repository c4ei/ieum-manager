// 공개 페이지 지도: 상단 바(현재 위치·이전·전체 메뉴), 사이드 메뉴, SEO 태그, sitemap 을 모두 여기서 만든다.
// 페이지를 추가하면 여기에 한 줄 넣고 `node scripts/site-chrome.mjs` 를 실행한다.
export const SITE='https://iem.aah.name';
export const SITE_NAME='IEUM 이음 체인';
export const LASTMOD='2026-12-07'; // 페이지 내용을 크게 바꾸면 날짜를 올린다(sitemap lastmod)

export const GROUPS=[
  {id:'start',label:'처음이라면'},
  {id:'explore',label:'탐색기'},
  {id:'earn',label:'참여 · 보상'},
  {id:'use',label:'이음 서비스'},
  {id:'build',label:'개발 · 투명성'},
];

// bar: 상단 바 표시, journey: "처음 사용자 추천 순서"(이전·다음 단계 안내), file: public/ 안의 파일
export const PAGES=[
  {path:'/start.html',file:'start.html',group:'start',menu:'시작하기',bar:true,journey:1,priority:0.9,
    title:'IEUM 시작하기 · 지갑, 구매, 노드 참여 안내',desc:'IEUM을 처음 쓰는 분을 위한 안내. 웹 지갑 만들기, 1 AAH = 1 IEUM 구매, 일반 노드와 PoS 검증자 참여까지 필요한 단계만 골라 시작하세요.'},
  {path:'/buy.html',file:'buy.html',group:'start',menu:null,parent:'/start.html',bar:true,priority:0.6,
    title:'AAH로 IEUM 구매하기',desc:'1 AAH = 1 IEUM. 입금 계좌와 주문 확인 숫자, IEUM 받을 주소를 확인하고 구매를 신청합니다.'},
  {path:'/wallet',file:'wallet.html',group:'start',menu:'웹 지갑',bar:true,journey:2,priority:0.9,
    title:'IEUM 웹 지갑 · 설치 없이 브라우저에서 바로',desc:'설치 없이 브라우저에서 만드는 IEUM 지갑. 키는 내 브라우저에만 암호화돼 저장되고, 보내기·받기·이름 구매·첫 IEUM 받기를 한 화면에서 해요.'},
  {path:'/learn',file:'learn.html',group:'start',menu:'배우기',bar:true,journey:3,priority:0.8,
    title:'이음 배우기 · 블록체인으로 배우는 가치의 원리',desc:'지갑부터 이름 NFT, 길드, 보상 잠금, 검증자까지. 퀘스트를 하나씩 끝내며 가치가 생기고 쌓이는 원리를 직접 배워요.'},
  {path:'/',file:'index.html',group:'explore',menu:'Overview',bar:false,priority:1.0,
    title:'이음 체인 IEUM · 양자 컴퓨터 시대를 대비한 양자내성 블록체인 탐색기',desc:'이음(IEUM) 체인은 NIST 표준 양자내성 서명 ML-DSA와 ML-KEM 하이브리드 키 교환을 쓰는 블록체인입니다. 메인 노드, 검증자, 공급량, 블록과 거래를 실시간으로 확인하세요.'},
  {path:'/explorer',group:'explore',menu:'Explorer',bar:false,priority:0.6,title:'블록 · 거래 탐색',desc:'IEUM Chain의 블록과 거래를 높이·해시·주소로 찾아봅니다.'},
  {path:'/transactions',group:'explore',menu:'Transactions',bar:false,priority:0.5,title:'최근 거래',desc:'IEUM Chain 확정 블록의 최근 거래 목록.'},
  {path:'/accounts',group:'explore',menu:'Accounts',bar:false,priority:0.5,title:'계정 잔액',desc:'IEUM Chain 전체 계정 잔액과 보유 순위.'},
  {path:'/#assets',group:'explore',menu:'Tokens · NFT',bar:false,sitemap:false},
  {path:'/nodes',group:'explore',menu:'Nodes',bar:false,priority:0.5,title:'메인 노드 상태',desc:'IEUM Chain 메인 노드의 RPC·합의·저장소 상태.'},
  {path:'/validators',group:'explore',menu:'Validators',bar:false,priority:0.5,title:'검증자 서명률',desc:'IEUM Chain 검증자의 최근 서명률과 블록 생성 현황.'},
  {path:'/checkin',file:'checkin.html',group:'earn',menu:'출석 체크',bar:true,journey:4,priority:0.8,
    title:'IEUM 출석 체크 · 매일 노드 담보 모으기',desc:'AAH 로그인 후 매일 출석하면 IEUM이 잠긴 적립으로 쌓여요. 100 IEUM이 모이면 그 주소로 노드 보상을 받을 수 있어요.'},
  {path:'/names',file:'names.html',group:'earn',menu:'.ieum 이름',bar:true,journey:5,priority:0.8,
    title:'.ieum 이름 서비스 · 긴 주소 대신 이름으로',desc:'긴 지갑 주소 대신 이름.ieum으로 IEUM을 주고받아요. 이름은 IEUM으로 사고 내 지갑이 NFT로 소유합니다.'},
  {path:'/guilds.html',file:'guilds.html',group:'earn',menu:'이음마당 길드',bar:true,journey:6,priority:0.6,
    title:'이음마당 길드 현황',desc:'IEUM 커뮤니티 길드의 레벨, 정원, 역할과 공개 현황. 활동은 AAH에서, 확정 결제와 현황은 여기서 확인해요.'},
  {path:'/rewards.html',file:'rewards.html',group:'earn',menu:'SNS 참여 보상',bar:true,journey:7,priority:0.6,
    title:'IEUM SNS 참여 보상',desc:'IEUM 사용 후기를 SNS에 공유하고 계정당 1회 참여 보상을 신청합니다.'},
  {path:'/vouchers.html',file:'vouchers.html',group:'earn',menu:'IEUM 상품권',bar:true,journey:8,priority:0.6,
    title:'IEUM 상품권 · 선물하고 받기',desc:'IEUM을 쉽게 선물하는 상품권. 받은 상품권의 QR을 찍으면 내 지갑으로 받을 수 있어요. 발행·수령 현황도 공개합니다.'},
  {path:'/join',file:'join.html',group:'earn',menu:'함께 만들기',bar:true,priority:0.8,
    title:'IEUM 함께 만들기 · 노드 운영자·테스터 모집',desc:'저장 제공 노드 운영, 테스트넷 제보, 사용 후기로 이음체인을 함께 만들어요. 보상은 실제 기여에만, 공개된 규칙으로 지급해요.'},
  {path:'/proof',file:'proof.html',group:'use',menu:'파일 공증',bar:true,priority:0.8,
    title:'IEUM 파일 공증 · 이 파일이 그때 있었다는 증명',desc:'계약서·작품·졸업장 같은 파일을 올리지 않고 지문(해시)만 이음체인에 남겨, 그 시점에 이 파일이 있었음을 누구나 확인할 수 있게 해요.'},
  {path:'/escrow',file:'escrow.html',group:'use',menu:'안전거래',bar:true,priority:0.8,
    title:'IEUM 안전거래 · 받고 나서 확정하는 에스크로',desc:'개인 간 거래에서 IEUM을 이음체인 계약에 맡겨 두고, 받은 뒤 구매확정하면 판매자에게 보내요. 환불·자동 구매확정·분쟁 중재까지 지원하고 수수료는 없어요.'},
  {path:'/transparency',file:'transparency.html',group:'build',menu:'투명성 대시보드',bar:true,journey:9,priority:0.8,
    title:'IEUM 투명성 대시보드 · 돈의 흐름',desc:'IEUM 보상으로 나간 돈, 쓰임에서 들어온 돈, 남은 재원과 자립 단계를 누구나 확인할 수 있어요.'},
  {path:'/dev',file:'dev.html',group:'build',menu:'개발 놀이터',bar:true,journey:10,priority:0.8,
    title:'IEUM 개발 놀이터 · 브라우저에서 Solidity',desc:'설치 없이 브라우저에서 Solidity 계약을 작성·컴파일·배포하고 바로 호출해 보세요. 토큰, 배지, 게임 아이템, 에스크로 템플릿 제공.'},
  {path:'/whitepaper.html',file:'whitepaper.html',group:'build',menu:'백서 · Whitepaper',bar:false,priority:0.9,
    title:'IEUM Whitepaper | 이음 체인 백서',desc:'IEUM Chain의 목적, PoS+BFT 합의, 100ms~5초 운영 프로파일, 토큰 경제, 보안, 로드맵과 공개소스를 설명하는 한·영 백서입니다.'},
];

// 검색에 나오면 안 되는 페이지(관리·인쇄·확인 링크)
export const NOINDEX_FILES=['admin.html','peers.html','incidents-admin.html','trial-campaigns-admin.html','trial-audience-admin.html','vouchers-admin.html','voucher-print.html','trial-verify.html'];

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const groupOf=id=>GROUPS.find(g=>g.id===id);
export const pageByPath=path=>PAGES.find(p=>p.path===path);
const fullTitle=p=>p.title.includes('IEUM')||p.title.includes('이음')?p.title:`${p.title} | IEUM`;

export function crumbs(page){
  const list=[{name:'홈',path:'/'}];
  if(page.path==='/')return list;
  list.push({name:groupOf(page.group).label});
  if(page.parent){const parent=pageByPath(page.parent);list.push({name:parent.menu||parent.title,path:parent.path});}
  list.push({name:page.menu||page.title.split(' · ')[0],path:page.path,current:true});
  return list;
}

export function journey(page){
  const steps=PAGES.filter(p=>p.journey).sort((a,b)=>a.journey-b.journey);
  const i=steps.findIndex(p=>p.path===page.path);
  return i<0?{}:{prev:steps[i-1],next:steps[i+1],index:i+1,total:steps.length};
}

export function renderMenu(){
  return GROUPS.map(g=>`<div class="site-menu-group"><p>${esc(g.label)}</p>${PAGES.filter(p=>p.group===g.id&&p.menu).map(p=>`<a href="${p.path}">${esc(p.menu)}</a>`).join('')}</div>`).join('');
}

export function renderBar(page){
  const c=crumbs(page);const back=page.parent||'/';
  const items=c.map(x=>x.current?`<li><a href="${x.path}" aria-current="page">${esc(x.name)}</a></li>`:x.path?`<li><a href="${x.path}">${esc(x.name)}</a></li>`:`<li><span>${esc(x.name)}</span></li>`).join('');
  return `<a class="skip-link" href="#main">본문으로 건너뛰기</a>
<header class="site-bar"><div class="site-bar-in">
<a class="site-logo" href="/" aria-label="IEUM 홈"><i>∞</i><b>IEUM</b></a>
<a class="site-back" href="${back}" data-back>← 이전</a>
<nav class="crumbs" aria-label="현재 위치"><ol>${items}</ol></nav>
<details class="site-menu"><summary>전체 메뉴</summary><div class="site-menu-panel">${renderMenu()}</div></details>
</div></header>`;
}

export function renderNext(page){
  const {prev,next,index,total}=journey(page);
  if(!index)return '';
  const link=(p,cls,label)=>p?`<a class="${cls}" href="${p.path}"><small>${label}</small>${esc(p.menu)}</a>`:'<span></span>';
  return `<nav class="site-next" aria-label="처음 사용자 추천 순서"><p>처음 사용자 추천 순서 ${index} / ${total}</p><div>${link(prev,'prev','← 이전 단계')}${link(next,'next','다음 단계 →')}</div></nav>`;
}

// 첫 화면 '양자내성' 안내와 같은 내용. 과장 없이 실제 적용된 것만 적는다.
export const PQ_FAQ={'@context':'https://schema.org','@type':'FAQPage',inLanguage:'ko',mainEntity:[
  {q:'이음 체인은 양자 컴퓨터에 안전한가요?',a:'계정 거래 서명은 NIST FIPS 204 표준 ML-DSA, 검증자 블록 서명은 ML-DSA-65, 노드 간 통신은 X25519와 ML-KEM-768을 함께 쓰는 하이브리드 키 교환을 씁니다. 양자 컴퓨터가 깰 수 있다고 알려진 타원곡선 서명(secp256k1)은 새 거래에 더 이상 쓰지 않습니다. 어떤 시스템도 절대 안전을 보장할 수는 없으므로 남은 전환 항목도 공개하고 있습니다.'},
  {q:'기존 0x 계정은 어떻게 되나요?',a:'0x(옛 서명) 계정은 양자내성 ieum1 주소로 잔액을 옮기는 송금만 할 수 있습니다. IEUM Wallet에서 ieum1 계정을 만들고 옮기면 됩니다.'},
  {q:'양자내성 서명은 거래가 커지지 않나요?',a:'ML-DSA 서명은 기존 서명보다 큽니다. 그래서 이음 체인은 거래 크기(바이트)에 따라 수수료가 정해지고, 블록이 붐비면 오르고 한가하면 내려가는 가변 수수료를 씁니다.'},
].map(x=>({'@type':'Question',name:x.q,acceptedAnswer:{'@type':'Answer',text:x.a}}))};

export function renderHead(page){
  const url=`${SITE}${page.path}`,title=fullTitle(page);
  const ld={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs(page).filter(x=>x.path).map((x,i)=>({'@type':'ListItem',position:i+1,name:x.name,item:`${SITE}${x.path}`}))};
  const site=page.path==='/'?`\n<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'WebSite',name:SITE_NAME,url:`${SITE}/`,inLanguage:'ko'})}</script>\n<script type="application/ld+json">${JSON.stringify(PQ_FAQ)}</script>`:'';
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(page.desc)}">
<link rel="canonical" href="${url}">
<meta name="theme-color" content="#06131d">
<meta property="og:type" content="website"><meta property="og:site_name" content="${SITE_NAME}"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(page.desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og-ieum.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>${site}`;
}

export function renderSidebar(){
  return `<nav aria-label="주요 메뉴">
${GROUPS.map(g=>`        <p class="nav-group">${esc(g.label)}</p>\n${PAGES.filter(p=>p.group===g.id&&p.menu).map(p=>`        <a href="${p.path}">${esc(p.menu)}</a>`).join('\n')}`).join('\n')}
    </nav>`;
}

export function renderSitemap(lastmod){
  const urls=PAGES.filter(p=>p.sitemap!==false&&p.priority).map(p=>`  <url><loc>${SITE}${p.path}</loc><lastmod>${lastmod}</lastmod><priority>${p.priority.toFixed(1)}</priority></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export const ROBOTS=`User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/
Sitemap: ${SITE}/sitemap.xml
`;
