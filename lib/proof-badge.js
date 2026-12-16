// 공증 배지(1.0.0.71): 고객이 사이트·README에 붙이는 "IEUM 공증됨 · 날짜" SVG. 누르면 공증 증명서로 이어진다.
export const BADGE_LABEL={en:'IEUM notarized',ko:'IEUM 공증',ja:'IEUM 公証',zh:'IEUM 公证'};
const NOT_FOUND={en:'not found',ko:'기록 없음',ja:'記録なし',zh:'无记录'};
const SITE='https://iem.aah.name';

// 글꼴 측정 없이 대략의 폭을 잡고, textLength 로 글자를 그 폭에 맞춘다.
const textWidth=s=>[...s].reduce((w,c)=>w+(/[ᄀ-￿]/.test(c)?11:/[ilj.,:'|]/.test(c)?3.5:/[mwMW]/.test(c)?9:6.6),0);

export function badgeLang(v){return Object.hasOwn(BADGE_LABEL,v)?v:'en';}

export function badgeSvg({date=null,lang='en'}={}){
  lang=badgeLang(lang);
  const left=BADGE_LABEL[lang],right=date&&/^\d{4}-\d{2}-\d{2}$/.test(date)?`✓ ${date}`:NOT_FOUND[lang];
  const color=date?'#1f8f5f':'#8a8f98';
  const lw=Math.round(textWidth(left)+16),rw=Math.round(textWidth(right)+16),w=lw+rw;
  const t=(x,width,s)=>`<text x="${x}" y="15" fill="#010101" fill-opacity=".3" textLength="${width}" lengthAdjust="spacingAndGlyphs">${s}</text><text x="${x}" y="14" textLength="${width}" lengthAdjust="spacingAndGlyphs">${s}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="20" role="img" aria-label="${left}: ${right}"><title>${left}: ${right}</title>`
    +`<linearGradient id="s" x2="0" y2="100%"><stop offset="0" stop-color="#bbb" stop-opacity=".1"/><stop offset="1" stop-opacity=".1"/></linearGradient>`
    +`<clipPath id="r"><rect width="${w}" height="20" rx="3" fill="#fff"/></clipPath>`
    +`<g clip-path="url(#r)"><rect width="${lw}" height="20" fill="#0b2233"/><rect x="${lw}" width="${rw}" height="20" fill="${color}"/><rect width="${w}" height="20" fill="url(#s)"/></g>`
    +`<g fill="#fff" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">${t(8,lw-16,left)}${t(lw+8,rw-16,right)}</g></svg>`;
}

export const badgeUrl=(hash,lang)=>`${SITE}/badge/${hash}.svg${lang&&lang!=='en'?`?lang=${lang}`:''}`;
export const badgeLink=hash=>`${SITE}/proof/cert?hash=${hash}&utm_source=badge`;
export function badgeSnippets(hash,lang='en'){
  const img=badgeUrl(hash,lang),link=badgeLink(hash),alt=BADGE_LABEL[badgeLang(lang)];
  return {markdown:`[![${alt}](${img})](${link})`,html:`<a href="${link}"><img src="${img}" alt="${alt}" height="20"></a>`};
}

// 공증 날짜: 묶음 공증(DB)에서 먼저 찾고, 없으면 지갑으로 직접 한 체인 기록에서 찾는다(취소된 것 제외).
export async function badgeDate({query,hash,onChain}){
  const row=(await query(`SELECT min(b.updated_at) AS at FROM ieum_proof_items i JOIN ieum_proof_batches b ON b.id=i.batch_id WHERE i.hash=$1 AND b.status='confirmed'`,[hash])).rows[0];
  if(row?.at)return new Date(row.at).toISOString().slice(0,10);
  if(!onChain)return null;
  const items=((await onChain(hash))?.items||[]).filter(x=>x.time&&!x.revokedAt).map(x=>x.time).sort();
  return items[0]?String(items[0]).slice(0,10):null;
}
