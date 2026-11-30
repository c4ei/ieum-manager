import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {QUESTS,questProgress} from '../lib/learn.js';

test('빈 주소는 아무 퀘스트도 끝나지 않는다',()=>{
  const p=questProgress({});assert.equal(p.completed,0);assert.equal(p.level,'씨앗');assert.equal(p.next.id,'wallet');
});

test('체인 사실로 퀘스트가 완료된다',()=>{
  const p=questProgress({address:'0xabc',balanceWei:'0x1',nonce:2,names:1,primaryName:'hspark.ieum',checkins:3,guilds:1,bonded:true});
  const done=Object.fromEntries(p.quests.map(q=>[q.id,q.done]));
  assert.deepEqual(done,{wallet:true,'first-ieum':true,'first-send':true,name:true,primary:true,checkin3:true,guild:true,bond:true,validator:false});
  assert.equal(p.next.id,'validator');assert.equal(p.level,'숲');
});

test('출석만 했어도 첫 IEUM 받기는 완료다',()=>{
  const p=questProgress({address:'0xabc',balanceWei:'0x0',checkins:1});
  assert.equal(p.quests.find(q=>q.id==='first-ieum').done,true);assert.equal(p.quests.find(q=>q.id==='checkin3').done,false);
});

test('퀘스트 링크는 사이트 내부 경로다',()=>{for(const q of QUESTS)assert.match(q.href,/^\/[a-z]/);});

test('배우기 API와 페이지가 연결돼 있다',async()=>{
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/startsWith\('\/api\/learn\/'\)\)return await learnApi/);
  assert.match(src,/pathname==='\/learn'\?'learn\.html'/);
  const html=await readFile(new URL('../public/learn.html',import.meta.url),'utf8');
  assert.doesNotMatch(html,/style=|<script>/);assert.match(html,/투자 권유가 아니라/);
});
