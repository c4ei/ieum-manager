// 웹 지갑(브라우저)용 양자내성 서명 묶음. public/vendor/ieum-pq.js로 묶어 window.IeumPQ로 씁니다(scripts/build-pq-bundle.mjs).
// 복구 문구 → ieum1 키 유도는 ieum-wallet src/pq.ts의 pqAccountFromMnemonic과 같아서, 같은 문구면 설치형 지갑과 같은 ieum1 주소가 나옵니다.
import {hmac} from '@noble/hashes/hmac.js';
import {sha512} from '@noble/hashes/sha2.js';
import {Mnemonic,getBytes,hexlify} from 'ethers';
import {pqAccountFromSeed} from './pq-payout.js';

export {ML_DSA44_SIGNATURE_HEX,LEGACY_SIGNATURE_HEX,quoteFee,isPqAddress,pqEvmAlias,signPqPayout,signPqEvm,signLegacyToPq,nodeRewardMessage,signOwnerMessage,nodeRewardLink} from './pq-payout.js';

const SEED_DOMAIN=new TextEncoder().encode('IEUM-PQ-WALLET-SEED-V1');
export function pqAccountFromMnemonic(phrase){
  const normalized=String(phrase||'').trim().toLowerCase().replace(/\s+/g,' ');
  const seed=hmac(sha512,SEED_DOMAIN,getBytes(Mnemonic.fromPhrase(normalized).computeSeed())).slice(0,32);
  return pqAccountFromSeed(hexlify(seed));
}
