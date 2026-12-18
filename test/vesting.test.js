import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import solc from 'solc';
import {monthlySchedule,vestingContract,vestingInterface,vestingStatus} from '../lib/vesting.js';
import {addressLabel} from '../lib/supply.js';

test('재단 잠금 일정: 2027-03부터 매달 1일 0시(KST) 36회',()=>{
  const s=monthlySchedule('2027-03',36);
  assert.equal(s.length,36);
  assert.equal(new Date(Number(s[0])*1000).toISOString(),'2027-02-28T15:00:00.000Z');
  assert.equal(new Date(Number(s[10])*1000).toISOString(),'2027-12-31T15:00:00.000Z');
  assert.equal(new Date(Number(s[35])*1000).toISOString(),'2030-01-31T15:00:00.000Z');
  for(let i=1;i<s.length;i++)assert.ok(s[i]>s[i-1]);
  assert.throws(()=>monthlySchedule('2027-3',36));assert.throws(()=>monthlySchedule('2027-03',0));
});

test('재단 잠금 계약: 컴파일 결과가 소스와 같고 관리자 기능이 없다',async()=>{
  const src=await readFile(new URL('../contracts/IeumFoundationVesting.sol',import.meta.url),'utf8');
  const art=JSON.parse(await readFile(new URL('../contracts/IeumFoundationVesting.json',import.meta.url),'utf8'));
  const out=JSON.parse(solc.compile(JSON.stringify({language:'Solidity',sources:{'IeumFoundationVesting.sol':{content:src}},settings:{optimizer:{enabled:true,runs:200},evmVersion:'cancun',outputSelection:{'*':{'*':['evm.bytecode.object']}}}})));
  assert.equal('0x'+out.contracts['IeumFoundationVesting.sol'].IeumFoundationVesting.evm.bytecode.object,art.bytecode);
  const fns=art.abi.filter(x=>x.type==='function'&&x.stateMutability!=='view'&&x.stateMutability!=='pure').map(x=>x.name);
  assert.deepEqual(fns,['release']);
  assert.ok(!/owner|admin|setBeneficiary|selfdestruct|delegatecall/i.test(src.replace(/\/\/.*$/gm,'')));
});

test('재단 잠금 상태 조회와 이름표·유통량 기준',async()=>{
  const C='0x00000000000000000000000000000000000000c1';
  const t0=Math.floor(Date.now()/1000)+86400;const sched=[t0,t0+100,t0+200].map(BigInt);
  const call=async(method,params)=>{
    if(method==='eth_getBalance')return '0x'+(300n).toString(16);
    const {name}=vestingInterface.parseTransaction({data:params[0].data});
    const v={lockedAmount:[300n],released:[0n],totalAllocation:[300n],fullSchedule:[sched],beneficiary:['0x00000000000000000000000000000000000000b1']}[name];
    return vestingInterface.encodeFunctionResult(name,v);
  };
  const s=await vestingStatus(call,C);
  assert.equal(s.locked,'300');assert.equal(s.steps,3);assert.equal(s.next,t0);assert.equal(s.perStep,'100');
  assert.equal(await vestingStatus(async()=>{throw new Error('x')},C),null);
  assert.equal(await vestingStatus(call,null),null);
  assert.equal(addressLabel(C,C).role,'foundation-lock');assert.equal(addressLabel(C,''),null);
  const old=process.env.IEUM_FOUNDATION_VESTING;process.env.IEUM_FOUNDATION_VESTING='bad';assert.equal(vestingContract(),null);process.env.IEUM_FOUNDATION_VESTING=C.toUpperCase().replace('0X','0x');assert.equal(vestingContract(),C);
  if(old===undefined)delete process.env.IEUM_FOUNDATION_VESTING;else process.env.IEUM_FOUNDATION_VESTING=old;
});
