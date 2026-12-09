// 지급 지갑(IEUM_VOUCHER_PRIVATE_KEY)에서 테스트 지갑으로 소액을 보냅니다. 매니저 컨테이너 안에서 실행합니다.
//   docker compose exec -u ieum manager node scripts/fund-test-wallet.mjs [받는주소] [IEUM=0.001]
import {Wallet,getAddress,parseEther,formatEther} from 'ethers';
import {pool} from '../lib/db.js';
import {rpc} from '../lib/rpc.js';
import {PAYOUT_NONCE_SQL} from '../lib/payout-nonce.js';

const DEFAULT_TO='0xF39863E100844aA28b732d011B04BB586712Fc31',MAX=parseEther('1');
const [rawTo=DEFAULT_TO,rawAmount='0.001']=process.argv.slice(2);
const key=process.env.IEUM_VOUCHER_PRIVATE_KEY,url=process.env.IEUM_VOUCHER_RPC_URL;
if(!key||!url){console.error('IEUM_VOUCHER_PRIVATE_KEY / IEUM_VOUCHER_RPC_URL 가 필요합니다.');process.exit(1);}
const to=getAddress(rawTo),value=parseEther(rawAmount);
if(value<=0n||value>MAX){console.error('금액은 0 초과 1 IEUM 이하만 허용합니다.');process.exit(1);}
const wallet=new Wallet(key);
const balance=async a=>BigInt((await rpc(url,'eth_getBalance',[a,'latest'])).result);
console.log(`보내는 지갑 ${wallet.address} 잔액 ${formatEther(await balance(wallet.address))} IEUM`);

const client=await pool.connect();
try{
  // 수도꼭지·바우처 지급과 같은 지갑이므로 같은 잠금과 nonce 규칙을 씁니다.
  await client.query('SELECT pg_advisory_lock($1)',[210040006]);
  const chainNonce=Number(BigInt((await rpc(url,'eth_getTransactionCount',[wallet.address,'pending'])).result));
  const nonce=Math.max(chainNonce,Number((await client.query(PAYOUT_NONCE_SQL,[null])).rows[0].nonce)+1);
  const raw=await wallet.signTransaction({type:0,chainId:21004,nonce,gasPrice:1n,gasLimit:21_000n,to,value});
  const hash=(await rpc(url,'eth_sendRawTransaction',[raw],10000)).result;
  let receipt=null;for(let i=0;i<60&&!receipt;i++){receipt=(await rpc(url,'eth_getTransactionReceipt',[hash],10000)).result;if(!receipt)await new Promise(r=>setTimeout(r,2000));}
  if(!receipt||Number(receipt.status)!==1)throw new Error(`송금 실패 또는 미확정: ${hash}`);
  console.log(`송금 완료: ${rawAmount} IEUM → ${to} · 거래 ${hash}`);
  console.log(`받는 지갑 잔액 ${formatEther(await balance(to))} IEUM`);
}finally{
  await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});
  client.release();await pool.end();
}
