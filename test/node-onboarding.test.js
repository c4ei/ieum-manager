import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {ml_dsa44} from '@noble/post-quantum/ml-dsa.js';
import {nodeEventConfig,nodeAccrualDays,pickWinners} from '../lib/node-event.js';
import {pqAccountFromSeed,nodeRewardLink,nodeRewardMessage} from '../lib/pq-payout.js';
import {PAYOUT_NONCE_SQL} from '../lib/payout-nonce.js';
process.env.IEUM_MANAGER_CONFIG=new URL('../config.example.json',import.meta.url).pathname;
process.env.IEUM_MANAGER_PORT='0';
const {checkinStreak,checkinAmountFor}=await import('../server.js');
const pub=f=>readFile(new URL(`../public/${f}`,import.meta.url),'utf8');
const E=10n**15n;

test('노드 이벤트 설정: 기본은 꺼짐·미리보기, 금액·수량·일수', ()=>{
  const c=nodeEventConfig({});
  assert.equal(c.enabled,false);assert.equal(c.dryRun,true);
  assert.equal(c.amountWei,5n*10n**18n);assert.equal(c.cap,10);assert.equal(c.requiredDays,7);
  const d=nodeEventConfig({IEUM_NODE_EVENT_ENABLED:'1',IEUM_NODE_EVENT_DRY_RUN:'0',IEUM_NODE_EVENT_CAP:'abc',IEUM_NODE_EVENT_DAYS:'99'});
  assert.equal(d.enabled,true);assert.equal(d.dryRun,false);assert.equal(d.cap,10);assert.equal(d.requiredDays,7);
});

test('노드 적립일: 늘어난 적립에서 출석 적립을 빼고 남는 날만 센다', ()=>{
  const rows=[
    {day:'2027-01-01',locked:0n,web:0n},
    {day:'2027-01-02',locked:300n*E,web:0n},          // 노드 적립
    {day:'2027-01-03',locked:301n*E,web:1n*E},        // 출석만
    {day:'2027-01-04',locked:602n*E,web:1n*E},        // 출석 + 노드
    {day:'2027-01-05',locked:602n*E,web:0n},          // 변화 없음
  ];
  assert.equal(nodeAccrualDays(rows),2);
  assert.equal(nodeAccrualDays([]),0);
});

test('지급 대상: 기준일 이상, 받은 적 없음, 제외 주소 빼고, 남은 수량만큼', ()=>{
  const c=[{address:'ieum1a',days:9},{address:'ieum1b',days:7},{address:'ieum1c',days:6},{address:'ieum1d',days:8,claimed:true},{address:'ieum1e',days:10}];
  const w=pickWinners(c,{requiredDays:7,cap:3,paid:1,exclude:new Set(['ieum1e'])});
  assert.deepEqual(w.map(x=>x.address),['ieum1a','ieum1b']);
  assert.deepEqual(pickWinners(c,{requiredDays:7,cap:2,paid:2}),[]);
});

test('노드 이벤트 지급도 공유 지급 지갑 nonce 예약에 들어간다', ()=>{
  assert.match(PAYOUT_NONCE_SQL,/ieum_node_event_claims/);
});

test('출석 연속: 어제부터 끊기지 않은 날 + 오늘, 7의 배수 날 보너스', ()=>{
  const days=['2027-01-01','2027-01-02','2027-01-03','2027-01-04','2027-01-05','2027-01-06'];
  assert.equal(checkinStreak(days,'2027-01-07'),7);
  assert.equal(checkinStreak(days,'2027-01-08'),1);
  assert.equal(checkinStreak(['2027-01-06'],'2027-01-07'),2);
  assert.equal(checkinAmountFor(7,E,5n*E),6n*E);
  assert.equal(checkinAmountFor(14,E,5n*E),6n*E);
  assert.equal(checkinAmountFor(6,E,5n*E),E);
});

test('보상 주소 연결: Core reward_link.rs와 같은 메시지·형식으로 ieum1 서명', ()=>{
  const account=pqAccountFromSeed('22'.repeat(32));
  const peer='12D3KooWGABnBEucGacnREpBieFwspL5q7Aa6RRuj1MtxEYwrPo2';
  const link=nodeRewardLink(account,peer);
  assert.deepEqual(Object.keys(link),['rewardAddress','peerId','rewardSignatureHex']);
  assert.equal(nodeRewardMessage(link.rewardAddress,peer),`ieum-node-reward-registration-v1:${link.rewardAddress}:${peer}`);
  const bytes=Buffer.from(link.rewardSignatureHex,'hex');
  assert.equal(bytes.length,1312+2420);
  const ctx=new TextEncoder().encode('ieum-v1');
  assert.ok(ml_dsa44.verify(bytes.subarray(1312),new TextEncoder().encode(nodeRewardMessage(link.rewardAddress,peer)),bytes.subarray(0,1312),{context:ctx}));
  assert.throws(()=>nodeRewardLink(account,'not-a-peer'),/PeerId/);
});

test('웹 지갑 묶음(ieum-pq.js)에 보상 연결 서명 함수가 들어 있다', async()=>{
  const bundle=await pub('vendor/ieum-pq.js');
  assert.match(bundle,/ieum-node-reward-registration-v1/);
  const html=await pub('node.html');
  assert.match(html,/\/vendor\/ieum-pq\.js\?v=10103/);
  assert.match(html,/curl -fsSL https:\/\/iem\.aah\.name\/install\.sh \| sudo bash/);
  const js=await pub('node.js');
  assert.match(js,/PQ\.nodeRewardLink\(/);
  assert.doesNotMatch(js,/fetch\([^)]*(password|mnemonic|keystore)/i,'비밀번호·문구를 서버로 보내지 않음');
  assert.match(js,/reward_link\.json/);
});

test('설치 스크립트: 문법, sha256 확인, 메인 노드 서버 거부, ARM 지원', async()=>{
  const sh=new URL('../public/install.sh',import.meta.url).pathname;
  execFileSync('bash',['-n',sh]);
  const text=await readFile(sh,'utf8');
  assert.match(text,/sha256sum/);
  assert.match(text,/\/opt\/ieum-node\$n/);
  assert.match(text,/ieum-chain-linux-aarch64/);
  assert.match(text,/ieum-chain-linux-x86_64/);
  assert.match(text,/releases\/latest\/download/);
  assert.doesNotMatch(text,/mnemonic|private.?key|seed/i);
  const server=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(server,/'\.sh':'text\/plain; charset=utf-8'/);
  assert.match(server,/pathname==='\/node'\?'node\.html'/);
  assert.match(server,/'1\.0\.0\.98','1\.0\.0\.103'\]/);
});

test('Threads 이벤트 페이지는 상한이 가장 큰 원글로 안내', async()=>{
  const js=await pub('event-threads.js');
  assert.match(js,/filter\(e=>e\.permalink\)\.sort\(\(a,b\)=>b\.cap-a\.cap\)\[0\]/);
  assert.match(await pub('install.sh'),/체인 1\.0\.40\.0부터/);
});
