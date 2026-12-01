import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {attestInterface as I,attestationsByAttester,attestationsByHash,FILE_SCHEMA,getAttestation,notarizeTx,revokeTx} from '../lib/attest.js';
import {id} from 'ethers';

const WHO='0x00000000000000000000000000000000000000A1',UID=id('uid-1'),HASH=id('file-1');
function fakeNode(){return new Promise(resolve=>{const server=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{
  const {id:rid,params}=JSON.parse(body),tx=I.parseTransaction({data:params[0].data});
  const reply=out=>res.end(JSON.stringify({jsonrpc:'2.0',id:rid,result:I.encodeFunctionResult(tx.name,out)}));
  if(tx.name==='get'){if(tx.args[0]!==UID)return res.end(JSON.stringify({jsonrpc:'2.0',id:rid,error:{code:3,message:'execution reverted',data:I.encodeErrorResult('NotFound',[])}}));
    return reply([[FILE_SCHEMA,WHO,WHO,HASH,1900000000n,0n,0n]]);}
  if(tx.name==='issuerLabel')return reply(['IEUM 운영팀']);
  if(tx.name==='byHash'||tx.name==='byAttester')return reply([[UID],1n]);
});});server.listen(0,'127.0.0.1',()=>resolve(server));});}

test('증명 조회: 단건·해시·지갑별, 없는 번호는 null', async () => {
  const server=await fakeNode(),url=`http://127.0.0.1:${server.address().port}`,c='0x00000000000000000000000000000000000000c0';
  try{
    const item=await getAttestation(url,c,UID);
    assert.equal(item.kind,'파일 공증');assert.equal(item.issuer,'IEUM 운영팀');assert.equal(item.dataHash,HASH);assert.equal(item.valid,true);assert.equal(item.time,'2030-03-17T17:46:40.000Z');
    assert.equal(await getAttestation(url,c,id('없음')),null);
    assert.equal(await getAttestation(url,c,'0x12'),null);
    const byHash=await attestationsByHash(url,c,HASH);assert.equal(byHash.total,1);assert.equal(byHash.items[0].uid,UID);
    assert.equal((await attestationsByAttester(url,c,WHO)).items.length,1);
  }finally{server.close();}
});

test('공증·철회 거래를 만들고 잘못된 값은 거절한다', () => {
  const c='0x00000000000000000000000000000000000000c0';
  assert.equal(I.parseTransaction({data:notarizeTx(c,HASH).data}).name,'notarize');
  assert.equal(I.parseTransaction({data:revokeTx(c,UID).data}).args[0],UID);
  assert.throws(()=>notarizeTx(c,'0x1234'),/올바르지/);
});

test('계약·배포 스크립트·서버 연결이 맞다', async () => {
  const art=JSON.parse(await readFile(new URL('../contracts/IeumAttest.json',import.meta.url),'utf8'));
  assert.match(art.bytecode,/^0x6080/);
  for(const fn of ['attest','notarize','revoke','get','isValid','byHash','byAttester','bySubject','setIssuer'])assert.ok(I.getFunction(fn),fn);
  const script=await readFile(new URL('../scripts/deploy-attest.mjs',import.meta.url),'utf8');
  assert.match(script,/pg_advisory_lock\(\$1\)',\[210040006\]/);assert.match(script,/from '\.\.\/lib\/payout-nonce\.js'/);
  assert.doesNotMatch(script,/console\.log\([^)]*key/i);
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/startsWith\('\/api\/proof\/'\)\)return await proofApi\(req,res,url\)/);
  assert.match(src,/pathname==='\/proof'\|\|/);
  const page=await readFile(new URL('../public/proof.js',import.meta.url),'utf8');
  assert.match(page,/crypto\.subtle\.digest\('SHA-256'/);assert.doesNotMatch(page,/FormData|upload/i); // 파일은 서버로 보내지 않는다
});
