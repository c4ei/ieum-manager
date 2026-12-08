// /dev/quickstart 저장소 카드의 최신 릴리스 태그. GitHub API를 6시간 캐시하고, 실패하면 null(화면은 링크만 보여 준다).
export const RELEASE_SOURCES={
  chain:{repo:'c4ei/ieum-chain',api:'releases/latest'},
  wallet:{repo:'c4ei/ieum-wallet',api:'releases/tags/wallet-light-latest'},
};
const TTL=6*60*60_000,FAIL_TTL=10*60_000;

export function createReleaseCache({fetchImpl=fetch,now=Date.now,managerVersion=''}={}){
  let cache=null,loading=null;
  async function one(src){
    try{
      const res=await fetchImpl(`https://api.github.com/repos/${src.repo}/${src.api}`,{headers:{accept:'application/vnd.github+json','user-agent':'ieum-manager'},signal:AbortSignal.timeout(5000)});
      if(!res.ok)return null;
      const r=await res.json();
      return typeof r?.tag_name==='string'&&/^[\w.\-]{1,64}$/.test(r.tag_name)?{tag:r.tag_name,url:`https://github.com/${src.repo}/releases/tag/${encodeURIComponent(r.tag_name)}`,published:r.published_at||null}:null;
    }catch{return null;}
  }
  async function load(){
    const out={};for(const [k,src] of Object.entries(RELEASE_SOURCES))out[k]=await one(src);
    // Manager는 GitHub 릴리스 대신 운영 버전(package.json)을 보여 준다.
    out.manager=managerVersion?{tag:`v${managerVersion}`,url:'https://github.com/c4ei/ieum-manager'}:null;
    const ok=Object.keys(RELEASE_SOURCES).every(k=>out[k]);
    cache={at:now(),ttl:ok?TTL:FAIL_TTL,value:out};return out;
  }
  return {async get(){
    if(cache&&now()-cache.at<cache.ttl)return cache.value;
    loading??=load().finally(()=>{loading=null;});
    return loading;
  }};
}
