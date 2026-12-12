import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PAGES,renderMenu,ROBOTS} from '../lib/site-pages.js';
import {QUANTUM_FAQ} from '../lib/quantum-content.js';
import {createReleaseCache} from '../lib/dev-releases.js';
import {indexNowKey,injectVerification,verificationMeta} from '../lib/seo-verify.js';
import {buildPayload,DEFAULT_PATHS} from '../scripts/indexnow.mjs';

const read=f=>readFile(new URL(`../public/${f}`,import.meta.url),'utf8');
const NEW=['/quantum','/en/quantum','/dev/quickstart'];
const lds=html=>[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));

test('새 페이지가 양자내성 안내 메뉴·사이드바·sitemap 에 있다',async()=>{
  const menu=renderMenu(),side=await read('index.html'),map=await read('sitemap.xml');
  for(const path of NEW){
    assert.equal(PAGES.find(p=>p.path===path)?.group,'quantum',path);
    assert.ok(menu.includes(`href="${path}"`),path);
    assert.ok(side.includes(`href="${path}"`),path);
    assert.ok(map.includes(`<loc>https://iem.aah.name${path}</loc>`),path);
  }
  assert.match(map,/<lastmod>2026-12-08<\/lastmod>/);
  // 외부 안내(aah.name)는 메뉴에만, sitemap 에는 넣지 않는다
  assert.ok(menu.includes('href="https://aah.name/ieum/quantum-safe" rel="noopener" target="_blank"'));
  assert.ok(!map.includes('aah.name/ieum'));
});

test('한·영 hreflang 쌍이 서로를 가리키고 canonical 은 자기 주소다',async()=>{
  for(const [file,self] of [['quantum.html','/quantum'],['en-quantum.html','/en/quantum']]){
    const s=await read(file);
    assert.ok(s.includes(`<link rel="canonical" href="https://iem.aah.name${self}">`),file);
    assert.ok(s.includes('<link rel="alternate" hreflang="ko" href="https://iem.aah.name/quantum">'),file);
    assert.ok(s.includes('<link rel="alternate" hreflang="en" href="https://iem.aah.name/en/quantum">'),file);
    assert.ok(s.includes('<link rel="alternate" hreflang="x-default" href="https://iem.aah.name/quantum">'),file);
  }
  const map=await read('sitemap.xml');
  assert.match(map,/xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);
  for(const loc of ['/quantum','/en/quantum']){
    const entry=map.split('<url>').find(u=>u.includes(`<loc>https://iem.aah.name${loc}</loc>`));
    assert.match(entry,/hreflang="ko" href="https:\/\/iem\.aah\.name\/quantum"/);
    assert.match(entry,/hreflang="en" href="https:\/\/iem\.aah\.name\/en\/quantum"/);
  }
  assert.match(await read('en-quantum.html'),/^<!doctype html><html lang="en">/);
});

test('모든 공개 페이지의 JSON-LD 가 파싱되고, 양자 페이지는 필요한 유형을 모두 가진다',async()=>{
  for(const f of (await readdir(new URL('../public/',import.meta.url))).filter(f=>f.endsWith('.html')))lds(await read(f));
  for(const [file,lang] of [['quantum.html','ko'],['en-quantum.html','en']]){
    const s=await read(file),list=lds(s),types=list.map(x=>x['@type']);
    for(const t of ['BreadcrumbList','TechArticle','FAQPage','SoftwareSourceCode'])assert.ok(types.includes(t),`${file} ${t}`);
    const article=list.find(x=>x['@type']==='TechArticle');
    assert.ok(article.datePublished&&article.dateModified&&article.about.length,file);
    const faq=list.find(x=>x['@type']==='FAQPage');
    assert.equal(faq.mainEntity.length,QUANTUM_FAQ[lang].length);
    assert.ok(faq.mainEntity.length>=5&&faq.mainEntity.length<=7);
    for(const q of QUANTUM_FAQ[lang])assert.ok(s.includes(`<summary>${q.q}</summary>`),q.q);
    const code=list.find(x=>x['@type']==='SoftwareSourceCode');
    assert.equal(code.codeRepository,'https://github.com/c4ei/ieum-chain');assert.equal(code.programmingLanguage,'Rust');
    assert.match(s,/og:image" content="https:\/\/iem\.aah\.name\/og-quantum\.png"/);
    assert.match(s,/class="q-note"/,'투자 유의 문구');
    assert.match(s,/research\.google\/blog/,'출처');
  }
});

test('영어 페이지에 한국어가 남지 않는다(한국어 전환 링크 제외)',async()=>{
  const s=(await read('en-quantum.html')).replace(/<[^>]*\blang="ko"[^>]*>[^<]*<\/a>/g,'');
  const hangul=s.match(/[ㄱ-ㆎ가-힣]+/g);
  assert.equal(hangul,null,String(hangul));
});

test('공개 페이지의 내부 링크가 깨지지 않는다',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  const files=new Set(await readdir(new URL('../public/',import.meta.url)));
  const known=new Set([...PAGES.map(p=>p.path),'/explorer','/transactions','/accounts','/nodes','/validators','/admin']);
  const ok=p=>known.has(p)||files.has(p.slice(1))||server.includes(`'${p}'`)||/^\/(?:tx|address|block)\//.test(p);
  const bad=[];
  for(const page of PAGES.filter(p=>p.file)){
    const s=await read(page.file);
    for(const m of s.matchAll(/href="(\/[^"#?]*)/g)){const p=m[1]||'/';if(!p.startsWith('//')&&!ok(p))bad.push(`${page.file} → ${p}`);}
  }
  assert.deepEqual(bad,[]);
});

test('서버가 새 경로·릴리스 API·IndexNow 키 경로를 처리한다',async()=>{
  const s=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(s,/pathname==='\/quantum'\?'quantum\.html'/);
  assert.match(s,/pathname==='\/en\/quantum'\?'en-quantum\.html'/);
  assert.match(s,/pathname==='\/dev\/quickstart'\?'quickstart\.html'/);
  assert.match(s,/url\.pathname==='\/api\/dev\/releases'/);
  assert.match(s,/url\.pathname===`\/\$\{key\}\.txt`/);
});

test('연결: 홈 버튼 3개, /dev → 빠른 시작, 빠른 시작 맨 위 → /quantum, start·learn·백서 링크',async()=>{
  const home=await read('index.html');
  const shield=home.match(/<section class="pq-shield"[\s\S]*?<\/section>/)[0];
  assert.equal(shield.match(/<div class="pq-actions">([\s\S]*?)<\/div>/)[1].match(/<a /g).length,3);
  for(const h of ['/quantum','https://github.com/c4ei/ieum-wallet/releases/tag/wallet-light-latest','/dev/quickstart'])assert.ok(shield.includes(`href="${h}"`),h);
  assert.ok(home.match(/<footer>[\s\S]*<\/footer>/)[0].includes('https://irpca.aah.name/api-key/apply'));
  assert.ok((await read('dev.html')).includes('href="/dev/quickstart"'));
  const qs=await read('quickstart.html');
  assert.ok(qs.indexOf('href="/quantum"')<qs.indexOf('id="source"'));
  for(const f of ['start.html','learn.html','whitepaper.html'])assert.ok((await read(f)).includes('href="/quantum"')||f==='whitepaper.html',f);
  assert.ok((await read('whitepaper.html')).includes('href="/en/quantum"'));
  for(const lang of ['en','ja','zh','ru']){const dict=await read(`i18n/${lang}.js`);for(const k of ['양자 위협 자세히','ieum{n} 지갑 만들기','개발자 시작하기','RPC API 키 신청'])assert.ok(dict.includes(`${JSON.stringify(k)}:`),`${lang} ${k}`);}
});

test('빠른 시작의 명령은 README 기준 값만 쓴다',async()=>{
  const s=await read('quickstart.html');
  for(const cmd of ['cargo build --release --locked','./target/release/ieum-chain','.\\target\\release\\ieum-chain.exe server','127.0.0.1:8989','UDP 7001','node verify','node init --new','LocalPort 7001'])assert.ok(s.includes(cmd),cmd);
  for(const m of ['eth_blockNumber','eth_getBalance','ieum_getTransfers','X-API-Key','fetch('])assert.ok(s.includes(m),m);
});

test('robots: 검색 허용 유지, /admin·/api 차단, AI 검색봇 2종만 따로 허용',async()=>{
  assert.match(ROBOTS,/User-agent: \*\nAllow: \/\nDisallow: \/admin\nDisallow: \/api\//);
  const group=ROBOTS.split('\n\n').find(g=>g.includes('OAI-SearchBot'));
  assert.match(group,/User-agent: OAI-SearchBot\nUser-agent: PerplexityBot\n/);
  assert.match(group,/Content-Signal: search=yes,ai-input=yes,ai-train=no/);
  assert.match(group,/Allow: \/\nDisallow: \/admin\nDisallow: \/api\//);
  assert.doesNotMatch(ROBOTS,/GPTBot|ClaudeBot|Google-Extended|CCBot/,'학습용 봇은 허용 목록에 넣지 않는다');
  assert.equal(await read('robots.txt'),ROBOTS);
});

test('릴리스 캐시: 성공은 캐시, 실패는 null, Manager는 운영 버전',async()=>{
  let calls=0,t=0;
  const fetchImpl=async url=>{calls++;if(url.includes('ieum-wallet'))return {ok:false};return {ok:true,json:async()=>({tag_name:'v1.0.31.0',published_at:'2026-12-01T00:00:00Z'})};};
  const c=createReleaseCache({fetchImpl,now:()=>t,managerVersion:'1.0.0.44'});
  const a=await c.get();
  assert.equal(a.chain.tag,'v1.0.31.0');assert.equal(a.chain.url,'https://github.com/c4ei/ieum-chain/releases/tag/v1.0.31.0');
  assert.equal(a.wallet,null);assert.equal(a.manager.tag,'v1.0.0.44');
  await c.get();assert.equal(calls,2,'실패가 있어도 짧게 캐시');
  t+=11*60_000;await c.get();assert.equal(calls,4);
  const bad=createReleaseCache({fetchImpl:async()=>({ok:true,json:async()=>({tag_name:'<script>'})})});
  assert.equal((await bad.get()).chain,null);
  const down=createReleaseCache({fetchImpl:async()=>{throw new Error('offline');}});
  assert.deepEqual(await down.get(),{chain:null,wallet:null,manager:null});
});

test('검증 메타: 값이 있을 때만, 안전한 값만 head 에 넣는다',()=>{
  assert.equal(verificationMeta({}),'');
  const meta=verificationMeta({GOOGLE_SITE_VERIFICATION:'abcDEF_123-x',BING_SITE_VERIFICATION:'0123456789ABCDEF',NAVER_SITE_VERIFICATION:'"><script>'});
  assert.equal(meta,'<meta name="google-site-verification" content="abcDEF_123-x"><meta name="msvalidate.01" content="0123456789ABCDEF">');
  assert.equal(injectVerification('<head></head>',meta),`<head>${meta}</head>`);
  assert.equal(injectVerification('<head></head>',''),'<head></head>');
  assert.equal(indexNowKey({INDEXNOW_KEY:'short'}),'');
  assert.equal(indexNowKey({INDEXNOW_KEY:'a1b2c3d4e5f6a7b8'}),'a1b2c3d4e5f6a7b8');
  assert.equal(indexNowKey({INDEXNOW_KEY:'../etc/passwd'}),'');
});

test('IndexNow 요청 본문',()=>{
  const p=buildPayload('a1b2c3d4e5f6a7b8',DEFAULT_PATHS);
  assert.equal(p.host,'iem.aah.name');assert.equal(p.keyLocation,'https://iem.aah.name/a1b2c3d4e5f6a7b8.txt');
  assert.ok(p.urlList.includes('https://iem.aah.name/quantum')&&p.urlList.includes('https://iem.aah.name/en/quantum'));
  assert.throws(()=>buildPayload('a1b2c3d4e5f6a7b8',['https://evil.example/']));
});
