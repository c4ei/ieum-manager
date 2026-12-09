// 관리 스크립트가 지급 지갑(ieum1)으로 계약 배포·호출·송금할 때 쓰는 공통 도구.
// 지급 지갑과 nonce를 함께 쓰므로 같은 잠금(210040006)과 nextPayoutNonce 규칙을 따릅니다. 키는 출력하지 않습니다.
import {randomBytes} from 'node:crypto';
import {pool} from './db.js';
import {rpc} from './rpc.js';
import {createPayoutWallet} from './payout-wallet.js';
import {nextPayoutNonce} from './payout-nonce.js';
import {ML_DSA44_SIGNATURE_HEX,fetchFeeQuote,pqAccountFromSeed,pqEvmAlias,quoteFee,signPqEvm,signPqPayout} from './pq-payout.js';

export const PAYOUT_LOCK=210040006;
const GWEI=1_000_000_000n,BLOCK_GAS_LIMIT=30_000_000n;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// 오류에 섞여 나올 수 있는 64자리 이상 hex(키·seed)를 가립니다.
export const hide=text=>String(text??'').replace(/[0-9a-f]{64,}/gi,m=>`${m.slice(0,6)}…(가림)`);

export function rpcCaller(url){return (method,params=[])=>rpc(url,method,params,15000).then(r=>r.result);}

// 계약 거래 가스. 바이트 요금(v12)은 서명한 가스 예산 안에서 빠지므로 그만큼 가스를 더 잡습니다.
export async function pqEvmGas(call,{from,alias,to,data,value=0n,gasLimit}){
  const quote=await fetchFeeQuote(call,from);
  const rate=BigInt(quote.baseFeePerByte),gasPrice=rate>GWEI?rate:GWEI;
  const hexLen=BigInt(String(data||'0x').replace(/^0x/i,'').length);
  const byteFee=quoteFee(quote,ML_DSA44_SIGNATURE_HEX,hexLen);
  let gas=gasLimit?BigInt(gasLimit):null;
  if(!gas){
    // 배포 추정은 임의 주소로: 노드 추정은 별칭 nonce(항상 0)로 계약 주소를 계산해 두 번째 배포부터 주소가 겹칩니다.
    const req={from:to?alias:`0x${randomBytes(20).toString('hex')}`,data:data||'0x',value:`0x${BigInt(value).toString(16)}`};if(to)req.to=to;
    gas=BigInt(await call('eth_estimateGas',[req]))*12n/10n;
  }
  const limit=gas+(byteFee+gasPrice-1n)/gasPrice;
  if(limit>BLOCK_GAS_LIMIT)throw new Error(`가스 한도 ${limit}가 블록 한도 30,000,000을 넘습니다.`);
  return {gasLimit:limit,gasPrice,budget:limit*gasPrice};
}

export async function waitReceipt(call,hash,tries=90){
  for(let i=0;i<tries;i++){const r=await call('eth_getTransactionReceipt',[hash]);if(r)return r;await sleep(2000);}
  throw new Error(`영수증 대기 시간 초과: ${hash}`);
}
const assertOk=(r,hash,what)=>{if(Number(r.status)!==1)throw new Error(`${what} 실패: ${hash}`);return r;};

// 임의 ieum1 계정(시험용 임시 지갑 등)으로 계약 호출. nonce는 체인 pending 값을 씁니다.
export async function sendPqEvmAs(call,account,{to='',data='0x',value=0n,gasLimit,nonce}={}){
  const alias=pqEvmAlias(account.address);
  const gas=await pqEvmGas(call,{from:account.address,alias,to,data,value,gasLimit});
  nonce??=Number(BigInt(await call('eth_getTransactionCount',[account.address,'pending'])));
  const signed=signPqEvm(account,{to,value,nonce,data,...gas});
  const hash=await call('ieum_sendSignedTransaction',[JSON.parse(signed.raw)]);
  return assertOk(await waitReceipt(call,hash||signed.expectedHash),hash,'계약 거래');
}
export async function sendPqTransferAs(call,account,{to,value,nonce}){
  const quote=await fetchFeeQuote(call,account.address),fee=quoteFee(quote,ML_DSA44_SIGNATURE_HEX);
  nonce??=Number(BigInt(await call('eth_getTransactionCount',[account.address,'pending'])));
  const signed=signPqPayout(account,{to,value,nonce,fee});
  const hash=await call('ieum_sendSignedTransaction',[JSON.parse(signed.raw)]);
  return {fee,receipt:assertOk(await waitReceipt(call,hash||signed.expectedHash),hash,'송금')};
}

// 지급 지갑(IEUM_PAYOUT_PQ_SEED) 관리 세션. 쓰기 작업은 lock() 안에서만 합니다.
export function openPayoutAdmin({url=process.env.IEUM_VOUCHER_RPC_URL,seed=process.env.IEUM_PAYOUT_PQ_SEED}={}){
  if(!url)throw new Error('IEUM_VOUCHER_RPC_URL 이 필요합니다.');
  if(!seed)throw new Error('IEUM_PAYOUT_PQ_SEED 가 필요합니다(ieum1 지급 지갑).');
  const account=pqAccountFromSeed(seed),wallet=createPayoutWallet({pqSeed:seed}),call=rpcCaller(url);
  const alias=pqEvmAlias(account.address);
  let client=null;
  const nextNonce=()=>{if(!client)throw new Error('lock() 안에서만 거래를 보낼 수 있습니다.');return nextPayoutNonce(client,call,wallet);};
  return {
    url,call,account,address:account.address,alias,wallet,
    async balances(){
      const [own,aliasBal]=await Promise.all([call('eth_getBalance',[account.address,'latest']),call('eth_getBalance',[alias,'latest'])]);
      return {own:BigInt(own),alias:BigInt(aliasBal)};
    },
    async lock(fn){
      client=await pool.connect();
      try{await client.query('SELECT pg_advisory_lock($1)',[PAYOUT_LOCK]);return await fn();}
      finally{await client.query('SELECT pg_advisory_unlock($1)',[PAYOUT_LOCK]).catch(()=>{});client.release();client=null;}
    },
    async contract({to='',data='0x',value=0n,gasLimit}={}){return sendPqEvmAs(call,account,{to,data,value,gasLimit,nonce:await nextNonce()});},
    async transfer({to,value}){return sendPqTransferAs(call,account,{to,value,nonce:await nextNonce()});},
    // 별칭(0x…)에 쌓인 이름 사용료 등을 ieum1 잔액으로 합칩니다. 아무 일도 하지 않는 계약 거래 한 번이면 체인이 합칩니다.
    async sweep(){return sendPqEvmAs(call,account,{to:alias,data:'0x',gasLimit:21_000n,nonce:await nextNonce()});},
    end:()=>pool.end()
  };
}
