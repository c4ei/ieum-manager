import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {lookupName,namesInterface as I,normalizeName,registerRequest,reverseName} from '../lib/names.js';

const OWNER='0x00000000000000000000000000000000000000a1';
function fakeNode(){return new Promise(resolve=>{const server=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{
  const {id,params}=JSON.parse(body),tx=I.parseTransaction({data:params[0].data});let out;
  if(tx.name==='recordOf')out=tx.args[0]==='hspark'?[OWNER,OWNER,1900000000n,true]:['0x'+'0'.repeat(40),'0x'+'0'.repeat(40),0n,false];
  if(tx.name==='available')out=[tx.args[0]!=='hspark'];
  if(tx.name==='price')out=[100000000000000000n*BigInt(tx.args[1])];
  if(tx.name==='nameOf')out=[tx.args[0].toLowerCase()===OWNER?'hspark':''];
  res.end(JSON.stringify({jsonrpc:'2.0',id,result:I.encodeFunctionResult(tx.name,out)}));});});
  server.listen(0,'127.0.0.1',()=>resolve(server));});}

test('이름 입력을 계약 규칙에 맞게 정리한다', () => {
  assert.equal(normalizeName(' HSPark.ieum '),'hspark');
});

test('이름 조회·역방향·등록 거래를 만든다', async () => {
  const server=await fakeNode(),url=`http://127.0.0.1:${server.address().port}`,contract='0x00000000000000000000000000000000000000c0';
  try{
    const used=await lookupName(url,contract,'HSPark.ieum');
    assert.equal(used.available,false);assert.equal(used.active,true);assert.equal(used.address.toLowerCase(),OWNER);assert.equal(used.yearlyPrice,'0.1');
    const free=await lookupName(url,contract,'newname');assert.equal(free.available,true);assert.equal(free.owner,null);
    assert.equal((await lookupName(url,contract,'ab')).valid,false);
    assert.equal(await reverseName(url,contract,OWNER),'hspark.ieum');
    const tx=registerRequest(contract,{name:'newname',owner:'',years:2,valueWei:200000000000000000n});
    assert.equal(tx.to,contract);assert.equal(tx.value,'0x2c68af0bb140000');
    const decoded=I.parseTransaction({data:tx.data});assert.equal(decoded.name,'register');assert.equal(decoded.args[0],'newname');assert.equal(Number(decoded.args[2]),2);
  }finally{server.close();}
});

test('계약 산출물과 배포 스크립트가 서로 맞다', async () => {
  const art=JSON.parse(await readFile(new URL('../contracts/IeumNames.json',import.meta.url),'utf8'));
  assert.match(art.bytecode,/^0x6080/);
  for(const fn of ['register','renew','resolve','nameOf','setReserved','adminRegister'])assert.ok(I.getFunction(fn),fn);
  const script=await readFile(new URL('../scripts/deploy-names.mjs',import.meta.url),'utf8');
  assert.match(script,/pg_advisory_lock\(\$1\)',\[210040006\]/);
  assert.doesNotMatch(script,/console\.log\([^)]*key/i);
});
