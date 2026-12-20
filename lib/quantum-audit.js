// 기업 양자 위험 진단(1.0.0.95): 로그인 없는 미리보기, 샘플 보고서(예시 데이터), 상담 신청.
import {createHash} from 'node:crypto';
import {summarize,sortItems} from './quantum-report.js';
import {normalizeAddresses} from './quantum-bulk.js';

export const PREVIEW_MAX=10;

// 미리보기 주소: 일괄 확인과 같은 규칙으로 정리하고 10개까지만.
export function previewAddresses(input){
  const {valid:list,invalid}=normalizeAddresses(input);
  if(list.length>PREVIEW_MAX)throw Object.assign(new Error(`미리보기는 주소 ${PREVIEW_MAX}개까지예요. 더 많으면 로그인해 일괄 확인(최대 5,000개)을 쓰거나 상담을 신청하세요.`),{status:400});
  return {list,invalid};
}
export function previewView(results){
  const items=sortItems(results);const {counts,atRisk}=summarize({items});
  return {items,counts,atRisk,total:items.length};
}

// 샘플 보고서용 예시 데이터(실제 주소 아님). 보고서 표지 이름에도 예시라고 적는다.
export const SAMPLE_VIEW={
  id:'sample',label:'샘플 보고서 · 예시 데이터(실제 주소 아님)',status:'done',total:6,done:6,failed:0,
  createdAt:'2026-12-20T00:00:00Z',finishedAt:'2026-12-20T00:05:00Z',
  items:[
    {address:'bc1q-example-hot-wallet-0001',chain:'btc',type:'p2wpkh',risk:'high',exposed:true,balance:'125.4',unit:'BTC',received:310,spent:298,reasons:['spent-reveals-key','reused']},
    {address:'0xExample00000000000000000000000000000002',chain:'eth',type:'eoa',risk:'high',exposed:true,balance:'2400',unit:'ETH',sent:1520,reasons:['sent-reveals-key']},
    {address:'bc1p-example-taproot-0003',chain:'btc',type:'p2tr',risk:'medium',exposed:true,balance:'18.2',unit:'BTC',received:4,spent:0,reasons:['taproot-key']},
    {address:'1Example-legacy-0004',chain:'btc',type:'p2pkh',risk:'medium',exposed:true,balance:'0',unit:'BTC',received:12,spent:12,reasons:['spent-reveals-key','reused']},
    {address:'bc1q-example-cold-0005',chain:'btc',type:'p2wpkh',risk:'low',exposed:false,balance:'850',unit:'BTC',received:1,spent:0,reasons:['received-only']},
    {address:'0xExample00000000000000000000000000000006',chain:'eth',type:'contract',risk:'unknown',exposed:null,balance:'5100',unit:'ETH',sent:0,reasons:['contract']},
  ],
};

// 상담 신청: 회사·이메일·규모·내용만 받는다.
const SIZES=['1-10','11-100','101-1000','1000+'];
export function normalizeLead(input,{ip=''}={}){
  const s=(v,n)=>String(v??'').replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
  const company=s(input?.company,80),email=s(input?.email,120).toLowerCase(),size=SIZES.includes(input?.size)?input.size:'',message=String(input?.message??'').replace(/\u0000/g,'').trim().slice(0,2000);
  if(!company)throw Object.assign(new Error('회사(또는 이름)를 적어 주세요.'),{status:400});
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))throw Object.assign(new Error('연락받을 이메일을 확인해 주세요.'),{status:400});
  return {company,email,size,message,ipHash:ip?createHash('sha256').update(`ieum-audit:${ip}`).digest('hex').slice(0,32):''};
}
export const LEAD_SIZES=SIZES;
