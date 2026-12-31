// Threads 댓글 이벤트 현황(1.0.0.98): 지급 수·남은 수량·최근 지급(주소 일부·거래 링크).
(()=>{
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const mask=a=>a.length>16?`${a.slice(0,8)}…${a.slice(-6)}`:a;
const when=iso=>new Date(iso).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
async function load(){
  try{
    const r=await fetch('/api/threads-giveaway',{cache:'no-store'});const d=await r.json();
    // 이벤트 게시물이 여럿이면(참여 글 + 오기입 구제용 글) 합계로 보여 주고, 버튼은 링크가 있는 참여 글로.
    const evs=d.events||[],main=evs.filter(e=>e.permalink).sort((a,b)=>b.cap-a.cap)[0]||evs[0];// 지급 대상 원글(상한이 가장 큰 글)로 안내
    const sent=evs.reduce((a,e)=>a+Number(e.sent||0),0),remaining=evs.reduce((a,e)=>a+Number(e.remaining||0),0);
    $('ev-amount').textContent=d.amount||'-';
    $('ev-sent').textContent=sent;
    $('ev-remaining').textContent=remaining;
    $('ev-state').textContent=!d.enabled||!evs.length?'지금은 진행 중인 이벤트가 없어요.':remaining>0?'진행 중이에요. 1분마다 새 댓글을 확인해요.':'준비한 수량이 모두 나갔어요. 참여해 주셔서 고마워요.';
    if(main?.permalink)$('ev-post').href=main.permalink;
    const rows=$('ev-rows');rows.replaceChildren();
    if(!(d.recent||[]).length){const tr=el('tr');const td=el('td','아직 지급 내역이 없어요.');td.colSpan=3;tr.append(td);rows.append(tr);return;}
    for(const x of d.recent){
      const tr=el('tr'),a=el('td',mask(x.address),'mono'),tx=el('td'),link=el('a',`${x.txHash.slice(0,10)}…`,'mono');
      a.dataset.noI18n='';link.href=`/tx/${x.txHash}`;tx.append(link);
      tr.append(el('td',when(x.at)),a,tx);rows.append(tr);
    }
  }catch{$('ev-state').textContent='현황을 불러오지 못했어요. 잠시 후 새로고침해 주세요.';}
}
load();setInterval(load,30_000);
})();
