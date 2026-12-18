import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ml_dsa44} from '@noble/post-quantum/ml-dsa.js';
import {ML_DSA44_SIGNATURE_HEX,STAKING_SYSTEM_ADDRESS,isPayoutRecipient,isPqAddress,nativeTransactionId,pqAccountFromSeed,pqEvmAlias,quoteFee,signLegacyToPq,signPqEvm,signPqPayout,signingBytes} from '../lib/pq-payout.js';
import {createPayoutWallet} from '../lib/payout-wallet.js';

// ieum-chain tests/fixtures/wallet_signing_vectors.json (테스트 시드 [7;32], 테스트 개인키 0x11..11)
const VECTOR_ADDRESS='ieum1qxqacz8vcfa6qsq5n75v84f0mc3u9w50xfzxc7szsnukm4pxv45v724kam8';
const VECTOR_LEGACY_FROM='0x19e7e376e7c213b7e7e7e46cc70a5dd086daff2a';
const VECTOR_LEGACY_ID='0xc9c7ddd02482ab3d3bcbfc561a63418aae993038bacb2a20224514934b4160ec';
const TEST_SEED='07'.repeat(32),TEST_LEGACY_KEY=`0x${'11'.repeat(32)}`;
const verify=tx=>{const bytes=Buffer.from(tx.signature,'hex');return ml_dsa44.verify(bytes.subarray(1312),signingBytes(tx),bytes.subarray(0,1312),{context:new TextEncoder().encode('ieum-v1')});};

test('ieum1 address derivation matches IEUM Core vectors',()=>{
  assert.equal(pqAccountFromSeed(TEST_SEED).address,VECTOR_ADDRESS);
  assert.ok(isPqAddress(VECTOR_ADDRESS));
  assert.ok(!isPqAddress(`${VECTOR_ADDRESS.slice(0,-1)}q`));
  assert.ok(isPayoutRecipient(VECTOR_ADDRESS)&&isPayoutRecipient(VECTOR_LEGACY_FROM)&&!isPayoutRecipient('0x123'));
  assert.throws(()=>pqAccountFromSeed('abc'),/64자리 hex/);
});

test('legacy 0x to ieum1 migration transfer matches Core vector exactly',()=>{
  const signed=signLegacyToPq(TEST_LEGACY_KEY,{from:VECTOR_LEGACY_FROM,to:VECTOR_ADDRESS,value:10n**18n,nonce:0,fee:21000n});
  assert.equal(signed.expectedHash,VECTOR_LEGACY_ID);
  assert.throws(()=>signLegacyToPq(TEST_LEGACY_KEY,{from:VECTOR_LEGACY_FROM,to:VECTOR_LEGACY_FROM,value:1n,nonce:0,fee:21000n}),/ieum1/);
});

test('ieum1 transfer and grant_accrual are ML-DSA signed with stable ids',()=>{
  const account=pqAccountFromSeed(TEST_SEED);
  const transfer=signPqPayout(account,{to:'0x00000000000000000000000000000000000000aa',value:10n**18n,nonce:3,fee:quoteFee({},ML_DSA44_SIGNATURE_HEX)});
  const tx=JSON.parse(transfer.raw);
  assert.equal(tx.action,undefined);assert.ok(verify(tx));assert.equal(nativeTransactionId(tx),transfer.expectedHash);
  const action={type:'grant_accrual',recipient:'0x00000000000000000000000000000000000000bb'};
  const grant=JSON.parse(signPqPayout(account,{to:STAKING_SYSTEM_ADDRESS,value:10n**15n,nonce:4,fee:30000n,action}).raw);
  assert.deepEqual(grant.action,action);assert.ok(verify(grant));
  const tampered={...grant,amount:'1'};assert.ok(!verify(tampered));
});

test('fee follows v12 byte pricing with headroom and legacy minimum',()=>{
  assert.equal(quoteFee({},ML_DSA44_SIGNATURE_HEX),11_496_000_000_000n); // 7,664바이트 × 1 gwei × 1.5
  assert.equal(quoteFee({baseFeePerByte:'2000000000',discountBps:5000},ML_DSA44_SIGNATURE_HEX),11_496_000_000_000n);
  assert.equal(quoteFee({baseFeePerByte:'1'},0n),300_000_000_000n); // 바닥 요금 아래 값은 바닥으로
});

test('payout wallet uses ieum1 native submission when the PQ seed is set',async()=>{
  const calls=[],rpcCall=async(method,params)=>{calls.push(method);if(method==='ieum_feeQuote')return {baseFeePerByte:'1000000000',discountBps:0};if(method==='ieum_sendSignedTransaction')return nativeTransactionId(params[0]);throw new Error(method);};
  const wallet=createPayoutWallet({pqSeed:TEST_SEED,legacyKey:TEST_LEGACY_KEY});
  assert.equal(wallet.mode,'pq');assert.equal(wallet.address,VECTOR_ADDRESS);assert.equal(wallet.nonceScope,VECTOR_ADDRESS);
  const signed=await wallet.sign({to:VECTOR_LEGACY_FROM,value:5n,nonce:0,rpcCall});
  assert.equal(await wallet.submit(rpcCall,signed.raw),signed.expectedHash);
  assert.deepEqual(calls,['ieum_feeQuote','ieum_sendSignedTransaction']);
  const seen=wallet.inspect(signed.raw);assert.ok(wallet.owns(seen.from));assert.equal(seen.to,VECTOR_LEGACY_FROM);assert.equal(seen.value,5n);
  const accrual=wallet.inspect((await wallet.sign({kind:'accrual',to:VECTOR_LEGACY_FROM,value:7n,nonce:1,rpcCall})).raw);
  assert.equal(accrual.to,VECTOR_LEGACY_FROM);assert.equal(accrual.tx.to,STAKING_SYSTEM_ADDRESS);
  assert.ok(wallet.owns(VECTOR_LEGACY_FROM),'옛 0x 지급 기록도 이 운영 지갑 것으로 인정');
});

test('payout wallet keeps the legacy 0x path when no PQ seed is configured',async()=>{
  const wallet=createPayoutWallet({legacyKey:TEST_LEGACY_KEY});
  assert.equal(wallet.mode,'legacy');assert.equal(wallet.nonceScope,null);
  const signed=await wallet.sign({to:'0x00000000000000000000000000000000000000aa',value:1n,nonce:0,rpcCall:async()=>{throw new Error('no rpc');}});
  assert.match(signed.raw,/^0x/);let method;await wallet.submit(async m=>{method=m;return '0x';},signed.raw);assert.equal(method,'eth_sendRawTransaction');
  assert.equal(createPayoutWallet().ready,false);
});

test('server pays through the shared payout wallet and migrates nonce scope',async()=>{
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  const migration=await readFile(new URL('../db/migrate-1.0.0.46.sql',import.meta.url),'utf8');
  assert.match(server,/IEUM_PAYOUT_PQ_SEED/);
  assert.doesNotMatch(server,/eth_sendRawTransaction',\[(signed\.raw|raw|voucher\.payout_raw_tx)\]/);
  assert.equal((server.match(/payout_from=\$\d/g)||[]).length,4);
  assert.match(server,/'1\.0\.0\.28','1\.0\.0\.46'/);
  for(const table of ['ieum_vouchers','ieum_trial_claims','ieum_accrual_checkins','ieum_faucet_claims'])assert.match(migration,new RegExp(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS payout_from text`));
  assert.match(migration,/coalesce\(payout_from,''\),payout_nonce/);
  for(const file of ['migrate-1.0.0.19.sql','migrate-1.0.0.28.sql','init.sql'])assert.doesNotMatch(await readFile(new URL(`../db/${file}`,import.meta.url),'utf8'),/ON ieum_\w+\(payout_nonce\)/,file);
});

test('legacy key without 0x prefix signs the same migration and never echoes the key',()=>{
  const bare='11'.repeat(32);
  assert.equal(signLegacyToPq(bare,{from:VECTOR_LEGACY_FROM,to:VECTOR_ADDRESS,value:10n**18n,nonce:0,fee:21000n}).expectedHash,VECTOR_LEGACY_ID);
  try{signLegacyToPq('zz'+bare.slice(2),{from:VECTOR_LEGACY_FROM,to:VECTOR_ADDRESS,value:1n,nonce:0,fee:21000n});assert.fail('should throw');}
  catch(error){assert.doesNotMatch(String(error.message),/[0-9a-f]{60}/i);}
});

test('PqEvm contract call matches Core vector (signing bytes, id, alias)',async()=>{
  const vector=JSON.parse(await readFile(new URL('./fixtures/pq-evm-vector.json',import.meta.url),'utf8'));
  assert.ok(verify(vector.tx));
  assert.equal(nativeTransactionId(vector.tx),vector.id);
  assert.equal(pqEvmAlias(VECTOR_ADDRESS),vector.alias);
  const {tx}=vector,account=pqAccountFromSeed(TEST_SEED);
  const signed=JSON.parse(signPqEvm(account,{to:tx.to.toUpperCase().replace('0X','0x'),value:BigInt(tx.amount),nonce:tx.nonce,data:`0x${tx.action.data.toUpperCase()}`,gasLimit:tx.action.gas_limit,gasPrice:tx.action.gas_price}).raw);
  assert.deepEqual({...signed,signature:''},{...tx,signature:''});
  assert.ok(verify(signed));
  const deploy=JSON.parse(signPqEvm(account,{data:'0x6080',nonce:0,gasLimit:100_000,gasPrice:1_000_000_000}).raw);
  assert.equal(deploy.to,'');assert.equal(deploy.fee,(100_000n*1_000_000_000n).toString());
  assert.throws(()=>signPqEvm(account,{to:'ieum1abc',nonce:0,gasLimit:1,gasPrice:1}),/0x 주소/);
  assert.throws(()=>signPqEvm(account,{to:tx.to,data:'0xabc',nonce:0,gasLimit:1,gasPrice:1}),/hex/);
});

test('admin scripts sign with the ieum1 payout wallet, never the old 0x key',async()=>{
  for(const name of ['admin-register-name','deploy-names','deploy-escrow','deploy-attest','escrow-smoke','fund-test-wallet']){
    const src=await readFile(new URL(`../scripts/${name}.mjs`,import.meta.url),'utf8');
    assert.doesNotMatch(src,/IEUM_VOUCHER_PRIVATE_KEY|new Wallet\(|eth_sendRawTransaction/,name);
    assert.match(src,/openPayoutAdmin/,name);
  }
  const lib=await readFile(new URL('../lib/admin-chain.js',import.meta.url),'utf8');
  assert.match(lib,/pg_advisory_lock/);assert.match(lib,/nextPayoutNonce/);
});

test('일반 송금의 0x 받는 주소는 소문자로 서명한다(체크섬 주소로 보낸 잔액이 묶이는 일 방지)',async()=>{
  const {pqAccountFromSeed,signPqPayout}=await import('../lib/pq-payout.js');
  const a=pqAccountFromSeed('11'.repeat(32));
  const s=signPqPayout(a,{to:'0xf0e63Dc17DaDBFAa107f8d0D23c76E9238439F95',value:1n,nonce:0,fee:1n});
  assert.equal(JSON.parse(s.raw).to,'0xf0e63dc17dadbfaa107f8d0d23c76e9238439f95');
  assert.equal(signPqPayout(a,{to:a.address,value:1n,nonce:0,fee:1n}).to,a.address);
});
