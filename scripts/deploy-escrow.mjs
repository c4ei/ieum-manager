// IeumEscrow(안전거래) 계약 배포. 매니저 컨테이너 안에서 실행합니다(지급 지갑 키는 화면에 출력하지 않음).
//   docker compose exec -u ieum manager node scripts/deploy-escrow.mjs --dry-run
//   docker compose exec -u ieum manager node scripts/deploy-escrow.mjs
import {readFileSync} from 'node:fs';
import {Wallet,formatEther,getAddress} from 'ethers';
import {pool} from '../lib/db.js';
import {rpc} from '../lib/rpc.js';
import {PAYOUT_NONCE_SQL} from '../lib/payout-nonce.js';

const dryRun=process.argv.includes('--dry-run');
const key=process.env.IEUM_VOUCHER_PRIVATE_KEY,url=process.env.IEUM_VOUCHER_RPC_URL;
if(!key||!url){console.error('IEUM_VOUCHER_PRIVATE_KEY / IEUM_VOUCHER_RPC_URL 이 필요합니다.');process.exit(1);}
const art=JSON.parse(readFileSync(new URL('../contracts/IeumEscrow.json',import.meta.url),'utf8')),wallet=new Wallet(key);

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function receipt(hash){for(let i=0;i<60;i++){const r=(await rpc(url,'eth_getTransactionReceipt',[hash],10000)).result;if(r)return r;await sleep(2000);}throw new Error(`영수증 대기 시간 초과: ${hash}`);}
async function send(nonce,tx){const raw=await wallet.signTransaction({type:0,chainId:21004,nonce,gasPrice:1n,...tx});const hash=(await rpc(url,'eth_sendRawTransaction',[raw],10000)).result;const r=await receipt(hash);if(Number(r.status)!==1)throw new Error(`거래 실패: ${hash}`);return r;}

const balance=BigInt((await rpc(url,'eth_getBalance',[wallet.address,'latest'])).result);
const gas=BigInt((await rpc(url,'eth_estimateGas',[{from:wallet.address,data:art.bytecode}],10000)).result);
console.log(`배포 지갑 ${wallet.address} · 잔액 ${formatEther(balance)} IEUM · 예상 가스 ${gas}`);
if(dryRun){console.log('--dry-run: 배포하지 않았습니다.');await pool.end();process.exit(0);}

const client=await pool.connect();
try{
  // 출석·상품권 지급과 같은 지갑이라 같은 잠금·nonce 규칙을 씁니다.
  await client.query('SELECT pg_advisory_lock($1)',[210040006]);
  const chainNonce=Number(BigInt((await rpc(url,'eth_getTransactionCount',[wallet.address,'pending'])).result));
  const reserved=Number((await client.query(PAYOUT_NONCE_SQL,[null])).rows[0].nonce)+1;
  const nonce=Math.max(chainNonce,reserved);
  const created=await send(nonce,{data:art.bytecode,gasLimit:gas*12n/10n});
  const contract=getAddress(created.contractAddress);
  console.log(`배포 완료: ${contract} (거래 ${created.transactionHash})`);
  console.log(`\n다음: .env 에 IEUM_ESCROW_CONTRACT=${contract} (운영팀 중재 지갑이 있으면 IEUM_ESCROW_ARBITER=0x… 도) 를 넣은 뒤 docker compose up -d manager`);
}finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();await pool.end();}
