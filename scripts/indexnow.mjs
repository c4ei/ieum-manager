// 배포 뒤 바뀐 주소를 IndexNow(Bing·Naver 등)에 알린다. 운영자가 직접 실행한다.
//   node scripts/indexnow.mjs                 → 이번 버전에서 바뀐 기본 주소
//   node scripts/indexnow.mjs /quantum /dev   → 지정한 경로만
//   node scripts/indexnow.mjs --dry-run       → 보내지 않고 내용만 출력
// 키는 .env 의 INDEXNOW_KEY(8~128자 영문·숫자·-). 서버가 https://iem.aah.name/<키>.txt 로 공개한다.
import 'dotenv/config';
import {SITE} from '../lib/site-pages.js';
import {indexNowKey} from '../lib/seo-verify.js';

export const DEFAULT_PATHS=['/quantum','/en/quantum','/dev/quickstart','/dev','/','/start.html','/learn','/whitepaper.html','/proof','/proof/api','/quantum/check','/en/quantum/check'];
export const ENDPOINTS=['https://api.indexnow.org/indexnow','https://searchadvisor.naver.com/indexnow'];

export function buildPayload(key,paths){
  const host=new URL(SITE).host;
  const urlList=[...new Set(paths)].map(p=>{if(!p.startsWith('/'))throw new Error(`경로는 /로 시작해야 합니다: ${p}`);return `${SITE}${p}`;});
  return {host,key,keyLocation:`${SITE}/${key}.txt`,urlList};
}

async function main(){
  const args=process.argv.slice(2),dry=args.includes('--dry-run'),paths=args.filter(a=>!a.startsWith('--'));
  const key=indexNowKey();
  if(!key){console.error('INDEXNOW_KEY 가 비어 있거나 형식이 맞지 않습니다(.env 에 8~128자 영문·숫자·- 로 넣고 서버를 재시작하세요).');process.exit(1);}
  const payload=buildPayload(key,paths.length?paths:DEFAULT_PATHS);
  const check=await fetch(payload.keyLocation).then(r=>r.text()).catch(()=>'');
  if(check.trim()!==key){console.error(`키 파일 확인 실패: ${payload.keyLocation} 가 키를 돌려주지 않습니다. 배포·재시작 뒤 다시 실행하세요.`);process.exit(1);}
  console.log(`주소 ${payload.urlList.length}개:\n${payload.urlList.join('\n')}`);
  if(dry)return;
  for(const ep of ENDPOINTS){
    const res=await fetch(ep,{method:'POST',headers:{'content-type':'application/json; charset=utf-8'},body:JSON.stringify(payload)}).catch(e=>({status:0,statusText:e.message}));
    console.log(`${ep} → ${res.status} ${res.statusText||''}`.trim());
  }
}
if(import.meta.url===`file://${process.argv[1]}`)await main();
