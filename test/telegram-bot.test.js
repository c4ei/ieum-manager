import test from 'node:test';
import assert from 'node:assert/strict';
import {chatFromUrl,commandReply,createTelegramBot,dailyText,kstClock,nextAlert,parseCommand,pickNewReleases,releaseText,telegramConfig} from '../lib/telegram-bot.js';

const FAKE_TOKEN='123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const snap=(online=4,status='ok',height=300)=>({chainVersion:'1.0.21.0',summary:{height,onlineNodes:online,totalNodes:4},diagnostics:{status,nodes:[{id:'node-2',name:'Main Node 2',health:online<4?'critical':'ok',reason:'RPC 응답 없음'}]}});

test('토큰이 없거나 형식이 틀리면 봇은 꺼진다', () => {
  assert.equal(telegramConfig({}).enabled,false);
  assert.equal(telegramConfig({IEUM_TELEGRAM_BOT_TOKEN:'nope'}).enabled,false);
  const cfg=telegramConfig({IEUM_TELEGRAM_BOT_TOKEN:FAKE_TOKEN,IEUM_TELEGRAM_CHANNEL_URL:'https://t.me/ieum_notice',IEUM_TELEGRAM_ADMIN_CHAT_IDS:'111, x, -222',IEUM_TELEGRAM_DAILY_HOUR_KST:'99',IEUM_TELEGRAM_RELEASE_REPOS:'c4ei/ieum-chain,../bad,a/..'});
  assert.equal(cfg.enabled,true);
  assert.equal(cfg.channel,'@ieum_notice');
  assert.deepEqual(cfg.admins,['111','-222']);
  assert.equal(cfg.dailyHourKst,23);
  assert.deepEqual(cfg.repos,['c4ei/ieum-chain']);
});

test('공개 사용자명 링크만 chat id로 바꾼다', () => {
  assert.equal(chatFromUrl('https://t.me/ieum_chat'),'@ieum_chat');
  assert.equal(chatFromUrl('https://t.me/+AbCdEf123'),null);
  assert.equal(chatFromUrl('http://t.me/ieum_chat'),null);
});

test('첫 실행은 기존 릴리스를 기록만 하고 이후 새 태그만 오래된 순으로 올린다', () => {
  const first=pickNewReleases(null,[{tag_name:'v2'},{tag_name:'v1'}]);
  assert.deepEqual(first.post,[]);
  const next=pickNewReleases(first.seen,[{tag_name:'v4'},{tag_name:'v3'},{tag_name:'d',draft:true},{tag_name:'v2'}]);
  assert.deepEqual(next.post.map(r=>r.tag_name),['v3','v4']);
  assert.ok(next.seen.includes('v4')&&!next.seen.includes('d'));
});

test('공지 문구는 HTML을 이스케이프한다', () => {
  const text=releaseText('c4ei/ieum-wallet',{tag_name:'v1.0.3.7',name:'<b>x</b>',html_url:'https://github.com/c4ei/ieum-wallet/releases/tag/v1.0.3.7'});
  assert.match(text,/ieum-wallet v1\.0\.3\.7/);
  assert.match(text,/&lt;b&gt;x&lt;\/b&gt;/);
  assert.match(dailyText('2026-12-03',snap(),{txs:12,blocks:30}),/거래 12건 · 블록 30개/);
});

test('장애 알림은 두 번 연속 같은 상태일 때만 보내고 복구도 알린다', () => {
  let r=nextAlert(null,snap(3));assert.equal(r.text,null);
  r=nextAlert(r.state,snap(3));assert.match(r.text,/일부 노드 응답 없음/);
  r=nextAlert(r.state,snap(3));assert.equal(r.text,null);
  r=nextAlert(r.state,null);assert.equal(r.text,null);
  r=nextAlert(r.state,null);assert.match(r.text,/모든 노드/);
  r=nextAlert(r.state,snap());r=nextAlert(r.state,snap());assert.match(r.text,/복구/);
});

test('명령어는 다른 봇을 부른 것은 무시하고 정해진 것만 답한다', () => {
  assert.equal(parseCommand('/height@ieum_bot','ieum_bot'),'height');
  assert.equal(parseCommand('/height@other_bot','ieum_bot'),null);
  assert.equal(parseCommand('hello','ieum_bot'),null);
  const cfg=telegramConfig({IEUM_TELEGRAM_GROUP_URL:'https://t.me/ieum_chat'});
  assert.match(commandReply('height',snap(),cfg),/300/);
  assert.match(commandReply('join',null,cfg),/t\.me\/ieum_chat/);
  assert.equal(commandReply('unknown',snap(),cfg),null);
});

test('KST 날짜와 시각을 계산한다', () => {
  assert.deepEqual(kstClock(Date.UTC(2026,11,2,15,30)),{date:'2026-12-03',hour:0});
});

test('API 오류 로그에 토큰이 남지 않는다', async () => {
  const logs=[];const log={log:m=>logs.push(m),error:m=>logs.push(m)};
  const fetchImpl=async url=>({ok:false,status:401,json:async()=>({ok:false,description:`Unauthorized ${url}`})});
  const bot=createTelegramBot({cfg:telegramConfig({IEUM_TELEGRAM_BOT_TOKEN:FAKE_TOKEN,IEUM_TELEGRAM_FORCE_IPV4:'0'}),snapshot:async()=>snap(),query:async()=>({rows:[]}),fetchImpl,log});
  assert.equal(await bot.start(),false);
  assert.match(logs.join('\n'),/토큰 확인 필요/);
  assert.ok(logs.length>0);
  assert.ok(logs.every(m=>!m.includes(FAKE_TOKEN)));
});

test('채널 전송에 실패한 릴리스는 기록하지 않아 다음에 다시 올린다', async () => {
  const state=new Map([['telegram:releases:c4ei/ieum-chain','["v1"]']]);let allow=false;const sent=[];
  const fetchImpl=async(url,opt)=>{
    if(url.includes('api.github.com'))return {ok:true,json:async()=>[{tag_name:'v2',html_url:'https://x'},{tag_name:'v1'}]};
    if(!allow)return {ok:false,status:403,json:async()=>({ok:false,description:'Forbidden'})};
    sent.push(JSON.parse(opt.body).text);return {ok:true,json:async()=>({ok:true,result:{}})};
  };
  const query=async(sql,p)=>{if(sql.startsWith('SELECT'))return {rows:state.has(p[0])?[{value:state.get(p[0])}]:[]};state.set(p[0],p[1]);return {rows:[]};};
  const bot=createTelegramBot({cfg:{...telegramConfig({IEUM_TELEGRAM_BOT_TOKEN:FAKE_TOKEN,IEUM_TELEGRAM_CHANNEL_URL:'https://t.me/ieum_notice',IEUM_TELEGRAM_SEND_RETRIES:'0'}),repos:['c4ei/ieum-chain']},snapshot:async()=>snap(),query,fetchImpl,log:{log(){},error(){}}});
  await bot.checkReleases();
  assert.deepEqual(JSON.parse(state.get('telegram:releases:c4ei/ieum-chain')),['v1']);
  allow=true;await bot.checkReleases();
  assert.equal(sent.length,1);
  assert.ok(JSON.parse(state.get('telegram:releases:c4ei/ieum-chain')).includes('v2'));
});

test('명령어 목록에 올린 명령은 모두 응답이 있다', async () => {
  const {BOT_COMMANDS}=await import('../lib/telegram-bot.js');
  const cfg=telegramConfig({});
  for(const {command,description} of BOT_COMMANDS){
    assert.match(command,/^[a-z0-9_]{1,32}$/);
    assert.ok(description.length>=3&&description.length<=256);
    assert.ok(commandReply(command,snap(),cfg),command);
  }
});

test('시작할 때 네트워크 오류는 다시 시도해서 켜진다', async () => {
  let calls=0;const logs=[];
  const fetchImpl=async(url)=>{
    const m=url.split('/').pop();
    if(m==='getMe'&&++calls<3)throw new TypeError('fetch failed');
    if(m==='getUpdates'){await new Promise(r=>setTimeout(r,50));return {ok:true,json:async()=>({ok:true,result:[]})};}
    return {ok:true,json:async()=>({ok:true,result:m==='getMe'?{username:'ieum_test_bot'}:true})};
  };
  const bot=createTelegramBot({cfg:telegramConfig({IEUM_TELEGRAM_BOT_TOKEN:FAKE_TOKEN,IEUM_TELEGRAM_FORCE_IPV4:'0'}),snapshot:async()=>snap(),query:async()=>({rows:[]}),fetchImpl,log:{log:m=>logs.push(m),error:m=>logs.push(m)},intervals:{startRetry:5,firstRelease:1e6,firstDaily:1e6,firstHealth:1e6}});
  assert.equal(await bot.start(),true);
  bot.stop();
  assert.equal(calls,3);
  assert.ok(logs.some(m=>m.includes('다시 시도'))&&logs.some(m=>m.includes('시작 ·')));
});
