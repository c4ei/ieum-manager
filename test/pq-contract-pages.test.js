import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=f=>readFile(new URL(`../${f}`,import.meta.url),'utf8');

test('체인 v12: 안전거래·지갑 공증은 ieum1(PqEvm) 서명으로만 보낸다', async()=>{
  for(const name of ['escrow','proof']){
    const js=await read(`public/${name}.js`),html=await read(`public/${name}.html`);
    assert.doesNotMatch(js,/eth_sendRawTransaction|signTransaction\(/,`${name}.js에 0x 서명 송신이 남아 있음`);
    assert.match(js,/PQ\.signPqEvm\(pq,/,name);assert.match(js,/ieum_sendSignedTransaction/,name);
    assert.match(js,/PQ\.pqAccountFromMnemonic\(w\.mnemonic\.phrase\)/,name);
    assert.doesNotMatch(js,/provider\.getBalance\(/,`${name}.js: ieum1 주소를 ethers getBalance에 넘기면 ENS로 오인함`);
    const pqAt=html.indexOf('/vendor/ieum-pq.js'),pageAt=html.indexOf(`/${name}.js?v=`);
    assert.ok(pqAt>0&&pqAt<pageAt,`${name}.html은 ieum-pq.js를 먼저 실어야 함`);
  }
});
test('안전거래·공증 조회 API는 ieum1 주소를 계약 별칭(0x)으로 바꾼다', async()=>{
  const s=await read('server.js');
  assert.match(s,/if\(isPqAddress\(value\.toLowerCase\(\)\)\)return pqEvmAlias\(value\.toLowerCase\(\)\);/);
  assert.equal((s.match(/if\(pqArg\)arg=pqEvmAlias\(String\(arg\)\.toLowerCase\(\)\);/g)||[]).length,2);
});
test('파일 공증 "내 기록"은 공증 API 계정 경로와 겹치지 않는 /api/proof/attester/를 쓴다', async()=>{
  const js=await read('public/proof.js'),s=await read('server.js');
  assert.match(js,/\/api\/proof\/attester\/\$\{address\}/);assert.doesNotMatch(js,/\/api\/proof\/account\/\$\{address\}/);
  assert.match(s,/kind==='account'\|\|kind==='attester'/);
});
