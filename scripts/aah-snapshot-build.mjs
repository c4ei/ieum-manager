// aah-survey.py 결과(coin_balances_H<높이>.csv)로 이관 스냅샷 파일을 만듭니다. 공개 체인 데이터만 씁니다.
//   node scripts/aah-snapshot-build.mjs <coin_balances_H….csv> [--deadline 2027-01-31T23:59:59+09:00] [--hash 0x…]
// 결과: snapshots/aah-snapshot.json (계약 주소와 snapshots/aah-exclude.json 주소는 excluded 로 기록)
import {readFileSync,writeFileSync} from 'node:fs';
import {parseSnapshot} from '../lib/aah-migration.js';

const [csv,...rest]=process.argv.slice(2);
if(!csv){console.error('사용법: node scripts/aah-snapshot-build.mjs <coin_balances_H….csv> [--deadline ISO] [--hash 0x…]');process.exit(1);}
const opt=k=>{const i=rest.indexOf(k);return i>=0?rest[i+1]:'';};
const height=Number((csv.match(/_H(\d+)\.csv$/)||[])[1]);
const dir=new URL('../snapshots/',import.meta.url);
const exclude=Object.fromEntries(Object.entries(JSON.parse(readFileSync(new URL('aah-exclude.json',dir),'utf8'))).filter(([k])=>k.startsWith('0x')).map(([k,v])=>[k.toLowerCase(),v]));
const holders={},excluded={...exclude};
for(const line of readFileSync(csv,'utf8').trim().split('\n').slice(1)){
  const [address,wei,kind]=line.split(',').map(s=>s.trim());const a=address.toLowerCase();
  if(kind==='contract'){excluded[a]??='계약 주소';continue;}
  if(!excluded[a])holders[a]=wei;
}
const snap={chainId:21133,height,blockHash:opt('--hash'),takenAt:new Date().toISOString().slice(0,10),deadline:opt('--deadline'),holders,excluded};
const parsed=parseSnapshot(snap);
writeFileSync(new URL('aah-snapshot.json',dir),JSON.stringify(snap,null,1)+'\n');
console.log(`높이 ${height} · 청구 대상 ${parsed.holders.size}개 · 합계 ${(Number(parsed.total)/1e18).toLocaleString()} AAH · 제외 ${Object.keys(excluded).length}개`);
