import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Wallet} from 'ethers';
import {checkClaim,claimMessage,parseSnapshot} from '../lib/aah-migration.js';
import {ml_dsa44} from '@noble/post-quantum/ml-dsa.js';
import {pqAddress} from '../lib/pq-payout.js';

const holder=Wallet.createRandom(),other=Wallet.createRandom();
const ieum=pqAddress(ml_dsa44.keygen(new Uint8Array(32).fill(7)).publicKey);
const snap=parseSnapshot({chainId:21133,height:15811651,deadline:'2027-01-31T23:59:59+09:00',
  holders:{[holder.address]:'5000000000000000000','0x82070c70636415b378ef52ac505ac4cd502984f1':'1'},
  excluded:{'0x82070c70636415b378ef52ac505ac4cd502984f1':'재단'}});
const sign=async(w,ieumAddress=ieum)=>w.signMessage(claimMessage({aahAddress:holder.address,ieumAddress,height:snap.height}));
const now=new Date('2026-12-20T00:00:00Z');

test('snapshot drops excluded addresses and sums holders',()=>{
  assert.equal(snap.holders.size,1);assert.equal(snap.total,5n*10n**18n);
  assert.throws(()=>parseSnapshot({chainId:21004,height:1}),/21133/);
});
test('claim message is fixed text with lowercase AAH address',()=>{
  const m=claimMessage({aahAddress:'0xABCDEF0000000000000000000000000000000001',ieumAddress:ieum,height:7});
  assert.match(m,/^IEUM AAH 이관 청구\nAAH 주소: 0xabcdef0000000000000000000000000000000001\nIEUM 주소: ieum1/);assert.match(m,/1 AAH = 1 IEUM$/);
});
test('valid signature from the holder passes with 1:1 amount',async()=>{
  const c=checkClaim(snap,{aahAddress:holder.address,ieumAddress:ieum,signature:await sign(holder)},now);
  assert.equal(c.amountWei,5n*10n**18n);assert.equal(c.aahAddress,holder.address.toLowerCase());
});
test('rejects other signer, 0x recipient, excluded, unknown and late claims',async()=>{
  assert.throws(()=>checkClaim(snap,{aahAddress:holder.address,ieumAddress:ieum,signature:'0x'+'1'.repeat(130)},now),/서명/);
  await assert.rejects(async()=>checkClaim(snap,{aahAddress:holder.address,ieumAddress:ieum,signature:await sign(other)},now),/다릅니다/);
  await assert.rejects(async()=>checkClaim(snap,{aahAddress:holder.address,ieumAddress:holder.address,signature:await sign(holder)},now),/ieum1/);
  await assert.rejects(async()=>checkClaim(snap,{aahAddress:'0x82070c70636415b378ef52ac505ac4cd502984f1',ieumAddress:ieum,signature:await sign(holder)},now),/재단/);
  await assert.rejects(async()=>checkClaim(snap,{aahAddress:other.address,ieumAddress:ieum,signature:await sign(other)},now),/잔액이 없는/);
  await assert.rejects(async()=>checkClaim(snap,{aahAddress:holder.address,ieumAddress:ieum,signature:await sign(holder)},new Date('2027-02-01T00:00:00Z')),/끝났/);
  assert.throws(()=>checkClaim(null,{},now),/준비 중/);
});
test('exclude list keeps foundation and exposed key out; page and route exist',async()=>{
  const ex=JSON.parse(await readFile(new URL('../snapshots/aah-exclude.json',import.meta.url),'utf8'));
  assert.ok(ex['0xc23104a7dbd6c6616251728018ba4106d57a154b']);
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8'),html=await readFile(new URL('../public/aah-migration.html',import.meta.url),'utf8');
  assert.match(server,/pathname==='\/aah'\?'aah-migration.html'/);assert.match(server,/'1\.0\.0\.54'[,\]]/);
  assert.match(html,/1 AAH = 1 IEUM/);assert.match(html,/개인키·시드를 묻는 사람은 사기/);
});
