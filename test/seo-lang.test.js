import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {QUANTUM_FAQ} from '../lib/quantum-content.js';
import {QC_FAQ} from '../lib/quantum-check-faq.js';
import {GO_TARGETS} from '../lib/funnel.js';
import {shareMeta} from '../lib/quantum-check.js';

const read=f=>readFile(new URL(`../public/${f}`,import.meta.url),'utf8');
const lds=html=>[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
const SETS=[['quantum',{ko:'/quantum',en:'/en/quantum',ja:'/ja/quantum',zh:'/zh/quantum'}],['quantum-check',{ko:'/quantum/check',en:'/en/quantum/check',ja:'/ja/quantum/check',zh:'/zh/quantum/check'}]];
const fileOf=(base,l)=>l==='ko'?`${base}.html`:`${l}-${base}.html`;

test('양자 안내·확인기: 네 언어 페이지가 서로 hreflang 으로 잇고 canonical 은 자기 주소',async()=>{
  for(const [base,paths] of SETS)for(const l of Object.keys(paths)){
    const s=await read(fileOf(base,l));
    assert.match(s,new RegExp(`^<!doctype html><html lang="${l}">`),fileOf(base,l));
    assert.ok(s.includes(`<link rel="canonical" href="https://iem.aah.name${paths[l]}">`),fileOf(base,l));
    for(const [k,p] of Object.entries(paths))assert.ok(s.includes(`<link rel="alternate" hreflang="${k}" href="https://iem.aah.name${p}">`),`${fileOf(base,l)} ${k}`);
    assert.ok(s.includes('hreflang="x-default" href="https://iem.aah.name'+paths.ko+'"'));
  }
  const map=await read('sitemap.xml');
  for(const p of ['/ja/quantum','/zh/quantum','/ja/quantum/check','/zh/quantum/check'])assert.ok(map.includes(`<loc>https://iem.aah.name${p}</loc>`),p);
});

test('일·중 페이지: 한글이 섞이지 않고(언어 링크 제외) FAQ 본문과 FAQPage 가 같은 문장',async()=>{
  for(const l of ['ja','zh']){
    for(const [base,faq] of [['quantum',QUANTUM_FAQ[l]],['quantum-check',QC_FAQ[l]]]){
      const s=await read(fileOf(base,l)),body=s.replace(/<a [^>]*\blang="ko"[^>]*>[^<]*<\/a>/g,'');
      assert.doesNotMatch(body,/[가-힣]/,fileOf(base,l));
      const ld=lds(s).find(x=>x['@type']==='FAQPage');
      assert.equal(ld.inLanguage,l);assert.equal(ld.mainEntity.length,faq.length);
      for(const f of faq)assert.ok(s.includes(`<summary>${f.q}</summary>`),f.q);
    }
  }
  assert.equal(QC_FAQ.ja.length,QC_FAQ.en.length);assert.equal(QUANTUM_FAQ.zh.length,QUANTUM_FAQ.en.length);
});

test('라우트·짧은 링크·공유 미리보기·확인기 문구가 일·중을 안다',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const [p,f] of [['/ja/quantum','ja-quantum.html'],['/zh/quantum','zh-quantum.html'],['/ja/quantum/check','ja-quantum-check.html'],['/zh/quantum/check','zh-quantum-check.html']])assert.ok(server.includes(`pathname==='${p}'?'${f}'`),p);
  assert.equal(GO_TARGETS['ja-check'],'/ja/quantum/check');assert.equal(GO_TARGETS['zh-check'],'/zh/quantum/check');
  const html='<meta property="og:title" content="x"><meta property="og:description" content="y">';
  assert.match(shareMeta(html,'ja','high'),/量子リスク: 高い/);assert.match(shareMeta(html,'zh','low'),/量子风险: 低/);
  const js=await read('quantum-check.js');assert.match(js,/const T=LANG==='ja'\?TJ:LANG==='zh'\?TZ:/);
});
