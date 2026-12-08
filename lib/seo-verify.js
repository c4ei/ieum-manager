// 검색엔진 소유 확인 메타와 IndexNow 키. 값은 운영자가 .env 에 넣고, 비어 있으면 아무것도 넣지 않는다.
const SAFE=/^[A-Za-z0-9_\-.=]{4,128}$/;
const TAGS=[['GOOGLE_SITE_VERIFICATION','google-site-verification'],['BING_SITE_VERIFICATION','msvalidate.01'],['NAVER_SITE_VERIFICATION','naver-site-verification']];

export function verificationMeta(env=process.env){
  return TAGS.map(([key,name])=>{const v=String(env[key]||'').trim();return SAFE.test(v)?`<meta name="${name}" content="${v}">`:'';}).join('');
}
export function injectVerification(html,meta){
  return meta&&!html.includes('name="google-site-verification"')&&html.includes('</head>')?html.replace('</head>',`${meta}</head>`):html;
}
export function indexNowKey(env=process.env){
  const k=String(env.INDEXNOW_KEY||'').trim();
  return /^[A-Za-z0-9-]{8,128}$/.test(k)?k:'';
}
