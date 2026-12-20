import test from 'node:test';
import assert from 'node:assert/strict';
import {Interface,zeroPadValue} from 'ethers';
import {TRANSFER_TOPIC,classifyLog,indexReceiptLogs} from '../lib/token-index.js';

const pad=a=>zeroPadValue(a,32),A='0x00000000000000000000000000000000000000a1',B='0x00000000000000000000000000000000000000b2',T='0x0000000000000000000000000000000000000c0D';

test('Transfer 로그: topic 3개는 IEUM-20, 4개는 IEUM-721, 나머지는 무시',()=>{
  const ft=classifyLog({address:T,topics:[TRANSFER_TOPIC,pad(A),pad(B)],data:'0x'+(5n*10n**18n).toString(16).padStart(64,'0')});
  assert.deepEqual(ft,{standard:'IEUM-20',token:T.toLowerCase(),from:A,to:B,amount:(5n*10n**18n).toString(),tokenId:null});
  const nft=classifyLog({address:T,topics:[TRANSFER_TOPIC,pad('0x0000000000000000000000000000000000000000'),pad(B),'0x'+'7'.padStart(64,'0')],data:'0x'});
  assert.equal(nft.standard,'IEUM-721');assert.equal(nft.tokenId,'7');assert.equal(nft.from,'0x0000000000000000000000000000000000000000');
  assert.equal(classifyLog({address:T,topics:['0x'+'1'.repeat(64),pad(A),pad(B)],data:'0x'}),null);
  assert.equal(classifyLog({address:T,topics:[TRANSFER_TOPIC,pad(A),pad(B)],data:'0x01'}),null);
});

test('영수증 로그를 기록하고 토큰 정보를 읽는다(같은 토큰은 한 번만 조회)',async()=>{
  const meta=new Interface(['function name() view returns (string)','function symbol() view returns (string)','function decimals() view returns (uint8)','function totalSupply() view returns (uint256)']);
  let calls=0;const call=async(method,[{data}])=>{calls++;const f=meta.parseTransaction({data}).name;return meta.encodeFunctionResult(f,[{name:'이음코인',symbol:'IMC',decimals:18,totalSupply:1000n}[f]]);};
  const sql=[];const db={query:async(q,p)=>{sql.push([q.trim().slice(0,30),p]);return {rowCount:1};}};
  const log=i=>({address:T,topics:[TRANSFER_TOPIC,pad(A),pad(B)],data:'0x'+'1'.padStart(64,'0'),logIndex:'0x'+i.toString(16)});
  const n=await indexReceiptLogs(db,call,{transactionHash:'0xabc',logs:[log(0),log(1),{address:T,topics:[],data:'0x'}]},12);
  assert.equal(n,2);assert.equal(calls,4);
  const tok=sql.find(([q])=>q.startsWith('INSERT INTO tokens'))[1];assert.deepEqual(tok,[T.toLowerCase(),'IEUM-20','이음코인','IMC',18,'1000']);
  const tr=sql.filter(([q])=>q.startsWith('INSERT INTO token_transfers')).map(([,p])=>p[7]);assert.deepEqual(tr,[0,1]);
});
