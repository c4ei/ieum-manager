import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {consumeDaily,dailyLimits,judge,kstDay,quarantineEntry} from '../lib/ip-limits.js';

test('하루 한도 기본값과 환경변수',()=>{
  assert.deepEqual(dailyLimits({}),{'wallet-create':5,'rpc-send':100,faucet:1});
  assert.deepEqual(dailyLimits({IEUM_WALLET_CREATE_PER_IP_DAY:'2',IEUM_RPC_SEND_PER_IP_DAY:'x'}),{'wallet-create':2,'rpc-send':100,faucet:1});
});

test('한도 판정과 3배 초과 시 격리',()=>{
  assert.equal(judge(5,5).allowed,true);assert.equal(judge(6,5).allowed,false);
  assert.equal(judge(14,5).quarantine,false);assert.equal(judge(15,5).quarantine,true);
  assert.equal(judge(3,0).quarantine,false);assert.equal(judge(10,0).quarantine,true);
  assert.equal(judge(3,1).quarantine,false);assert.equal(judge(9,1).quarantine,false);assert.equal(judge(10,1).quarantine,true);
});

test('KST 날짜 경계',()=>{
  assert.equal(kstDay(Date.parse('2026-11-30T14:59:59Z')),'2026-11-30');
  assert.equal(kstDay(Date.parse('2026-11-30T15:00:00Z')),'2026-12-01');
});

test('DB 카운터는 UPSERT 결과로 판정한다',async()=>{
  const counts=new Map();
  const query=async(sql,[ip,kind,day])=>{assert.match(sql,/ON CONFLICT\(ip,kind,day\)/);const k=`${ip}|${kind}|${day}`;counts.set(k,(counts.get(k)||0)+1);return {rows:[{count:counts.get(k)}]};};
  const results=[];for(let i=0;i<3;i++)results.push(await consumeDaily(query,'203.0.113.7','wallet-create',2));
  assert.deepEqual(results.map(r=>r.allowed),[true,true,false]);
  const q=quarantineEntry('wallet-create',15,3600,0);assert.equal(q.expiresAt,'1970-01-01T01:00:00.000Z');assert.deepEqual(q.reasons,['daily-limit:wallet-create']);
});

test('웹 지갑 서버 연결과 보안 규칙',async()=>{
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/startsWith\('\/api\/wallet\/'\)\)return await walletApi/);
  assert.match(src,/pathname==='\/wallet'\?'wallet\.html'/);
  assert.match(src,/\['eth_sendRawTransaction','ieum_sendSignedTransaction'\]\.includes\(item\.method\)\)\{const gate=await dailyGate\(requestIp\(req\),'rpc-send'\)/);
  assert.match(src,/dailyGate\(ip,'wallet-create'\)/);
  const sql=await readFile(new URL('../db/migrate-1.0.0.27.sql',import.meta.url),'utf8');
  assert.match(sql,/PRIMARY KEY \(ip,kind,day\)/);
});

test('지갑 페이지는 키를 서버로 보내지 않는다',async()=>{
  const js=await readFile(new URL('../public/wallet.js',import.meta.url),'utf8');
  const posts=[...js.matchAll(/api\('([^']+)',\{([^}]*)\}/g)].map(m=>[m[1],m[2]]);
  assert.deepEqual(posts,[['/api/wallet/register','address:PQ.pqAccountFromMnemonic(w.mnemonic.phrase).address,legacy:w.address,captchaToken'],['/api/wallet/register','address:pq.address,legacy:w.address'],['/api/wallet/faucet','address:pq.address,legacy:wallet.address,captchaToken']]);
  // 0x 개인키는 브라우저 안에서 0x→ieum1 옮기기 서명에만 쓴다.
  assert.equal(js.match(/privateKey/g).length,1);assert.match(js,/PQ\.signLegacyToPq\(wallet\.privateKey,/);
  assert.doesNotMatch(js,/sessionStorage|secretKey/);
  const html=await readFile(new URL('../public/wallet.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/style=|<script>[^<]/);assert.match(html,/src="\/vendor\/ethers\.umd\.min\.js"/);
});

test('첫 IEUM 지급 규칙과 nonce 공유',async()=>{
  assert.equal(dailyLimits({}).faucet,1);
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  const fn=src.slice(src.indexOf('async function claimFaucet'),src.indexOf('async function walletApi'));
  for(const rule of [/faucetReady\(\)/,/FROM ieum_web_wallets/,/FROM ieum_faucet_claims WHERE address/,/dailyGate\(ip,'faucet'\)/,/balance>0n\|\|nonce>0/,/pg_advisory_lock\(\$1\)',\[210040006\]/,/used>=faucetDailyMax/,/nextPayoutNonce/,/isPayoutHash/])assert.match(fn,rule);
  assert.match(src,/IEUM_FAUCET_ENABLED==='1'/);assert.match(src,/v<=10n\*\*19n/);
  assert.doesNotMatch(src,/const PAYOUT_NONCE_SQL=/);
  const {PAYOUT_NONCE_SQL}=await import('../lib/payout-nonce.js');
  for(const t of ['ieum_vouchers','ieum_trial_claims','ieum_accrual_checkins','ieum_faucet_claims','ieum_threads_claims'])assert.ok(PAYOUT_NONCE_SQL.includes(t),t);
  for(const f of ['deploy-names.mjs','admin-register-name.mjs']){const s=await readFile(new URL(`../scripts/${f}`,import.meta.url),'utf8');assert.match(s,/from '\.\.\/lib\/admin-chain\.js'/,f);}
  const admin=await readFile(new URL('../lib/admin-chain.js',import.meta.url),'utf8');assert.match(admin,/from '\.\/payout-nonce\.js'/);assert.match(admin,/pg_advisory_lock\(\$1\)',\[PAYOUT_LOCK\]/);assert.match(admin,/PAYOUT_LOCK=210040006/);
});

test('격리 중인 IP의 차단 요청이 격리 만료 시각을 늘리지 않는다',async()=>{
  const s=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(s,/if\(!decision\.reasons\.some\(r=>r==='quarantine'\|\|r==='manual-block'\)\)\{policy\.waf\.quarantine\[clientIp\]=/);
});

test('웹 지갑 ieum1: 브라우저 묶음과 설치형 지갑 같은 주소',async()=>{
  const vm=await import('node:vm'),ethers=await import('ethers');
  const ctx={TextEncoder,TextDecoder,Uint8Array,crypto:globalThis.crypto,ethers};ctx.globalThis=ctx;vm.createContext(ctx);
  vm.runInContext(await readFile(new URL('../public/vendor/ieum-pq.js',import.meta.url),'utf8'),ctx);
  const PQ=ctx.IeumPQ,phrase='test test test test test test test test test test test junk';
  // ieum-wallet src/pq.ts pqAccountFromMnemonic으로 구한 값
  const expected='ieum1q9mywptqhw8p4mwg2u3sxq22upc6ftrw9nxxwlp0rgzw3e78ve6v55eawy6';
  assert.equal(PQ.pqAccountFromMnemonic(phrase).address,expected);
  assert.equal(PQ.pqAccountFromMnemonic(`  ${phrase.toUpperCase()} `).address,expected);
  const node=await import('../lib/pq-browser.js');assert.equal(node.pqAccountFromMnemonic(phrase).address,expected);
  for(const f of ['quoteFee','isPqAddress','pqEvmAlias','signPqPayout','signPqEvm','signLegacyToPq'])assert.equal(typeof PQ[f],'function',f);
  assert.equal(PQ.pqEvmAlias(expected),node.pqEvmAlias(expected));
  // 묶음과 원본 서명이 같은 거래 ID를 만든다(ML-DSA 서명은 결정적이 아니므로 서명 바이트 대신 검증으로 확인)
  const acct=PQ.pqAccountFromMnemonic(phrase),s=PQ.signPqPayout(acct,{to:'0x'+'ab'.repeat(20),value:1n,nonce:0,fee:21000n});
  const {inspectNativePayout}=await import('../lib/pq-payout.js');assert.equal(inspectNativePayout(s.raw).expectedHash,s.expectedHash);
  const {ml_dsa44}=await import('@noble/post-quantum/ml-dsa.js'),tx=JSON.parse(s.raw),sig=ethers.getBytes('0x'+tx.signature);
  const {signingBytes}=await import('../lib/pq-payout.js');
  assert.ok(ml_dsa44.verify(sig.slice(1312),signingBytes(tx),sig.slice(0,1312),{context:new TextEncoder().encode('ieum-v1')}));
});

test('웹 지갑 ieum1: 서버 허용 범위와 DB',async()=>{
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/'ieum_feeQuote','ieum_sendSignedTransaction'\]\);/);
  const api=src.slice(src.indexOf('async function walletApi'),src.indexOf('async function publicRpc'));
  assert.match(api,/isPayoutRecipient\(address\)/);assert.match(api,/validAddress\(legacy\)&&isPqAddress\(address\)/);
  assert.match(src,/FROM ieum_faucet_claims WHERE address=ANY\(\$1\)',\[\[target,legacy\]/);
  assert.match(src,/'1\.0\.0\.54','1\.0\.0\.55'[,\]]/);
  const learn=src.slice(src.indexOf('async function learnApi'),src.indexOf('async function namesApi'));
  assert.match(learn,/isPayoutRecipient\(address\.toLowerCase\(\)\)/);assert.match(learn,/ownedNames\(voucherRpcUrl,contract,nameOwner\)/);
  const sql=await readFile(new URL('../db/migrate-1.0.0.55.sql',import.meta.url),'utf8');
  for(const t of ['ieum_web_wallets','ieum_faucet_claims'])assert.match(sql,new RegExp(`${t} ADD CONSTRAINT ${t}_address_check CHECK\\(address ~ '\\^0x\\[0-9a-f\\]\\{40\\}\\$' OR address ~ '\\^ieum1`));
  const html=await readFile(new URL('../public/wallet.html',import.meta.url),'utf8');
  assert.match(html,/src="\/vendor\/ethers\.umd\.min\.js"><\/script><script src="\/vendor\/ieum-pq\.js/);
});
