import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildTransparency,dailySeries,toIeum} from '../lib/transparency.js';
const E=n=>(BigInt(Math.round(n*1e6))*10n**12n).toString();

test('IEUM 표시는 소수 6자리까지, 뒤 0 제거',()=>{
  assert.equal(toIeum('2001000000000000001'),'2.001');assert.equal(toIeum('0'),'0');assert.equal(toIeum('250000000000000000'),'0.25');assert.equal(toIeum('-1500000000000000000'),'-1.5');
});

test('14일 시리즈는 KST 오늘로 끝나고 종류별로 더한다',()=>{
  const now=new Date('2026-11-30T16:00:00Z');// KST 12-01 01:00
  const s=dailySeries([{kind:'faucet',day:'2026-12-01',wei:E(2)},{kind:'checkin',day:'2026-12-01',wei:E(0.001)},{kind:'faucet',day:'2026-10-01',wei:E(9)},{kind:'unknown',day:'2026-12-01',wei:E(5)}],14,now);
  assert.equal(s.length,14);assert.equal(s.at(-1).day,'2026-12-01');assert.equal(s[0].day,'2026-11-18');
  assert.equal(s.at(-1).total,BigInt(E(2.001)));
});

test('단계·보조율·남은 기간 계산',()=>{
  const now=new Date('2026-11-30T03:00:00Z');
  const d=buildTransparency({now,minSampleWei:0n,wallets:{payout:{address:'0xp',wei:E(70)}},payouts:{faucet:{count:5,wei:E(10)},checkin:{count:3,wei:E(4)}},income:{names:{wei:E(2.8)},guilds:{count:1,wei:E(1)}},
    daily:[{kind:'faucet',day:'2026-11-30',wei:E(7)},{kind:'checkin',day:'2026-11-27',wei:E(7)}]});
  assert.equal(d.paidTotal,'14');assert.equal(d.incomeTotal,'3.8');assert.equal(d.coveragePct,27.14);assert.equal(d.stage,'보조금');
  assert.equal(d.last7Days,'14');assert.equal(d.avgDaily,'2');assert.equal(d.runwayDays,35);
  assert.equal(buildTransparency({payouts:{faucet:{wei:E(1)}},income:{names:{wei:E(1)}}}).stage,'초기');
  assert.equal(buildTransparency({payouts:{faucet:{wei:E(100)}},income:{names:{wei:E(100)}}}).stage,'자립');
  assert.equal(buildTransparency({}).stage,'시작 전');assert.equal(buildTransparency({}).runwayDays,null);
});

test('투명성 API는 공개 합계만 내보내고 연결돼 있다',async()=>{
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/pathname==='\/api\/transparency'/);assert.match(src,/pathname==='\/transparency'\?'transparency\.html'/);
  const fn=src.slice(src.indexOf('async function transparencyData'),src.indexOf('async function learnApi'));
  assert.doesNotMatch(fn,/SELECT (?:address|ip|created_ip|user_id)\b/);assert.match(fn,/60_000/);
  const html=await readFile(new URL('../public/transparency.html',import.meta.url),'utf8');assert.doesNotMatch(html,/style=|<script>[^<]/);
  const checkin=await readFile(new URL('../public/checkin.html',import.meta.url),'utf8');assert.doesNotMatch(checkin,/style=/);
});

test('유통량은 총발행 − 재단 − 잠김이고 재단은 ieum1 주소다',async()=>{
  const {circulatingWei,FOUNDATION_ADDRESS}=await import('../lib/supply.js');
  const live={Bal_All:'21070099997000000000000000',Bal_Foundation:'20999919543253291811763349',Bal_Lock_All:'0',Bal_Utong_All:'21070099997000000000000000'};
  assert.equal(circulatingWei(live),70180453746708188236651n);
  assert.equal(circulatingWei({...live,Bal_Lock_All:'180453746708188236651'}),70000000000000000000000n);
  assert.equal(circulatingWei({Bal_All:'10',Bal_Foundation:'20'}),0n);
  assert.equal(circulatingWei({Bal_Utong_All:'5'}),5n);
  assert.equal(FOUNDATION_ADDRESS,'ieum1qxz6nwxygaagc5s0pgn9xzrvmjkmsfcg2dj82n3erlhktw28j3zswm776y6');
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/balance\(FOUNDATION_ADDRESS\)/);assert.match(src,/circulatingWei\(supply\.result,vesting\?\.balance\)/);
  assert.equal(circulatingWei(live,'70000000000000000000000'),180453746708188236651n);
});
