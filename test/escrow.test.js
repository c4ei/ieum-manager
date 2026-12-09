import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {buildEscrowTx,dealsOf,escrowInterface as I,getDeal} from '../lib/escrow.js';
import {parseEther} from 'ethers';

const C='0x00000000000000000000000000000000000000c0',B='0x00000000000000000000000000000000000000b1',S='0x00000000000000000000000000000000000000b2',A='0x00000000000000000000000000000000000000a1';
const deal=(state,deadline=1900000000n)=>[B,S,A,1800000000n,deadline,0n,state,parseEther('2'),0n,'중고 키보드'];
function fakeNode(){return new Promise(resolve=>{const server=http.createServer((req,res)=>{let body='';req.on('data',c=>body+=c);req.on('end',()=>{
  const {id:rid,params}=JSON.parse(body),tx=I.parseTransaction({data:params[0].data});
  const reply=out=>res.end(JSON.stringify({jsonrpc:'2.0',id:rid,result:I.encodeFunctionResult(tx.name,out)}));
  if(tx.name==='get'){if(tx.args[0]!==1n)return res.end(JSON.stringify({jsonrpc:'2.0',id:rid,error:{code:3,message:'execution reverted',data:I.encodeErrorResult('NotFound',[])}}));return reply([deal(1)]);}
  if(tx.name==='dealsOf')return reply([[1n,2n],[deal(1),deal(2,1000n)],2n]);
});});server.listen(0,'127.0.0.1',()=>resolve(server));});}

test('거래 조회: 단건·지갑별, 없는 번호는 null', async () => {
  const server=await fakeNode(),url=`http://127.0.0.1:${server.address().port}`;
  try{
    const d=await getDeal(url,C,'1');
    assert.equal(d.state,'funded');assert.equal(d.stateLabel,'대금 보관 중');assert.equal(d.amount,'2.0');assert.equal(d.title,'중고 키보드');assert.equal(d.open,true);assert.equal(d.claimable,false);assert.equal(d.toSeller,null);
    assert.equal(await getDeal(url,C,'2'),null);assert.equal(await getDeal(url,C,'abc'),null);
    const list=await dealsOf(url,C,B);assert.equal(list.total,2);assert.equal(list.items[1].state,'disputed');assert.equal(list.items[1].claimable,false);
  }finally{server.close();}
});

test('안전거래 거래 데이터를 만들고 잘못된 값은 거절한다', () => {
  const t=buildEscrowTx(C,'create',{seller:S,arbiter:A,from:B,days:7,title:'중고 키보드',amount:'1.5'}),p=I.parseTransaction({data:t.data,value:t.value});
  assert.equal(p.name,'create');assert.equal(p.args[2],7n*86400n);assert.equal(BigInt(t.value),parseEther('1.5'));
  assert.equal(I.parseTransaction({data:buildEscrowTx(C,'create',{seller:S,days:3,title:'x',amount:'1'}).data}).args[1],'0x0000000000000000000000000000000000000000');
  assert.throws(()=>buildEscrowTx(C,'create',{seller:B,from:B,days:7,title:'x',amount:'1'}),/같아요/);
  assert.throws(()=>buildEscrowTx(C,'create',{seller:S,arbiter:S,days:7,title:'x',amount:'1'}),/중재자/);
  assert.throws(()=>buildEscrowTx(C,'create',{seller:S,days:5,title:'x',amount:'1'}),/기한/);
  assert.throws(()=>buildEscrowTx(C,'create',{seller:S,days:7,title:'x',amount:'0'}),/0보다/);
  assert.throws(()=>buildEscrowTx(C,'create',{seller:S,days:7,title:'x',amount:'1e3'}),/금액/);
  assert.throws(()=>buildEscrowTx(C,'create',{seller:S,days:7,title:'가'.repeat(27),amount:'1'}),/길어요/);
  assert.equal(I.parseTransaction({data:buildEscrowTx(C,'release',{id:'3'}).data}).args[0],3n);
  assert.equal(I.parseTransaction({data:buildEscrowTx(C,'resolve',{id:'3',toSeller:'0.5'}).data}).args[1],parseEther('0.5'));
  assert.throws(()=>buildEscrowTx(C,'release',{id:'0'}),/거래 번호/);
  assert.throws(()=>buildEscrowTx(C,'steal',{id:'1'}),/지원하지/);
});

test('계약·배포 스크립트·서버 연결이 맞다', async () => {
  const art=JSON.parse(await readFile(new URL('../contracts/IeumEscrow.json',import.meta.url),'utf8'));
  assert.match(art.bytecode,/^0x6080/);
  for(const fn of ['create','release','refund','claim','dispute','resolve','extend','withdraw','get','dealsOf','pending'])assert.ok(I.getFunction(fn),fn);
  const script=await readFile(new URL('../scripts/deploy-escrow.mjs',import.meta.url),'utf8');
  assert.match(script,/openPayoutAdmin\(\)/);assert.match(script,/admin\.lock\(/);assert.doesNotMatch(script,/console\.log\([^)]*key/i);
  const src=await readFile(new URL('../server.js',import.meta.url),'utf8');
  assert.match(src,/startsWith\('\/api\/escrow\/'\)\)return await escrowApi\(req,res,url\)/);
  assert.match(src,/pathname==='\/escrow'\|\|/);
});
