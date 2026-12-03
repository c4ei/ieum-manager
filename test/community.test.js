import test from 'node:test';
import assert from 'node:assert/strict';
import {communityLinks} from '../lib/community.js';

test('텔레그램 공개 링크만 내보낸다',()=>{
  assert.deepEqual(communityLinks({IEUM_TELEGRAM_CHANNEL_URL:'https://t.me/ieum_notice',IEUM_TELEGRAM_GROUP_URL:' https://t.me/+AbC_d-1 '}),
    {telegramChannel:'https://t.me/ieum_notice',telegramGroup:'https://t.me/+AbC_d-1'});
  assert.deepEqual(communityLinks({}),{telegramChannel:null,telegramGroup:null});
  for(const bad of ['http://t.me/x','https://evil.example/x','javascript:alert(1)','https://t.me/x"><script>','https://t.me/'])
    assert.equal(communityLinks({IEUM_TELEGRAM_CHANNEL_URL:bad}).telegramChannel,null,bad);
});

test('봇 토큰 같은 다른 값은 응답에 섞이지 않는다',()=>{
  const out=JSON.stringify(communityLinks({TELEGRAM_BOT_TOKEN:'fake-token-value',IEUM_TELEGRAM_CHANNEL_URL:'https://t.me/a'}));
  assert.doesNotMatch(out,/fake-token-value/);
});
