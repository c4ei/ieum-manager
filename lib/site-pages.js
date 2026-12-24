// 공개 페이지 지도: 상단 바(현재 위치·이전·전체 메뉴), 사이드 메뉴, SEO 태그, sitemap 을 모두 여기서 만든다.
// 페이지를 추가하면 여기에 한 줄 넣고 `node scripts/site-chrome.mjs` 를 실행한다.
import {faqLd,articleLd,SOURCE_CODE_LD,AAH_GUIDE} from './quantum-content.js';
import {wpFaqLd} from './whitepaper-content.js';
import {QC_FAQ} from './quantum-check-faq.js';
import {TEMPLATES} from '../public/contract-templates.js';
const tplFaqLd=t=>({'@context':'https://schema.org','@type':'FAQPage',inLanguage:'ko',mainEntity:t.faq.map(f=>({'@type':'Question',name:f.q,acceptedAnswer:{'@type':'Answer',text:f.a}}))});
const qcLd=(lang,url,name,desc)=>[{'@context':'https://schema.org','@type':'WebApplication',name,description:desc,url,inLanguage:lang,applicationCategory:'SecurityApplication',operatingSystem:'Any',offers:{'@type':'Offer',price:'0',priceCurrency:'USD'},publisher:{'@type':'Organization',name:'C4EI',url:'https://github.com/c4ei'}},
  {'@context':'https://schema.org','@type':'FAQPage',inLanguage:lang,mainEntity:QC_FAQ[lang].map(f=>({'@type':'Question',name:f.q,acceptedAnswer:{'@type':'Answer',text:f.a}}))}];
export const SITE='https://iem.aah.name';
export const SITE_NAME='IEUM 이음 체인';
export const LASTMOD='2026-12-17'; // 페이지 내용을 크게 바꾸면 날짜를 올린다(sitemap lastmod)

// 고정 언어 페이지(한·영·일·중)의 상단 바·OG 문구
export const LANGS={
  ko:{name:'한국어',locale:'ko_KR',home:'홈',skip:'본문으로 건너뛰기',logo:'IEUM 홈',back:'← 이전',crumbs:'현재 위치'},
  en:{name:'English',locale:'en_US',home:'Home',skip:'Skip to content',logo:'IEUM home',back:'← Back',crumbs:'Breadcrumb'},
  ja:{name:'日本語',locale:'ja_JP',home:'ホーム',skip:'本文へスキップ',logo:'IEUM ホーム',back:'← 戻る',crumbs:'パンくずリスト'},
  zh:{name:'中文',locale:'zh_CN',home:'首页',skip:'跳到正文',logo:'IEUM 首页',back:'← 返回',crumbs:'面包屑导航'},
};
const QA={ko:'/quantum',en:'/en/quantum',ja:'/ja/quantum',zh:'/zh/quantum'};
const QCA={ko:'/quantum/check',en:'/en/quantum/check',ja:'/ja/quantum/check',zh:'/zh/quantum/check'};

export const GROUPS=[
  {id:'start',label:'처음이라면'},
  {id:'quantum',label:'양자내성 안내',labelEn:'Quantum-safe',labelJa:'耐量子',labelZh:'抗量子'},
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
  {path:'/aah',file:'aah-migration.html',group:'start',menu:'AAH → 이음 이관',bar:true,priority:0.8,
    title:'AAH → IEUM 이관 · 1 AAH = 1 IEUM 청구',desc:'AAH 체인은 이음 체인으로 통합됩니다. 스냅샷 높이의 AAH 잔액만큼 1:1로 IEUM을 받아요. AAH 지갑으로 서명만 하면 되고 수수료는 없습니다.'},
  {path:'/learn',file:'learn.html',group:'start',menu:'배우기',bar:true,journey:3,priority:0.8,
    title:'이음 배우기 · 블록체인으로 배우는 가치의 원리',desc:'지갑부터 이름 NFT, 길드, 보상 잠금, 검증자까지. 퀘스트를 하나씩 끝내며 가치가 생기고 쌓이는 원리를 직접 배워요.'},
  {path:'/quantum',file:'quantum.html',group:'quantum',menu:'비트코인 양자 위협',bar:true,priority:0.9,lang:'ko',alternates:QA,ogImage:'/og-quantum.png',ogType:'article',
    title:'비트코인 양자컴퓨터 위협(Q데이)과 양자내성 블록체인 이음 체인 | IEUM',desc:'양자컴퓨터가 비트코인 서명(ECDSA)을 위협하는 이유, Q데이 전망과 BIP-360, ML-DSA(FIPS 204)로 처음부터 서명하는 양자내성 블록체인 이음 체인의 지갑·소스·노드 안내.',
    ld:()=>[articleLd('ko',`${SITE}/quantum`,'비트코인 양자컴퓨터 위협(Q데이)과 양자내성 블록체인 이음 체인','양자컴퓨터가 비트코인 서명(ECDSA)을 위협하는 이유, Q데이 전망과 BIP-360, ML-DSA(FIPS 204)로 처음부터 서명하는 양자내성 블록체인 이음 체인의 지갑·소스·노드 안내.'),faqLd('ko'),SOURCE_CODE_LD]},
  {path:'/quantum/audit',file:'quantum-audit.html',group:'quantum',menu:'기업 양자 위험 진단',bar:true,priority:0.8,
    title:'기업 양자 위험 진단 · 거래소·커스터디 지갑 공개키 노출 점검 | IEUM',desc:'보유 비트코인·이더리움 주소의 공개키 노출과 위험 잔액을 진단하고 양자내성 서명으로 공증한 보고서를 드려요. 주소 10개 무료 미리보기, 샘플 보고서, 지속 감시.'},
  {path:'/en/quantum',file:'en-quantum.html',group:'quantum',menu:'Quantum threat (English)',bar:true,priority:0.8,lang:'en',alternates:QA,ogImage:'/og-quantum.png',ogType:'article',
    title:'Bitcoin Quantum Threat (Q-Day) and the Quantum-Resistant IEUM Chain',desc:'Why quantum computers threaten Bitcoin ECDSA signatures, Q-Day estimates and BIP-360, and how IEUM Chain signs with ML-DSA (FIPS 204) from day one.',
    ld:()=>[articleLd('en',`${SITE}/en/quantum`,'Bitcoin Quantum Threat (Q-Day) and the Quantum-Resistant IEUM Chain','Why quantum computers threaten Bitcoin ECDSA signatures, Q-Day estimates and BIP-360, and how IEUM Chain signs with ML-DSA (FIPS 204) from day one.'),faqLd('en'),SOURCE_CODE_LD]},
  {path:'/ja/quantum',file:'ja-quantum.html',group:'quantum',menu:null,bar:true,priority:0.7,lang:'ja',alternates:QA,ogImage:'/og-quantum.png',ogType:'article',crumb:'ビットコインの量子脅威',
    title:'ビットコインの量子コンピュータ脅威（Qデー）と耐量子ブロックチェーン IEUM Chain',desc:'量子コンピュータがビットコインの署名（ECDSA）を脅かす理由、Qデーの見通しとBIP-360、最初からML-DSA（FIPS 204）で署名する耐量子ブロックチェーンIEUM Chainを日付と出典付きで解説します。',
    ld:()=>[articleLd('ja',`${SITE}/ja/quantum`,'ビットコインの量子コンピュータ脅威（Qデー）と耐量子ブロックチェーン IEUM Chain','量子コンピュータがビットコインの署名（ECDSA）を脅かす理由、QデーとBIP-360、ML-DSA（FIPS 204）で署名するIEUM Chainの解説。'),faqLd('ja'),SOURCE_CODE_LD]},
  {path:'/zh/quantum',file:'zh-quantum.html',group:'quantum',menu:null,bar:true,priority:0.7,lang:'zh',alternates:QA,ogImage:'/og-quantum.png',ogType:'article',crumb:'比特币量子威胁',
    title:'比特币量子计算机威胁（Q日）与抗量子区块链 IEUM Chain',desc:'量子计算机为什么威胁比特币签名（ECDSA）、Q日预测与BIP-360，以及从第一天起就用ML-DSA（FIPS 204）签名的抗量子区块链IEUM Chain，附日期与出处。',
    ld:()=>[articleLd('zh',`${SITE}/zh/quantum`,'比特币量子计算机威胁（Q日）与抗量子区块链 IEUM Chain','量子计算机为什么威胁比特币签名（ECDSA）、Q日与BIP-360，以及用ML-DSA（FIPS 204）签名的IEUM Chain。'),faqLd('zh'),SOURCE_CODE_LD]},
  {path:'/quantum/check',file:'quantum-check.html',group:'quantum',menu:'양자 위험 주소 확인',bar:true,priority:0.9,lang:'ko',alternates:QCA,ogImage:'/og-quantum.png',
    title:'비트코인·이더리움 주소 양자 위험 확인 | 공개키 노출 검사',desc:'내 비트코인(1·3·bc1q·bc1p)·이더리움(0x) 주소의 공개키가 이미 드러났는지, 잔액이 있는지로 양자컴퓨터 위험도를 무료로 확인하세요. 주소는 저장하지 않아요.',
    ld:()=>qcLd('ko',`${SITE}/quantum/check`,'비트코인·이더리움 주소 양자 위험 확인 | 공개키 노출 검사','내 비트코인(1·3·bc1q·bc1p)·이더리움(0x) 주소의 공개키가 이미 드러났는지, 잔액이 있는지로 양자컴퓨터 위험도를 무료로 확인하세요. 주소는 저장하지 않아요.')},
  {path:'/en/quantum/check',file:'en-quantum-check.html',group:'quantum',menu:'Quantum risk checker (English)',bar:true,priority:0.9,lang:'en',alternates:QCA,ogImage:'/og-quantum.png',
    title:'Quantum Risk Checker for Bitcoin and Ethereum Addresses',desc:'Free tool: check if your Bitcoin (1, 3, bc1q, bc1p) or Ethereum (0x) address has an exposed public key and funds at risk from quantum computers.',
    ld:()=>qcLd('en',`${SITE}/en/quantum/check`,'Quantum Risk Checker for Bitcoin and Ethereum Addresses','Free tool: check if your Bitcoin (1, 3, bc1q, bc1p) or Ethereum (0x) address has an exposed public key and funds at risk from quantum computers.')},
  {path:'/ja/quantum/check',file:'ja-quantum-check.html',group:'quantum',menu:null,bar:true,priority:0.8,lang:'ja',alternates:QCA,ogImage:'/og-quantum.png',crumb:'量子リスクチェック',
    title:'ビットコイン・イーサリアムアドレスの量子リスクチェック | 公開鍵の露出を無料診断',desc:'ビットコイン（1・3・bc1q・bc1p）やイーサリアム（0x）のアドレスの公開鍵がすでに露出しているか、残高があるかで量子コンピュータのリスクを無料で確認できます。アドレスは保存しません。',
    ld:()=>qcLd('ja',`${SITE}/ja/quantum/check`,'ビットコイン・イーサリアムアドレスの量子リスクチェック','ビットコイン（1・3・bc1q・bc1p）やイーサリアム（0x）のアドレスの公開鍵が露出しているか、残高があるかで量子コンピュータのリスクを無料で確認できます。')},
  {path:'/zh/quantum/check',file:'zh-quantum-check.html',group:'quantum',menu:null,bar:true,priority:0.8,lang:'zh',alternates:QCA,ogImage:'/og-quantum.png',crumb:'量子风险检测',
    title:'比特币·以太坊地址量子风险检测 | 免费检查公钥是否暴露',desc:'免费检查你的比特币（1、3、bc1q、bc1p）或以太坊（0x）地址的公钥是否已经暴露、是否有余额，了解量子计算机带来的风险。我们不保存地址。',
    ld:()=>qcLd('zh',`${SITE}/zh/quantum/check`,'比特币·以太坊地址量子风险检测','免费检查比特币（1、3、bc1q、bc1p）或以太坊（0x）地址的公钥是否已经暴露、是否有余额，了解量子计算机风险。')},
  {path:'/dev/quickstart',file:'quickstart.html',group:'quantum',menu:'개발자 빠른 시작',bar:true,priority:0.8,parent:'/dev',
    title:'IEUM 개발자 빠른 시작 · GitHub 소스, 내 PC 노드 실행, RPC 예제',desc:'이음 체인 GitHub 소스, Ubuntu·Windows에서 노드 빌드·실행(cargo build --release --locked), curl·JavaScript RPC 예제와 API 키 신청까지 한 화면에서 따라 하세요.',
    ld:()=>[SOURCE_CODE_LD]},
  {path:AAH_GUIDE,group:'quantum',menu:'쉬운 설명 (aah.name)',external:true,sitemap:false},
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
  {path:'/event/threads',file:'event-threads.html',group:'earn',menu:'Threads 이벤트',bar:true,priority:0.6,
    title:'Threads 이벤트 · 댓글에 주소 남기고 IEUM 받기 | IEUM',desc:'Threads 이벤트 글에 IEUM 주소를 댓글로 남기면 소액 IEUM을 한 번 자동으로 보내 드려요. 지급 현황과 거래를 누구나 확인할 수 있어요.'},
  {path:'/vouchers.html',file:'vouchers.html',group:'earn',menu:'IEUM 상품권',bar:true,journey:8,priority:0.6,
    title:'IEUM 상품권 · 선물하고 받기',desc:'IEUM을 쉽게 선물하는 상품권. 받은 상품권의 QR을 찍으면 내 지갑으로 받을 수 있어요. 발행·수령 현황도 공개합니다.'},
  {path:'/join',file:'join.html',group:'earn',menu:'함께 만들기',bar:true,priority:0.8,
    title:'IEUM 함께 만들기 · 노드 운영자·사용자 제보 모집',desc:'저장 제공 노드 운영, 버그 제보, 사용 후기로 이음체인을 함께 만들어요. 보상은 실제 기여에만, 공개된 규칙으로 지급해요.'},
  {path:'/proof',file:'proof.html',group:'use',menu:'파일 공증',bar:true,priority:0.8,
    title:'IEUM 파일 공증 · 이 파일이 그때 있었다는 증명',desc:'계약서·작품·졸업장 같은 파일을 올리지 않고 지문(해시)만 이음체인에 남겨, 그 시점에 이 파일이 있었음을 누구나 확인할 수 있게 해요.'},
  {path:'/proof/api',file:'proof-api.html',group:'use',menu:'공증 API',bar:true,priority:0.7,
    title:'IEUM 파일 공증 API · 요금제',desc:'파일 지문만 보내면 이음체인에 공증하고 한국어 증명서를 만들어 드려요. 여러 파일을 거래 한 번으로 묶고, 무료로 매달 100건까지 써 볼 수 있어요.'},
  {path:'/contracts',file:'contracts.html',group:'use',menu:'계약·서명',bar:true,priority:0.8,
    title:'IEUM 계약·서명 · 계약서에 서명받고 체인에 기록',desc:'계약서 파일은 올리지 않고 지문만 남겨요. 상대에게 메일로 서명 링크를 보내고, 모두 서명하면 이음체인에 기록해 언제 누가 동의했는지 증명해요.'},
  {path:'/contracts/templates',file:'contract-templates.html',group:'use',menu:'계약서 서식',parent:'/contracts',bar:true,priority:0.8,
    title:'계약서 서식 무료 작성 · 근로계약서·알바·프리랜서·차용증 양식과 전자서명',desc:'근로계약서, 알바 근로계약서, 프리랜서 용역 계약서, 중고거래 계약서, 차용증, 변제확인서, 월세·전세 계약서, 동업계약서 양식을 빈칸만 채워 한글 PDF로 만들고 메일로 전자서명받아요.'},
  ...TEMPLATES.map(t=>({path:`/contracts/templates/${t.slug}`,file:`contract-template-${t.slug}.html`,group:'use',menu:null,parent:'/contracts/templates',bar:true,priority:0.7,title:t.seoTitle,desc:t.seoDesc,ld:()=>[tplFaqLd(t)]})),
  {path:'/contracts/sample',file:'contract-sample.html',group:'use',menu:null,parent:'/contracts',bar:true,priority:0.6,
    title:'전자 계약 서명 샘플 · 서명 완료 PDF 미리보기',desc:'가짜 이름으로 만든 차용증 샘플로 서명 요청부터 서명 완료 PDF(서명·지문·이음체인 기록·QR)까지 미리 보세요.'},
  {path:'/vault',file:'vault.html',group:'use',menu:'증거 보관함',bar:true,priority:0.8,
    title:'IEUM 증거 보관함 · 사진·캡처가 그때 있었다는 증명',desc:'전세 입주 사진, 하자 사진, 대화 캡처를 올리지 않고 지문만 이음체인에 남겨, 그 시각에 그 상태였다는 증거를 만들어요.'},
  {path:'/escrow',file:'escrow.html',group:'use',menu:'안전거래',bar:true,priority:0.8,
    title:'IEUM 안전거래 · 받고 나서 확정하는 에스크로',desc:'개인 간 거래에서 IEUM을 이음체인 계약에 맡겨 두고, 받은 뒤 구매확정하면 판매자에게 보내요. 환불·자동 구매확정·분쟁 중재까지 지원하고 수수료는 없어요.'},
  {path:'/transparency',file:'transparency.html',group:'build',menu:'투명성 대시보드',bar:true,journey:9,priority:0.8,
    title:'IEUM 투명성 대시보드 · 돈의 흐름',desc:'IEUM 보상으로 나간 돈, 쓰임에서 들어온 돈, 남은 재원과 자립 단계를 누구나 확인할 수 있어요.'},
  {path:'/dev',file:'dev.html',group:'build',menu:'개발 놀이터',bar:true,journey:10,priority:0.8,
    title:'IEUM 개발 놀이터 · 브라우저에서 Solidity',desc:'설치 없이 브라우저에서 Solidity 계약을 작성·컴파일·배포하고 바로 호출해 보세요. 토큰, 배지, 게임 아이템, 에스크로 템플릿 제공.'},
  {path:'/whitepaper.html',file:'whitepaper.html',group:'build',menu:'백서 · Whitepaper',bar:false,priority:0.9,
    title:'IEUM 백서 | 비트코인 양자 약점을 보완한 양자내성 암호화폐 이음',desc:'비트코인 등 기존 암호화폐의 양자 취약점을 보완한 양자내성 암호화폐 이음(IEUM) 백서. ML-DSA(FIPS 204) 서명, ML-KEM 하이브리드 통신, 최대 공급 2억 1천만 IEUM, PoS+BFT 합의와 로드맵을 한·영으로 설명합니다.',
    ld:()=>[wpFaqLd('ko'),wpFaqLd('en'),SOURCE_CODE_LD]},
];

// 검색에 나오면 안 되는 페이지(관리·인쇄·확인 링크)
export const NOINDEX_FILES=['admin.html','peers.html','incidents-admin.html','trial-campaigns-admin.html','trial-audience-admin.html','vouchers-admin.html','voucher-print.html','trial-verify.html','proof-cert.html','sign.html','contract-cert.html','vault-cert.html'];

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const groupOf=id=>GROUPS.find(g=>g.id===id);
export const pageByPath=path=>PAGES.find(p=>p.path===path);
const fullTitle=p=>p.title.includes('IEUM')||p.title.includes('이음')?p.title:`${p.title} | IEUM`;

export function crumbs(page){
  const lang=page.lang&&page.lang!=='ko'?page.lang:null,L=LANGS[lang||'ko'];
  const list=[{name:L.home,path:'/'}];
  if(page.path==='/')return list;
  const g=groupOf(page.group);list.push({name:lang?(g['label'+lang[0].toUpperCase()+lang[1]]||g.labelEn||g.label):g.label});
  if(page.parent){const parent=pageByPath(page.parent);list.push({name:parent.menu||parent.title,path:parent.path});}
  list.push({name:page.crumb||(lang?page.title.split(' (')[0]:page.menu||page.title.split(' · ')[0]),path:page.path,current:true});
  return list;
}

export function journey(page){
  const steps=PAGES.filter(p=>p.journey).sort((a,b)=>a.journey-b.journey);
  const i=steps.findIndex(p=>p.path===page.path);
  return i<0?{}:{prev:steps[i-1],next:steps[i+1],index:i+1,total:steps.length};
}

const menuLink=p=>p.external?`<a href="${p.path}" rel="noopener" target="_blank">${esc(p.menu)} ↗</a>`:`<a href="${p.path}">${esc(p.menu)}</a>`;

export function renderMenu(){
  return GROUPS.map(g=>`<div class="site-menu-group"><p>${esc(g.label)}</p>${PAGES.filter(p=>p.group===g.id&&p.menu).map(p=>menuLink(p)).join('')}</div>`).join('');
}

export function renderBar(page){
  const c=crumbs(page);const back=page.parent||'/';
  if(page.lang&&page.lang!=='ko'){
    const L=LANGS[page.lang],items=c.map(x=>x.current?`<li><a href="${x.path}" aria-current="page">${esc(x.name)}</a></li>`:x.path?`<li><a href="${x.path}">${esc(x.name)}</a></li>`:`<li><span>${esc(x.name)}</span></li>`).join('');
    // 영어판은 한국어로, 일·중판은 영어로 잇는다(나머지 언어는 아래 언어 선택 상자).
    const to=page.lang==='en'?'ko':'en';
    return `<a class="skip-link" href="#main">${L.skip}</a>
<header class="site-bar"><div class="site-bar-in">
<a class="site-logo" href="/" aria-label="${L.logo}"><i>∞</i><b>IEUM</b></a>
<a class="site-back" href="${back}" data-back>${L.back}</a>
<nav class="crumbs" aria-label="${L.crumbs}"><ol>${items}</ol></nav>
<a class="site-lang" href="${page.alternates[to]}" hreflang="${to}" lang="${to}">${LANGS[to].name}</a>
</div></header>`;
  }
  const items=c.map(x=>x.current?`<li><a href="${x.path}" aria-current="page">${esc(x.name)}</a></li>`:x.path?`<li><a href="${x.path}">${esc(x.name)}</a></li>`:`<li><span>${esc(x.name)}</span></li>`).join('');
  return `<a class="skip-link" href="#main">본문으로 건너뛰기</a>
<header class="site-bar"><div class="site-bar-in">
<a class="site-logo" href="/" aria-label="IEUM 홈"><i>∞</i><b>IEUM</b></a>
<a class="site-back" href="${back}" data-back>← 이전</a>
<nav class="crumbs" aria-label="현재 위치"><ol>${items}</ol></nav>
${page.alternates?.en?`<a class="site-lang" href="${page.alternates.en}" hreflang="en" lang="en">English</a>`:''}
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
  const url=`${SITE}${page.path}`,title=fullTitle(page),lang=page.lang||'ko';
  const ld={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:crumbs(page).filter(x=>x.path).map((x,i)=>({'@type':'ListItem',position:i+1,name:x.name,item:`${SITE}${x.path}`}))};
  const site=page.path==='/'?`\n<script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@type':'WebSite',name:SITE_NAME,url:`${SITE}/`,inLanguage:'ko'})}</script>\n<script type="application/ld+json">${JSON.stringify(PQ_FAQ)}</script>`:'';
  return `<title>${esc(title)}</title>
<meta name="description" content="${esc(page.desc)}">
<link rel="canonical" href="${url}">${renderAlternates(page)}
<meta name="theme-color" content="#06131d">
<meta property="og:type" content="${page.ogType||'website'}"><meta property="og:site_name" content="${lang==='ko'?SITE_NAME:'IEUM Chain'}"><meta property="og:locale" content="${LANGS[lang].locale}">${page.alternates?Object.keys(page.alternates).filter(l=>l!==lang).map(l=>`<meta property="og:locale:alternate" content="${LANGS[l].locale}">`).join(''):''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(page.desc)}"><meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}${page.ogImage||'/og-ieum.png'}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${JSON.stringify(ld)}</script>${site}${(page.ld?page.ld():[]).map(x=>`\n<script type="application/ld+json">${JSON.stringify(x).replaceAll('<','\\u003c')}</script>`).join('')}`;
}

// 언어별 페이지 묶음: 서로 hreflang 으로 잇고 x-default 는 한국어
export function renderAlternates(page){
  if(!page.alternates)return '';
  const a=page.alternates;
  return '\n'+Object.entries(a).map(([l,p])=>`<link rel="alternate" hreflang="${l}" href="${SITE}${p}">`).join('')+`<link rel="alternate" hreflang="x-default" href="${SITE}${a.ko}">`;
}

export function renderSidebar(){
  return `<nav aria-label="주요 메뉴">
${GROUPS.map(g=>`        <p class="nav-group">${esc(g.label)}</p>\n${PAGES.filter(p=>p.group===g.id&&p.menu).map(p=>`        ${menuLink(p)}`).join('\n')}`).join('\n')}
    </nav>`;
}

export function renderSitemap(lastmod){
  const alt=p=>p.alternates?Object.keys(p.alternates).map(l=>`<xhtml:link rel="alternate" hreflang="${l}" href="${SITE}${p.alternates[l]}"/>`).join('')+`<xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${p.alternates.ko}"/>`:'';
  const urls=PAGES.filter(p=>p.sitemap!==false&&p.priority).map(p=>`  <url><loc>${SITE}${p.path}</loc><lastmod>${lastmod}</lastmod><priority>${p.priority.toFixed(1)}</priority>${alt(p)}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
}

// AI 검색 답변용 봇만 허용한다(학습용 봇 차단은 Cloudflare 관리 robots 가 앞에 붙여 유지).
// 이름을 지정한 그룹은 * 그룹을 따르지 않으므로 /admin·/api/ 차단을 다시 적는다.
export const AI_SEARCH_BOTS=['OAI-SearchBot','PerplexityBot'];
export const ROBOTS=`User-agent: *
Allow: /
Disallow: /admin
Disallow: /api/

${AI_SEARCH_BOTS.map(b=>`User-agent: ${b}`).join('\n')}
Content-Signal: search=yes,ai-input=yes,ai-train=no
Allow: /
Disallow: /admin
Disallow: /api/

Sitemap: ${SITE}/sitemap.xml
`;
