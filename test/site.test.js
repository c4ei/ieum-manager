import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {PAGES,NOINDEX_FILES,crumbs,journey} from '../lib/site-pages.js';

const read=f=>readFile(new URL(`../public/${f}`,import.meta.url),'utf8');

test('생성 블록(상단 바·SEO·사이드 메뉴·sitemap)이 최신이다',()=>{
  execFileSync(process.execPath,[new URL('../scripts/site-chrome.mjs',import.meta.url).pathname,'--check'],{stdio:'pipe'});
});

test('공개 페이지마다 제목·설명·canonical 이 하나씩, 제목은 서로 다르다',async()=>{
  const titles=new Set();
  for(const p of PAGES.filter(x=>x.file)){
    const s=await read(p.file);
    assert.equal(s.match(/<title>/g)?.length,1,p.file);
    assert.equal(s.match(/<meta name="description"/g)?.length,1,p.file);
    assert.equal(s.match(/<link rel="canonical"/g)?.length,1,p.file);
    assert.ok(s.includes(`href="https://iem.aah.name${p.path}"`),p.file);
    assert.doesNotMatch(s,/noindex/,p.file);
    const t=s.match(/<title>([^<]*)/)[1];assert.ok(!titles.has(t),t);titles.add(t);
    assert.ok(p.desc.length>=30&&p.desc.length<=160,`${p.file} 설명 길이 ${p.desc.length}`);
  }
});

test('상단 바: 현재 위치·이전·전체 메뉴, 본문 건너뛰기',async()=>{
  for(const p of PAGES.filter(x=>x.bar)){
    const s=await read(p.file);
    assert.match(s,p.lang==='en'?/class="crumbs" aria-label="Breadcrumb"/:/class="crumbs" aria-label="현재 위치"/,p.file);
    assert.match(s,/aria-current="page"/,p.file);
    assert.match(s,/data-back/,p.file);
    assert.match(s,/<main id="main"/,p.file);
    assert.match(s,/\/site-bar\.js\?v=/,p.file);
  }
  assert.deepEqual(crumbs(PAGES.find(p=>p.path==='/buy.html')).map(c=>c.name),['홈','처음이라면','시작하기','AAH로 IEUM 구매하기'.split(' · ')[0]]);
  const j=journey(PAGES.find(p=>p.path==='/checkin'));assert.equal(j.prev.path,'/learn');assert.equal(j.next.path,'/names');
});

test('sitemap·robots·관리 페이지 noindex',async()=>{
  const map=await read('sitemap.xml');
  for(const p of PAGES.filter(x=>x.priority))assert.ok(map.includes(`<loc>https://iem.aah.name${p.path}</loc>`),p.path);
  const robots=await read('robots.txt');assert.match(robots,/Disallow: \/admin/);assert.match(robots,/Sitemap: https:\/\/iem\.aah\.name\/sitemap\.xml/);
  for(const f of NOINDEX_FILES)assert.match(await read(f),/<meta name="robots" content="noindex/,f);
});

test('메뉴의 모든 경로를 서버가 처리한다',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const p of PAGES.filter(x=>x.menu&&!x.external&&!x.path.includes('#')&&!x.path.endsWith('.html')&&x.path!=='/'))
    assert.ok(server.includes(`'${p.path}'`)||/explorer|transactions|accounts|nodes|validators/.test(p.path),p.path);
  const side=await read('index.html');for(const p of PAGES.filter(x=>x.menu))assert.ok(side.includes(`href="${p.path}"`),p.path);
});
