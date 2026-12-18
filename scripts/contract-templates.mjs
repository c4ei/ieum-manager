// 계약서 서식 페이지(1.0.0.83)를 public/contract-template-*.html 로 만든다. 머리·상단 바는 site-chrome 이 채운다.
//   node scripts/contract-templates.mjs          → 파일 갱신 (그다음 node scripts/site-chrome.mjs)
//   node scripts/contract-templates.mjs --check  → 갱신이 필요하면 실패(테스트용)
import {readFile,writeFile} from 'node:fs/promises';
import {TEMPLATES,blocksOf} from '../public/contract-templates.js';

const root=new URL('../public/',import.meta.url),check=process.argv.includes('--check'),changed=[];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const HEAD='<!doctype html><html lang="ko"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">\n'
  +'<link rel="stylesheet" href="/voucher.css?v=10013"><link rel="stylesheet" href="/trial-campaigns.css?v=10015"><link rel="stylesheet" href="/accrual.css?v=10019"><link rel="stylesheet" href="/names.css?v=10024"><link rel="stylesheet" href="/proof.css?v=10034"><link rel="stylesheet" href="/site-bar.css?v=10032"><link rel="stylesheet" href="/proof-api.css?v=10074"><link rel="stylesheet" href="/contracts.css?v=10084"></head><body>\n';
const TAIL=s=>`${s}<script src="/site-bar.js?v=10032" defer></script><script src="/i18n.js?v=10088"></script><script src="/funnel.js?v=10083" defer></script></body></html>\n`;
const LEGAL='<p class="notice legal-note">이음 계약서 서식은 법령이 정한 필수 기재사항을 바탕으로 만든 <b>일반 서식</b>이며 법률 자문이 아니에요. 금액이 크거나 사정이 복잡하면 변호사·노무사 등 전문가와 확인하세요. 이음 서명은 블록체인 존재 증명(타임스탬프)이며 공증인법에 따른 공증을 대신하지 않아요.</p>';

// 서식 전문(빈칸 그대로): 검색엔진과 처음 온 사람이 내용을 바로 볼 수 있게 HTML로 둔다.
function bodyHtml(blocks){
  return blocks.map(b=>{
    if(b.t==='title')return `<h3 class="tpl-doc-title">${esc(b.text)}</h3>`;
    if(b.t==='big')return `<p class="tpl-doc-big">${esc(b.text)}</p>`;
    if(b.t==='p')return `<p class="${b.indent?'tpl-ind':b.center?'tpl-c':''}">${esc(b.text)}</p>`;
    if(b.t==='item')return `<p><b>${esc(b.n)}${/^\d+$/.test(b.n)?'.':''} ${esc(b.label)}</b> ${esc(b.text)}</p>`;
    if(b.t==='table')return `<table class="tpl-doc-table"><tr>${b.head.map(h=>`<th>${esc(h)}</th>`).join('')}</tr>${b.rows.map(r=>`<tr>${r.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
    if(b.t==='date')return `<p class="tpl-c">${esc(b.text)}</p>`;
    if(b.t==='sign')return `<div class="tpl-doc-sign">${b.parties.map(p=>`<div><b>${esc(p.label)}</b>${p.lines.map(([k,v])=>`<span>${esc(k)} : ${esc(v)}</span>`).join('')}<em>(서명)</em></div>`).join('')}</div>`;
    return '';
  }).join('\n');
}
function blankValues(t){
  const v={};for(const f of t.fields)if(f.id&&f.type==='check')v[f.id]=f.value===true;else if(f.id&&f.type==='select')v[f.id]=f.value;
  return v;
}
function templatePage(t){
  const others=TEMPLATES.filter(x=>x.slug!==t.slug);
  return HEAD+`<main id="main" class="claim tpl-page" data-slug="${t.slug}">
<p class="muted">IEUM 계약서 서식 · ${esc(t.category)}</p><h1>${esc(t.name)}</h1>
<p class="lead">${esc(t.intro)}</p>
<ul class="points"><li><b>무료</b> · 빈칸을 채우면 바로 한글 PDF를 만들어요. 로그인 없이 내려받을 수 있어요.</li><li><b>전자서명</b> · "이 계약서로 서명 요청"을 누르면 서명 칸이 정해진 채로 상대에게 메일이 가요.</li><li><b>내 기기 안에서만</b> · 적은 내용은 서버로 보내지 않아요. 서명할 때도 파일 지문만 기록해요.</li></ul>
<section class="card tpl-app" id="tp-app"><h2>작성하기</h2>
<noscript><p>이 서식은 브라우저에서 작성해요. 자바스크립트를 켜 주세요.</p></noscript>
<div class="tpl-grid"><form id="tp-form" class="tpl-form" autocomplete="off"></form>
<div class="tpl-side"><div id="tp-warn" class="tpl-warn"></div>
<div class="tpl-actions"><label class="field">나는<select id="tp-me"></select></label>
<button id="tp-pdf" type="button" class="ghost">PDF 내려받기</button><button id="tp-sign" type="button" class="primary">이 계약서로 서명 요청</button></div>
<p id="tp-msg" class="muted"></p><p id="tp-dl" class="muted"></p><div id="tp-preview" class="tpl-preview"><p class="muted">왼쪽 칸을 채우면 여기에 PDF 미리보기가 나와요.</p></div></div></div>
</section>
<section class="card"><h2>이 서식에 들어가는 항목</h2><ul>${t.points.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>
<section class="card"><h2>쓰기 전에 꼭 확인하세요</h2><ul>${t.cautions.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>
<section class="card"><h2>서식 전문 보기</h2><p class="muted">빈칸은 작성하기에서 채운 내용으로 바뀌어요.</p><article class="tpl-doc">
${bodyHtml(blocksOf(t,blankValues(t)))}
</article></section>
<section class="card"><h2>자주 묻는 질문</h2><dl class="tpl-faq">${t.faq.map(f=>`<dt>${esc(f.q)}</dt><dd>${esc(f.a)}</dd>`).join('')}</dl></section>
<section class="card"><h2>다른 계약서 서식</h2><ul class="tpl-links">${others.map(x=>`<li><a href="/contracts/templates/${x.slug}">${esc(x.name)}</a></li>`).join('')}</ul><p><a href="/contracts/templates">서식 모두 보기</a> · <a href="/contracts/sample">서명 과정 샘플 보기</a></p></section>
${LEGAL}
</main>
<script type="module" src="/template.js?v=10085"></script>`;
}
function indexPage(){
  const cats=[...new Set(TEMPLATES.map(t=>t.category))];
  return HEAD+`<main id="main" class="claim tpl-page">
<p class="muted">IEUM 계약서 서식</p><h1>계약서 서식 · 무료 작성과 전자서명</h1>
<p class="lead">근로계약서, 알바 계약서, 프리랜서 용역 계약서, 중고거래 계약서, 차용증, 월세·전세 계약서, 동업계약서까지 많이 쓰는 계약서를 빈칸만 채워 한글 PDF로 만들고, 상대에게 메일로 서명받아요. 모두 서명하면 서명이 들어간 PDF와 이음체인 기록이 남아요.</p>
<ol class="tpl-steps"><li><b>서식 고르기</b>아래에서 필요한 계약서를 골라요.</li><li><b>빈칸 채우기</b>최저임금·이자 상한 같은 실수는 바로 알려 드려요.</li><li><b>서명 요청</b>상대는 가입 없이 메일 링크로 서명해요.</li><li><b>서명 완료 PDF</b>정해 둔 자리에 서명이 들어간 PDF를 받아요.</li></ol>
${cats.map(c=>`<section class="card"><h2>${esc(c)}</h2><ul class="tpl-cards">${TEMPLATES.filter(t=>t.category===c).map(t=>`<li><a href="/contracts/templates/${t.slug}"><b>${esc(t.name)}</b><span>${esc(t.intro.split('. ')[0].replace(/\.?$/,'.'))}</span></a></li>`).join('')}</ul></section>`).join('\n')}
<section class="card"><h2>처음이라면</h2><p>서명 요청부터 서명 완료 PDF까지 어떻게 보이는지 <a href="/contracts/sample">샘플로 먼저 보세요</a>. 가지고 있는 계약서 파일(PDF·사진)로 바로 서명받으려면 <a href="/contracts">계약·서명</a>으로 가세요.</p></section>
${LEGAL}
</main>`;
}
function samplePage(){
  return HEAD+`<main id="main" class="claim tpl-page">
<p class="muted">IEUM 계약·서명 샘플</p><h1>전자 계약 서명 샘플 · 서명 완료 PDF 미리보기</h1>
<p class="lead">가짜 이름과 금액으로 만든 차용증 샘플이에요. 서명을 요청하면 상대는 메일 링크에서 같은 파일인지 확인하고 서명란에 서명해요. 모두 서명하면 정한 자리에 서명이 들어가고, 마지막 쪽에 서명 확인서(지문·체인 기록·QR)가 붙은 PDF를 받아요.</p>
<ol class="tpl-steps"><li><b>계약서 만들기</b>서식을 채우거나 가진 PDF를 올려 서명 칸을 놓아요.</li><li><b>메일로 서명 요청</b>상대는 가입 없이 링크를 열어요.</li><li><b>파일 확인 후 서명</b>받은 파일의 지문이 같아야 서명할 수 있어요.</li><li><b>이음체인 기록</b>모두 서명하면 서명 기록이 체인에 남아요.</li></ol>
<section class="card"><h2>샘플 내려받기</h2><p class="muted">이 기기 안에서 바로 만들어요. 샘플 서명은 가짜 이름으로 만든 그림이고 체인 기록도 예시예요.</p>
<div class="row gap wrap"><button id="sm-doc" type="button" class="ghost">샘플 차용증 PDF</button><button id="sm-signed" type="button" class="primary">샘플 서명 완료 PDF</button></div><p id="sm-msg" class="muted"></p><p id="sm-dl" class="muted"></p>
<div id="sm-preview" class="tpl-preview"></div></section>
<section class="card"><h2>바로 써 보기</h2><ul class="tpl-links">${TEMPLATES.map(x=>`<li><a href="/contracts/templates/${x.slug}">${esc(x.name)}</a></li>`).join('')}</ul></section>
${LEGAL}
</main>
<script type="module" src="/template-sample.js?v=10085"></script>`;
}
async function put(file,html){
  const url=new URL(file,root),before=await readFile(url,'utf8').catch(()=>'');
  // site-chrome 이 넣은 머리·상단 바는 그대로 두고 본문(main)만 비교·교체한다.
  const main=s=>{const a=s.indexOf('<main'),b=s.lastIndexOf('</main>');return a<0||b<0?null:s.slice(a,b);};
  const mine=main(html),theirs=main(before);
  let after;
  if(!before)after=TAIL(html);
  else{const strip=s=>s.replace(/<!-- site-next:start -->[\s\S]*?<!-- site-next:end -->\n?/,'');
    if(strip(theirs)===strip(mine))return;
    const a=before.indexOf('<main'),b=before.lastIndexOf('</main>');after=before.slice(0,a)+mine+before.slice(b);
    const sa=after.indexOf('<script type="module"'),sb=html.indexOf('<script type="module"');
    if(sb>=0&&sa>=0)after=after.replace(/<script type="module" src="[^"]+"><\/script>/,html.slice(sb).match(/<script type="module" src="[^"]+"><\/script>/)[0]);}
  changed.push(file);if(!check)await writeFile(url,after);
}
for(const t of TEMPLATES)await put(`contract-template-${t.slug}.html`,templatePage(t));
await put('contract-templates.html',indexPage());
await put('contract-sample.html',samplePage());
if(check&&changed.length){console.error(`갱신 필요: ${changed.join(', ')}  (node scripts/contract-templates.mjs && node scripts/site-chrome.mjs)`);process.exit(1);}
console.log(changed.length?`${check?'확인':'갱신'}: ${changed.join(', ')}`:'변경 없음');
