// IeumNames 계약 배포. 매니저 컨테이너 안에서 실행합니다(지급 지갑 키는 화면에 출력하지 않음).
//   docker compose exec manager node scripts/deploy-names.mjs --dry-run
//   docker compose exec manager node scripts/deploy-names.mjs --three 1 --four 0.3 --five 0.1
import {readFileSync} from 'node:fs';
import {Interface,Wallet,formatEther,getAddress,parseEther} from 'ethers';
import {pool} from '../lib/db.js';
import {rpc} from '../lib/rpc.js';

const PAYOUT_NONCE_SQL='SELECT greatest(coalesce((SELECT max(payout_nonce) FROM ieum_vouchers),-1),coalesce((SELECT max(payout_nonce) FROM ieum_trial_claims),-1),coalesce((SELECT max(payout_nonce) FROM ieum_accrual_checkins),-1))::text AS nonce';
const RESERVED=['ieum','aah','admin','root','system','official','support','help','security','wallet','node','validator','manager','explorer','staking'];
const args=process.argv.slice(2),opt=(k,d)=>{const i=args.indexOf(`--${k}`);return i>=0?args[i+1]:d;};
const dryRun=args.includes('--dry-run');
const key=process.env.IEUM_VOUCHER_PRIVATE_KEY,url=process.env.IEUM_VOUCHER_RPC_URL;
if(!key||!url){console.error('IEUM_VOUCHER_PRIVATE_KEY / IEUM_VOUCHER_RPC_URL 이 필요합니다.');process.exit(1);}
const art=JSON.parse(readFileSync(new URL('../contracts/IeumNames.json',import.meta.url),'utf8')),I=new Interface(art.abi),wallet=new Wallet(key);
const prices=[opt('three','1'),opt('four','0.3'),opt('five','0.1')].map(v=>parseEther(v));
const treasury=getAddress(opt('treasury',wallet.address));
const deployData=art.bytecode+I.encodeDeploy([treasury,...prices]).slice(2);

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function receipt(hash){for(let i=0;i<60;i++){const r=(await rpc(url,'eth_getTransactionReceipt',[hash],10000)).result;if(r)return r;await sleep(2000);}throw new Error(`영수증 대기 시간 초과: ${hash}`);}
async function send(nonce,tx){const raw=await wallet.signTransaction({type:0,chainId:21004,nonce,gasPrice:1n,...tx});const hash=(await rpc(url,'eth_sendRawTransaction',[raw],10000)).result;const r=await receipt(hash);if(Number(r.status)!==1)throw new Error(`거래 실패: ${hash}`);return r;}

const balance=BigInt((await rpc(url,'eth_getBalance',[wallet.address,'latest'])).result);
const gas=BigInt((await rpc(url,'eth_estimateGas',[{from:wallet.address,data:deployData}],10000)).result);
console.log(`배포 지갑 ${wallet.address} · 잔액 ${formatEther(balance)} IEUM · 예상 가스 ${gas}`);
console.log(`연 등록비 3글자 ${formatEther(prices[0])} / 4글자 ${formatEther(prices[1])} / 5글자+ ${formatEther(prices[2])} IEUM · 수령 ${treasury}`);
console.log(`예약어 ${RESERVED.length}개: ${RESERVED.join(', ')}`);
if(dryRun){console.log('--dry-run: 배포하지 않았습니다.');await pool.end();process.exit(0);}

const client=await pool.connect();
try{
  // 출석·상품권 지급과 같은 지갑이라 같은 잠금·nonce 규칙을 씁니다.
  await client.query('SELECT pg_advisory_lock($1)',[210040006]);
  const chainNonce=Number(BigInt((await rpc(url,'eth_getTransactionCount',[wallet.address,'pending'])).result));
  const reserved=Number((await client.query(PAYOUT_NONCE_SQL)).rows[0].nonce)+1;
  let nonce=Math.max(chainNonce,reserved);
  const created=await send(nonce++,{data:deployData,gasLimit:gas*12n/10n});
  const contract=getAddress(created.contractAddress);
  console.log(`배포 완료: ${contract} (거래 ${created.transactionHash})`);
  await send(nonce++,{to:contract,data:I.encodeFunctionData('setReserved',[RESERVED,true]),gasLimit:1_500_000n});
  console.log('예약어 등록 완료');
  console.log(`\n다음: .env 에 IEUM_NAMES_CONTRACT=${contract} 추가 후 docker compose up -d manager`);
}finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();await pool.end();}
