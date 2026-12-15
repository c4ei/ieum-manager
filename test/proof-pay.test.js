import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {MONTHS,TOLERANCE_PERCENT,TOLERANCE_UNITS,USDT,formatUsdt,isTronAddress,orderView,payConfig,payNetworks,payUri,priceUnits,scanPolygon,scanTron} from '../lib/proof-pay.js';

const POLY='0x1111111111111111111111111111111111111111',TRON='TD5gsCwxykWsLN9aPrq2TAfNjByuZKYp4E';
const cfg=payConfig({IEUM_PAY_POLYGON_ADDRESS:POLY,IEUM_PAY_TRON_ADDRESS:TRON,IEUM_PAY_POLYGON_RPC:'http://rpc',IEUM_PAY_TRON_API:'http://tron/',IEUM_PAY_POLYGON_CONFIRMATIONS:'10',IEUM_PAY_POLYGON_SPAN:'100',IEUM_PAY_POLYGON_CHUNKS:'1'});
function memQuery(){const state={};return Object.assign(async(sql,params)=>{
  if(sql.startsWith('SELECT cursor'))return {rows:state[params[0]]===undefined?[]:[{cursor:state[params[0]]}]};
  if(sql.startsWith('INSERT INTO ieum_proof_pay_state')){state[params[0]]=params[1];return {rows:[]};}
  throw new Error(`unexpected ${sql}`);},{state});}

test('Tron address checksum and config',()=>{
  assert.ok(isTronAddress(TRON));assert.ok(isTronAddress(USDT.tron.contract));
  assert.equal(isTronAddress('TD5gsCwxykWsLN9aPrq2TAfNjByuZKYp4F'),false);assert.equal(isTronAddress('0xabc'),false);
  assert.deepEqual(payNetworks(cfg),['polygon','tron']);assert.equal(cfg.tron.api,'http://tron');
  assert.deepEqual(payNetworks(payConfig({IEUM_PAY_TRON_ADDRESS:'Tbad'})),[]);
});

test('prices and amounts',()=>{
  assert.equal(priceUnits('starter',1),19_000_000n);assert.equal(priceUnits('business',12),1_188_000_000n);
  assert.throws(()=>priceUnits('free',1));assert.throws(()=>priceUnits('enterprise',1));assert.throws(()=>priceUnits('nope',1));
  assert.equal(formatUsdt(19_006_000n),'19.006');assert.equal(formatUsdt(99_000_000n),'99');assert.deepEqual(MONTHS,[1,3,6,12]);
});

test('Polygon scan reads confirmed Transfer logs to the pay address and moves the cursor',async()=>{
  const calls=[],applied=[],query=memQuery();
  const fetchFn=async(url,{body})=>{const m=JSON.parse(body);calls.push(m);
    const result=m.method==='eth_blockNumber'?'0x3e8':[{address:USDT.polygon.contract,removed:false,topics:['0x',`0x${'0'.repeat(24)}${'aa'.repeat(20)}`,'0x'],data:'0x'+(19_006_000).toString(16).padStart(64,'0'),blockNumber:'0x3c0',transactionHash:'0xAB',logIndex:'0x2'},
      {address:'0xdead',removed:false,topics:['0x','0x','0x'],data:'0x1',blockNumber:'0x3c0',transactionHash:'0xcd',logIndex:'0x0'}];
    return {json:async()=>({jsonrpc:'2.0',id:1,result})};};
  const r=await scanPolygon({query,pool:null,cfg,fetchFn,apply:async(_,p)=>{applied.push(p);return {status:'paid'};}});
  assert.equal(r.from,790);assert.equal(r.to,889);assert.equal(query.state.polygon,'889');
  const filter=calls[1].params[0];assert.equal(filter.topics[2],'0x0000000000000000000000001111111111111111111111111111111111111111');assert.equal(filter.address,USDT.polygon.contract);
  assert.equal(applied.length,1);assert.equal(applied[0].amount,19_006_000n);assert.equal(applied[0].txHash,'0xab');assert.equal(applied[0].logIndex,2);
  const again=await scanPolygon({query,pool:null,cfg,fetchFn,apply:async()=>({})});assert.equal(again.from,890);assert.equal(again.to,989);
});

test('Polygon scan reads several small chunks and falls back to the next RPC',async()=>{
  const c=payConfig({IEUM_PAY_POLYGON_ADDRESS:POLY,IEUM_PAY_POLYGON_RPC:'http://bad, http://good',IEUM_PAY_POLYGON_CONFIRMATIONS:'10'});
  assert.deepEqual(c.polygon.rpcs,['http://bad','http://good']);assert.equal(c.polygon.span,50);assert.equal(c.polygon.maxChunks,8);
  assert.deepEqual(payConfig({}).polygon.rpcs,['https://polygon.drpc.org','https://1rpc.io/matic']);
  const query=memQuery(),ranges=[];
  const fetchFn=async(url,{body})=>{if(url==='http://bad')throw new Error('fetch failed');const m=JSON.parse(body);
    if(m.method==='eth_getLogs'){const f=parseInt(m.params[0].fromBlock,16),t=parseInt(m.params[0].toBlock,16);ranges.push([f,t]);
      if(t-f+1>50)return {json:async()=>({jsonrpc:'2.0',id:1,error:{message:'limited to 0 - 50 blocks range'}})};}
    return {json:async()=>({jsonrpc:'2.0',id:1,result:m.method==='eth_blockNumber'?'0x3e8':[]})};};
  const r=await scanPolygon({query,pool:null,cfg:c,fetchFn,apply:async()=>({})});
  assert.equal(r.from,790);assert.equal(r.to,990);assert.equal(r.behind,0);assert.equal(ranges.length,5);
  assert.deepEqual(ranges[0],[790,839]);assert.deepEqual(ranges[4],[990,990]);assert.equal(query.state.polygon,'990');
});

test('Tron scan keeps only USDT transfers to the pay address',async()=>{
  const applied=[],query=memQuery();let seen='';
  const data=[{transaction_id:'AA',token_info:{address:USDT.tron.contract},from:'Tx',to:TRON,type:'Transfer',value:'57062000',block_timestamp:5000},
    {transaction_id:'BB',token_info:{address:'Tother'},from:'Tx',to:TRON,type:'Transfer',value:'1',block_timestamp:6000},
    {transaction_id:'CC',token_info:{address:USDT.tron.contract},from:TRON,to:'Tsomeone',type:'Transfer',value:'1',block_timestamp:7000}];
  const fetchFn=async url=>{seen=url;return {ok:true,json:async()=>({success:true,data})};};
  await scanTron({query,pool:null,cfg,fetchFn,now:10_000,apply:async(_,p)=>{applied.push(p);return {status:'paid'};}});
  assert.match(seen,/only_to=true&only_confirmed=true/);assert.match(seen,/min_timestamp=-3590000/);
  assert.equal(applied.length,1);assert.equal(applied[0].amount,57_062_000n);assert.equal(applied[0].txHash,'aa');assert.equal(query.state.tron,'7000');
});

test('payment wiring: migration, server routes, compose env',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.59'",'/orders','scanProofPayments','/api/admin/proof/payments'])assert.ok(server.includes(s),s);
  const sql=await readFile(new URL('../db/migrate-1.0.0.59.sql',import.meta.url),'utf8');
  assert.match(sql,/UNIQUE INDEX IF NOT EXISTS ieum_proof_orders_pending_amount ON ieum_proof_orders\(network,amount_units\) WHERE status='pending'/);
  assert.match(sql,/PRIMARY KEY\(network,tx_hash,log_index\)/);
  const compose=await readFile(new URL('../docker-compose.yml',import.meta.url),'utf8');
  for(const k of ['IEUM_PAY_POLYGON_ADDRESS','IEUM_PAY_TRON_ADDRESS','IEUM_PAY_POLYGON_SPAN'])assert.ok(compose.includes(k),k);
});

test('wallet pay data: EIP-681 QR for Polygon, address for Tron, order view for balance orders',()=>{
  const row={id:'x',plan:'starter',months:1,network:'polygon',pay_to:POLY,amount_units:'19031400',price_units:'19000000',status:'pending'};
  assert.equal(payUri(row),`ethereum:${USDT.polygon.contract}@137/transfer?address=${POLY}&uint256=19031400`);
  assert.equal(payUri({...row,network:'tron',pay_to:TRON}),TRON);
  const v=orderView(row);assert.equal(v.amount,'19.0314');assert.equal(v.price,'19');assert.equal(v.amountUnits,'19031400');assert.equal(v.token,USDT.polygon.contract);
  const b=orderView({...row,network:'balance',pay_to:'',amount_units:'99000000',price_units:'99000000',status:'paid'});assert.equal(b.token,null);assert.equal(b.uri,'');assert.equal(b.txUrl,null);
  assert.equal(TOLERANCE_UNITS,2_000_000n);assert.equal(TOLERANCE_PERCENT,5n);
});

test('balance migration and routes are wired',async()=>{
  const sql=await readFile(new URL('../db/migrate-1.0.0.61.sql',import.meta.url),'utf8');
  for(const s of ['balance_units','ieum_proof_ledger','price_units',"CHECK(network IN ('polygon','tron','balance'))"])assert.ok(sql.includes(s),s);
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  for(const s of ["'1.0.0.61'",'/api/admin/proof/payments/assign','payWithBalance','/qr$/i'])assert.ok(server.includes(s),s);
});
