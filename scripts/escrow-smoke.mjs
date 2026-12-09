// 운영 안전거래 점검: 임시 지갑 2개로 거래 만들기→구매확정, 거래 만들기→환불을 실제 체인에서 확인하고 남은 IEUM을 지급 지갑으로 돌려놓습니다.
//   docker compose exec -u ieum manager node scripts/escrow-smoke.mjs
// 지급 지갑에서 약 0.03 IEUM을 잠시 빌려 쓰고, 가스로 쓴 아주 적은 양만 빠집니다. 임시 지갑 키는 출력하지 않습니다.
import {Wallet,formatEther,parseEther} from 'ethers';
import {pool} from '../lib/db.js';
import {rpc} from '../lib/rpc.js';
import {PAYOUT_NONCE_SQL} from '../lib/payout-nonce.js';
import {buildEscrowTx,defaultArbiter,escrowContract,getDeal} from '../lib/escrow.js';

const key=process.env.IEUM_VOUCHER_PRIVATE_KEY,url=process.env.IEUM_VOUCHER_RPC_URL,contract=escrowContract();
if(!key||!url||!contract){console.error('IEUM_VOUCHER_PRIVATE_KEY / IEUM_VOUCHER_RPC_URL / IEUM_ESCROW_CONTRACT 가 필요합니다.');process.exit(1);}
const payout=new Wallet(key),buyer=Wallet.createRandom(),seller=Wallet.createRandom(),AMOUNT='0.01';
const call=(m,p)=>rpc(url,m,p,10000).then(r=>r.result);
const balance=async a=>BigInt(await call('eth_getBalance',[a,'latest']));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function send(w,tx,nonce){
  const gasPrice=BigInt(await call('eth_gasPrice',[])||1);
  const gasLimit=tx.gasLimit||BigInt(await call('eth_estimateGas',[{from:w.address,to:tx.to,data:tx.data||'0x',value:'0x'+BigInt(tx.value||0).toString(16)}]))*12n/10n+21000n;
  nonce??=Number(BigInt(await call('eth_getTransactionCount',[w.address,'pending'])));
  const hash=await call('eth_sendRawTransaction',[await w.signTransaction({type:0,chainId:21004,nonce,gasPrice,gasLimit,to:tx.to,data:tx.data||'0x',value:BigInt(tx.value||0)})]);
  for(let i=0;i<60;i++){const r=await call('eth_getTransactionReceipt',[hash]);if(r){if(Number(r.status)!==1)throw new Error(`거래 실패 ${hash}`);return r;}await sleep(2000);}
  throw new Error(`영수증 대기 시간 초과 ${hash}`);
}
const idOf=r=>Number(BigInt(r.logs.find(l=>l.address.toLowerCase()===contract.toLowerCase()).topics[1]));
const ok=(cond,msg)=>{if(!cond)throw new Error(`실패: ${msg}`);console.log(`  ✔ ${msg}`);};
async function sweep(w){ // 남은 IEUM을 지급 지갑으로 돌려놓기
  const gasPrice=BigInt(await call('eth_gasPrice',[])||1),fee=21000n*gasPrice,bal=await balance(w.address);
  if(bal>fee)await send(w,{to:payout.address,value:bal-fee,gasLimit:21000n});
}

console.log(`계약 ${contract} · 중재자 ${defaultArbiter()||'없음'}`);
const client=await pool.connect();
try{
  await client.query('SELECT pg_advisory_lock($1)',[210040006]);
  const chainNonce=Number(BigInt(await call('eth_getTransactionCount',[payout.address,'pending'])));
  let nonce=Math.max(chainNonce,Number((await client.query(PAYOUT_NONCE_SQL,[null])).rows[0].nonce)+1);
  await send(payout,{to:buyer.address,value:parseEther('0.025'),gasLimit:21000n},nonce++);
  await send(payout,{to:seller.address,value:parseEther('0.005'),gasLimit:21000n},nonce++);
}finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();}
console.log(`임시 구매자 ${buyer.address} · 임시 판매자 ${seller.address}`);

try{
  const opts={seller:seller.address,arbiter:defaultArbiter(),from:buyer.address,days:3,title:'운영 점검(자동 테스트)',amount:AMOUNT};
  console.log('1) 만들기 → 구매확정');
  const id1=idOf(await send(buyer,buildEscrowTx(contract,'create',opts)));
  let d=await getDeal(url,contract,id1);ok(d.state==='funded'&&d.amount===AMOUNT,`#${id1} 대금 보관 중 ${d.amount} IEUM`);
  const s0=await balance(seller.address);
  await send(buyer,buildEscrowTx(contract,'release',{id:id1}));
  d=await getDeal(url,contract,id1);ok(d.state==='released',`#${id1} 구매확정`);
  ok(await balance(seller.address)-s0===parseEther(AMOUNT),'판매자가 0.01 IEUM을 받음');

  console.log('2) 만들기 → 판매자 환불');
  const id2=idOf(await send(buyer,buildEscrowTx(contract,'create',opts)));
  const b0=await balance(buyer.address);
  await send(seller,buildEscrowTx(contract,'refund',{id:id2}));
  d=await getDeal(url,contract,id2);ok(d.state==='refunded',`#${id2} 환불됨`);
  ok(await balance(buyer.address)-b0===parseEther(AMOUNT),'구매자가 0.01 IEUM을 돌려받음');
  console.log(`\n확인 링크: https://iem.aah.name/escrow/${id1} · https://iem.aah.name/escrow/${id2}`);
}finally{
  await sweep(buyer).catch(e=>console.error('구매자 잔액 회수 실패',e.message));
  await sweep(seller).catch(e=>console.error('판매자 잔액 회수 실패',e.message));
  console.log(`남은 IEUM은 지급 지갑으로 돌려놨어요. (임시 지갑 잔액 ${formatEther(await balance(buyer.address))} / ${formatEther(await balance(seller.address))})`);
  await pool.end();
}
