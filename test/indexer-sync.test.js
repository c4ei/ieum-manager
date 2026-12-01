import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {diffBalances,isDue,shouldRefreshBalances,transactionRecipient} from '../lib/indexer-sync.js';

test('블록 변화가 없으면 5분 전에는 잔액을 다시 받지 않는다', () => {
  assert.equal(shouldRefreshBalances({tip:10,lastTip:null,lastRefreshAt:0,now:1}),true);
  assert.equal(shouldRefreshBalances({tip:10,lastTip:10,lastRefreshAt:0,now:299999,refreshMs:300000}),false);
  assert.equal(shouldRefreshBalances({tip:11,lastTip:10,lastRefreshAt:0,now:1,refreshMs:300000}),true);
  assert.equal(shouldRefreshBalances({tip:10,lastTip:10,lastRefreshAt:0,now:300000,refreshMs:300000}),true);
  assert.equal(isDue(0,29999,30000),false); assert.equal(isDue(0,30000,30000),true);
});

test('바뀐 잔액만 기록 대상으로 돌려준다', () => {
  const cache=new Map();
  const a={address:'0x01',balance:'5',locked:false}, b={address:'0x02',balance:'7',locked:true};
  assert.equal(diffBalances(cache,[a,b]).length,2);
  assert.equal(diffBalances(cache,[a,b]).length,0);
  assert.deepEqual(diffBalances(cache,[{...a,balance:'6'},b]),[{address:'0x01',balance:'6',locked:false}]);
  assert.deepEqual(diffBalances(cache,[{...b,locked:false}]),[{address:'0x02',balance:'7',locked:false}]);
});

test('인덱서는 잔액을 한 번에 묶어 쓰고 노드 상태는 주기적으로만 조회한다', async () => {
  const src=await readFile(new URL('../indexer.js',import.meta.url),'utf8');
  assert.match(src,/unnest\(\$1::text\[\]/);
  assert.match(src,/isDue\(lastNodesAt,now,NODE_STATUS_MS\)/);
  assert.match(src,/balanceCache\.clear\(\)/);
});

test('계약 배포 거래는 생성된 계약 주소를 받는 쪽으로 기록한다', () => {
  assert.equal(transactionRecipient({hash:'0x1',to:'0xaa'},{contractAddress:null}),'0xaa');
  assert.equal(transactionRecipient({hash:'0x2',to:null},{contractAddress:'0xbb'}),'0xbb');
  assert.throws(()=>transactionRecipient({hash:'0x3',to:null},{contractAddress:null}));
});
