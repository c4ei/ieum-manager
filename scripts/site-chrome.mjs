// 공개 페이지에 상단 바·추천 순서·SEO 태그·사이드 메뉴를 넣고 sitemap/robots 를 만든다.
//   node scripts/site-chrome.mjs          → 파일 갱신
//   node scripts/site-chrome.mjs --check  → 갱신이 필요하면 실패(테스트용)
import {readFile,writeFile} from 'node:fs/promises';
import {PAGES,NOINDEX_FILES,LASTMOD,ROBOTS,renderBar,renderHead,renderNext,renderSidebar,renderSitemap} from '../lib/site-pages.js';
import {renderFaq,renderSources} from '../lib/quantum-content.js';

const root=new URL('../public/',import.meta.url);
const VER='10032';
const check=process.argv.includes('--check');
const changed=[];

const block=(name,html)=>`<!-- ${name}:start -->\n${html}\n<!-- ${name}:end -->`;
function upsert(s,name,html,insert){
  const re=new RegExp(`<!-- ${name}:start -->[\\s\\S]*?<!-- ${name}:end -->`);
  return re.test(s)?s.replace(re,()=>block(name,html)):insert(s,block(name,html));
}
const OLD_BACK=['<a class="back" href="/">← 블록 익스플로러</a>','<a class="back" href="/start.html">← 시작 안내</a>','<a href="/">관제로 돌아가기</a>'];

function transform(s,page){
  if(page.file!=='detail.html'){
    // 생성 블록 밖에 있는 예전 제목·설명·OG 태그는 지운다(중복 방지).
    {
      s=s.replace(/<!-- seo:start -->[\s\S]*?<!-- seo:end -->/,'\u0000SEO\u0000');
      s=s.replace(/\s*<title>[\s\S]*?<\/title>/,'').replace(/\s*<meta name="description"[^>]*>/g,'').replace(/\s*<link rel="canonical"[^>]*>/g,'')
        .replace(/\s*<meta (?:property="og:|name="twitter:)[^>]*>/g,'').replace(/\s*<meta name="theme-color"[^>]*>/g,'').replace(/\s*<meta name="robots" content="noindex"[^>]*>/g,'');
      s=s.includes('\u0000SEO\u0000')?s.replace('\u0000SEO\u0000',block('seo',renderHead(page))):s.replace(/(<meta name="viewport"[^>]*>)/,(m)=>`${m}\n${block('seo',renderHead(page))}`);
    }
  }
  if(page.bar){
    if(!s.includes('/site-bar.css'))s=s.replace('</head>',`<link rel="stylesheet" href="/site-bar.css?v=${VER}"></head>`);
    s=upsert(s,'site-bar',renderBar(page),(t,b)=>t.replace(/(<body[^>]*>)/,`$1\n${b}`));
    if(!/<main[^>]*\bid="main"/.test(s))s=s.replace(/<main(?![^>]*\bid=)/,'<main id="main"');
    const next=renderNext(page);
    if(next)s=upsert(s,'site-next',next,(t,b)=>t.replace(/<\/main>(?![\s\S]*<\/main>)/,`${b}\n</main>`));
    if(!s.includes('/site-bar.js'))s=s.replace('</body>',`<script src="/site-bar.js?v=${VER}" defer></script></body>`);
    for(const old of OLD_BACK)s=s.replace(old,'');
  }
  // FAQ·출처는 JSON-LD와 같은 데이터(lib/quantum-content.js)에서 만든다. 표식이 있는 페이지만.
  if(page.lang&&s.includes('<!-- q-faq:start -->'))s=upsert(s,'q-faq',renderFaq(page.lang),t=>t);
  if(page.lang&&s.includes('<!-- q-sources:start -->'))s=upsert(s,'q-sources',renderSources(page.lang),t=>t);
  if(['index.html','detail.html'].includes(page.file))s=upsert(s,'side-nav',renderSidebar(),(t,b)=>t.replace(/<nav(?: aria-label="주요 메뉴")?>[\s\S]*?<\/nav>/,b));
  return s;
}

async function update(file,fn){
  const url=new URL(file,root),before=await readFile(url,'utf8').catch(()=>''),after=fn(before);
  if(after!==before){changed.push(file);if(!check)await writeFile(url,after);}
}

for(const page of PAGES.filter(p=>p.file))await update(page.file,s=>transform(s,page));
await update('detail.html',s=>transform(s,{file:'detail.html'}));
for(const file of NOINDEX_FILES)await update(file,s=>/<meta name="robots"/.test(s)?s:s.replace(/(<meta name="viewport"[^>]*>|<head>)/,'$1<meta name="robots" content="noindex,nofollow">'));
await update('sitemap.xml',()=>renderSitemap(LASTMOD));
await update('robots.txt',()=>ROBOTS);

if(check&&changed.length){console.error(`갱신 필요: ${changed.join(', ')}  (node scripts/site-chrome.mjs)`);process.exit(1);}
console.log(changed.length?`${check?'확인':'갱신'}: ${changed.join(', ')}`:'변경 없음');
