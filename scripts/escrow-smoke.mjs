// 운영 안전거래 점검: 임시 ieum1 지갑 2개로 거래 만들기→구매확정, 거래 만들기→환불을 실제 체인에서 확인하고 남은 IEUM을 지급 지갑으로 돌려놓습니다.
//   docker compose exec -u ieum manager node scripts/escrow-smoke.mjs
// 지급 지갑에서 약 0.03 IEUM을 잠시 빌려 쓰고, 수수료로 쓴 아주 적은 양만 빠집니다. 임시 지갑 키는 출력하지 않습니다.
import {randomBytes} from 'node:crypto';
import {formatEther,getAddress,parseEther} from 'ethers';
import {buildEscrowTx,defaultArbiter,escrowContract,getDeal} from '../lib/escrow.js';
import {ML_DSA44_SIGNATURE_HEX,fetchFeeQuote,pqAccountFromSeed,pqEvmAlias,quoteFee} from '../lib/pq-payout.js';
import {hide,openPayoutAdmin,sendPqEvmAs,sendPqTransferAs} from '../lib/admin-chain.js';

const AMOUNT='0.01';
const temp=()=>{const a=pqAccountFromSeed(randomBytes(32).toString('hex'));return {...a,alias:getAddress(pqEvmAlias(a.address))};};
const ok=(cond,msg)=>{if(!cond)throw new Error(`실패: ${msg}`);console.log(`  ✔ ${msg}`);};

let admin;
try{
  const contract=escrowContract();if(!contract)throw new Error('IEUM_ESCROW_CONTRACT 가 필요합니다.');
  admin=openPayoutAdmin();
  const {call}=admin,buyer=temp(),seller=temp();
  const balance=async a=>BigInt(await call('eth_getBalance',[a,'latest']));
  const send=(who,tx)=>sendPqEvmAs(call,who,{to:tx.to,data:tx.data,value:BigInt(tx.value||0)});
  const idOf=r=>Number(BigInt(r.logs.find(l=>l.address.toLowerCase()===contract.toLowerCase()).topics[1]));
  // 별칭으로 받은 대금은 그 지갑의 다음 계약 거래 때 ieum1 잔액으로 합쳐지므로, 합친 뒤 지급 지갑으로 돌려보냅니다.
  async function sweep(w){
    if(await balance(w.alias)>0n)await sendPqEvmAs(call,w,{to:w.alias,data:'0x',gasLimit:21_000n});
    const bal=await balance(w.address),fee=quoteFee(await fetchFeeQuote(call,w.address),ML_DSA44_SIGNATURE_HEX);
    if(bal>fee)await sendPqTransferAs(call,w,{to:admin.address,value:bal-fee});
  }
  console.log(`계약 ${contract} · 중재자 ${defaultArbiter()||'없음'}`);
  await admin.lock(async()=>{
    await admin.transfer({to:buyer.address,value:parseEther('0.025')});
    await admin.transfer({to:seller.address,value:parseEther('0.005')});
  });
  console.log(`임시 구매자 ${buyer.address} · 임시 판매자 ${seller.address}`);
  try{
    const opts={seller:seller.alias,arbiter:defaultArbiter(),from:buyer.alias,days:3,title:'운영 점검(자동 테스트)',amount:AMOUNT};
    console.log('1) 만들기 → 구매확정');
    const id1=idOf(await send(buyer,buildEscrowTx(contract,'create',opts)));
    let d=await getDeal(admin.url,contract,id1);ok(d.state==='funded'&&d.amount===AMOUNT,`#${id1} 대금 보관 중 ${d.amount} IEUM`);
    const s0=await balance(seller.alias);
    await send(buyer,buildEscrowTx(contract,'release',{id:id1}));
    d=await getDeal(admin.url,contract,id1);ok(d.state==='released',`#${id1} 구매확정`);
    ok(await balance(seller.alias)-s0===parseEther(AMOUNT),'판매자가 0.01 IEUM을 받음');

    console.log('2) 만들기 → 판매자 환불');
    const id2=idOf(await send(buyer,buildEscrowTx(contract,'create',opts)));
    const b0=await balance(buyer.alias);
    await send(seller,buildEscrowTx(contract,'refund',{id:id2}));
    d=await getDeal(admin.url,contract,id2);ok(d.state==='refunded',`#${id2} 환불됨`);
    ok(await balance(buyer.alias)-b0===parseEther(AMOUNT),'구매자가 0.01 IEUM을 돌려받음');
    console.log(`\n확인 링크: https://iem.aah.name/escrow/${id1} · https://iem.aah.name/escrow/${id2}`);
  }finally{
    await sweep(buyer).catch(e=>console.error('구매자 잔액 회수 실패',hide(e.message)));
    await sweep(seller).catch(e=>console.error('판매자 잔액 회수 실패',hide(e.message)));
    console.log(`남은 IEUM은 지급 지갑으로 돌려놨어요. (임시 지갑 잔액 ${formatEther(await balance(buyer.address))} / ${formatEther(await balance(seller.address))})`);
  }
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exitCode=1;}
finally{await admin?.end();}
