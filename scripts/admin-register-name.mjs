// 관리자 무료 등록(예약어·이전 대상·테스트). 매니저 컨테이너 안에서 실행합니다.
//   docker compose exec manager node scripts/admin-register-name.mjs <이름> <소유자주소> [년수=1]
import {readFileSync} from 'node:fs';
import {Interface,Wallet,getAddress} from 'ethers';
import {pool} from '../lib/db.js';
import {rpc} from '../lib/rpc.js';
import {lookupName,namesContract,normalizeName} from '../lib/names.js';

const PAYOUT_NONCE_SQL='SELECT greatest(coalesce((SELECT max(payout_nonce) FROM ieum_vouchers),-1),coalesce((SELECT max(payout_nonce) FROM ieum_trial_claims),-1),coalesce((SELECT max(payout_nonce) FROM ieum_accrual_checkins),-1))::text AS nonce';
const [rawName,rawOwner,rawYears='1']=process.argv.slice(2);
const key=process.env.IEUM_VOUCHER_PRIVATE_KEY,url=process.env.IEUM_VOUCHER_RPC_URL,contract=namesContract();
if(!rawName||!rawOwner){console.error('사용법: node scripts/admin-register-name.mjs <이름> <소유자주소> [년수]');process.exit(1);}
if(!key||!url||!contract){console.error('IEUM_VOUCHER_PRIVATE_KEY / IEUM_VOUCHER_RPC_URL / IEUM_NAMES_CONTRACT 가 필요합니다.');process.exit(1);}
const name=normalizeName(rawName),owner=getAddress(rawOwner),years=Number(rawYears);
const I=new Interface(JSON.parse(readFileSync(new URL('../contracts/IeumNames.json',import.meta.url),'utf8')).abi),wallet=new Wallet(key);
const before=await lookupName(url,contract,name);
if(!before.valid){console.error('이름 규칙(3~32자 소문자·숫자·하이픈)에 맞지 않습니다.');process.exit(1);}
if(before.active){console.error(`이미 사용 중입니다(소유자 ${before.owner}).`);process.exit(1);}
const client=await pool.connect();
try{
  await client.query('SELECT pg_advisory_lock($1)',[210040006]);
  const chainNonce=Number(BigInt((await rpc(url,'eth_getTransactionCount',[wallet.address,'pending'])).result));
  const nonce=Math.max(chainNonce,Number((await client.query(PAYOUT_NONCE_SQL)).rows[0].nonce)+1);
  const raw=await wallet.signTransaction({type:0,chainId:21004,nonce,gasPrice:1n,gasLimit:500_000n,to:contract,data:I.encodeFunctionData('adminRegister',[name,owner,years])});
  const hash=(await rpc(url,'eth_sendRawTransaction',[raw],10000)).result;
  let receipt=null;for(let i=0;i<60&&!receipt;i++){receipt=(await rpc(url,'eth_getTransactionReceipt',[hash],10000)).result;if(!receipt)await new Promise(r=>setTimeout(r,2000));}
  if(!receipt||Number(receipt.status)!==1)throw new Error(`등록 거래 실패 또는 미확정: ${hash}`);
  const after=await lookupName(url,contract,name);
  console.log(`등록 완료: ${after.fullName} → ${after.address} · 만료 ${after.expiresAt} · 거래 ${hash}`);
  console.log('대표 이름(역방향)은 소유자 지갑에서 setPrimary를 호출해야 표시됩니다.');
}finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();await pool.end();}
