// 기업 양자 위험 진단(1.0.0.95): 주소 10개 무료 미리보기와 상담 신청.
(()=>{
const $=id=>document.getElementById(id);
const RISK={high:'위험 높음',medium:'위험 중간',low:'위험 낮음',none:'위험 자금 없음',unknown:'판단 불가'};
const EXAMPLE=['1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa','bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq','0xde0b295669a9fd93d5f28d9ec85e40f4cb697bae'];
const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:8});
const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'잠시 후 다시 시도하세요.');return j;};
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};

$('qa-example').addEventListener('click',()=>{$('qa-addresses').value=EXAMPLE.join('\n');});
$('qa-form').addEventListener('submit',async e=>{
  e.preventDefault();const btn=$('qa-go');btn.disabled=true;$('qa-msg').textContent='블록체인을 확인하고 있어요…';$('qa-result').hidden=true;
  try{
    const r=await post('/api/quantum/audit/preview',{addresses:$('qa-addresses').value});
    const stats=$('qa-stats');stats.replaceChildren();
    for(const k of ['high','medium','low','none','unknown'])if(r.counts[k])stats.append(el('span',`${RISK[k]} ${r.counts[k]}`,k));
    if(r.counts.error)stats.append(el('span',`확인 실패 ${r.counts.error}`));
    const risky=Object.entries(r.atRisk||{}).map(([k,v])=>`${fmt(v)} ${k.split(':')[1]}`);
    $('qa-atrisk').textContent=risky.length?`공개키가 드러난 주소의 잔액: ${risky.join(' · ')}`:'공개키가 드러난 주소에 남은 잔액은 없어요.';
    const rows=$('qa-rows');rows.replaceChildren();
    for(const i of r.items){const tr=el('tr');const a=el('td',i.address);a.dataset.noI18n='';
      tr.append(a,el('td',i.error?'확인 실패':RISK[i.risk]||i.risk),el('td',i.error?'-':`${fmt(i.balance||0)} ${i.unit||''}`));rows.append(tr);}
    $('qa-msg').textContent=r.invalid?.length?`형식이 맞지 않아 뺀 주소 ${r.invalid.length}개`:'';
    $('qa-result').hidden=false;window.ieumFunnel?.('check');
  }catch(err){$('qa-msg').textContent=err.message;}finally{btn.disabled=false;}
});
$('qa-lead').addEventListener('submit',async e=>{
  e.preventDefault();const btn=e.submitter||$('qa-lead').querySelector('button');btn.disabled=true;$('qa-lead-msg').textContent='보내는 중…';
  try{await post('/api/quantum/audit/inquiry',{company:$('qa-company').value,email:$('qa-email').value,size:$('qa-size').value,message:$('qa-message').value});
    $('qa-lead').reset();$('qa-lead-msg').textContent='신청을 받았어요. 영업일 기준 2일 안에 메일로 연락드릴게요.';}
  catch(err){$('qa-lead-msg').textContent=err.message;btn.disabled=false;return;}
  btn.disabled=false;
});
})();
