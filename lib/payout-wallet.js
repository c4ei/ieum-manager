// 상품권·체험·출석·첫 IEUM이 함께 쓰는 지급 지갑.
// IEUM_PAYOUT_PQ_SEED가 있으면 ieum1(ML-DSA-44)로 서명해 ieum_sendSignedTransaction으로 보내고,
// 없으면 1.0.0.45까지의 0x(secp256k1) raw 거래를 그대로 씁니다(체인 v10 이후 0x→0x 지급은 거절됨).
import {Wallet} from 'ethers';
import {buildVoucherPayout,inspectVoucherPayout} from './vouchers.js';
import {buildAccrualGrant} from './accrual.js';
import {ML_DSA44_SIGNATURE_HEX,STAKING_SYSTEM_ADDRESS,fetchFeeQuote,inspectNativePayout,isNativeRaw,pqAccountFromSeed,quoteFee,signPqPayout} from './pq-payout.js';

export function createPayoutWallet({pqSeed='',legacyKey=''}={}){
  const pq=pqSeed?pqAccountFromSeed(pqSeed):null;
  const legacyAddress=legacyKey?new Wallet(legacyKey).address.toLowerCase():'';
  const address=pq?pq.address:legacyAddress;
  return {
    mode:pq?'pq':legacyKey?'legacy':'off',
    ready:Boolean(pq||legacyKey),
    address,
    legacyAddress,
    // 지급 테이블 payout_from 값. 옛 0x 지급 행은 NULL이라 같은 값으로 nonce를 이어 갑니다.
    nonceScope:pq?pq.address:null,
    // kind: 'transfer'(일반 송금) | 'accrual'(받는 주소의 잠긴 적립)
    async sign({kind='transfer',to,value,nonce,rpcCall}){
      if(pq){
        const action=kind==='accrual'?{type:'grant_accrual',recipient:to}:undefined;
        const quote=await fetchFeeQuote(rpcCall,pq.address);
        const fee=quoteFee(quote,ML_DSA44_SIGNATURE_HEX,action?BigInt(JSON.stringify(action).length):0n);
        const signed=signPqPayout(pq,{to:action?STAKING_SYSTEM_ADDRESS:to,value,nonce,fee,action});
        return {...signed,hash:signed.expectedHash,fee};
      }
      if(!legacyKey)throw new Error('지급 지갑이 설정되지 않았습니다.');
      if(kind==='accrual'){const signed=await buildAccrualGrant(legacyKey,{nonce,recipient:to,value});return {...signed,expectedHash:signed.hash};}
      const signed=await buildVoucherPayout(legacyKey,{nonce,to,value});return {...signed,hash:signed.expectedHash};
    },
    // 서명 형식에 맞는 RPC로 제출하고 노드가 돌려준 해시를 줍니다.
    async submit(rpcCall,raw){return rpcCall(isNativeRaw(raw)?'ieum_sendSignedTransaction':'eth_sendRawTransaction',[isNativeRaw(raw)?JSON.parse(raw):raw]);},
    // 저장된 raw 거래가 이 지갑(또는 옛 0x 지갑)이 서명한 것인지 읽어 줍니다.
    inspect(raw){
      if(isNativeRaw(raw)){const tx=inspectNativePayout(raw);return {...tx,to:tx.action?.recipient||tx.to};}
      const tx=inspectVoucherPayout(raw);return {...tx,from:tx.from.toLowerCase()};
    },
    owns(from){const value=String(from||'').toLowerCase();return Boolean(value)&&(value===String(address).toLowerCase()||value===legacyAddress);}
  };
}
