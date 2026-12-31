import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {threadsGiveawayConfig,extractAddress,planClaims,replyText,fetchReplies,findMediaId} from '../lib/threads-giveaway.js';

const PQ='ieum1'+'q'.repeat(59);
const EVM='0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';

test('Threads 이벤트: 기본 설정은 꺼짐·0.001 IEUM·상한 1000·답글 켬', ()=>{
  const c=threadsGiveawayConfig({});
  assert.equal(c.enabled,false);assert.equal(c.replyPerDay,200);assert.equal(c.amount,'0.001');assert.equal(c.cap,1000);assert.equal(c.reply,true);assert.equal(c.pollMs,60000);
  assert.equal(threadsGiveawayConfig({IEUM_THREADS_GIVEAWAY_POLL_MS:'1000'}).pollMs,30000);
  assert.equal(threadsGiveawayConfig({THREADS_ACCOUNT:'@AAH_name'}).account,'aah_name');
});
test('Threads 이벤트: 댓글에서 ieum1 우선, 0x는 소문자로', ()=>{
  assert.equal(extractAddress(`받을게요 ${EVM}`),EVM.toLowerCase());
  assert.equal(extractAddress(`${EVM} 그리고 ${PQ.toUpperCase()}`),PQ);
  assert.equal(extractAddress('주소 없음'),null);
  assert.equal(extractAddress('0x1234'),null);
  assert.equal(extractAddress(`${EVM}ff`),null,'41자 이상은 주소가 아님');
});
test('Threads 이벤트: 계정·주소당 1회, 내 계정·숨긴 댓글 제외, 먼저 단 순서로 상한까지', ()=>{
  const a=n=>`0x${String(n).padStart(40,'0')}`;
  const replies=[
    {id:'5',username:'eve',text:a(5),timestamp:'2026-12-23T00:05:00Z'},
    {id:'1',username:'Alice',text:a(1),timestamp:'2026-12-23T00:01:00Z'},
    {id:'2',username:'alice',text:a(2),timestamp:'2026-12-23T00:02:00Z'},
    {id:'3',username:'bob',text:a(1),timestamp:'2026-12-23T00:03:00Z'},
    {id:'4',username:'aah_name',text:a(4),timestamp:'2026-12-23T00:04:00Z'},
    {id:'6',username:'hidden',text:a(6),hide_status:'HIDDEN',timestamp:'2026-12-23T00:06:00Z'},
    {id:'7',username:'carol',text:'주소 없음',timestamp:'2026-12-23T00:07:00Z'},
    {id:'8',username:'dave',text:a(8),timestamp:'2026-12-23T00:08:00Z'},
  ];
  replies.push({id:'9',username:'aah_name_bot',text:a(9),is_reply_owned_by_me:true,timestamp:'2026-12-23T00:09:00Z'});
  const stats={};
  const plan=planClaims(replies,{account:'aah_name',remaining:10},stats);
  assert.deepEqual(plan.map(p=>p.username),['alice','eve','dave']);
  assert.deepEqual(stats,{mine:2,seen:7,dupUser:1,dupAddress:1,hidden:1,noAddress:1,planned:3});
  assert.equal(plan[0].address,a(1));
  const capped={};
  assert.deepEqual(planClaims(replies,{account:'aah_name',remaining:1},capped).map(p=>p.username),['alice']);
  assert.equal(capped.capReached,2);
  // 이미 지급한 기록(DB): alice(주소 a1)·eve. bob은 alice와 같은 주소라 제외, dave만 새로 받음.
  const taken={usernames:new Set(['alice','eve']),addresses:new Set([a(1),a(5)]),replyIds:new Set(['1','5'])};
  assert.deepEqual(planClaims(replies,{account:'aah_name',remaining:10,taken}).map(p=>p.username),['dave']);
});
test('Threads 이벤트: 답글은 짧게 금액·거래 링크만(개인키·비밀번호 언급 없음)', ()=>{
  const t=replyText('0.001','0x'+'ab'.repeat(32));
  assert.match(t,/0\.001 IEUM/);assert.match(t,/iem\.aah\.name\/tx\/0x/);
  assert.doesNotMatch(t,/개인키|비밀번호|private|password|seed/i);assert.ok(t.length<120);
});
test('Threads 이벤트: 댓글을 쪽마다 이어 읽고, 링크로 게시물 ID를 찾는다', async()=>{
  const calls=[];
  const fake=async url=>{calls.push(url);const u=new URL(url);
    if(u.pathname.endsWith('/conversation')){const after=u.searchParams.get('after');
      return {ok:true,json:async()=>after?{data:[{id:'2'}]}:{data:[{id:'1'}],paging:{cursors:{after:'c1'},next:'n'}}};}
    if(u.pathname.endsWith('/me/threads'))return {ok:true,json:async()=>({data:[{id:'999',shortcode:'ABC_1'}]})};
    return {ok:false,status:404,json:async()=>({error:{message:'x'}})};};
  assert.deepEqual((await fetchReplies('tok','123',fake)).map(r=>r.id),['1','2']);
  assert.ok(calls.every(u=>u.startsWith('https://graph.threads.net/')));
  assert.match(calls[0],/is_reply_owned_by_me/);
  assert.equal(await findMediaId('tok','https://www.threads.net/@aah_name/post/ABC_1',fake),'999');
  assert.equal(await findMediaId(null,'1234567890',fake),'1234567890');
  await assert.rejects(findMediaId('tok','hello',fake),/링크/);
});
test('Threads 이벤트: 서버 연결·지급 nonce 공유·토큰은 코드에 없음', async()=>{
  const s=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(s,/setInterval\(runThreadsGiveaway/);assert.match(s,/\/api\/admin\/threads-giveaway/);assert.match(s,/'1\.0\.0\.96'[,\]]/);
  assert.match(s,/pg_advisory_lock\(\$1\)',\[210040006\][\s\S]*ieum_threads_claims/);
  const lib=await readFile(new URL('../lib/threads-giveaway.js',import.meta.url),'utf8');
  assert.doesNotMatch(lib,/THQ[A-Za-z0-9]{20,}/,'토큰 값이 코드에 들어가면 안 됨');
});
test('Threads 이벤트 현황 페이지: 경로·공개 API(이름 비공개)·개인키 경고', async()=>{
  const s=await readFile(new URL('../server.js',import.meta.url),'utf8');
  const html=await readFile(new URL('../public/event-threads.html',import.meta.url),'utf8');
  const js=await readFile(new URL('../public/event-threads.js',import.meta.url),'utf8');
  assert.match(s,/pathname==='\/event\/threads'\?'event-threads\.html'/);
  assert.match(s,/SELECT address,payout_hash,updated_at FROM ieum_threads_claims WHERE status='sent'/);
  assert.doesNotMatch(s.match(/url\.pathname==='\/api\/threads-giveaway'[\s\S]*?recent\}\);\}/)[0],/username/,'공개 API에 Threads 이름을 넣지 않음');
  for(const id of ['ev-sent','ev-remaining','ev-rows','ev-post'])assert.match(html,new RegExp(`id="${id}"`));
  assert.match(html,/개인키·비밀번호·시드/);assert.match(html,/<script src="\/i18n\.js\?v=\d+"><\/script>/);
  assert.ok(!/innerHTML/.test(js));
});
test('Threads 이벤트 현황 페이지: 게시물이 여럿이면 합계, 버튼은 상한이 가장 큰 원글', async()=>{
  const js=await readFile(new URL('../public/event-threads.js',import.meta.url),'utf8');
  assert.match(js,/evs\.filter\(e=>e\.permalink\)\.sort/);assert.match(js,/reduce\(\(a,e\)=>a\+Number\(e\.sent/);
});
