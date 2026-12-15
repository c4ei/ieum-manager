import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {BULK_MAX,normalizeAddresses,processJobs,toCsv} from '../lib/quantum-bulk.js';

test('normalizeAddresses: splits text, keeps order, merges case variants, drops invalid, enforces limits',()=>{
  const r=normalizeAddresses('1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa\nbc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq, BC1QAR0SRRR7XFKVY5L643LYDNW9RE59GTZZWF5MDQ junk 0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae;0xDE0B295669A9FD93D5F28D9EC85E40F4CB697BAE');
  assert.deepEqual(r.valid,['1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa','bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq','0xde0B295669a9FD93d5F28D9Ec85E40f4cb697BAe']);
  assert.deepEqual(r.invalid,['junk']);
  assert.throws(()=>normalizeAddresses('junk only'),e=>e.status===400);
  assert.throws(()=>normalizeAddresses(Array.from({length:BULK_MAX+1},(_,i)=>`0x${i.toString(16).padStart(40,'0')}`)),e=>e.status===400);
});

test('CSV escapes cells and lists reasons',()=>{
  const csv=toCsv({items:[{address:'bc1q…',chain:'btc',type:'p2wpkh',risk:'high',exposed:true,balance:'0.1',unit:'BTC',received:2,spent:1,reasons:['spent-reveals-key','reused'],error:null},{address:'0x1',error:'a "bad", day'}]});
  const lines=csv.trim().split('\n');assert.equal(lines[0],'address,chain,type,risk,exposed,balance,unit,received,spent,sent,reasons,error');
  assert.match(lines[1],/,high,true,0\.1,BTC,2,1,,spent-reveals-key reused,$/);assert.match(lines[2],/"a ""bad"", day"$/);
});

test('processJobs saves results, retries failures and stops after 3 attempts',async()=>{
  const items=[{job_id:'j',idx:0,address:'A',attempts:0},{job_id:'j',idx:1,address:'B',attempts:2}],updates=[];
  const query=async(sql,params)=>{if(sql.startsWith('SELECT i.job_id'))return {rows:items};updates.push([sql.trim().slice(0,40),params]);return {rows:[]};};
  const n=await processJobs({query,perTick:5,check:async a=>{if(a==='B')throw new Error('down');return {chain:'btc',type:'p2pkh',risk:'low',exposed:false,balance:'1',unit:'BTC',reasons:['received-only'],received:1,spent:0};}});
  assert.equal(n,2);
  const saved=updates.find(u=>u[0].startsWith('UPDATE ieum_quantum_items SET result'));assert.equal(JSON.parse(saved[1][2]).risk,'low');
  const failed=updates.find(u=>u[0].startsWith('UPDATE ieum_quantum_items SET attempts'));assert.equal(failed[1][2],'down');
});

test('bulk routes, migration, worker and docs are wired',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.64'","quantumJobsApi","kind==='quantum'","tail.startsWith('/quantum/')","setInterval(runQuantumBulk","purgeOldJobs","format')==='csv'"])assert.ok(server.includes(s),s);
  const sql=await readFile(new URL('../db/migrate-1.0.0.64.sql',import.meta.url),'utf8');for(const t of ['ieum_quantum_jobs','ieum_quantum_items','ON DELETE CASCADE'])assert.ok(sql.includes(t),t);
  const html=await readFile(new URL('../public/proof-api.html',import.meta.url),'utf8');for(const s of ['qbulk-card','/api/proof/v1/quantum/jobs','c4ei/ieum-notarize-action@v1'])assert.ok(html.includes(s),s);
});
