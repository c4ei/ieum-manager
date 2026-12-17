import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {REPORT_TIERS,reportPriceUnits,orderView} from '../lib/proof-pay.js';
import {buildReportPdf,fingerprintOf,sortItems,summarize} from '../lib/quantum-report.js';

const item=(risk,balance,unit='BTC',extra={})=>({address:`bc1q${risk}${balance}`,chain:'btc',type:'p2wpkh',risk,exposed:risk==='high',balance:String(balance),unit,reasons:['received-only'],error:null,...extra});

test('report price follows address-count tiers',()=>{
  assert.deepEqual(REPORT_TIERS.map(t=>t.usdt),[5,15,39]);
  assert.equal(reportPriceUnits(1),5_000_000n);assert.equal(reportPriceUnits(100),5_000_000n);
  assert.equal(reportPriceUnits(101),15_000_000n);assert.equal(reportPriceUnits(5000),39_000_000n);
  assert.equal(orderView({id:'o',plan:'qreport',months:1,network:'balance',pay_to:'',amount_units:5_000_000,price_units:5_000_000,status:'paid',job_id:'j'}).planName,'양자 위험 보고서');
});

test('items sort by risk then balance, failures last; summary counts and balance at risk',()=>{
  const items=[item('low',9),item('high',1),item('high',3),item('medium',2,'ETH'),{address:'0xbad',error:'down'},item('none',0)];
  assert.deepEqual(sortItems(items).map(i=>i.error?'err':`${i.risk}:${i.balance}`),['high:3','high:1','medium:2','low:9','none:0','err']);
  const s=summarize({items});
  assert.deepEqual(s.counts,{high:2,medium:1,low:1,none:1,unknown:0,error:1});
  assert.deepEqual(s.atRisk,{'high:BTC':4,'medium:ETH':2});
});

test('fingerprint is SHA-256 of the exact CSV text',()=>{
  assert.equal(fingerprintOf('abc'),'0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('PDF builds in both languages with and without notarization',async()=>{
  const items=Array.from({length:120},(_,i)=>item(['high','medium','low','none'][i%4],i/10));
  const view={id:'4f1c2d3e-0000-4000-8000-123456789abc',label:'점검',total:120,done:120,failed:0,createdAt:new Date().toISOString(),finishedAt:new Date().toISOString(),items};
  for(const [lang,cert] of [['ko',{url:'https://iem.aah.name/proof/cert?hash=0x00&batch=b',txHash:'0x11'}],['en',null]]){
    const pdf=await buildReportPdf({view,lang,fingerprint:fingerprintOf('x'),cert});
    assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
    assert.ok((pdf.toString('latin1').match(/\/Type \/Page\b/g)||[]).length>=4,'cover, table pages, verification page');
  }
});

test('report routes, payment branch, retention and docs are wired',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.67'","quantumReportApi","parts[2]==='report'","createReportOrder(pool,account","fingerprintOf('\\ufeff'+toCsv(view))","'content-type':'application/pdf'","json(res,402"])assert.ok(server.includes(s),s);
  const pay=await readFile(new URL('../lib/proof-pay.js',import.meta.url),'utf8');
  assert.ok(pay.includes("UPDATE ieum_quantum_jobs SET report_paid_at"));assert.ok(pay.includes("WHERE job_id=$1 AND status='pending' AND id<>$2"));assert.ok(pay.includes("report?'report':item?order.plan:'plan'"));
  const bulk=await readFile(new URL('../lib/quantum-bulk.js',import.meta.url),'utf8');assert.ok(bulk.includes('report_paid_at IS NULL OR'));
  const sql=await readFile(new URL('../db/migrate-1.0.0.67.sql',import.meta.url),'utf8');
  for(const t of ['job_id uuid','report_paid_at','ieum_quantum_reports',"'report'"])assert.ok(sql.includes(t),t);
  const html=await readFile(new URL('../public/proof-api.html',import.meta.url),'utf8');assert.ok(html.includes('/report?lang=en'));
});
