import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import solc from 'solc';
import {assess,bytecodeRisks,codeHash,sourceRisks,LIMITS} from '../lib/contract-review.js';
import {parse,toSolidity} from '../public/vendor/ieum-script.js';

const build=src=>{const o=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources:{'a.sol':{content:src}},settings:{evmVersion:'cancun',optimizer:{enabled:true,runs:200},outputSelection:{'*':{'*':['evm.bytecode.object','evm.deployedBytecode.object']}}}})));
  const errs=(o.errors||[]).filter(e=>e.severity==='error');if(errs.length)throw new Error(errs[0].message);return o.contracts['a.sol'];};
const fakeCall=({runtime,gas,revert})=>async m=>{if(revert)throw new Error('revert');return m==='eth_call'?runtime:'0x'+gas.toString(16);};

test('바이트코드: delegatecall·selfdestruct는 찾고, PUSH 데이터와 메타데이터는 건너뛴다',()=>{
  const c=build('pragma solidity ^0.8.24; contract A{ function k(address t) external { (bool ok,)=t.delegatecall(""); require(ok); } function d() external { selfdestruct(payable(msg.sender)); } } contract B{ uint public n; function f() external { n++; } }');
  assert.deepEqual(bytecodeRisks(c.A.evm.deployedBytecode.object).sort(),['delegatecall','selfdestruct']);
  assert.deepEqual(bytecodeRisks(c.B.evm.deployedBytecode.object),[]);
  assert.deepEqual(bytecodeRisks('0x7fff'+'ff'.repeat(31)+'00'),[]); // PUSH32 데이터 안의 0xff
});

test('소스 규칙: while·정해지지 않은 for·assembly, 이음 스크립트 반복 안 저장값 쓰기',()=>{
  assert.deepEqual(sourceRisks('contract B { function f(uint n) public { for(uint i=0;i<n;i++){} for(uint j=0;j<10;j++){} while(true){} } }','solidity').sort(),['loopBound','while']);
  assert.deepEqual(sourceRisks('contract C { // while(x)\n string s="assembly { }"; }','solidity'),[]);
  assert.deepEqual(sourceRisks('contract A {\n n: number\n public f() {\n for i in 0..100 {\n n += 1\n }\n }\n}','ieum',parse),['loopWrites']);
  assert.deepEqual(sourceRisks('contract A {\n n: number\n public f() {\n for i in 0..10 {\n n += 1\n }\n }\n}','ieum',parse),[]);
});

test('판정: 통과·가스 초과는 검토·시뮬레이션 실패는 불가·승인되면 통과',async()=>{
  const c=build('pragma solidity ^0.8.24; contract B{ uint public n; function f() external { n++; } }').B;
  const data='0x'+c.evm.bytecode.object,runtime='0x'+c.evm.deployedBytecode.object;
  assert.equal((await assess({call:fakeCall({runtime,gas:200000n}),data})).verdict,'ok');
  const big=await assess({call:fakeCall({runtime,gas:LIMITS.gas}),data});
  assert.equal(big.verdict,'review');assert.equal(big.reasons[0].code,'gas');assert.ok(big.reasons[0].fix);
  assert.equal((await assess({call:fakeCall({revert:true}),data})).verdict,'fail');
  const args='00'.repeat(32),hash=codeHash(c.evm.bytecode.object);
  const query=async()=>({rows:[{code_len:c.evm.bytecode.object.length/2,code_hash:hash}]});
  const ok=await assess({call:fakeCall({runtime,gas:LIMITS.gas}),query,data:data+args});
  assert.equal(ok.verdict,'ok');assert.equal(ok.approved,true);
  const src='contract X {\n n: number\n public f() {\n for i in 0..100 {\n n += 1\n }\n }\n}';
  assert.equal((await assess({call:fakeCall({runtime,gas:1n}),data,source:src,lang:'ieum',parse})).verdict,'review');
  assert.equal((await assess({call:fakeCall({runtime,gas:1n}),data,source:src,lang:'ieum',parse,trusted:new Set([src.trim()])})).verdict,'ok');
});

test('놀이터 템플릿은 바이트코드 위험 명령이 없다(GameItems 반복은 템플릿 원문이면 허용)',async()=>{
  for(const n of ['IeumToken','IeumBadge','GameItems','Escrow','MatchEscrow']){
    const src=await readFile(new URL(`../contracts/templates/${n}.sol`,import.meta.url),'utf8');
    assert.deepEqual(bytecodeRisks(build(src)[n].evm.deployedBytecode.object),[],n);
  }
  const piggy=toSolidity(await readFile(new URL('../contracts/templates/ScriptPiggy.ieum',import.meta.url),'utf8'));
  const c=build(piggy.solidity)[piggy.contracts[0].solName];assert.deepEqual(bytecodeRisks(c.evm.deployedBytecode.object),[]);
});

test('검토 라우트·결제·배포 막기가 연결되어 있다',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.74'","/api/contract-review/assess","reviewAccountApi(req,res,account,tail)","createReviewOrder(pool,account","deployGate(item.params","/api/admin/contract-reviews","'reviews-admin.html'","simGuard.acquire()"])assert.ok(server.includes(s),s);
  const pay=await readFile(new URL('../lib/proof-pay.js',import.meta.url),'utf8');
  for(const s of ["REVIEW_PLAN='creview'","ADVICE_PLAN='cadvice'","SET status='waiting',paid_at=now()","SET advice_status='waiting'"])assert.ok(pay.includes(s),s);
  const sql=await readFile(new URL('../db/migrate-1.0.0.74.sql',import.meta.url),'utf8');
  for(const s of ['ieum_contract_reviews','code_hash','review_id uuid',"WHERE status='approved'"])assert.ok(sql.includes(s),s);
  const dev=await readFile(new URL('../public/dev.js',import.meta.url),'utf8');
  assert.match(dev,/riskCheck\(data\);if\(v\.verdict!=='ok'\)/);
});

test('관리자 화면은 AAH 로그인 안내를 보여 준다(1.0.0.75)',async()=>{
  const nav=await readFile(new URL('../public/admin-nav.js',import.meta.url),'utf8');
  assert.ok(nav.includes("fetch('/api/session'")&&nav.includes('https://aah.name/auth/login?returnUrl='));
  for(const f of ['admin','funnel-admin','reviews-admin','vouchers-admin'])assert.match(await readFile(new URL(`../public/${f}.html`,import.meta.url),'utf8'),/admin-nav\.js\?v=10075/);
});

test('공증 화면·증명서에 존재 증명 안내가 있다(1.0.0.77)',async()=>{
  for(const f of ['proof','proof-api','proof-cert'])assert.match(await readFile(new URL(`../public/${f}.html`,import.meta.url),'utf8'),/공증인법에 따른 공증\(공증인의 인증·공정증서\)을 대신하지/);
});
