// 양자 위험 공유 카드(1.0.0.76): SNS 미리보기용 1200×630 이미지. 주소는 넣지 않고 위험도만 보여 준다.
// 글자는 Noto Sans KR 글꼴을 경로(path)로 그려 서버 글꼴 설치와 무관하게 같은 모양이 나온다.
// 중국어 간체 글자는 이 글꼴에 없는 것이 있어 zh 카드는 영어 문구로 그린다(링크는 중국어 화면).
export const CARD_RISKS=['high','medium','low','none'];
export const CARD_LANGS=['ko','en','ja','zh'];
const COLOR={high:'#e5484d',medium:'#f5a524',low:'#46a758',none:'#8a8f98'};
export const TEXT={
  ko:{brand:'IEUM · 양자 위험 주소 확인',head:'내 코인 주소의 양자 위험',risk:{high:'높음',medium:'보통',low:'낮음',none:'걸린 돈 없음'},
    sub:'비트코인·이더리움 주소, 양자컴퓨터에 안전할까?',cta:'내 주소도 무료로 확인 →',url:'iem.aah.name/quantum/check'},
  en:{brand:'IEUM · Quantum risk check',head:'My crypto address quantum risk',risk:{high:'HIGH',medium:'MEDIUM',low:'LOW',none:'NO FUNDS AT RISK'},
    sub:'Is your Bitcoin or Ethereum address safe from quantum computers?',cta:'Check yours for free →',url:'iem.aah.name/en/quantum/check'},
  ja:{brand:'IEUM · 量子リスク確認',head:'私の暗号資産アドレスの量子リスク',risk:{high:'高い',medium:'中程度',low:'低い',none:'リスクのある資金なし'},
    sub:'ビットコイン・イーサリアムのアドレスは量子コンピュータに安全？',cta:'無料で確認 →',url:'iem.aah.name/ja/quantum/check'},
};
TEXT.zh={...TEXT.en,url:'iem.aah.name/zh/quantum/check'};

// fonts: {regular, bold} opentype.js 글꼴. 너비가 넘치면 글자 크기를 줄인다.
export function shareCardSvg({risk,lang,fonts}){
  if(!CARD_RISKS.includes(risk)||!CARD_LANGS.includes(lang))return null;
  const t=TEXT[lang],color=COLOR[risk];
  const fit=(value,size,max,bold)=>{const f=bold?fonts.bold:fonts.regular;let s=size;while(s>18&&f.getAdvanceWidth(value,s)>max)s-=2;return s;};
  const text=(value,x,y,size,fill,bold=false,max=1040)=>{const f=bold?fonts.bold:fonts.regular,s=fit(value,size,max,bold);return `<path d="${f.getPath(value,x,y,s).toPathData(2)}" fill="${fill}"/>`;};
  const label=t.risk[risk],ls=fit(label,96,880,true),lw=fonts.bold.getAdvanceWidth(label,ls);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#06131d"/>
<rect x="0" y="0" width="18" height="630" fill="${color}"/>
<circle cx="1080" cy="110" r="220" fill="${color}" opacity="0.10"/>
${text(t.brand,80,96,30,'#7fd3b5',true)}
${text(t.head,80,210,54,'#eef7f4',true)}
<rect x="80" y="250" width="${Math.ceil(lw+80)}" height="${Math.ceil(ls*1.45)}" rx="22" fill="${color}"/>
${text(label,120,250+ls*1.08,ls,'#ffffff',true,880)}
${text(t.sub,80,470,34,'#c7d9d3')}
${text(t.cta,80,555,38,'#ffffff',true,560)}
${text(t.url,80+Math.min(600,fonts.bold.getAdvanceWidth(t.cta,fit(t.cta,38,560,true))+24),555,30,'#7fd3b5',false,1040-Math.min(600,fonts.bold.getAdvanceWidth(t.cta,fit(t.cta,38,560,true))+24))}
</svg>`;
}
