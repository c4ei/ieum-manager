import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {capGas,createSimGuard,simConfig} from '../lib/rpc-sim.js';

test('simConfig defaults and env overrides',()=>{
  assert.deepEqual(simConfig({}),{gas:8_000_000,perMinute:30,concurrency:2,perBatch:5,waitMs:3000});
  assert.equal(simConfig({IEUM_RPC_SIM_GAS:'100'}).gas,8_000_000,'below 21000 falls back');
  assert.equal(simConfig({IEUM_RPC_SIM_CONCURRENCY:'4',IEUM_RPC_SIM_WAIT_MS:'0'}).concurrency,4);
});

test('capGas fills or lowers gas and leaves other params alone',()=>{
  assert.deepEqual(capGas([{to:'0x1',data:'0x'},'latest'],8_000_000),[{to:'0x1',data:'0x',gas:'0x7a1200'},'latest']);
  assert.equal(capGas([{gas:'0x1c9c380'}],8_000_000)[0].gas,'0x7a1200');
  assert.equal(capGas([{gas:'0x5208'}],8_000_000)[0].gas,'0x5208');
  assert.equal(capGas([{gas:'junk'}],8_000_000)[0].gas,'0x7a1200');
  const original=[{to:'0x1'}];capGas(original,1e6);assert.equal(original[0].gas,undefined,'does not mutate input');
  assert.deepEqual(capGas([],1e6),[]);assert.deepEqual(capGas(null,1e6),[]);
});

test('per-IP limit resets after a minute',()=>{
  let t=0;const g=createSimGuard({...simConfig({}),perMinute:2},()=>t);
  assert.ok(g.allowIp('a'));assert.ok(g.allowIp('a'));assert.ok(!g.allowIp('a'));assert.ok(g.allowIp('b'));
  t=61_000;assert.ok(g.allowIp('a'));
});

test('concurrency: waits for a free slot, then gives up after waitMs',async()=>{
  const g=createSimGuard({...simConfig({}),concurrency:1,waitMs:50});
  const r1=await g.acquire();assert.ok(r1);assert.equal(g.running,1);
  const waiting=g.acquire();r1();const r2=await waiting;assert.ok(r2,'handed over');assert.equal(g.running,1);
  assert.equal(await g.acquire(),null,'times out while busy');
  r2();assert.equal(g.running,0);
  const none=createSimGuard({...simConfig({}),concurrency:1,waitMs:0});await none.acquire();assert.equal(await none.acquire(),null);
});

test('public /rpc uses the guard, and join page no longer mentions a testnet',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ['createSimGuard()','SIM_METHODS.has(item.method)','capGas(item.params,simGuard.cfg.gas)','simGuard.cfg.perBatch','finally{release();}'])assert.ok(server.includes(s),s);
  for(const f of ['../public/join.html','../lib/site-pages.js','../lib/telegram-bot.js']){const t=await readFile(new URL(f,import.meta.url),'utf8');assert.ok(!/테스트넷|21005|테스터/.test(t),f);}
});
