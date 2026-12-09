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
  assert.match(src,/eth_sendRawTransaction'\)\{const gate=await dailyGate\(requestIp\(req\),'rpc-send'\)/);
  assert.match(src,/dailyGate\(ip,'wallet-create'\)/);
  const sql=await readFile(new URL('../db/migrate-1.0.0.27.sql',import.meta.url),'utf8');
  assert.match(sql,/PRIMARY KEY \(ip,kind,day\)/);
});

test('지갑 페이지는 키를 서버로 보내지 않는다',async()=>{
  const js=await readFile(new URL('../public/wallet.js',import.meta.url),'utf8');
  const posts=[...js.matchAll(/api\('([^']+)',\{([^}]*)\}/g)].map(m=>[m[1],m[2]]);
  assert.deepEqual(posts,[['/api/wallet/register','address,captchaToken'],['/api/wallet/faucet','address:wallet.address,captchaToken']]);
  assert.doesNotMatch(js,/privateKey|sessionStorage/);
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
  for(const t of ['ieum_vouchers','ieum_trial_claims','ieum_accrual_checkins','ieum_faucet_claims'])assert.ok(PAYOUT_NONCE_SQL.includes(t),t);
  for(const f of ['deploy-names.mjs','admin-register-name.mjs']){const s=await readFile(new URL(`../scripts/${f}`,import.meta.url),'utf8');assert.match(s,/from '\.\.\/lib\/admin-chain\.js'/,f);}
  const admin=await readFile(new URL('../lib/admin-chain.js',import.meta.url),'utf8');assert.match(admin,/from '\.\/payout-nonce\.js'/);assert.match(admin,/pg_advisory_lock\(\$1\)',\[PAYOUT_LOCK\]/);assert.match(admin,/PAYOUT_LOCK=210040006/);
});

test('격리 중인 IP의 차단 요청이 격리 만료 시각을 늘리지 않는다',async()=>{
  const s=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(s,/if\(!decision\.reasons\.some\(r=>r==='quarantine'\|\|r==='manual-block'\)\)\{policy\.waf\.quarantine\[clientIp\]=/);
});
