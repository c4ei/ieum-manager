// AAH 체인 → 이음 체인 이관(1 AAH = 1 IEUM, 스냅샷 일괄).
// 0x 보유자는 AAH 지갑으로 "내 ieum1 주소"에 서명해 청구하고, 재단이 모아서 지급합니다. 체인은 바꾸지 않습니다.
import {readFileSync} from 'node:fs';
import {verifyMessage} from 'ethers';
import {isPqAddress} from './pq-payout.js';

export const AAH_CHAIN_ID=21133;
const ADDR=/^0x[0-9a-f]{40}$/;

// 스냅샷 파일: {chainId,height,blockHash,takenAt,deadline,holders:{0x주소:wei},excluded:{0x주소:사유}}
export function parseSnapshot(raw){
  const s=typeof raw==='string'?JSON.parse(raw):raw;
  if(Number(s?.chainId)!==AAH_CHAIN_ID)throw new Error('AAH 스냅샷 chainId가 21133이 아닙니다.');
  const height=Number(s.height);
  if(!Number.isSafeInteger(height)||height<=0)throw new Error('스냅샷 높이가 잘못되었습니다.');
  const excluded={};
  for(const [a,why] of Object.entries(s.excluded||{})){const k=a.toLowerCase();if(!ADDR.test(k))throw new Error(`제외 주소 형식 오류: ${a}`);excluded[k]=String(why||'제외');}
  const holders=new Map();
  for(const [a,wei] of Object.entries(s.holders||{})){
    const k=a.toLowerCase();if(!ADDR.test(k))throw new Error(`보유자 주소 형식 오류: ${a}`);
    const v=BigInt(wei);if(v>0n&&!excluded[k])holders.set(k,v);
  }
  const total=[...holders.values()].reduce((x,y)=>x+y,0n);
  return {chainId:AAH_CHAIN_ID,height,blockHash:String(s.blockHash||''),takenAt:String(s.takenAt||''),deadline:String(s.deadline||''),holders,excluded,total};
}

export function loadSnapshot(path){
  try{return parseSnapshot(readFileSync(path,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}
}

// 서명할 문장. 줄 하나라도 다르면 검증이 실패하므로 화면과 서버가 이 함수만 씁니다.
export function claimMessage({aahAddress,ieumAddress,height}){
  return ['IEUM AAH 이관 청구',`AAH 주소: ${String(aahAddress).toLowerCase()}`,`IEUM 주소: ${ieumAddress}`,`스냅샷: AAH ${AAH_CHAIN_ID} 높이 ${height}`,'1 AAH = 1 IEUM'].join('\n');
}

export const deadlinePassed=(snap,now=new Date())=>Boolean(snap?.deadline)&&now>new Date(snap.deadline);

// 청구 검사. 통과하면 저장할 값을 돌려주고, 아니면 사용자에게 보여 줄 오류를 던집니다.
export function checkClaim(snap,input,now=new Date()){
  if(!snap)throw new Error('스냅샷 준비 중입니다. 공지 후 다시 시도하세요.');
  if(deadlinePassed(snap,now))throw new Error('청구 기간이 끝났습니다.');
  const aah=String(input?.aahAddress||'').trim().toLowerCase(),ieum=String(input?.ieumAddress||'').trim(),signature=String(input?.signature||'').trim();
  if(!ADDR.test(aah))throw new Error('AAH 주소(0x…)를 확인하세요.');
  if(!isPqAddress(ieum))throw new Error('받을 이음 주소는 ieum1… 양자내성 주소여야 합니다.');
  if(!/^0x[0-9a-fA-F]{130}$/.test(signature))throw new Error('서명 형식이 올바르지 않습니다.');
  if(snap.excluded[aah])throw new Error(`이 주소는 청구 대상이 아닙니다(${snap.excluded[aah]}).`);
  const amount=snap.holders.get(aah);
  if(!amount)throw new Error('스냅샷에 잔액이 없는 주소입니다.');
  const message=claimMessage({aahAddress:aah,ieumAddress:ieum,height:snap.height});
  let signer='';try{signer=verifyMessage(message,signature).toLowerCase();}catch{}
  if(signer!==aah)throw new Error('서명한 지갑이 AAH 주소와 다릅니다.');
  return {aahAddress:aah,ieumAddress:ieum,amountWei:amount,signature,message,height:snap.height};
}
