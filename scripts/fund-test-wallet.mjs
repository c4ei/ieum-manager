// 지급 지갑(ieum1)에서 테스트 지갑으로 소액을 보냅니다. 매니저 컨테이너 안에서 실행합니다.
//   docker compose exec -u ieum manager node scripts/fund-test-wallet.mjs <받는 0x 또는 ieum1> [IEUM=0.001]
import {formatEther,getAddress,parseEther} from 'ethers';
import {isPqAddress} from '../lib/pq-payout.js';
import {hide,openPayoutAdmin} from '../lib/admin-chain.js';

const MAX=parseEther('1');
const [rawTo,rawAmount='0.001']=process.argv.slice(2);
if(!rawTo){console.error('사용법: node scripts/fund-test-wallet.mjs <받는주소> [IEUM]');process.exit(1);}
try{
  const to=isPqAddress(rawTo)?rawTo:getAddress(rawTo).toLowerCase(),value=parseEther(rawAmount);
  if(value<=0n||value>MAX)throw new Error('금액은 0 초과 1 IEUM 이하만 허용합니다.');
  const admin=openPayoutAdmin();
  try{
    const balance=async a=>BigInt(await admin.call('eth_getBalance',[a,'latest']));
    console.log(`보내는 지갑 ${admin.address} 잔액 ${formatEther(await balance(admin.address))} IEUM`);
    const {receipt}=await admin.lock(()=>admin.transfer({to,value}));
    console.log(`송금 완료: ${rawAmount} IEUM → ${to} · 거래 ${receipt.transactionHash}`);
    console.log(`받는 지갑 잔액 ${formatEther(await balance(to))} IEUM`);
  }finally{await admin.end();}
}catch(e){console.error(`✘ ${hide(e.message)}`);process.exit(1);}
