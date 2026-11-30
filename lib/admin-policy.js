import {appendFile, copyFile, mkdir, open, readFile, rename} from 'node:fs/promises';
import {dirname, join} from 'node:path';

const root=new URL('..',import.meta.url).pathname;
export const statePath=process.env.IEUM_MANAGER_ADMIN_STATE||join(root,'data/admin-policy.json');
export const auditPath=process.env.IEUM_MANAGER_AUDIT_LOG||join(root,'logs/admin-audit.jsonl');

const defaults=()=>({version:3,nodes:{},rewardCampaigns:[],rewardPayouts:[],snsClaims:[],waf:{mode:'block',scoreThreshold:10,blockTtlSeconds:3600,rules:{},quarantine:{}}});
const merge=value=>({...defaults(),...value,waf:{...defaults().waf,...(value.waf||{})}});
const parsePolicy=text=>{const value=JSON.parse(text);if(!value||typeof value!=='object'||Array.isArray(value))throw new SyntaxError('policy must be an object');return value;};
let warnedCorrupt=false,warnedUnreadable=false;

// 정책 파일이 비거나 깨져도(전원 차단 직후 등) 서버가 죽지 않게, 직전 정상본(.bak)이나 기본값으로 계속 동작합니다.
export async function loadPolicy(){
  let text;
  try{text=await readFile(statePath,'utf8');}
  catch(error){
    if(error.code==='ENOENT')return defaults();
    // 권한 문제(예: root 로 고친 파일) 하나로 사이트 전체가 500 이 되지 않게, 경고만 남기고 백업·기본값으로 계속 동작합니다.
    if(!warnedUnreadable){warnedUnreadable=true;console.error(`관리 정책 파일을 읽을 수 없습니다(${error.code}: ${statePath}). 컨테이너를 재시작하면 소유자가 교정됩니다. 그동안 백업 또는 기본값으로 동작합니다.`);}
    try{return merge(parsePolicy(await readFile(`${statePath}.bak`,'utf8')));}catch{return defaults();}
  }
  try{return merge(parsePolicy(text));}
  catch{
    if(!warnedCorrupt){warnedCorrupt=true;console.error(`관리 정책 파일이 비었거나 깨졌습니다(${statePath}). 직전 백업 또는 기본값으로 동작합니다.`);}
    try{return merge(parsePolicy(await readFile(`${statePath}.bak`,'utf8')));}catch{return defaults();}
  }
}

async function writeDurable(path,text){
  const handle=await open(path,'w',0o600);
  try{await handle.writeFile(text);await handle.sync();}finally{await handle.close();}
}

export async function savePolicy(policy){
  await mkdir(dirname(statePath),{recursive:true});
  const current=await loadPolicy();const next={...current,...policy,version:3,nodes:policy.nodes||current.nodes||{},rewardCampaigns:policy.rewardCampaigns||current.rewardCampaigns||[],rewardPayouts:policy.rewardPayouts||current.rewardPayouts||[],snsClaims:policy.snsClaims||current.snsClaims||[],waf:{...current.waf,...(policy.waf||{})},updatedAt:new Date().toISOString()};
  const temporary=`${statePath}.${process.pid}.tmp`;
  await writeDurable(temporary,`${JSON.stringify(next,null,2)}\n`);
  // 현재 파일이 정상이면 .bak으로 남겨 두고 교체합니다. 디스크에 쓴 뒤(fsync) 바꾸므로 전원이 꺼져도 빈 파일이 남지 않습니다.
  try{parsePolicy(await readFile(statePath,'utf8'));await copyFile(statePath,`${statePath}.bak`);}catch{}
  await rename(temporary,statePath);
  try{const dir=await open(dirname(statePath),'r');try{await dir.sync();}finally{await dir.close();}}catch{}
  warnedCorrupt=false;
  return next;
}

export function wafDecision(policy,ip,request){
  const waf=policy.waf||defaults().waf,rule=waf.rules?.[ip],now=Date.now();
  if(rule?.active&&rule.type==='allow')return {action:'allow',score:0,reasons:['manual-allow']};
  if(rule?.active&&rule.type==='block')return {action:'block',score:100,reasons:['manual-block']};
  const quarantine=waf.quarantine?.[ip];if(quarantine&&Date.parse(quarantine.expiresAt)>now)return {action:'block',score:quarantine.score,reasons:['quarantine']};
  const target=`${request.path||''} ${request.userAgent||''}`,checks=[[/\.php|wp-admin|wp-login|phpmyadmin/i,8,'scanner-path'],[/\.env|\.git|backup|\.sql|\.tar|\.zip/i,10,'secret-scan'],[/(?:union\s+select|sleep\(|<script|javascript:|\.\.\/|%2e%2e)/i,12,'injection-or-traversal'],[/sqlmap|nikto|masscan|nmap|acunetix|nessus/i,10,'scanner-user-agent']];
  let score=0;const reasons=[];for(const [pattern,points,reason] of checks)if(pattern.test(target)){score+=points;reasons.push(reason);}
  return {action:score>=Number(waf.scoreThreshold||10)&&waf.mode==='block'?'block':score?'monitor':'allow',score,reasons};
}

export function applyPolicy(nodes,policy){
  return nodes.map(node=>{const rule=policy.nodes?.[node.id]||{};return {...node,admin:{blocked:Boolean(rule.blocked),priority:Number.isFinite(Number(rule.priority))?Math.max(0,Math.min(100,Number(rule.priority))):50,note:String(rule.note||'').slice(0,200)}}})
    .sort((a,b)=>b.admin.priority-a.admin.priority);
}

export async function audit(event){
  try {
    await mkdir(dirname(auditPath),{recursive:true});
    await appendFile(auditPath,`${JSON.stringify({at:new Date().toISOString(),...event})}\n`,{mode:0o600});
    return true;
  } catch (error) {
    // 감사 로그 장애가 API 응답과 Manager 프로세스까지 중단시키지 않도록 stderr에 남깁니다.
    console.error(`IEUM Manager audit log write failed: ${error.message}`);
    return false;
  }
}

export async function recentAudit(limit=100){
  try{const lines=(await readFile(auditPath,'utf8')).trim().split('\n').filter(Boolean);return lines.slice(-Math.max(1,Math.min(Number(limit)||100,500))).reverse().map(line=>{try{return JSON.parse(line);}catch{return {at:null,action:'invalid-log-line'};}});}catch(error){if(error.code==='ENOENT')return [];throw error;}
}
