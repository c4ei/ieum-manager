import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {buildNameTx,lookupName,namesInterface as I,normalizeName,ownedNames,priceTable,registerRequest,reverseName,tokenIdOf} from '../lib/names.js';
import {zeroPadValue} from 'ethers';

const OWNER='0x00000000000000000000000000000000000000a1';
function fakeNode(){return new Promise(resolve=>{const server=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{
  const {id,method,params}=JSON.parse(body);
  if(method==='eth_getLogs'){const f=params[0],t=f.topics;let result=[];
    if(t[0]===I.getEvent('Transfer').topicHash&&t[2]===zeroPadValue(OWNER,32))result=[{topics:[t[0],zeroPadValue('0x00',32),t[2],'0x'+tokenIdOf('hspark').toString(16).padStart(64,'0')],data:'0x'}];
    if(t[0]===I.getEvent('Registered').topicHash){const log=I.encodeEventLog('Registered',['0x'+tokenIdOf('hspark').toString(16).padStart(64,'0'),'hspark',OWNER,1900000000n]);result=[{...log,address:f.address}];}
    return res.end(JSON.stringify({jsonrpc:'2.0',id,result}));}
  const tx=I.parseTransaction({data:params[0].data});let out;
  if(tx.name==='recordOf')out=tx.args[0]==='hspark'?[OWNER,OWNER,1900000000n,true]:['0x'+'0'.repeat(40),'0x'+'0'.repeat(40),0n,false];
  if(tx.name==='available')out=[tx.args[0]!=='hspark'];
  if(tx.name==='price')out=[100000000000000000n*BigInt(tx.args[1])];
  if(tx.name==='priceTable')out=[[64n,16n,4n,1n,25n].map(v=>v*10n**16n*(v===25n?1n:100n))];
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
    const prices=await priceTable(url,contract);assert.deepEqual(prices.map(p=>p.yearlyPrice),['64.0','16.0','4.0','1.0','0.25']);
    const owned=await ownedNames(url,contract,OWNER);assert.deepEqual(owned.map(n=>n.fullName),['hspark.ieum']);
    const transfer=I.parseTransaction({data:buildNameTx(contract,'transfer',{name:'hspark',from:OWNER,to:OWNER}).data});assert.equal(transfer.name,'transferFrom');assert.equal(transfer.args[2],tokenIdOf('hspark'));
    const renew=buildNameTx(contract,'renew',{name:'hspark',years:3,valueWei:3n});assert.equal(renew.value,'0x3');assert.equal(I.parseTransaction({data:renew.data}).name,'renew');
    assert.throws(()=>buildNameTx(contract,'burn',{name:'hspark'}),/지원하지/);
    const tx=registerRequest(contract,{name:'newname',owner:'',years:2,valueWei:200000000000000000n});
    assert.equal(tx.to,contract);assert.equal(tx.value,'0x2c68af0bb140000');
    const decoded=I.parseTransaction({data:tx.data});assert.equal(decoded.name,'register');assert.equal(decoded.args[0],'newname');assert.equal(Number(decoded.args[2]),2);
  }finally{server.close();}
});

test('계약 산출물과 배포 스크립트가 서로 맞다', async () => {
  const art=JSON.parse(await readFile(new URL('../contracts/IeumNames.json',import.meta.url),'utf8'));
  assert.match(art.bytecode,/^0x6080/);
  for(const fn of ['register','renew','resolve','nameOf','setReserved','adminRegister','priceTable','transferFrom','tokenURI'])assert.ok(I.getFunction(fn),fn);
  const script=await readFile(new URL('../scripts/deploy-names.mjs',import.meta.url),'utf8');
  assert.match(script,/openPayoutAdmin\(\)/);assert.match(script,/admin\.lock\(/);
  assert.doesNotMatch(script,/console\.log\([^)]*key/i);
});

test('이름 API가 요청 분기에 연결돼 있다', async () => {
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/startsWith\('\/api\/names\/'\)\)return await namesApi\(req,res,url\)/);
  assert.match(src,/pathname==='\/rpc'\)return await publicRpc/);
  // 공개 RPC는 서명·계정 관련 메서드를 넘기지 않는다
  const allowed=src.match(/PUBLIC_RPC_METHODS=new Set\(\[([^\]]*)\]/)[1];
  for(const banned of ['eth_sendTransaction','eth_sign','personal_','admin_','debug_'])assert.ok(!allowed.includes(banned),banned);
  // ieum_ 메서드는 웹 지갑 ieum1 서명 송금에 필요한 두 개만 연다(키를 다루는 ieum_newMnemonic 등은 막음)
  assert.deepEqual(allowed.match(/'ieum_[A-Za-z]+'/g),["'ieum_feeQuote'","'ieum_sendSignedTransaction'"]);
  assert.ok(allowed.includes('eth_sendRawTransaction'));
});

test('이름 사용료 수입은 등록·갱신 거래 금액 합계(무료 등록 제외)',async()=>{
  const {nameIncome}=await import('../lib/names.js');
  const http=await import('node:http');
  const logs=[{transactionHash:'0xa'},{transactionHash:'0xa'},{transactionHash:'0xb'},{transactionHash:'0xc'}];
  const values={'0xa':'0x3782dace9d900000','0xb':'0x0','0xc':'0xde0b6b3a7640000'};
  const server=http.createServer(async(req,res)=>{let b='';for await(const c of req)b+=c;const m=JSON.parse(b);const result=m.method==='eth_getLogs'?logs:{value:values[m.params[0]]};res.end(JSON.stringify({jsonrpc:'2.0',id:m.id,result}));});
  await new Promise(r=>server.listen(0,r));
  try{const r=await nameIncome(`http://127.0.0.1:${server.address().port}`,'0x0336E6A1ff78F930aCB6Abd87783A27F50e6B97f');assert.deepEqual(r,{count:2,wei:'5000000000000000000',truncated:false});}
  finally{server.close();}
});
