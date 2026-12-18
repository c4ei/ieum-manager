import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');

test('long dashboard lists use 15-row pagination controls',async()=>{
  const [html,app]=await Promise.all([read('../public/index.html'),read('../public/app.js')]);
  for(const id of ['top-pages','account-pages','flow-pages'])assert.match(html,new RegExp(`id="${id}"`));
  assert.match(app,/listPageSize=15/);
  for(const kind of ['top','account','flow'])assert.ok(app.includes(`pageItems('${kind}'`));
});

test('dark theme keeps visited links readable',async()=>{
  const css=await read('../public/styles.css');
  assert.match(css,/a,a:visited\{color:#7debc1/);
  assert.match(css,/a:hover,a:focus-visible\{color:#b8ffdc/);
});

test('address details explain genesis allocations and reject non-address identifiers',async()=>{
  const detail=await read('../public/detail.js');
  assert.match(detail,/제네시스 배정 · 일반 거래 없음/);
  assert.match(detail,/IEUM 주소는 0x로 시작하는 40자리 또는 ieum1로 시작하는 64자 계정 주소/);
});

test('탐색기 공급 구조: 최대 발행량 = 재단 + 이월 + 노드 보상이고 백서 숫자와 같으며, 재단 주소는 "재단"으로 표시한다',async()=>{
  const {SUPPLY_PLAN,FOUNDATION_ADDRESS,addressLabel}=await import('../lib/supply.js');
  const milli=v=>BigInt(Math.round(Number(v)*1000));
  assert.equal(milli(SUPPLY_PLAN.foundation)+milli(SUPPLY_PLAN.carried)+milli(SUPPLY_PLAN.nodeRewards),milli(SUPPLY_PLAN.max));
  const wp=await read('../public/whitepaper.html');
  for(const v of ['210,000,000','21,000,000','188,929,900.003','70,099.997',FOUNDATION_ADDRESS])assert.ok(wp.includes(v),v);
  assert.equal(addressLabel(FOUNDATION_ADDRESS.toUpperCase().replace('IEUM1','ieum1').toLowerCase())?.role,'foundation');
  assert.equal(addressLabel('0x0000000000000000000000000000000000000000'),null);
  const app=await read('../public/app.js');
  assert.ok(app.includes('function statusBadge')&&app.includes('function renderSupply'));
  assert.ok(!/테스트넷|절대 안전/.test(app));
});
