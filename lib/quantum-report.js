// 양자 위험 점검 보고서 PDF(1.0.0.67). 끝난 일괄 확인 작업의 결과를 요약·권고·주소별 표로 만듭니다.
// 결과 지문(CSV 파일 SHA-256)과 그 지문의 IEUM 체인 공증 정보를 함께 실어 위·변조를 확인할 수 있게 합니다.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';

const require=createRequire(import.meta.url);
const FONT_R=require.resolve('@expo-google-fonts/noto-sans-kr/400Regular/NotoSansKR_400Regular.ttf');
const FONT_B=require.resolve('@expo-google-fonts/noto-sans-kr/700Bold/NotoSansKR_700Bold.ttf');

export const RISK_ORDER=['high','medium','low','none','unknown'];
const COLORS={high:'#d64545',medium:'#e39b2d',low:'#3f9d63',none:'#7a8a99',unknown:'#9aa5b1',error:'#b0b7bf'};

const T={
  ko:{title:'양자 위험 점검 보고서',sub:'비트코인·이더리움 주소의 공개키 노출과 잔액으로 본 양자컴퓨터 위험',
    job:'작업',label:'이름',created:'확인 시작',finished:'확인 완료',generated:'보고서 생성',addresses:'주소',checked:'확인',failed:'실패',
    summary:'요약',riskCounts:'위험도별 주소 수',atRisk:'위험에 놓인 잔액',findings:'핵심 발견',recs:'권고 사항',details:'주소별 결과',
    method:'확인 방법',verify:'결과 확인(위·변조 검증)',disclaimer:'안내',page:'쪽',
    risk:{high:'높음',medium:'보통',low:'낮음',none:'걸린 돈 없음',unknown:'판단 불가',error:'확인 실패'},
    col:{no:'#',address:'주소',type:'종류',risk:'위험도',balance:'잔액',reasons:'근거'},
    reason:{'spent-reveals-key':'보낸 적 있음(공개키 노출)','sent-reveals-key':'보낸 적 있음(공개키 노출)','received-only':'받기만 함','unused':'사용 기록 없음','reused':'주소 재사용','taproot-key':'Taproot(주소에 공개키 포함)','contract':'계약 주소','delegated':'EIP-7702 위임'},
    f:{none:'위험이 높은 주소는 없습니다.',high:n=>`공개키가 드러난 채 잔액이 남은 주소가 ${n}개입니다. 가장 먼저 옮기세요.`,medium:n=>`주의가 필요한 주소가 ${n}개입니다(Taproot·P2SH 등).`,failed:n=>`${n}개 주소는 공개 블록체인 API에서 확인하지 못했습니다. 다시 확인을 권합니다.`,unknown:n=>`${n}개는 계약 주소라 일반 지갑 기준으로 판단할 수 없습니다.`},
    r:{high:'높음: 한 번도 쓰지 않은 새 주소(가능하면 같은 종류의 새 키)로 잔액을 옮기고, 옮긴 뒤 그 주소는 받기 전용으로도 다시 쓰지 마세요.',
      medium:'보통: Taproot(P2TR)는 주소 자체에 공개키가 들어 있습니다. 장기 보관 자금은 양자내성 방식이 나오기 전까지 공개키가 감춰지는 주소 형식(P2WPKH 등, 한 번도 보내지 않은 주소)에 두는 것을 검토하세요.',
      low:'낮음: 받기만 한 주소는 공개키가 아직 감춰져 있습니다. 한 번 보낸 뒤에는 남은 돈을 새 주소로 옮기는 습관(주소 재사용 금지)을 지키세요.',
      general:'공통: 거래소·수탁 지갑은 출금 주소를 매번 새로 만들고, 거스름돈도 새 주소로 받게 설정하세요. 큰 금액은 여러 주소로 나누어 보관하면 한 번에 노출되는 양이 줄어듭니다.'},
    m:['각 주소의 공개 거래 기록과 잔액을 공개 블록체인 API(비트코인 Esplora, 이더리움 RPC)에서 읽었습니다.',
      '공개키는 주소에서 돈을 보낼 때(비트코인 지출, 이더리움 서명 거래) 체인에 드러납니다. Taproot 주소는 처음부터 공개키를 담고 있습니다.',
      '위험도: 공개키가 드러났고 잔액이 있으면 높음, 공개키가 주소에 들어 있거나(Taproot) 구조상 주의가 필요하면 보통, 받기만 했으면 낮음, 잔액이 없으면 걸린 돈 없음.',
      '양자컴퓨터가 공개키로 개인키를 계산할 수 있게 되는 시점은 정해져 있지 않습니다. 이 보고서는 그때 먼저 노출될 자금을 미리 줄이기 위한 점검입니다.'],
    v:['이 보고서의 결과는 같은 작업의 CSV 파일과 같습니다. CSV 파일의 SHA-256 지문이 아래 값과 같으면 결과가 바뀌지 않은 것입니다.','지문은 IEUM 체인에 공증되어 있어 보고서를 만든 시각 이후 결과를 고치지 않았음을 누구나 확인할 수 있습니다.'],
    fp:'결과 지문(SHA-256)',cert:'공증 증명서',tx:'거래',notNotarized:'공증 정보를 아직 받지 못했습니다. 잠시 뒤 보고서를 다시 받으면 함께 실립니다.',
    d:'이 보고서는 공개 데이터를 기계적으로 분석한 결과이며 투자·법률 자문이 아닙니다. 확인 시점 이후의 거래는 반영되지 않습니다.'},
  en:{title:'Quantum Risk Assessment Report',sub:'Quantum-computing risk of Bitcoin and Ethereum addresses, based on public-key exposure and balance',
    job:'Job',label:'Name',created:'Started',finished:'Finished',generated:'Report generated',addresses:'Addresses',checked:'Checked',failed:'Failed',
    summary:'Summary',riskCounts:'Addresses by risk level',atRisk:'Balance at risk',findings:'Key findings',recs:'Recommendations',details:'Results by address',
    method:'Methodology',verify:'Verification (tamper check)',disclaimer:'Notice',page:'Page',
    risk:{high:'High',medium:'Medium',low:'Low',none:'No funds',unknown:'Unknown',error:'Check failed'},
    col:{no:'#',address:'Address',type:'Type',risk:'Risk',balance:'Balance',reasons:'Basis'},
    reason:{'spent-reveals-key':'Has spent (public key exposed)','sent-reveals-key':'Has sent (public key exposed)','received-only':'Receive-only','unused':'No activity','reused':'Address reused','taproot-key':'Taproot (key in address)','contract':'Contract address','delegated':'EIP-7702 delegated'},
    f:{none:'No high-risk addresses were found.',high:n=>`${n} address(es) hold a balance with an exposed public key. Move these first.`,medium:n=>`${n} address(es) need attention (Taproot, P2SH, etc.).`,failed:n=>`${n} address(es) could not be checked through public blockchain APIs. Please re-check them.`,unknown:n=>`${n} address(es) are contracts and cannot be judged as ordinary wallets.`},
    r:{high:'High: move the balance to a brand-new, never-used address (ideally a new key of the same type) and never reuse the old address, even for receiving.',
      medium:'Medium: Taproot (P2TR) addresses contain the public key itself. Until quantum-resistant schemes are available, consider keeping long-term funds in formats that hide the key until spent (e.g. P2WPKH addresses that have never sent).',
      low:'Low: receive-only addresses still hide their public key. After spending once, move any remaining funds to a new address (never reuse addresses).',
      general:'General: exchanges and custodians should use a fresh address for every withdrawal and send change to new addresses. Splitting large amounts across addresses limits how much is exposed at once.'},
    m:['Transaction history and balances were read from public blockchain APIs (Bitcoin Esplora, Ethereum RPC).',
      'A public key appears on-chain when an address spends (Bitcoin) or signs a transaction (Ethereum). Taproot addresses contain the public key from the start.',
      'Risk: High if the key is exposed and funds remain; Medium if the key is in the address (Taproot) or the structure needs attention; Low if receive-only; No funds if the balance is zero.',
      'There is no fixed date when quantum computers can derive private keys from public keys. This report helps reduce the funds that would be exposed first.'],
    v:['The results in this report match the CSV file of the same job. If the SHA-256 of the CSV file equals the value below, the results have not been changed.','The fingerprint is notarized on the IEUM chain, so anyone can confirm the results were not altered after the report was created.'],
    fp:'Result fingerprint (SHA-256)',cert:'Notarization certificate',tx:'Transaction',notNotarized:'Notarization details are not available yet. Download the report again shortly to include them.',
    d:'This report is a mechanical analysis of public data and is not investment or legal advice. Transactions after the check time are not reflected.'},
};

export const fingerprintOf=csvText=>'0x'+createHash('sha256').update(csvText,'utf8').digest('hex');

// 위험도 순(높음→…→판단 불가→실패), 같은 위험도에서는 잔액이 큰 순으로 정렬합니다.
export function sortItems(items){
  const rank=i=>i.error?RISK_ORDER.length:Math.max(0,RISK_ORDER.indexOf(i.risk));
  return [...items].sort((a,b)=>rank(a)-rank(b)||Number(b.balance||0)-Number(a.balance||0));
}
export function summarize(view){
  const counts=Object.fromEntries([...RISK_ORDER,'error'].map(r=>[r,0])),atRisk={};
  for(const i of view.items){
    if(i.error){counts.error++;continue;}
    counts[RISK_ORDER.includes(i.risk)?i.risk:'unknown']++;
    if((i.risk==='high'||i.risk==='medium')&&Number(i.balance)>0){
      const k=`${i.risk}:${i.unit}`;atRisk[k]=(atRisk[k]||0)+Number(i.balance);
    }
  }
  return {counts,atRisk};
}
const fmtAmount=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:8});
const fmtTime=(iso,lang)=>iso?new Date(iso).toLocaleString(lang==='ko'?'ko-KR':'en-US',{timeZone:'Asia/Seoul',hour12:false})+' KST':'-';

export async function buildReportPdf({view,lang='ko',fingerprint,cert=null,generatedAt=new Date()}){
  const t=T[lang]||T.ko,{counts,atRisk}=summarize(view),items=sortItems(view.items);
  const doc=new PDFDocument({size:'A4',margins:{top:56,bottom:56,left:48,right:48},bufferPages:true,
    info:{Title:t.title,Author:'IEUM (iem.aah.name)',Subject:view.label||view.id,Creator:'IEUM Manager'}});
  doc.registerFont('R',FONT_R);doc.registerFont('B',FONT_B);
  const chunks=[];doc.on('data',c=>chunks.push(c));const done=new Promise(r=>doc.on('end',r));
  const W=doc.page.width-96,L=48;
  const h=(text,size=13)=>{doc.moveDown(0.6);doc.font('B').fontSize(size).fillColor('#10222b').text(text,L,doc.y,{width:W});doc.moveDown(0.25);};
  const p=(text,opt={})=>doc.font('R').fontSize(opt.size||9.5).fillColor(opt.color||'#22323b').text(text,L,doc.y,{width:W,lineGap:2,...opt});
  const ensure=need=>{if(doc.y+need>doc.page.height-70)doc.addPage();};

  // 표지 머리
  doc.rect(0,0,doc.page.width,8).fill('#12352d');
  doc.font('B').fontSize(20).fillColor('#10222b').text(t.title,L,56,{width:W});
  p(t.sub,{color:'#51626b'});doc.moveDown(0.6);
  const meta=[[t.label,view.label||'-'],[t.job,view.id],[t.addresses,`${view.total} (${t.checked} ${view.done-view.failed} · ${t.failed} ${view.failed})`],
    [t.created,fmtTime(view.createdAt,lang)],[t.finished,fmtTime(view.finishedAt,lang)],[t.generated,fmtTime(generatedAt.toISOString(),lang)]];
  for(const [k,v] of meta){const y=doc.y;doc.font('B').fontSize(9).fillColor('#51626b').text(k,L,y,{width:110});doc.font('R').fontSize(9).fillColor('#10222b').text(String(v),L+115,y,{width:W-115});}

  // 요약: 위험도별 막대
  h(t.summary,15);doc.font('B').fontSize(10).fillColor('#10222b').text(t.riskCounts,L,doc.y);doc.moveDown(0.3);
  const max=Math.max(1,...Object.values(counts));
  for(const r of [...RISK_ORDER,'error']){
    if(r==='error'&&!counts.error)continue;
    const y=doc.y;doc.font('R').fontSize(9).fillColor('#22323b').text(t.risk[r],L,y,{width:90});
    const bw=Math.max(counts[r]?3:0,(W-150)*counts[r]/max);doc.rect(L+95,y+2,bw,9).fill(COLORS[r]);
    doc.font('B').fontSize(9).fillColor('#10222b').text(String(counts[r]),L+100+bw,y,{width:50});doc.y=y+15;
  }
  const atKeys=Object.keys(atRisk).sort((a,b)=>RISK_ORDER.indexOf(a.split(':')[0])-RISK_ORDER.indexOf(b.split(':')[0])||a.localeCompare(b));
  if(atKeys.length){doc.moveDown(0.3);doc.font('B').fontSize(10).fillColor('#10222b').text(t.atRisk,L,doc.y);
    for(const k of atKeys){const [r,unit]=k.split(':');p(`${t.risk[r]}: ${fmtAmount(atRisk[k])} ${unit}`);}}

  // 핵심 발견
  h(t.findings);
  const lines=[];
  lines.push(counts.high?t.f.high(counts.high):t.f.none);
  if(counts.medium)lines.push(t.f.medium(counts.medium));
  if(counts.unknown)lines.push(t.f.unknown(counts.unknown));
  if(counts.error)lines.push(t.f.failed(counts.error));
  for(const l of lines)p(`• ${l}`);

  // 권고
  h(t.recs);
  for(const r of ['high','medium','low'])if(counts[r])p(`• ${t.r[r]}`);
  p(`• ${t.r.general}`);

  // 주소별 표
  doc.addPage();h(t.details,15);
  const cols=[{k:'no',w:26},{k:'address',w:178},{k:'type',w:62},{k:'risk',w:58},{k:'balance',w:78},{k:'reasons',w:W-26-178-62-58-78}];
  const header=()=>{const y=doc.y;doc.rect(L,y-2,W,16).fill('#eef3f5');let x=L;
    for(const c of cols){doc.font('B').fontSize(8).fillColor('#10222b').text(t.col[c.k],x+3,y+1,{width:c.w-6});x+=c.w;}doc.y=y+18;};
  header();
  items.forEach((i,n)=>{
    const risk=i.error?'error':(i.risk||'unknown');
    const cells={no:String(n+1),address:i.address,type:`${(i.chain||'').toUpperCase()} ${i.type||''}`.trim(),risk:t.risk[risk]||risk,
      balance:i.error?'-':`${i.balance??'-'} ${i.unit||''}`.trim(),reasons:i.error?String(i.error).slice(0,80):(i.reasons||[]).map(x=>t.reason[x]||x).join(', ')};
    const rowH=Math.max(...cols.map(c=>doc.font(c.k==='address'?'Courier':'R').fontSize(7.5).heightOfString(cells[c.k],{width:c.k==='risk'?c.w-14:c.w-6})))+6;
    if(doc.y+rowH>doc.page.height-70){doc.addPage();header();}
    const y=doc.y;if(n%2)doc.rect(L,y-1,W,rowH).fill('#f8fafb');
    let x=L;for(const c of cols){
      if(c.k==='risk'){doc.rect(x+3,y+3,6,6).fill(COLORS[risk]);doc.font('B').fontSize(7.5).fillColor('#10222b').text(cells.risk,x+12,y+1,{width:c.w-14});}
      else doc.font(c.k==='address'?'Courier':'R').fontSize(7.5).fillColor('#22323b').text(cells[c.k],x+3,y+1,{width:c.w-6});
      x+=c.w;}
    doc.y=y+rowH;
  });

  // 방법·확인·안내
  doc.addPage();h(t.method,15);for(const l of t.m)p(`• ${l}`);
  h(t.verify);for(const l of t.v)p(l);doc.moveDown(0.4);
  doc.font('B').fontSize(9).fillColor('#10222b').text(t.fp,L,doc.y);doc.font('Courier').fontSize(8.5).fillColor('#10222b').text(fingerprint,L,doc.y,{width:W});doc.moveDown(0.4);
  if(cert?.url){
    const qr=await QRCode.toBuffer(cert.url,{margin:1,width:220});const y=doc.y;doc.image(qr,L,y,{width:96});
    doc.font('B').fontSize(9).fillColor('#10222b').text(t.cert,L+110,y,{width:W-110});
    doc.font('R').fontSize(8.5).fillColor('#1f5f8b').text(cert.url,L+110,doc.y,{width:W-110,link:cert.url});
    if(cert.txHash){doc.font('B').fontSize(9).fillColor('#10222b').text(t.tx,L+110,doc.y+4,{width:W-110});doc.font('Courier').fontSize(7.5).fillColor('#22323b').text(cert.txHash,L+110,doc.y,{width:W-110});}
    doc.y=Math.max(doc.y,y+104);
  }else p(t.notNotarized,{color:'#8a5a00'});
  h(t.disclaimer);p(t.d,{color:'#51626b'});

  // 쪽 번호
  const range=doc.bufferedPageRange();
  for(let i=0;i<range.count;i++){doc.switchToPage(range.start+i);const bottom=doc.page.margins.bottom;doc.page.margins.bottom=0;
    doc.font('R').fontSize(7.5).fillColor('#8a99a3').text(`IEUM · iem.aah.name · ${view.id.slice(0,8)} · ${lang==='ko'?`${i+1} / ${range.count} ${t.page}`:`${t.page} ${i+1} / ${range.count}`}`,48,doc.page.height-36,{width:W,align:'center',lineBreak:false});
    doc.page.margins.bottom=bottom;}
  doc.end();await done;
  return Buffer.concat(chunks);
}
