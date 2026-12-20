import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {id,isAddress} from 'ethers';
import {BATCH_SCHEMA,MAX_BATCH,PLANS,attestData,effectiveQuota,hashKey,merkle,monthKey,newApiKey,normalizeHashes,planOf,readApiKey,schemaFor,subjectOf,verifyPath} from '../lib/proof-service.js';
import {FILE_SCHEMA,attestInterface} from '../lib/attest.js';

const H=n=>id(`file-${n}`);

test('normalizeHashes lowercases, dedupes, trims labels and rejects bad input',()=>{
  const out=normalizeHashes([H(1).toUpperCase().replace('0X','0x'),{hash:H(1)},{hash:H(2),label:'x'.repeat(200)}]);
  assert.equal(out.length,2);assert.equal(out[0].hash,H(1));assert.equal(out[1].label.length,120);
  assert.throws(()=>normalizeHashes([]));assert.throws(()=>normalizeHashes(['0x12']));
  assert.throws(()=>normalizeHashes([`0x${'0'.repeat(64)}`]));
  assert.throws(()=>normalizeHashes(Array.from({length:MAX_BATCH+1},(_,i)=>H(i))));
});

test('merkle paths verify every leaf, including odd counts',()=>{
  for(const n of [1,2,3,5,8]){
    const leaves=Array.from({length:n},(_,i)=>H(i));const {root,paths}=merkle(leaves);
    if(n===1)assert.equal(root,leaves[0]);
    leaves.forEach((leaf,i)=>assert.ok(verifyPath(leaf,paths[i],root),`n=${n} i=${i}`));
    assert.equal(verifyPath(H(99),paths[0],root),false);
  }
});

test('schema, subject and attest call data',()=>{
  assert.equal(schemaFor(1),FILE_SCHEMA);assert.equal(schemaFor(2),BATCH_SCHEMA);
  const s=subjectOf('acc-1');assert.ok(isAddress(s));assert.equal(s,subjectOf('acc-1'));assert.notEqual(s,subjectOf('acc-2'));
  const tx=attestInterface.parseTransaction({data:attestData(BATCH_SCHEMA,s,H(1))});
  assert.equal(tx.name,'attest');assert.equal(tx.args[2],H(1));
});

test('plans, quota fallback and KST month',()=>{
  assert.deepEqual(PLANS.map(p=>p.id),['free','starter','business','enterprise']);
  assert.equal(planOf('nope').id,'free');assert.equal(planOf('free').monthlyQuota,100);
  assert.equal(effectiveQuota({plan:'starter',monthly_quota:2000,plan_until:'2000-01-01'}),100);
  assert.equal(effectiveQuota({plan:'starter',monthly_quota:2000,plan_until:null}),2000);
  assert.equal(monthKey(new Date('2026-11-30T15:30:00Z')),'2026-12');
});

test('API keys are stored as hashes and read from headers',()=>{
  const {key,hash,prefix}=newApiKey();assert.match(key,/^ipk_/);assert.equal(hash,hashKey(key));assert.match(hash,/^[0-9a-f]{64}$/);assert.ok(key.startsWith(prefix));
  assert.equal(readApiKey({headers:{'x-api-key':key}}),key);
  assert.equal(readApiKey({headers:{authorization:`Bearer ${key}`}}),key);
  assert.equal(readApiKey({headers:{'x-api-key':'sk_other'}}),'');
});

test('proof API pages, routes and migration are wired',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.58'","/api/proof/v1/","/api/proof/account","sweepProofBatches","proof-cert.html"])assert.ok(server.includes(s),s);
  const sql=await readFile(new URL('../db/migrate-1.0.0.58.sql',import.meta.url),'utf8');
  for(const t of ['ieum_proof_accounts','ieum_proof_keys','ieum_proof_batches','ieum_proof_items','ieum_proof_usage'])assert.ok(sql.includes(t),t);
  for(const f of ['proof-api.html','proof-cert.html']){const html=await readFile(new URL(`../public/${f}`,import.meta.url),'utf8');assert.match(html,/i18n\.js\?v=/);}
  const cert=await readFile(new URL('../public/proof-cert.html',import.meta.url),'utf8');assert.match(cert,/noindex/);
});

test('공증 API 화면은 탭 7개로 나뉘고 예전 #링크 대상도 남아 있다',async()=>{
  const html=await readFile(new URL('../public/proof-api.html',import.meta.url),'utf8');
  const tabs=['overview','account','billing','notarize','quantum','review','docs'];
  for(const t of tabs){assert.ok(html.includes(`id="tab-${t}"`),t);assert.ok(html.includes(`id="panel-${t}"`),t);}
  for(const id of ['review-card','qwatch-card','pay-card','pay-order','account-card','batch-card','qbulk-card'])assert.ok(html.includes(`id="${id}"`),id);
  assert.match(html,/<script src="\/proof-tabs\.js\?v=\d+" defer><\/script>/);
  const js=await readFile(new URL('../public/proof-tabs.js',import.meta.url),'utf8');
  assert.ok(js.includes('window.ieumProofTab'));assert.ok(!/innerHTML/.test(js));
});

test('지갑 없이 무료 공증: IP당 한 달 1건(그 달 마지막 날로 기록), 화면에 무료 버튼과 웹 지갑 방식(접힘)',async()=>{
  const {monthlyLimits,kstMonthEnd,consumeMonthly}=await import('../lib/ip-limits.js');
  assert.equal(monthlyLimits({})['free-proof'],1);assert.equal(monthlyLimits({IEUM_FREE_PROOF_PER_IP_MONTH:'2'})['free-proof'],2);
  assert.equal(kstMonthEnd(Date.parse('2026-12-20T03:00:00Z')),'2026-12-31');assert.equal(kstMonthEnd(Date.parse('2027-02-28T16:00:00Z')),'2027-03-31');assert.equal(kstMonthEnd(Date.parse('2028-02-10T00:00:00Z')),'2028-02-29');
  let n=0;const q=async(sql,p)=>{assert.equal(p[1],'free-proof:month');return {rows:[{count:++n}]};};
  assert.equal((await consumeMonthly(q,'1.2.3.4','free-proof',1)).allowed,true);assert.equal((await consumeMonthly(q,'1.2.3.4','free-proof',1)).allowed,false);
  const html=await readFile(new URL('../public/proof.html',import.meta.url),'utf8');
  assert.ok(html.includes('id="free-notarize"'));assert.match(html,/<details class="wallet-way">[\s\S]*id="notarize"/);
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/url\.pathname==='\/api\/proof\/free'/);assert.match(src,/consumeMonthly\(query,requestIp\(req\),'free-proof'/);assert.match(src,/system:free-proof/);
});
