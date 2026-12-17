// 계약 배포 검토(1.0.0.74): 배포 전에 위험해 보이는 계약을 자동으로 가르고, 걸린 계약은 유료 검토·승인을 거쳐야 배포된다.
// 판정은 바이트코드(시뮬레이션 가스·실행 코드 크기·위험 명령)로 하고, 놀이터에서 소스를 함께 주면 소스 규칙도 더한다.
// 승인은 생성 코드(생성자 값 제외)의 keccak 해시에 묶여, 같은 코드면 누가 배포하든 통과한다.
import {randomUUID} from 'node:crypto';
import {keccak256} from 'ethers';

export const LIMITS={gas:5_000_000n,runtimeReview:20_000,runtimeMax:24_576,loopWrites:50,maxCode:131_072};
export const REVIEW_USDT=19,ADVICE_USDT=200;

// 사유마다 쉬운 설명(why)과 고치는 방법(fix). 자세한 사유·해결안은 유료(200 USDT) 서비스로 따로 써 준다.
export const RULES={
  gas:{title:'배포에 가스를 너무 많이 써요',why:'배포 시뮬레이션이 5,000,000 가스를 넘었어요. 블록 하나를 오래 붙잡을 수 있어요.',fix:'계약을 나누거나, 배포할 때 하는 일(처음/constructor)을 줄이세요.'},
  size:{title:'실행 코드가 너무 커요',why:'실행 코드가 20KB를 넘었어요(한도 24KB). 쓰지 않는 기능이 들어 있을 수 있어요.',fix:'기능을 다른 계약으로 나누고, 긴 오류 문구를 줄이세요.'},
  tooBig:{title:'실행 코드가 한도(24KB)를 넘어요',why:'체인이 받지 않는 크기예요. 검토로도 배포할 수 없어요.',fix:'계약을 둘 이상으로 나누세요.'},
  delegatecall:{title:'다른 계약 코드를 내 저장소에서 실행해요(delegatecall)',why:'불러온 코드가 이 계약의 돈과 저장값을 마음대로 바꿀 수 있어요.',fix:'꼭 필요하지 않으면 빼고, 필요하면 고정된 주소만 부르게 하세요.'},
  callcode:{title:'옛 callcode 명령을 써요',why:'delegatecall과 같은 위험이 있고 더 이상 권장하지 않아요.',fix:'일반 함수 호출로 바꾸세요.'},
  selfdestruct:{title:'계약을 지우는 명령(selfdestruct)이 있어요',why:'맡긴 돈을 한 번에 빼 갈 수 있는 통로가 돼요.',fix:'빼고, 돈을 돌려주는 기능을 따로 만드세요.'},
  while:{title:'끝이 정해지지 않은 반복(while)이 있어요',why:'조건에 따라 가스가 다 떨어질 때까지 돌 수 있어요.',fix:'횟수가 정해진 for 반복으로 바꾸세요(이음 스크립트는 0..10처럼 숫자로).'},
  loopBound:{title:'반복 횟수가 값에 따라 달라져요',why:'목록이 길어지면 이 기능이 가스 한도를 넘어 아무도 부를 수 없게 돼요.',fix:'한 번에 처리할 개수를 숫자로 정하고, 나머지는 다음 호출에서 처리하세요.'},
  assembly:{title:'어셈블리(assembly)를 직접 써요',why:'컴파일러의 안전 검사를 거치지 않아요.',fix:'일반 Solidity 문장으로 바꾸세요.'},
  loopWrites:{title:'반복 안에서 저장값을 많이 써요',why:'저장값 쓰기는 가장 비싼 일이라 반복 횟수만큼 수수료와 블록 부담이 커져요.',fix:'반복은 메모리 계산만 하고, 저장은 끝에 한 번만 하세요.'},
  revert:{title:'배포 시뮬레이션이 실패해요',why:'생성자 값이 맞지 않거나 처음(constructor)에서 확인(require)에 걸려요.',fix:'생성자 값을 확인한 뒤 다시 시도하세요.'},
};
const reason=code=>({code,...RULES[code]});

// 실행 코드 끝의 Solidity 메타데이터(CBOR)를 떼고, PUSH 데이터는 건너뛰며 위험 명령을 찾는다.
export function bytecodeRisks(runtimeHex){
  const hex=String(runtimeHex||'').replace(/^0x/i,'');let code=Buffer.from(hex,'hex');
  if(code.length>2){const meta=code.readUInt16BE(code.length-2);if(meta+2<=code.length&&code[code.length-2-meta]>=0xa0&&code[code.length-2-meta]<=0xbf)code=code.subarray(0,code.length-2-meta);}
  const found=new Set();
  for(let i=0;i<code.length;i++){
    const op=code[i];
    if(op>=0x60&&op<=0x7f){i+=op-0x5f;continue;}
    if(op===0xf4)found.add('delegatecall');else if(op===0xf2)found.add('callcode');else if(op===0xff)found.add('selfdestruct');
  }
  return [...found];
}

// 소스 규칙. 주석·글자를 지운 뒤 본다. 이음 스크립트는 parse(구문 트리)로 반복 안 저장값 쓰기를 센다.
export function sourceRisks(source,lang,parse){
  const out=new Set();if(!source)return [];
  if(lang==='ieum'&&parse){
    let ast;try{ast=parse(source);}catch{return [];}
    for(const c of ast.contracts){
      const states=new Set(c.members.filter(m=>m.m==='state').map(m=>m.name));
      const root=t=>{while(t&&(t.e==='index'||t.e==='member'))t=t.obj;return t?.e==='id'?t.name:null;};
      const writes=body=>body.some(s=>s.s==='assign'&&states.has(root(s.target))||s.s==='expr'&&s.expr.callee?.e==='member'&&s.expr.callee.name==='push'||(s.then&&writes(s.then))||(s.else&&writes(s.else))||(s.body&&writes(s.body)));
      const walk=body=>{for(const s of body){
        if(s.s==='for'){const n=Number(s.to?.v||0)-Number(s.from?.v||0);if(n>LIMITS.loopWrites&&writes(s.body))out.add('loopWrites');walk(s.body);}
        if(s.then)walk(s.then);if(s.else)walk(s.else);
      }};
      for(const m of c.members)if(m.body)walk(m.body);
    }
    return [...out];
  }
  const code=String(source).replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/.*$/gm,'').replace(/"(?:\\.|[^"\\])*"/g,'""').replace(/'(?:\\.|[^'\\])*'/g,"''");
  if(/\bwhile\s*\(|\bdo\s*\{/.test(code))out.add('while');
  if(/\bassembly\s*(\(|\{|")/.test(code))out.add('assembly');
  if(/\.delegatecall\s*\(/.test(code))out.add('delegatecall');
  if(/\bselfdestruct\s*\(/.test(code))out.add('selfdestruct');
  for(const m of code.matchAll(/\bfor\s*\(([^;]*);([^;]*);/g))if(!/^\s*\w+\s*<=?\s*\d+\s*$/.test(m[2])&&m[2].trim())out.add('loopBound');
  return [...out];
}

export const codeHash=bytecode=>keccak256('0x'+String(bytecode).replace(/^0x/i,'').toLowerCase());

// 승인된 생성 코드인지: 승인된 길이마다 앞부분 해시를 비교한다(생성자 값은 뒤에 붙으므로).
export async function approvedFor(query,data){
  const hex=String(data).replace(/^0x/i,'').toLowerCase();
  const rows=(await query("SELECT DISTINCT code_len,code_hash FROM ieum_contract_reviews WHERE status='approved'")).rows;
  for(const r of rows){const len=Number(r.code_len)*2;if(hex.length>=len&&keccak256('0x'+hex.slice(0,len))===r.code_hash)return r.code_hash;}
  return null;
}

// 판정: ok(바로 배포) · review(검토 필요) · fail(검토로도 안 됨). call(method,params)은 노드 RPC.
// trusted: 놀이터 기본 템플릿 원문(고치지 않았으면 소스 규칙을 건너뜀. 예: GameItems의 묶음 처리 반복은 설계상 허용).
export async function assess({call,query,data,from,source,lang,parse,trusted}){
  const hex=String(data||'').replace(/^0x/i,'').toLowerCase();
  if(!/^([0-9a-f]{2})+$/.test(hex))throw Object.assign(new Error('계약 코드(16진수)가 필요해요.'),{status:400});
  if(hex.length/2>LIMITS.maxCode)throw Object.assign(new Error('계약 코드가 너무 커요(128KB 한도).'),{status:400});
  const approved=query?await approvedFor(query,hex):null;
  const req={data:'0x'+hex,...(from?{from}:{})};
  let runtime='',gas=null;const codes=new Set();
  try{runtime=String(await call('eth_call',[req,'latest'])||'');gas=BigInt(await call('eth_estimateGas',[req]));}
  catch{codes.add('revert');}
  const size=runtime?(runtime.length-2)/2:0;
  if(gas!==null&&gas>=LIMITS.gas)codes.add('gas');
  if(size>LIMITS.runtimeMax)codes.add('tooBig');else if(size>LIMITS.runtimeReview)codes.add('size');
  for(const c of bytecodeRisks(runtime))codes.add(c);
  if(!(source&&trusted?.has(String(source).replace(/\r\n/g,'\n').trim())))for(const c of sourceRisks(source,lang,parse))codes.add(c);
  const reasons=[...codes].map(reason);
  const verdict=codes.has('tooBig')?'fail':approved?'ok':codes.has('revert')?'fail':codes.size?'review':'ok';
  return {verdict,approved:Boolean(approved),reasons,gas:gas===null?null:gas.toString(),runtimeSize:size};
}

// ---- 검토 신청 ----
export function reviewView(r){
  if(!r)return null;
  return {id:r.id,name:r.name,lang:r.lang,codeHash:r.code_hash,codeSize:Number(r.code_len),status:r.status,reasons:r.reasons||[],deployer:r.deployer,
    rejectReason:r.reject_reason||null,adviceStatus:r.advice_status||null,adviceText:r.advice_status==='done'?r.advice_text:null,
    createdAt:r.created_at,paidAt:r.paid_at,decidedAt:r.decided_at,priceUsdt:REVIEW_USDT,advicePriceUsdt:ADVICE_USDT};
}
export async function createReview(query,account,{bytecode,source,lang,name,deployer,reasons}){
  const hex=String(bytecode||'').replace(/^0x/i,'').toLowerCase();
  if(!/^([0-9a-f]{2})+$/.test(hex))throw Object.assign(new Error('계약 코드가 필요해요.'),{status:400});
  const hash=codeHash(hex);
  const same=(await query("SELECT * FROM ieum_contract_reviews WHERE account_id=$1 AND code_hash=$2 AND status IN ('unpaid','waiting','approved') ORDER BY created_at DESC LIMIT 1",[account.id,hash])).rows[0];
  if(same)return reviewView(same);
  const row=(await query(`INSERT INTO ieum_contract_reviews(id,account_id,code_hash,code_len,bytecode,source,lang,name,deployer,reasons,status)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'unpaid') RETURNING *`,[randomUUID(),account.id,hash,hex.length/2,hex,String(source||'').slice(0,200_000),lang==='ieum'?'ieum':'solidity',
    String(name||'').slice(0,80),String(deployer||'').slice(0,64),JSON.stringify(reasons||[])])).rows[0];
  return reviewView(row);
}
export async function listReviews(query,accountId){
  return (await query('SELECT * FROM ieum_contract_reviews WHERE account_id=$1 ORDER BY created_at DESC LIMIT 30',[accountId])).rows.map(reviewView);
}
export async function adminReviews(query){
  return (await query(`SELECT r.*,a.owner FROM ieum_contract_reviews r JOIN ieum_proof_accounts a ON a.id=r.account_id
    WHERE r.status IN ('waiting','approved','rejected') OR r.advice_status='waiting' ORDER BY (r.status='waiting' OR r.advice_status='waiting') DESC,r.created_at DESC LIMIT 100`)).rows
    .map(r=>({...reviewView(r),owner:r.owner,source:r.source,adviceText:r.advice_text}));
}
export async function decideReview(query,id,{action,reason}){
  if(!['approve','reject'].includes(action))throw Object.assign(new Error('approve 또는 reject만 할 수 있어요.'),{status:400});
  const text=String(reason||'').trim().slice(0,1000);
  if(action==='reject'&&!text)throw Object.assign(new Error('반려 사유를 적어 주세요.'),{status:400});
  const r=await query(`UPDATE ieum_contract_reviews SET status=$2,reject_reason=$3,decided_at=now() WHERE id=$1 AND status='waiting' RETURNING *`,[id,action==='approve'?'approved':'rejected',action==='reject'?text:null]);
  if(!r.rowCount)throw Object.assign(new Error('결제를 마치고 기다리는 검토만 결정할 수 있어요.'),{status:400});
  return reviewView(r.rows[0]);
}
export async function writeAdvice(query,id,text){
  const t=String(text||'').trim().slice(0,8000);if(!t)throw Object.assign(new Error('해결안을 적어 주세요.'),{status:400});
  const r=await query("UPDATE ieum_contract_reviews SET advice_text=$2,advice_status='done',advice_done_at=now() WHERE id=$1 AND advice_status='waiting' RETURNING *",[id,t]);
  if(!r.rowCount)throw Object.assign(new Error('결제를 마친 해결안 요청만 쓸 수 있어요.'),{status:400});
  return reviewView(r.rows[0]);
}
