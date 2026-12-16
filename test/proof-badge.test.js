import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {badgeSvg,badgeDate,badgeSnippets,badgeLang} from '../lib/proof-badge.js';

const H='0x'+'ab'.repeat(32);

test('배지 SVG: 공증됨은 날짜·초록, 없으면 기록 없음·회색, 언어는 정해진 것만',()=>{
  const ok=badgeSvg({date:'2026-12-16'});
  assert.match(ok,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);assert.ok(ok.includes('IEUM notarized: ✓ 2026-12-16'));assert.ok(ok.includes('#1f8f5f'));
  const none=badgeSvg({date:null,lang:'ko'});assert.ok(none.includes('IEUM 공증: 기록 없음'));assert.ok(none.includes('#8a8f98'));
  assert.equal(badgeLang('<x>'),'en');assert.ok(!badgeSvg({date:'<script>',lang:'<x>'}).includes('<script>'));
  assert.doesNotMatch(ok,/<script|on\w+=/);
});

test('배지 날짜: 묶음 공증(DB)이 먼저, 없으면 취소되지 않은 체인 기록',async()=>{
  const db=at=>async()=>({rows:[{at}]});
  assert.equal(await badgeDate({query:db('2026-12-10T03:00:00Z'),hash:H}),'2026-12-10');
  const chain=async()=>({items:[{time:'2026-12-12T01:00:00.000Z',revokedAt:'2026-12-13T00:00:00.000Z'},{time:'2026-12-14T01:00:00.000Z',revokedAt:null}]});
  assert.equal(await badgeDate({query:db(null),hash:H,onChain:chain}),'2026-12-14');
  assert.equal(await badgeDate({query:db(null),hash:H,onChain:async()=>({items:[]})}),null);
  assert.equal(await badgeDate({query:db(null),hash:H}),null);
});

test('배지 코드: 증명서로 잇고 출처 badge 로 센다',()=>{
  const s=badgeSnippets(H);
  assert.equal(s.markdown,`[![IEUM notarized](https://iem.aah.name/badge/${H}.svg)](https://iem.aah.name/proof/cert?hash=${H}&utm_source=badge)`);
  assert.ok(badgeSnippets(H,'ko').html.includes(`/badge/${H}.svg?lang=ko`));
});

test('배지 연결: 서버 경로·증명서 화면',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.ok(server.includes("if(url.pathname.startsWith('/badge/'))return await badgeRoute(req,res,url);"));
  assert.ok(server.includes("'content-type':'image/svg+xml; charset=utf-8'"));
  assert.ok(server.includes("res.setHeader('cross-origin-resource-policy','cross-origin');"));
  const html=await readFile(new URL('../public/proof-cert.html',import.meta.url),'utf8'),js=await readFile(new URL('../public/proof-cert.js',import.meta.url),'utf8');
  for(const id of ['badge-box','badge-img','badge-md','badge-html'])assert.ok(html.includes(`id="${id}"`),id);
  assert.match(js,/utm_source=badge/);assert.match(js,/if\(ok&&!item\.revokedAt\)showBadge\(\)/);
});
