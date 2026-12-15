// 공개 /rpc 시뮬레이션(eth_call·eth_estimateGas) 보호(1.0.0.66).
// 무한 루프 계약 등으로 노드 CPU와 상태 잠금을 오래 붙잡지 않게 가스 상한·IP별 횟수·동시 실행 수를 제한합니다.
export const SIM_METHODS=new Set(['eth_call','eth_estimateGas']);

export function simConfig(env=process.env){
  const int=(v,d,min=1)=>{const n=Number.parseInt(v??'',10);return Number.isFinite(n)&&n>=min?n:d;};
  return {gas:int(env.IEUM_RPC_SIM_GAS,8_000_000,21_000),perMinute:int(env.IEUM_RPC_SIM_PER_MINUTE,30),concurrency:int(env.IEUM_RPC_SIM_CONCURRENCY,2),perBatch:int(env.IEUM_RPC_SIM_PER_BATCH,5),waitMs:int(env.IEUM_RPC_SIM_WAIT_MS,3000,0)};
}

// 호출 객체의 gas를 상한 이하로 맞춥니다. 없으면 상한을 넣습니다(노드 기본값은 블록 한도라 너무 큼).
export function capGas(params,cap){
  const list=Array.isArray(params)?[...params]:[];
  const call=list[0]&&typeof list[0]==='object'&&!Array.isArray(list[0])?{...list[0]}:null;
  if(!call)return list;
  let gas=cap;
  try{if(call.gas!=null){const g=BigInt(call.gas);if(g>0n&&g<BigInt(cap))gas=Number(g);}}catch{}
  call.gas='0x'+gas.toString(16);list[0]=call;return list;
}

export function createSimGuard(cfg=simConfig(),now=()=>Date.now()){
  const buckets=new Map();let running=0;const waiters=[];
  return {
    cfg,
    get running(){return running;},
    allowIp(ip){const t=now(),b=buckets.get(ip)||{at:t,n:0};if(t-b.at>60_000){b.at=t;b.n=0;}b.n++;buckets.set(ip,b);if(buckets.size>10_000)buckets.clear();return b.n<=cfg.perMinute;},
    // 자리가 나면 release 함수를, waitMs 안에 자리가 나지 않으면 null을 돌려줍니다.
    async acquire(){
      if(running<cfg.concurrency){running++;return release;}
      if(!cfg.waitMs)return null;
      return new Promise(resolve=>{const w={resolve,timer:setTimeout(()=>{waiters.splice(waiters.indexOf(w),1);resolve(null);},cfg.waitMs)};waiters.push(w);});
    },
  };
  function release(){const w=waiters.shift();if(w){clearTimeout(w.timer);w.resolve(release);}else running=Math.max(0,running-1);}
}
