import http from 'node:http';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import QRCode from 'qrcode';
import sharp from 'sharp';
import opentype from 'opentype.js';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {query,dbReady,pool} from './lib/db.js';
import {applyPolicy,audit,loadPolicy,recentAudit,savePolicy,wafDecision} from './lib/admin-policy.js';
import {normalizePeer,peerSummary} from './lib/peers.js';
import {assertNoOverlap,assertSnsClaimUnique,holderConfig,normalizeCampaign,sanitizePayout,sanitizeSnsClaim} from './lib/reward-campaigns.js';
import {diagnoseNodes} from './lib/chain-health.js';
import {createVoucherSecrets,isPayoutHash,formatVoucherAmount,parseVoucherAmount,voucherCodeMatches,voucherDigest} from './lib/vouchers.js';
import {decryptVoucherSecret,encryptVoucherSecret} from './lib/voucher-archive.js';
import {jwtAdmin,jwtUser} from './lib/admin-auth.js';
import {ACCRUAL_DAILY_CAP_WEI,buildIncidentEvent,incidentConfirmation,kstDate} from './lib/accrual.js';
import {SIM_METHODS,capGas,createSimGuard} from './lib/rpc-sim.js';
import {createAlertMailer,createTrialMailer,createVerificationToken,emailDigest,normalizeEmail,validEmail,verificationDigest} from './lib/trial-email.js';
import {buildNameTx,lookupName,nameIncome,namesContract,normalizeName,ownedNames,priceTable,reverseName} from './lib/names.js';
import {buildEscrowTx,dealsOf,defaultArbiter,DURATION_DAYS,escrowContract,getDeal,pendingOf} from './lib/escrow.js';
import {attestContract,attestationsByAttester,attestationsByHash,FILE_SCHEMA,getAttestation,HASH_PATTERN,notarizeTx,revokeTx} from './lib/attest.js';
import {questProgress} from './lib/learn.js';
import {communityLinks} from './lib/community.js';
import {createTelegramBot,telegramConfig} from './lib/telegram-bot.js';
import {threadsGiveawayConfig,planClaims,fetchReplies,findMediaId,postReply,refreshToken,replyText,REFRESH_EVERY_MS} from './lib/threads-giveaway.js';
import {nodeEventConfig,nodeAccrualDays,pickWinners} from './lib/node-event.js';
import {buildTransparency} from './lib/transparency.js';
import {consumeDaily,consumeMonthly,dailyLimits,monthlyLimits,quarantineEntry} from './lib/ip-limits.js';
import {nextPayoutNonce} from './lib/payout-nonce.js';
import {createPayoutWallet} from './lib/payout-wallet.js';
import {isPayoutRecipient,isPqAddress,normalizeRecipient,pqAccountFromSeed,pqEvmAlias,signPqEvm} from './lib/pq-payout.js';
import {pqEvmGas,rpcCaller} from './lib/admin-chain.js';
import {MAX_KEYS,PLANS,accountByKey,batchView,confirmBatch,ensureAccount,newApiKey,normalizeHashes,readApiKey,recordsByHash,refundBatch,reserveBatch,submitBatch,usageOf} from './lib/proof-service.js';
import {MONTHS,assignPayment,createOrder,expireOrders,formatUsdt,ledgerOf,orderView,payConfig,payNetworks,payWithBalance,scanPolygon,scanTron,REPORT_TIERS,createReportOrder,reportPriceUnits,createReviewOrder} from './lib/proof-pay.js';
import {checkAddress,quantumConfig,shareMeta} from './lib/quantum-check.js';
import {badgeSvg,badgeDate,badgeLang} from './lib/proof-badge.js';
import {createJob,jobView,jobsOf,processJobs,purgeOldJobs,toCsv} from './lib/quantum-bulk.js';
import {buildReportPdf,fingerprintOf} from './lib/quantum-report.js';
import {previewAddresses,previewView,SAMPLE_VIEW,normalizeLead,PREVIEW_MAX} from './lib/quantum-audit.js';
import {funnelReport,goRedirect,normalizeEvent,purgeFunnel,recordEvent} from './lib/funnel.js';
import {createWatch,deleteWatch,deliverEvents,processWatches,purgeWatchEvents,testWatch,updateWatch,watchView,watchesOf,webhookPoster} from './lib/quantum-watch.js';
import {createReleaseCache} from './lib/dev-releases.js';
import {vestingStatus} from './lib/vesting.js';
import {TOKEN_LIST_SQL} from './lib/token-index.js';
import {AAH_CHAIN_ID,checkClaim,claimMessage,deadlinePassed,loadSnapshot} from './lib/aah-migration.js';
import {indexNowKey,injectVerification,verificationMeta} from './lib/seo-verify.js';
import {FOUNDATION_ADDRESS,SUPPLY_PLAN,addressLabel,circulatingWei} from './lib/supply.js';
import {adminReviews,assess,createReview,decideReview,listReviews,writeAdvice} from './lib/contract-review.js';
import {parse as ieumParse} from './public/vendor/ieum-script.js';
import {shareCardSvg} from './lib/share-card.js';
import {addVaultItems,cancelContract,mailAttachment,completedMail,createContract,createFolder,inviteMail,listContracts,listFolders,publicContract,publicFolder,reissueTokens,signAsCreator,signByToken,signView,vaultItems} from './lib/contracts.js';
const namesCache=new Map();async function cachedNames(key,load){const hit=namesCache.get(key);if(hit&&hit.at>Date.now()-15000)return hit.value;const value=await load();if(namesCache.size>2000)namesCache.clear();namesCache.set(key,{at:Date.now(),value});return value;}

const root = new URL('.', import.meta.url).pathname;
const trialRegularBuffer=await readFile(join(root,'node_modules/@expo-google-fonts/noto-sans-kr/400Regular/NotoSansKR_400Regular.ttf')),trialBoldBuffer=await readFile(join(root,'node_modules/@expo-google-fonts/noto-sans-kr/700Bold/NotoSansKR_700Bold.ttf'));
const trialFont=opentype.parse(trialRegularBuffer.buffer.slice(trialRegularBuffer.byteOffset,trialRegularBuffer.byteOffset+trialRegularBuffer.byteLength));
const trialBoldFont=opentype.parse(trialBoldBuffer.buffer.slice(trialBoldBuffer.byteOffset,trialBoldBuffer.byteOffset+trialBoldBuffer.byteLength));
const trialSvgText=(value,x,y,size,fill,weight=400)=>`<path d="${(weight>=600?trialBoldFont:trialFont).getPath(String(value),x,y,size).toPathData(2)}" fill="${fill}"/>`;
const host = process.env.IEUM_MANAGER_HOST || '0.0.0.0';
const port = Number(process.env.IEUM_MANAGER_PORT || 8787);
const configPath = process.env.IEUM_MANAGER_CONFIG || join(root, 'config.json');
const config = JSON.parse(await readFile(configPath, 'utf8'));
const packageInfo = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
export const managerVersion = String(packageInfo.version).replace(/-(\d+)$/, '.$1');
const devReleases=createReleaseCache({managerVersion});const seoMeta=verificationMeta();
const timeoutMs = Number(process.env.IEUM_RPC_TIMEOUT_MS || 4000);
let rpcId = 0;
let cache = { at: 0, data: null, pending: null };
let healthHistory=new Map();
const adminToken=process.env.IEUM_MANAGER_ADMIN_TOKEN||'';
const jwtSecret=process.env.JWT_SECRET||'';
const snsVerifyUrl=process.env.IEUM_SNS_VERIFY_URL||'';
const snsVerifyToken=process.env.IEUM_SNS_VERIFY_TOKEN||'';
const recoveryControlDir=process.env.IEUM_RECOVERY_CONTROL_DIR||'';
const recoveryControlToken=process.env.IEUM_RECOVERY_CONTROL_TOKEN||'';
const attempts=new Map();
const requestBuckets=new Map();
// 1.0.0.51: 길드 결제도 재단 ieum1 주소로 받습니다(0x 계정은 ieum1으로만 보낼 수 있음).
const GUILD_PAYMENT_ADDRESS=FOUNDATION_ADDRESS;
const GUILD_PRICE_WEI=1_000_000_000_000_000_000n;
const GUILD_CAPACITY=[0,20,40,60,80,100];
const IEUM_BANK={bank:'카카오뱅크',account:'3333-27-5746222',holder:'씨포이아이(C4EI)',rate:'1 AAH = 1 IEUM'};
const voucherPepper=process.env.IEUM_VOUCHER_CODE_PEPPER||'';
const voucherPublicUrl=(process.env.IEUM_VOUCHER_PUBLIC_URL||'https://iem.aah.name').replace(/\/$/,'');
const voucherRpcUrl=process.env.IEUM_VOUCHER_RPC_URL||config.nodes?.[0]?.rpcUrl||'';
const voucherExplorerUrl=process.env.IEUM_VOUCHER_EXPLORER_URL||`${voucherPublicUrl}/tx/`;
const voucherPrivateKey=process.env.IEUM_VOUCHER_PRIVATE_KEY||'';
// 1.0.0.46: IEUM_PAYOUT_PQ_SEED가 있으면 지급은 ieum1(ML-DSA)로 서명합니다. 없으면 옛 0x 지갑(체인 v10 이후 0x→0x 거절).
const payoutWallet=createPayoutWallet({pqSeed:process.env.IEUM_PAYOUT_PQ_SEED||'',legacyKey:voucherPrivateKey});
const payoutRpc=(method,params)=>rpc(voucherRpcUrl,method,params,8000).then(r=>r.result);
const voucherArchiveKey=process.env.IEUM_VOUCHER_ARCHIVE_KEY||'';
const trialFingerprintKey=process.env.IEUM_TRIAL_FINGERPRINT_KEY||voucherArchiveKey;
const turnstileSecret=process.env.IEUM_TURNSTILE_SECRET||'';
const turnstileSiteKey=process.env.IEUM_TURNSTILE_SITE_KEY||'';
const faucetEnabled=process.env.IEUM_FAUCET_ENABLED==='1',faucetDailyMax=Math.max(0,Number.parseInt(process.env.IEUM_FAUCET_DAILY_MAX||'50',10)||0);
const faucetWei=(()=>{try{const v=parseVoucherAmount(process.env.IEUM_FAUCET_AMOUNT||'0.0001');return v<=10n**19n?v:0n;}catch{return 0n;}})();
const walletCaptcha=process.env.IEUM_WALLET_CAPTCHA==='1'&&Boolean(process.env.IEUM_TURNSTILE_SECRET);
const trialMailer=createTrialMailer(),alertMailer=createAlertMailer();
const trialEmailVerificationMinutes=Math.min(Math.max(Number(process.env.IEUM_TRIAL_EMAIL_VERIFICATION_MINUTES)||1440,15),10080);
let voucherPayout=Promise.resolve();
// 출석 적립 1회 금액(wei). 0이면 출석 적립을 끕니다. 하루 0.3 IEUM 한도는 체인이 노드 적립과 함께 지킵니다.
const checkinAccrualWei=(()=>{try{const value=BigInt(process.env.IEUM_CHECKIN_ACCRUAL_WEI??'1000000000000000');return value>=0n&&value<=ACCRUAL_DAILY_CAP_WEI?value:0n;}catch{return 0n;}})();
// 웹 보상(출석·미션)으로 한 주소에 넣는 하루 합계 상한(기본 0.01 IEUM). 노드 적립은 체인 한도 0.3을 따로 씁니다.
const webAccrualDailyCapWei=(()=>{try{const value=BigInt(process.env.IEUM_WEB_ACCRUAL_DAILY_CAP_WEI??'10000000000000000');return value>0n&&value<=ACCRUAL_DAILY_CAP_WEI?value:10000000000000000n;}catch{return 10000000000000000n;}})();
// 같은 운영 지갑을 쓰는 상품권·체험·출석 적립이 nonce를 겹치지 않게 예약합니다.

const trialHash=value=>createHmac('sha256',trialFingerprintKey).update(String(value||'')).digest('hex');
const requestCountry=req=>{if(process.env.IEUM_MANAGER_TRUST_PROXY!=='1')return null;const value=String(req.headers['cf-ipcountry']||'').toUpperCase();return /^[A-Z]{2}$/.test(value)&&value!=='XX'&&value!=='T1'?value:null;};
const cleanDownloadPart=value=>String(value).replace(/[^0-9A-Za-z._-]+/g,'_').slice(0,80);
const escapeMeta=value=>String(value).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const trialMetadata=campaign=>{const view=trialView(campaign),url=`${voucherPublicUrl}/trial/${campaign.public_id}`,image=`${voucherPublicUrl}/api/trial/${campaign.public_id}/image.png?lang=ko`,title=`${campaign.name} · ${view.reward} IEUM 첫 체험`,description=`공식 IEUM Mainnet 21004 체험 캠페인입니다. 내 IEUM 지갑으로 ${view.reward} IEUM을 받아 직접 확인해 보세요. 캠페인당 한 지갑 1회이며 예산 소진 시 종료됩니다.`,structured=JSON.stringify({'@context':'https://schema.org','@type':'WebPage',name:title,description,url,inLanguage:['ko','en'],isAccessibleForFree:true,image:{'@type':'ImageObject',url:image,width:1200,height:630},publisher:{'@type':'Organization',name:'C4EI',url:'https://github.com/c4ei'},about:{'@type':'SoftwareApplication',name:'IEUM Wallet',applicationCategory:'FinanceApplication',operatingSystem:'Windows, macOS, Linux',url:'https://github.com/c4ei/ieum-wallet'},datePublished:new Date(campaign.created_at||campaign.starts_at).toISOString(),expires:new Date(campaign.ends_at).toISOString()}).replaceAll('<','\\u003c');return `<meta name="description" content="${escapeMeta(description)}"><meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1"><meta name="keywords" content="IEUM, 이음, IEUM Wallet, blockchain, 블록체인, Mainnet 21004"><link rel="canonical" href="${escapeMeta(url)}"><meta property="og:locale" content="ko_KR"><meta property="og:locale:alternate" content="en_US"><meta property="og:type" content="website"><meta property="og:site_name" content="IEUM Manager"><meta property="og:title" content="${escapeMeta(title)}"><meta property="og:description" content="${escapeMeta(description)}"><meta property="og:url" content="${escapeMeta(url)}"><meta property="og:image" content="${escapeMeta(image)}"><meta property="og:image:secure_url" content="${escapeMeta(image)}"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${escapeMeta(title)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escapeMeta(title)}"><meta name="twitter:description" content="${escapeMeta(description)}"><meta name="twitter:image" content="${escapeMeta(image)}"><script type="application/ld+json">${structured}</script>`;};
async function voucherFrontSvg(voucher,publicId,token,code=''){
  const claimUrl=`${voucherPublicUrl}/voucher/${publicId}?token=${encodeURIComponent(token)}`,qr=await QRCode.toString(claimUrl,{type:'svg',margin:2,errorCorrectionLevel:'M'}),qrPlaced=qr.trim().replace(/^<svg\s/,'<svg x="820" y="245" width="300" height="300" '),amount=formatVoucherAmount(voucher.amount_wei);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#081d2b"/><stop offset="1" stop-color="#123b33"/></linearGradient></defs><rect width="1200" height="630" rx="42" fill="url(#g)"/><circle cx="1040" cy="90" r="180" fill="#21d39b" opacity=".12"/><text x="70" y="90" fill="#46e6b5" font-family="sans-serif" font-size="28" font-weight="700">IEUM DIGITAL GIFT</text><text x="70" y="205" fill="white" font-family="sans-serif" font-size="84" font-weight="800">${amount} IEUM</text><text x="70" y="275" fill="#a8c7c0" font-family="sans-serif" font-size="25">QR을 찍고 받을 지갑 주소와 교환번호를 입력하세요.</text><text x="70" y="330" fill="#ffcf70" font-family="sans-serif" font-size="22">먼저 정상 등록한 한 사람에게만 지급됩니다.</text><rect x="70" y="375" width="630" height="150" rx="18" fill="#fff" opacity=".08"/><text x="100" y="417" fill="#9db4b0" font-family="sans-serif" font-size="18">상품권 번호</text><text x="100" y="455" fill="white" font-family="monospace" font-size="29">${publicId}</text>${code?`<text x="100" y="493" fill="#9db4b0" font-family="sans-serif" font-size="18">교환번호</text><text x="270" y="493" fill="#ffcf70" font-family="monospace" font-size="25" font-weight="700">${code}</text>`:''}<rect x="810" y="235" width="320" height="320" rx="18" fill="#fff"/>${qrPlaced}<text x="820" y="590" fill="#a8c7c0" font-family="sans-serif" font-size="17">iem.aah.name · IEUM Mainnet 21004</text></svg>`;
}

const json=(res,status,data)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify(data));};
const limitOf=(url,fallback=25,max=100)=>Math.min(Math.max(Number(url.searchParams.get('limit'))||fallback,1),max);
const offsetOf=url=>Math.max(Number(url.searchParams.get('offset'))||0,0);
const pageOf=url=>Math.max(Number(url.searchParams.get('page'))||1,1);
const paging=(url,total,fallback=25,max=100)=>{const limit=limitOf(url,fallback,max);const page=pageOf(url);const offset=(page-1)*limit;const pages=Math.max(Math.ceil(Number(total)/limit),1);return {limit,page,offset,total:Number(total),pages,previous:page>1?page-1:null,next:page<pages?page+1:null};};
export const normalizeExplorerTerm=value=>{const term=String(value||'').trim();return /^[0-9a-f]{64}$/i.test(term)?`0x${term}`:term;};
const validHash=value=>/^0x[0-9a-f]{64}$/i.test(value||'');
const validAddress=value=>/^0x[0-9a-f]{40}$/i.test(value||'');
// 탐색기 조회 전용: 0x 계정과 양자내성 ieum1(bech32m, ML-DSA) 계정을 모두 받습니다.
export const validExplorerAddress=value=>validAddress(value)||/^ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59}$/.test(value||'');
export const explorerTermType=value=>{const term=normalizeExplorerTerm(value);if(/^\d+$/.test(term))return 'block-height';if(validHash(term))return 'hash';if(validExplorerAddress(term))return 'address';return 'invalid';};
const requestIp=req=>String(process.env.IEUM_MANAGER_TRUST_PROXY==='1'?(req.headers['cf-connecting-ip']||req.headers['x-real-ip']||req.socket.remoteAddress):(req.socket.remoteAddress||'unknown')).split(',')[0].trim();
function rateAllowed(req,limit){const key=`${requestIp(req)}:${req.url.startsWith('/api/admin/')?'admin':'public'}`,now=Date.now(),entry=requestBuckets.get(key)||{started:now,count:0};if(now-entry.started>=60_000){entry.started=now;entry.count=0;}entry.count++;requestBuckets.set(key,entry);return entry.count<=limit;}
const secureEqual=(left,right)=>{const a=Buffer.from(left),b=Buffer.from(right);return a.length===b.length&&timingSafeEqual(a,b);};
function aahAdmin(req){return jwtAdmin(req,jwtSecret);}
function aahUser(req){return jwtUser(req,jwtSecret);}
function adminAuthorized(req){if(aahAdmin(req))return true;const ip=requestIp(req),now=Date.now(),entry=attempts.get(ip)||{count:0,blockedUntil:0};if(entry.blockedUntil>now)return false;const supplied=String(req.headers.authorization||'').replace(/^Bearer\s+/i,'');const ok=adminToken.length>=32&&secureEqual(supplied,adminToken);if(ok){attempts.delete(ip);return true;}entry.count++;if(entry.count>=5){entry.blockedUntil=now+15*60_000;entry.count=0;}attempts.set(ip,entry);return false;}
async function readJson(req,max=16_384){let size=0,body='';for await(const chunk of req){size+=chunk.length;if(size>max)throw new Error('요청 본문이 너무 큽니다.');body+=chunk;}return body?JSON.parse(body):{};}
export async function verifySnsClaim(claim,{verifyUrl=snsVerifyUrl,verifyToken=snsVerifyToken,fetchImpl=fetch}={}){
  if(!verifyUrl)return claim;
  if(!verifyUrl.startsWith('https://'))return {...claim,verification:'configuration-error',reviewerNote:'SNS 자동 확인 URL이 HTTPS가 아니어서 관리자 검토로 전환했습니다.'};
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
  try{
    const response=await fetchImpl(verifyUrl,{method:'POST',headers:{'content-type':'application/json',...(verifyToken?{authorization:`Bearer ${verifyToken}`}:{})},body:JSON.stringify({platform:claim.platform,account:claim.account,postUrl:claim.postUrl}),signal:controller.signal});
    if(!response.ok)throw new Error(`HTTP ${response.status}`);
    const result=await response.json();
    if(result.verified!==true)return {...claim,verification:'platform-api-rejected',reviewerNote:String(result.reason||'자동 확인 실패').slice(0,300)};
    return {...claim,status:'approved',verification:'platform-api',platformAccountId:String(result.platformAccountId||'').slice(0,120)||null,postId:String(result.postId||'').slice(0,160)||null,reviewedAt:new Date().toISOString()};
  }catch(error){
    const reason=error?.name==='AbortError'?'자동 확인 시간 초과':`자동 확인 장애: ${error?.message||'알 수 없는 오류'}`;
    return {...claim,status:'pending',verification:'platform-api-unavailable',reviewerNote:reason.slice(0,300)};
  }finally{clearTimeout(timer);}
}
function sameOrigin(req){const origin=req.headers.origin;if(!origin)return true;return origin===`https://${req.headers.host}`||origin===`http://${req.headers.host}`;}

async function normalizeStoredVoucherPayout(voucher){
  if(!/^0x[0-9a-f]+$/i.test(voucher.payout_raw_tx||'')&&!String(voucher.payout_raw_tx||'').startsWith('{'))throw new Error('저장된 raw 거래가 없어 안전하게 자동 복구할 수 없습니다.');
  const signed=payoutWallet.inspect(voucher.payout_raw_tx);
  if(!payoutWallet.owns(signed.from)||signed.to.toLowerCase()!==String(voucher.claimed_address||'').toLowerCase()||signed.value!==BigInt(voucher.amount_wei)||signed.nonce!==Number(voucher.payout_nonce))throw new Error('저장된 raw 거래가 상품권 지급 정보와 일치하지 않아 자동 복구를 중단했습니다.');
  if(String(voucher.payout_expected_hash||'').toLowerCase()!==signed.expectedHash.toLowerCase()){
    await query('UPDATE ieum_vouchers SET payout_expected_hash=$2,updated_at=now() WHERE id=$1',[voucher.id,signed.expectedHash]);
  }
  return {...voucher,payout_expected_hash:signed.expectedHash};
}

async function verifyTurnstile(token,ip){
  if(!turnstileSecret)return false;const body=new URLSearchParams({secret:turnstileSecret,response:String(token||''),remoteip:ip});
  const response=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body,signal:AbortSignal.timeout(5000)});if(!response.ok)return false;return (await response.json()).success===true;
}
const trialPublicId=()=>randomUUID().replaceAll('-','').slice(0,12).toUpperCase();
const trialView=row=>({publicId:row.public_id,name:row.name,status:row.status,reward:formatVoucherAmount(row.reward_wei),budget:formatVoucherAmount(row.budget_wei),spent:formatVoucherAmount(row.spent_wei),remaining:formatVoucherAmount(BigInt(row.budget_wei)-BigInt(row.spent_wei)),startsAt:row.starts_at,endsAt:row.ends_at,ipDailyLimit:row.ip_daily_limit,deviceDailyLimit:row.device_daily_limit,burstLimit:row.burst_limit,minimumWaitSeconds:row.minimum_wait_seconds,captchaRequired:row.captcha_required});

const incidentAgentReady=()=>Boolean(recoveryControlDir&&recoveryControlToken.length>=32);

// 호스트 에이전트가 처리한 요청 파일(processed/completed-*, rejected-*)로 상태를 맞춥니다.
async function syncIncidentRequests(){
  if(!recoveryControlDir)return;
  const rows=(await query("SELECT id FROM ieum_incident_requests WHERE status='queued' ORDER BY created_at DESC LIMIT 50")).rows;
  for(const row of rows){
    for(const [prefix,status] of [['completed','applied'],['rejected','rejected']]){
      try{const text=await readFile(join(recoveryControlDir,'processed',`${prefix}-${row.id}.json`),'utf8');const item=JSON.parse(text);await query('UPDATE ieum_incident_requests SET status=$2,result=$3,updated_at=now() WHERE id=$1',[row.id,status,String(item.result||status).slice(0,500)]);break;}catch{}
    }
  }
}

async function adminApi(req,res,url){
  const ip=requestIp(req);if(!adminAuthorized(req)){await audit({action:'auth-failed',ip});return json(res,401,{error:'관리자 인증이 필요합니다.'});}
  if(!sameOrigin(req))return json(res,403,{error:'허용되지 않은 Origin입니다.'});
  if(url.pathname.startsWith('/api/admin/proof/accounts')){
    // 공증 API 계정 관리: 요금제·한도·기한 바꾸기(USDT 결제 자동화 전까지 수동).
    if(req.method==='GET')return json(res,200,{items:(await query(`SELECT a.id,a.owner,a.display_name,a.plan,a.monthly_quota,a.plan_until,a.disabled,a.created_at,coalesce(u.used,0) AS used
      FROM ieum_proof_accounts a LEFT JOIN ieum_proof_usage u ON u.account_id=a.id AND u.month=$1 ORDER BY a.created_at DESC LIMIT 200`,[new Date(Date.now()+9*3600_000).toISOString().slice(0,7)])).rows,plans:PLANS});
    const m=url.pathname.match(/^\/api\/admin\/proof\/accounts\/([0-9a-f-]{36})$/i);
    if(req.method==='POST'&&m){const input=await readJson(req),plan=PLANS.find(p=>p.id===input.plan);if(!plan)return json(res,400,{error:'요금제 값이 올바르지 않습니다.'});
      const quota=Number(input.monthlyQuota??plan.monthlyQuota);if(!Number.isInteger(quota)||quota<0||quota>10_000_000)return json(res,400,{error:'월 한도는 0 이상의 정수여야 합니다.'});
      const until=input.planUntil?new Date(input.planUntil):null;if(until&&Number.isNaN(until.getTime()))return json(res,400,{error:'기한 날짜가 올바르지 않습니다.'});
      await query('UPDATE ieum_proof_accounts SET plan=$2,monthly_quota=$3,plan_until=$4,disabled=$5,updated_at=now() WHERE id=$1',[m[1],plan.id,quota,until,Boolean(input.disabled)]);
      await audit({action:'proof-plan-changed',ip,accountId:m[1],plan:plan.id,quota});return json(res,200,{ok:true});}
    return json(res,404,{error:'not found'});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/proof/payments/assign'){
    const input=await readJson(req);if(!['polygon','tron'].includes(input.network)||!/^[0-9a-fx]{40,80}$/i.test(String(input.txHash||''))||!/^[0-9a-f-]{36}$/i.test(String(input.accountId||'')))return json(res,400,{error:'network·txHash·accountId를 확인하세요.'});
    try{const r=await assignPayment(pool,{network:input.network,txHash:String(input.txHash).toLowerCase(),logIndex:Number(input.logIndex||0),accountId:input.accountId});
      await audit({action:'proof-payment-assigned',ip,network:input.network,txHash:input.txHash,accountId:input.accountId,result:r.status});return json(res,200,r);}
    catch(error){return json(res,error.status||500,{error:error.message});}
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/node-event')return json(res,200,await nodeEventStatus({admin:true}));
  if(url.pathname==='/api/admin/threads-giveaway'){
    if(req.method==='GET')return json(res,200,{...await threadsGiveawayStatus(),claims:(await query('SELECT media_id,username,address,status,payout_hash,replied,last_error,created_at FROM ieum_threads_claims ORDER BY id DESC LIMIT 200')).rows});
    if(req.method==='POST'){
      const input=await readJson(req);
      if(input.mediaId===undefined&&input.link===undefined)return json(res,400,{error:'mediaId 또는 link가 필요합니다.'});
      let mediaId;
      try{const t=await threadsToken();if(!t&&!/^\d+$/.test(String(input.mediaId||'')))throw new Error('토큰이 없어 링크로 찾을 수 없어요.');mediaId=await findMediaId(t?.token,input.mediaId||input.link);}
      catch(error){return json(res,400,{error:error.message});}
      const cap=Number.isInteger(Number(input.cap))&&Number(input.cap)>0?Math.min(Number(input.cap),100000):1000;
      const permalink=/^https:\/\/www\.threads\.(net|com)\/@[\w.]+\/post\/[\w-]+$/.test(String(input.link||''))?String(input.link):null;
      await query(`INSERT INTO ieum_threads_events(media_id,label,enabled,cap,permalink) VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(media_id) DO UPDATE SET label=EXCLUDED.label,enabled=EXCLUDED.enabled,cap=EXCLUDED.cap,permalink=coalesce(EXCLUDED.permalink,ieum_threads_events.permalink)`,[mediaId,String(input.label||'').slice(0,80),input.enabled!==false,cap,permalink]);
      await audit({action:'threads-giveaway-event',ip,mediaId,enabled:input.enabled!==false,cap});
      return json(res,200,{ok:true,mediaId});
    }
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/audit-leads')return json(res,200,{items:(await query('SELECT id,company,email,size,message,status,created_at FROM ieum_audit_leads ORDER BY id DESC LIMIT 200')).rows});
  if(req.method==='GET'&&url.pathname==='/api/admin/funnel')return json(res,200,await funnelReport(query,url.searchParams.get('days')));
  if(req.method==='GET'&&url.pathname==='/api/admin/contract-reviews')return json(res,200,{reviews:await adminReviews(query)});
  {const m=url.pathname.match(/^\/api\/admin\/contract-reviews\/([0-9a-f-]{36})(\/advice)?$/i);
    if(req.method==='POST'&&m){const input=await readJson(req,20_000);
      try{const r=m[2]?await writeAdvice(query,m[1],input.text):await decideReview(query,m[1],{action:input.action,reason:input.reason});
        await audit({action:m[2]?'contract-advice-written':`contract-review-${input.action}`,ip,reviewId:m[1]});return json(res,200,{review:r});}
      catch(error){return json(res,error.status||500,{error:error.message});}}}
  if(req.method==='GET'&&url.pathname==='/api/admin/proof/payments'){
    const orders=(await query('SELECT o.*,a.owner FROM ieum_proof_orders o JOIN ieum_proof_accounts a ON a.id=o.account_id ORDER BY o.created_at DESC LIMIT 100')).rows.map(r=>({...orderView(r),owner:r.owner}));
    const payments=(await query('SELECT network,tx_hash,log_index,from_address,amount_units,order_id,account_id,note,seen_at FROM ieum_proof_payments ORDER BY seen_at DESC LIMIT 100')).rows;
    return json(res,200,{networks:Object.fromEntries(['polygon','tron'].map(n=>[n,{enabled:payCfg[n].enabled,address:payCfg[n].address,last:payLast[n]||null}])),orders,payments});
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/session'){const user=aahAdmin(req);return json(res,200,{authenticated:true,source:user?'aah-jwt':'emergency-token',user:user?{email:user.email,username:user.username}:null});}
  if(req.method==='GET'&&url.pathname==='/api/admin/status'){const policy=await loadPolicy(),jwtAdmin=aahAdmin(req);return json(res,200,{auth:jwtAdmin?{type:'aah-jwt',label:'AAH 관리자 JWT 인증됨',user:{email:jwtAdmin.email,username:jwtAdmin.username}}:{type:'emergency-token',label:'비상 관리자 토큰 인증'},policy,nodes:applyPolicy(config.nodes,policy),security:{activeAuthBlocks:[...attempts.values()].filter(entry=>entry.blockedUntil>Date.now()).length,trackedRateBuckets:requestBuckets.size},capabilities:{managerRpcPolicy:true,alertRefresh:true,wafAudit:true,chainDiagnostics:true,limitedRecovery:Boolean(recoveryControlDir&&recoveryControlToken),p2pPeerBan:false,validatorPowerChange:false},notice:'우선순위는 Manager 조회 소스 선택에만 적용되며 채굴·합의 투표권을 변경하지 않습니다.'});}
  if(req.method==='GET'&&url.pathname==='/api/admin/trial-audience'){
    const country=String(url.searchParams.get('country')||'').toUpperCase(),marketing=url.searchParams.get('marketing'),verified=url.searchParams.get('verified'),search=String(url.searchParams.get('q')||'').trim().slice(0,120),limit=limitOf(url,50,200),offset=offsetOf(url),values=[];let where='WHERE 1=1';
    if(country){values.push(country);where+=` AND x.country_code=$${values.length}`;}if(marketing==='1'){where+=' AND x.marketing_consent=true';}if(verified==='1'){where+=' AND x.email_verified_at IS NOT NULL';}if(search){values.push(`%${search}%`);where+=` AND (x.email ILIKE $${values.length} OR x.address ILIKE $${values.length})`;}
    const count=(await query(`SELECT count(*)::int total FROM ieum_trial_claims x ${where}`,values)).rows[0].total;values.push(limit,offset);const rows=await query(`SELECT x.id,x.address,x.email,x.email_verified_at,x.privacy_consent_at,x.marketing_consent,x.marketing_consent_at,x.ip_address::text,x.country_code,x.target_tags,x.status,x.created_at,x.paid_at,x.payout_tx_hash,c.public_id campaign_public_id,c.name campaign_name FROM ieum_trial_claims x JOIN ieum_trial_campaigns c ON c.id=x.campaign_id ${where} ORDER BY x.created_at DESC LIMIT $${values.length-1} OFFSET $${values.length}`,values);
    return json(res,200,{items:rows.rows,paging:{limit,offset,total:Number(count)},notice:'이메일·IP는 개인정보입니다. 동의 목적과 보존기간 안에서만 사용하세요.'});
  }
  const audienceMatch=url.pathname.match(/^\/api\/admin\/trial-audience\/([0-9a-f-]{36})\/tags$/i);
  if(req.method==='POST'&&audienceMatch){const input=await readJson(req),tags=[...new Set((Array.isArray(input.tags)?input.tags:[]).map(x=>String(x).trim().slice(0,40)).filter(Boolean))].slice(0,20),row=(await query('UPDATE ieum_trial_claims SET target_tags=$2,updated_at=now() WHERE id=$1 RETURNING id,target_tags',[audienceMatch[1],tags])).rows[0];if(!row)return json(res,404,{error:'대상을 찾을 수 없습니다.'});await audit({action:'trial-audience-tags-updated',ip,claimId:row.id,tags});return json(res,200,{item:row});}
  if(req.method==='GET'&&url.pathname==='/api/admin/trial-polls'){const rows=await query(`SELECT p.*,coalesce((SELECT jsonb_object_agg(option_index,votes) FROM (SELECT option_index,count(*)::int votes FROM ieum_trial_poll_votes WHERE poll_id=p.id GROUP BY option_index) v),'{}'::jsonb) results FROM ieum_trial_polls p ORDER BY created_at DESC`);return json(res,200,{polls:rows.rows});}
  if(req.method==='POST'&&url.pathname==='/api/admin/trial-polls'){const input=await readJson(req),question=String(input.question||'').trim().slice(0,300),options=(Array.isArray(input.options)?input.options:[]).map(x=>String(x).trim().slice(0,120)).filter(Boolean).slice(0,10);if(question.length<3||options.length<2)return json(res,400,{error:'질문과 2개 이상의 선택지를 입력하세요.'});const targetFilter={marketingConsent:true,...(input.country?{country:String(input.country).toUpperCase()}:{}),...(input.tag?{tag:String(input.tag).slice(0,40)}:{})},actor=aahAdmin(req)?.email||'emergency-token',row=(await query('INSERT INTO ieum_trial_polls(id,question,options,target_filter,status,created_by,closes_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[randomUUID(),question,JSON.stringify(options),JSON.stringify(targetFilter),'draft',actor,input.closesAt||null])).rows[0];await audit({action:'trial-poll-created',ip,pollId:row.id,actor});return json(res,201,{poll:row});}
  if(req.method==='GET'&&url.pathname==='/api/admin/trial-campaigns'){
    const campaigns=await query("SELECT c.*,(SELECT count(*)::int FROM ieum_trial_claims x WHERE x.campaign_id=c.id) AS claim_count,(SELECT count(*)::int FROM ieum_trial_claims x WHERE x.campaign_id=c.id AND x.status='paid') AS paid_count FROM ieum_trial_campaigns c ORDER BY c.created_at DESC");
    return json(res,200,{campaigns:campaigns.rows.map(row=>({...trialView(row),claimCount:row.claim_count,paidCount:row.paid_count,claimUrl:`${voucherPublicUrl}/trial/${row.public_id}`,cardPngKoUrl:`/api/trial/${row.public_id}/image.png?download=1&lang=ko`,cardPngEnUrl:`/api/trial/${row.public_id}/image.png?download=1&lang=en`})),configured:Boolean(payoutWallet.ready&&voucherRpcUrl&&trialFingerprintKey.length>=32),turnstileConfigured:Boolean(turnstileSecret&&turnstileSiteKey)});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/trial-campaigns'){
    const input=await readJson(req),name=String(input.name||'').trim().slice(0,80),reward=parseVoucherAmount(input.reward||'0.001'),budget=parseVoucherAmount(input.budget||'10'),startsAt=new Date(input.startsAt),endsAt=new Date(input.endsAt),actor=aahAdmin(req)?.email||'emergency-token';
    if(name.length<2)return json(res,400,{error:'캠페인 이름을 2자 이상 입력하세요.'});if(!Number.isFinite(startsAt.getTime())||!Number.isFinite(endsAt.getTime())||endsAt<=startsAt)return json(res,400,{error:'시작일과 종료일을 올바르게 입력하세요.'});if(reward>budget)return json(res,400,{error:'1회 지급액은 캠페인 예산보다 클 수 없습니다.'});
    const id=randomUUID(),publicId=trialPublicId(),row=(await query('INSERT INTO ieum_trial_campaigns(id,public_id,name,status,reward_wei,budget_wei,starts_at,ends_at,ip_daily_limit,device_daily_limit,burst_limit,minimum_wait_seconds,captcha_required,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *',[id,publicId,name,input.status==='active'?'active':'paused',reward.toString(),budget.toString(),startsAt.toISOString(),endsAt.toISOString(),Math.min(Math.max(Number(input.ipDailyLimit)||1,1),100),Math.min(Math.max(Number(input.deviceDailyLimit)||1,1),100),Math.min(Math.max(Number(input.burstLimit)||3,1),100),Math.min(Math.max(Number(input.minimumWaitSeconds)||15,0),3600),input.captchaRequired!==false,actor])).rows[0];
    await query('INSERT INTO ieum_trial_budget_events(campaign_id,amount_wei,reason,actor) VALUES($1,$2,$3,$4)',[id,budget.toString(),'최초 캠페인 예산',actor]);await audit({action:'trial-campaign-created',ip,actor,publicId,name,budgetWei:budget.toString()});return json(res,201,{campaign:{...trialView(row),claimUrl:`${voucherPublicUrl}/trial/${publicId}`,cardPngUrl:`/api/trial/${publicId}/image.png?download=1`}});
  }
  const trialAdminMatch=url.pathname.match(/^\/api\/admin\/trial-campaigns\/([A-F0-9]{12})\/(budget|status)$/);
  if(req.method==='POST'&&trialAdminMatch){const input=await readJson(req),actor=aahAdmin(req)?.email||'emergency-token',publicId=trialAdminMatch[1];if(trialAdminMatch[2]==='budget'){const amount=parseVoucherAmount(input.amount),reason=String(input.reason||'').trim().slice(0,300);if(reason.length<2)return json(res,400,{error:'예산 추가 사유를 입력하세요.'});const row=(await query('UPDATE ieum_trial_campaigns SET budget_wei=budget_wei+$2,updated_at=now() WHERE public_id=$1 RETURNING *',[publicId,amount.toString()])).rows[0];if(!row)return json(res,404,{error:'캠페인을 찾을 수 없습니다.'});await query('INSERT INTO ieum_trial_budget_events(campaign_id,amount_wei,reason,actor) VALUES($1,$2,$3,$4)',[row.id,amount.toString(),reason,actor]);await audit({action:'trial-budget-added',ip,actor,publicId,amountWei:amount.toString(),reason});return json(res,200,{campaign:trialView(row)});}const status=['active','paused','ended'].includes(input.status)?input.status:'';if(!status)return json(res,400,{error:'허용되지 않은 상태입니다.'});const row=(await query('UPDATE ieum_trial_campaigns SET status=$2,updated_at=now() WHERE public_id=$1 RETURNING *',[publicId,status])).rows[0];if(!row)return json(res,404,{error:'캠페인을 찾을 수 없습니다.'});await audit({action:'trial-status-changed',ip,actor,publicId,status});return json(res,200,{campaign:trialView(row)});}
  if(req.method==='GET'&&url.pathname==='/api/admin/vouchers'){
    if(!await dbReady())return json(res,503,{error:'데이터베이스 연결 대기 중'});
    const page=Math.max(Number.parseInt(url.searchParams.get('page')||'1',10)||1,1),limit=10,status=['issued','claiming','claimed','failed','cancelled','expired'].includes(url.searchParams.get('status'))?url.searchParams.get('status'):'',search=String(url.searchParams.get('search')||'').trim().toUpperCase().slice(0,10),where=[],values=[];
    if(status){values.push(status);where.push(`status=$${values.length}`);}if(search){values.push(`${search}%`);where.push(`public_id LIKE $${values.length}`);}const clause=where.length?` WHERE ${where.join(' AND ')}`:'';
    const [items,count,summary]=await Promise.all([query(`SELECT id,public_id,amount_wei,status,expires_at,claimed_address,payout_tx_hash,payout_nonce,payout_expected_hash,claim_attempts,last_error,created_at,claimed_at,updated_at,cancelled_at,cancelled_by,cancellation_reason,print_access_count,print_accessed_at,(secret_ciphertext IS NOT NULL) AS can_reprint FROM ieum_vouchers${clause} ORDER BY created_at DESC LIMIT ${limit} OFFSET ${(page-1)*limit}`,values),query(`SELECT count(*)::int AS count FROM ieum_vouchers${clause}`,values),query("SELECT count(*)::int AS count,count(*) FILTER(WHERE status NOT IN ('cancelled','expired'))::int AS valid_count,count(*) FILTER(WHERE status='cancelled')::int AS cancelled_count,count(*) FILTER(WHERE status='expired')::int AS expired_count,coalesce(sum(amount_wei),0)::text AS issued_wei,coalesce(sum(amount_wei) FILTER(WHERE status NOT IN ('cancelled','expired')),0)::text AS valid_wei,coalesce(sum(amount_wei) FILTER(WHERE status='claimed'),0)::text AS claimed_wei,coalesce(sum(amount_wei) FILTER(WHERE status IN ('issued','claiming')),0)::text AS outstanding_wei,coalesce(sum(amount_wei) FILTER(WHERE status='cancelled'),0)::text AS cancelled_wei,coalesce(sum(amount_wei) FILTER(WHERE status='expired'),0)::text AS expired_wei FROM ieum_vouchers")]);
    const s=summary.rows[0],total=count.rows[0].count,pages=Math.max(Math.ceil(total/limit),1);return json(res,200,{items:items.rows.map(item=>({...item,amount:formatVoucherAmount(item.amount_wei)})),summary:{count:s.count,validCount:s.valid_count,cancelledCount:s.cancelled_count,expiredCount:s.expired_count,issued:formatVoucherAmount(s.issued_wei),valid:formatVoucherAmount(s.valid_wei),claimed:formatVoucherAmount(s.claimed_wei),outstanding:formatVoucherAmount(s.outstanding_wei),cancelled:formatVoucherAmount(s.cancelled_wei),expired:formatVoucherAmount(s.expired_wei)},pagination:{page:Math.min(page,pages),pages,total,limit},configured:Boolean(payoutWallet.ready&&voucherRpcUrl&&voucherPepper.length>=32&&voucherArchiveKey.length>=32)});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/vouchers'){
    if(!await dbReady())return json(res,503,{error:'데이터베이스 연결 대기 중'});const input=await readJson(req),amountWei=parseVoucherAmount(input.amount),quantity=Math.min(Math.max(Number(input.quantity)||1,1),100),expiresAt=input.expiresAt?new Date(input.expiresAt):null;if(expiresAt&&(!Number.isFinite(expiresAt.getTime())||expiresAt<=new Date()))return json(res,400,{error:'만료일은 현재 이후여야 합니다.'});
    if(!payoutWallet.ready||!voucherRpcUrl)return json(res,503,{error:'상품권 지급 지갑을 먼저 설정하세요.'});if(voucherArchiveKey.length<32)return json(res,503,{error:'안전한 보기·재출력을 위해 IEUM_VOUCHER_ARCHIVE_KEY를 32자 이상으로 설정하세요.'});const [balance,reservedRows]=await Promise.all([payoutRpc('eth_getBalance',[payoutWallet.address,'latest']).then(BigInt),query("SELECT coalesce(sum(amount_wei),0)::text AS reserved FROM ieum_vouchers WHERE status IN ('issued','claiming')")]),required=amountWei*BigInt(quantity)+BigInt(reservedRows.rows[0].reserved);if(balance<required)return json(res,409,{error:`상품권 준비금이 부족합니다. 지급 지갑 ${formatVoucherAmount(balance)} IEUM, 발행 후 필요 ${formatVoucherAmount(required)} IEUM`});
    const created=[];for(let i=0;i<quantity;i++){let inserted=false;for(let attempt=0;attempt<5&&!inserted;attempt++){const secret=createVoucherSecrets(voucherPepper),claimUrl=`${voucherPublicUrl}/voucher/${secret.publicId}?token=${encodeURIComponent(secret.token)}`,imageUrl=`/api/vouchers/${secret.publicId}/image.svg?token=${encodeURIComponent(secret.token)}&download=1`,imagePngUrl=`/api/vouchers/${secret.publicId}/image.png?token=${encodeURIComponent(secret.token)}&download=1`,secretCiphertext=encryptVoucherSecret({code:secret.code,token:secret.token},voucherArchiveKey);try{await query('INSERT INTO ieum_vouchers(id,public_id,code_hash,token_hash,amount_wei,expires_at,secret_ciphertext) VALUES($1,$2,$3,$4,$5,$6,$7)',[secret.id,secret.publicId,secret.codeHash,secret.tokenHash,amountWei.toString(),expiresAt?.toISOString()||null,secretCiphertext]);created.push({publicId:secret.publicId,amount:formatVoucherAmount(amountWei),code:secret.code,claimUrl,imageUrl,imagePngUrl,printUrl:`/voucher-print.html?id=${secret.publicId}&token=${encodeURIComponent(secret.token)}#code=${secret.code}`});inserted=true;}catch(error){if(error.code!=='23505')throw error;}}if(!inserted)throw new Error('중복되지 않는 상품권 번호 생성에 실패했습니다. 다시 시도하세요.');}
    await audit({action:'vouchers-issued',ip,count:quantity,amountWei:amountWei.toString()});return json(res,201,{items:created,warning:'교환번호와 URL은 지금만 표시됩니다. 안전하게 저장하거나 인쇄하세요.'});
  }
  const voucherSecret=url.pathname.match(/^\/api\/admin\/vouchers\/([2-9A-HJ-NP-Z]{10})\/secret$/);
  if(req.method==='POST'&&voucherSecret){if(voucherArchiveKey.length<32)return json(res,503,{error:'IEUM_VOUCHER_ARCHIVE_KEY가 설정되지 않았습니다.'});const rows=await query('SELECT public_id,status,secret_ciphertext FROM ieum_vouchers WHERE public_id=$1',[voucherSecret[1]]),voucher=rows.rows[0];if(!voucher)return json(res,404,{error:'상품권을 찾을 수 없습니다.'});if(!voucher.secret_ciphertext)return json(res,409,{error:'이 상품권은 암호화 보관 기능 도입 전에 발행되어 재출력할 수 없습니다.'});const secret=decryptVoucherSecret(voucher.secret_ciphertext,voucherArchiveKey),claimUrl=`${voucherPublicUrl}/voucher/${voucher.public_id}?token=${encodeURIComponent(secret.token)}`,imageUrl=`/api/vouchers/${voucher.public_id}/image.svg?token=${encodeURIComponent(secret.token)}&download=1`,imagePngUrl=`/api/vouchers/${voucher.public_id}/image.png?token=${encodeURIComponent(secret.token)}&download=1`,printUrl=`/voucher-print.html?id=${voucher.public_id}&token=${encodeURIComponent(secret.token)}#code=${secret.code}`,actor=aahAdmin(req)?.email||'emergency-token';await query('UPDATE ieum_vouchers SET print_access_count=print_access_count+1,print_accessed_at=now(),updated_at=now() WHERE public_id=$1',[voucher.public_id]);await audit({action:'voucher-secret-viewed',ip,actor,publicId:voucher.public_id,status:voucher.status});res.setHeader('cache-control','no-store');return json(res,200,{voucher:{publicId:voucher.public_id,status:voucher.status,code:secret.code,claimUrl,imageUrl,imagePngUrl,printUrl}});}
  const voucherCancel=url.pathname.match(/^\/api\/admin\/vouchers\/([2-9A-HJ-NP-Z]{10})\/cancel$/);
  if(req.method==='POST'&&voucherCancel){const input=await readJson(req),reason=String(input.reason||'').trim().slice(0,300);if(reason.length<2)return json(res,400,{error:'폐기 사유를 2자 이상 입력하세요.'});const actor=aahAdmin(req)?.email||'emergency-token',rows=await query("UPDATE ieum_vouchers SET status='cancelled',cancelled_at=now(),cancelled_by=$2,cancellation_reason=$3,updated_at=now() WHERE public_id=$1 AND status='issued' RETURNING public_id,status,cancelled_at,cancelled_by,cancellation_reason",[voucherCancel[1],actor,reason]);if(!rows.rows[0])return json(res,409,{error:'미사용 상품권만 폐기할 수 있습니다.'});await audit({action:'voucher-cancelled',ip,actor,publicId:voucherCancel[1],reason});return json(res,200,{voucher:rows.rows[0]});}
  const voucherRecovery=url.pathname.match(/^\/api\/admin\/vouchers\/([2-9A-HJ-NP-Z]{10})\/(reconcile|rebroadcast)$/);
  if(req.method==='POST'&&voucherRecovery){
    const publicId=voucherRecovery[1],action=voucherRecovery[2],rows=await query('SELECT * FROM ieum_vouchers WHERE public_id=$1',[publicId]);let voucher=rows.rows[0];if(!voucher)return json(res,404,{error:'상품권을 찾을 수 없습니다.'});if(voucher.status==='claimed')return json(res,200,{voucher:{publicId,status:'claimed',txHash:voucher.payout_tx_hash},already:true});if(!['claiming','failed'].includes(voucher.status))return json(res,409,{error:'처리 중이거나 실패한 상품권만 복구할 수 있습니다.'});
    voucher=await normalizeStoredVoucherPayout(voucher);
    const existing=(await rpc(voucherRpcUrl,'eth_getTransactionByHash',[voucher.payout_expected_hash])).result;if(existing){await query("UPDATE ieum_vouchers SET status='claimed',payout_tx_hash=payout_expected_hash,claimed_at=coalesce(claimed_at,now()),last_error=null,updated_at=now() WHERE id=$1",[voucher.id]);await audit({action:'voucher-reconciled',ip,publicId,txHash:voucher.payout_expected_hash});return json(res,200,{voucher:{publicId,status:'claimed',txHash:voucher.payout_expected_hash},foundOnchain:true});}
    if(action==='reconcile')return json(res,409,{error:'저장된 IEUM 원장 해시의 거래가 현재 RPC에서 발견되지 않았습니다. 다른 운영 노드에서도 확인한 뒤 동일 raw 거래 재전파를 선택하세요.',expectedHash:voucher.payout_expected_hash});
    let returnedHash;try{returnedHash=await payoutWallet.submit(payoutRpc,voucher.payout_raw_tx);}catch(error){const after=(await rpc(voucherRpcUrl,'eth_getTransactionByHash',[voucher.payout_expected_hash]).catch(()=>({result:null}))).result;if(!after)throw error;returnedHash=voucher.payout_expected_hash;}if(!isPayoutHash(returnedHash,voucher.payout_raw_tx,voucher.payout_expected_hash))throw new Error('재전파 결과 해시가 저장된 예상 해시와 다릅니다.');await query("UPDATE ieum_vouchers SET status='claimed',payout_tx_hash=payout_expected_hash,claimed_at=coalesce(claimed_at,now()),last_error=null,updated_at=now() WHERE id=$1",[voucher.id]);await audit({action:'voucher-rebroadcast',ip,publicId,txHash:voucher.payout_expected_hash});return json(res,200,{voucher:{publicId,status:'claimed',txHash:voucher.payout_expected_hash},rebroadcast:true});
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/purchases'){
    if(!await dbReady())return json(res,503,{error:'데이터베이스 연결 대기 중'});
    const rows=await query('SELECT id,user_id,wallet_address,amount_aah,amount_ieum,deposit_code,status,deposit_confirmed_at,payout_tx_hash,created_at,updated_at FROM ieum_purchase_orders ORDER BY created_at DESC LIMIT 500');
    return json(res,200,{items:rows.rows,bank:IEUM_BANK,automaticBankVerification:false});
  }
  const purchaseReview=url.pathname.match(/^\/api\/admin\/purchases\/(\d+)$/);
  if(req.method==='PUT'&&purchaseReview){
    const input=await readJson(req),status=['deposit-confirmed','paid','rejected'].includes(input.status)?input.status:null;if(!status)return json(res,400,{error:'허용되지 않은 주문 상태입니다.'});
    const txHash=String(input.payoutTxHash||'').trim();if(status==='paid'&&!validHash(txHash))return json(res,400,{error:'지급 거래 해시를 입력하세요.'});
    const rows=await query("UPDATE ieum_purchase_orders SET status=$1,deposit_confirmed_at=CASE WHEN $1 IN ('deposit-confirmed','paid') THEN coalesce(deposit_confirmed_at,now()) ELSE deposit_confirmed_at END,payout_tx_hash=CASE WHEN $1='paid' THEN $2 ELSE payout_tx_hash END,updated_at=now() WHERE id=$3 RETURNING *",[status,txHash||null,Number(purchaseReview[1])]);
    return rows.rows[0]?json(res,200,{order:rows.rows[0]}):json(res,404,{error:'주문을 찾을 수 없습니다.'});
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/chain-diagnostics'){
    cache={at:0,data:null,pending:null};const data=await snapshot();return json(res,200,{diagnostics:data.diagnostics,recovery:{enabled:Boolean(recoveryControlDir&&recoveryControlToken),pendingLossWarning:'노드 재시작 시 확정되지 않은 mempool 거래가 사라질 수 있습니다.'}});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/chain-recovery'){
    if(!recoveryControlDir||recoveryControlToken.length<32)return json(res,503,{error:'제한된 호스트 복구 에이전트가 설정되지 않았습니다.'});
    const input=await readJson(req);if(input.confirmation!=='RESTART IEUM NODES')return json(res,400,{error:'확인 문구가 일치하지 않습니다.'});
    cache={at:0,data:null,pending:null};const data=await snapshot();
    if(data.diagnostics.status!=='critical')return json(res,409,{error:'현재 자동 진단이 위험 상태가 아니므로 재시작을 요청하지 않습니다.'});
    if(data.diagnostics.pendingTotal>0&&input.acceptPendingLoss!==true)return json(res,409,{error:'대기 거래가 있습니다. 손실 가능성을 명시적으로 확인해야 합니다.',pending:data.diagnostics.pendingTotal});
    await mkdir(recoveryControlDir,{recursive:true});const id=randomUUID(),request={id,action:'restart-ieum-nodes',requestedAt:new Date().toISOString(),requestedBy:aahAdmin(req)?.email||requestIp(req),token:recoveryControlToken,diagnostics:data.diagnostics};const temp=join(recoveryControlDir,`.${id}.tmp`),target=join(recoveryControlDir,`${id}.json`);await writeFile(temp,JSON.stringify(request,null,2),{mode:0o600});await rename(temp,target);await audit({action:'chain-recovery-requested',ip,id,pending:data.diagnostics.pendingTotal});return json(res,202,{queued:true,id,warning:data.diagnostics.pendingTotal>0?'대기 거래가 재시작으로 사라질 수 있습니다.':null});
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/incidents'){await syncIncidentRequests();const rows=(await query('SELECT id,kind,case_id,event,status,requested_by,result,created_at,updated_at FROM ieum_incident_requests ORDER BY created_at DESC LIMIT 100')).rows;return json(res,200,{enabled:incidentAgentReady(),requests:rows,checkin:{enabled:checkinEnabled(),amount:formatVoucherAmount(checkinAccrualWei)},noticeSeconds:7*86400,freezeSeconds:30*86400});}
  if(req.method==='GET'&&url.pathname==='/api/admin/accrual-overview'){const d=(await rpc(voucherRpcUrl,'ieum_accrualOverview',[])).result;return json(res,200,{...d,totalLocked:formatVoucherAmount(d.totalLocked),top:(d.top||[]).map(row=>({...row,amount:formatVoucherAmount(row.amount)}))});}
  if(req.method==='GET'&&url.pathname==='/api/admin/incidents/address'){const address=String(url.searchParams.get('address')||'').trim();if(!validAddress(address))return json(res,400,{error:'0x로 시작하는 올바른 주소를 입력하세요.'});return json(res,200,await chainAccountView(address));}
  if(req.method==='POST'&&url.pathname==='/api/admin/incidents'){
    if(!incidentAgentReady())return json(res,503,{error:'호스트 복구 에이전트(IEUM_RECOVERY_CONTROL_TOKEN)가 설정되지 않았습니다.'});
    const input=await readJson(req),event=buildIncidentEvent(input),expected=incidentConfirmation(input.kind,event.action.case_id);
    if(String(input.confirmation||'').trim()!==expected)return json(res,400,{error:`확인 문구로 "${expected}"를 정확히 입력하세요.`});
    if(event.action.type==='account_recovery'){const view=await chainAccountView(event.action.from);if(!view.freeze?.frozen||view.freeze.caseId!==event.action.case_id)return json(res,409,{error:'이 사건 ID로 동결된 주소가 아닙니다.'});if(Date.now()/1000<view.freeze.recoverableAfter)return json(res,409,{error:`공개 유예가 끝나지 않았습니다. ${new Date(view.freeze.recoverableAfter*1000).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} 이후 복구할 수 있습니다.`});}
    const id=randomUUID(),actor=aahAdmin(req)?.email||'emergency-token';
    await query('INSERT INTO ieum_incident_requests(id,kind,case_id,event,status,requested_by) VALUES($1,$2,$3,$4,$5,$6)',[id,input.kind,event.action.case_id,JSON.stringify(event),'queued',actor]);
    await mkdir(recoveryControlDir,{recursive:true});const request={id,action:'chain-event',requestedAt:new Date().toISOString(),requestedBy:actor,token:recoveryControlToken,event},temp=join(recoveryControlDir,`.${id}.tmp`);await writeFile(temp,JSON.stringify(request,null,2),{mode:0o600});await rename(temp,join(recoveryControlDir,`${id}.json`));
    await audit({action:'incident-requested',ip,id,kind:input.kind,caseId:event.action.case_id,actor});
    return json(res,202,{queued:true,id,event,message:'호스트 에이전트가 15초 안에 네 노드 events.json에 넣고, 노드가 5초 안에 반영합니다.'});
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/events')return json(res,200,{items:await recentAudit(url.searchParams.get('limit'))});
  if(req.method==='GET'&&url.pathname==='/api/admin/reward-campaigns'){
    const policy=await loadPolicy();const primary=applyPolicy(config.nodes,policy).find(node=>!node.admin.blocked);let onchain=[];
    if(primary)try{onchain=(await rpc(primary.rpcUrl,'ieum_holderRewardHistory',[Math.min(Number(url.searchParams.get('limit'))||500,10000)])).result?.items||[];}catch{}
    return json(res,200,{campaigns:policy.rewardCampaigns||[],manualPayouts:policy.rewardPayouts||[],snsClaims:policy.snsClaims||[],onchainPayouts:onchain,limitations:{ipCountry:'보유 보상은 온체인 주소에 지급되므로 Chain은 IP·국가를 수집하지 않습니다.',activation:'활성 보유 이벤트의 config를 모든 검증자에 동일 배포하고 재시작해야 실제 합의 지급이 시작됩니다.',snsMint:'SNS 신청은 승인 대기열까지만 생성하며 최대공급량 제한이 있는 합의 발행 기능 전에는 자동 발행하지 않습니다.'}});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/reward-campaigns'){
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'application/json만 허용합니다.'});
    const input=await readJson(req),policy=await loadPolicy(),campaign=normalizeCampaign(input);assertNoOverlap(campaign,policy.rewardCampaigns||[]);policy.rewardCampaigns=[...(policy.rewardCampaigns||[]),campaign];await savePolicy(policy);await audit({action:'reward-campaign-created',ip,campaignId:campaign.id,type:campaign.type});return json(res,201,{campaign,holderConfig:campaign.type==='holder'?holderConfig(campaign):null});
  }
  const campaignMatch=url.pathname.match(/^\/api\/admin\/reward-campaigns\/([^/]+)$/);
  if(req.method==='PUT'&&campaignMatch){
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'application/json만 허용합니다.'});
    const input=await readJson(req),policy=await loadPolicy(),id=decodeURIComponent(campaignMatch[1]),existing=(policy.rewardCampaigns||[]).find(item=>item.id===id);if(!existing)return json(res,404,{error:'이벤트를 찾을 수 없습니다.'});
    const campaign=normalizeCampaign({...existing,...input},existing);assertNoOverlap(campaign,policy.rewardCampaigns||[]);if(campaign.status==='active'&&campaign.type==='holder'&&(policy.rewardCampaigns||[]).some(item=>item.id!==id&&item.type==='holder'&&item.status==='active'))return json(res,409,{error:'활성 보유 보상 이벤트는 하나만 허용됩니다.'});
    policy.rewardCampaigns=(policy.rewardCampaigns||[]).map(item=>item.id===id?campaign:item);await savePolicy(policy);await audit({action:'reward-campaign-updated',ip,campaignId:id,status:campaign.status});return json(res,200,{campaign,holderConfig:campaign.type==='holder'?holderConfig(campaign):null,deploymentRequired:campaign.type==='holder'});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/reward-payouts'){
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'application/json만 허용합니다.'});const input=await readJson(req),policy=await loadPolicy();if(!(policy.rewardCampaigns||[]).some(item=>item.id===input.campaignId))return json(res,404,{error:'이벤트를 찾을 수 없습니다.'});const payout=sanitizePayout(input);policy.rewardPayouts=[...(policy.rewardPayouts||[]),payout].slice(-10000);await savePolicy(policy);await audit({action:'reward-payout-recorded',ip,campaignId:payout.campaignId,address:payout.address,txHash:payout.txHash});return json(res,201,{payout});
  }
  const snsReview=url.pathname.match(/^\/api\/admin\/sns-claims\/([^/]+)$/);
  if(req.method==='PUT'&&snsReview){
    const input=await readJson(req),policy=await loadPolicy(),id=decodeURIComponent(snsReview[1]),status=input.status==='approved'?'approved':input.status==='rejected'?'rejected':null;if(!status)return json(res,400,{error:'approved 또는 rejected만 허용합니다.'});
    const found=(policy.snsClaims||[]).find(item=>item.id===id);if(!found)return json(res,404,{error:'SNS 신청을 찾을 수 없습니다.'});
    policy.snsClaims=(policy.snsClaims||[]).map(item=>item.id===id?{...item,status,reviewedAt:new Date().toISOString(),reviewerNote:String(input.note||'').slice(0,300)}:item);await savePolicy(policy);await audit({action:'sns-claim-reviewed',ip,claimId:id,status});return json(res,200,{claim:policy.snsClaims.find(item=>item.id===id),mintEnabled:false});
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/peers'){
    if(!await dbReady())return json(res,503,{error:'피어 데이터베이스 연결 대기 중'});
    const rows=await query('SELECT node_id,name,p2p_address,version,height,peer_count,online,source_node_id,last_seen_at,raw FROM discovered_nodes ORDER BY online DESC,last_seen_at DESC,name');
    const configured=new Set(config.nodes.map(node=>node.id));const items=rows.rows.filter(row=>!configured.has(row.node_id)).map(row=>normalizePeer(row));
    return json(res,200,{generatedAt:new Date().toISOString(),summary:peerSummary(items),items,limitations:{country:'GeoIP 또는 Chain 제공 값이 있을 때만 표시',wallet:'노드가 서명해 제공한 주소만 신뢰 가능',topology:'상대 노드가 제공한 경우에만 표시'}});
  }
  const peerMatch=url.pathname.match(/^\/api\/admin\/peers\/([^/]+)$/);
  if(req.method==='GET'&&peerMatch){
    if(!await dbReady())return json(res,503,{error:'피어 데이터베이스 연결 대기 중'});const nodeId=decodeURIComponent(peerMatch[1]);
    const rows=await query('SELECT node_id,name,p2p_address,version,height,peer_count,online,source_node_id,last_seen_at,raw FROM discovered_nodes WHERE node_id=$1',[nodeId]);
    return rows.rows[0]?json(res,200,{peer:normalizePeer(rows.rows[0])}):json(res,404,{error:'피어를 찾을 수 없습니다.'});
  }
  if(req.method==='GET'&&url.pathname==='/api/admin/waf'){const policy=await loadPolicy();return json(res,200,{settings:policy.waf,rules:Object.entries(policy.waf.rules||{}).map(([ip,rule])=>({ip,...rule})),quarantine:Object.entries(policy.waf.quarantine||{}).map(([ip,item])=>({ip,...item})),events:await recentAudit(url.searchParams.get('limit')||200)});}
  if(req.method==='PUT'&&url.pathname==='/api/admin/waf'){
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'application/json만 허용합니다.'});const input=await readJson(req),policy=await loadPolicy();
    if(input.settings)policy.waf={...policy.waf,mode:input.settings.mode==='monitor'?'monitor':'block',scoreThreshold:Math.max(1,Math.min(100,Number(input.settings.scoreThreshold)||10)),blockTtlSeconds:Math.max(60,Math.min(604800,Number(input.settings.blockTtlSeconds)||3600))};
    if(input.rule){const ip=String(input.rule.ip||'').trim();if(!/^[0-9a-f:.]{2,64}$/i.test(ip))return json(res,400,{error:'올바른 IP를 입력하세요.'});policy.waf.rules[ip]={type:input.rule.type==='allow'?'allow':'block',active:input.rule.active!==false,memo:String(input.rule.memo||'').slice(0,200),updatedAt:new Date().toISOString()};}
    if(input.releaseIp){delete policy.waf.quarantine[String(input.releaseIp)];if(input.allowReleased)policy.waf.rules[String(input.releaseIp)]={type:'allow',active:true,memo:'관리자 차단 해제',updatedAt:new Date().toISOString()};}
    await savePolicy(policy);await audit({action:'waf-policy-updated',ip,change:Object.keys(input)});return json(res,200,{ok:true});
  }
  if(req.method==='PUT'&&url.pathname==='/api/admin/policy'){
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'application/json만 허용합니다.'});
    const input=await readJson(req);const ids=new Set(config.nodes.map(n=>n.id));const nodes={};
    for(const [id,rule] of Object.entries(input.nodes||{})){if(!ids.has(id))return json(res,400,{error:`알 수 없는 노드: ${id}`});nodes[id]={blocked:Boolean(rule.blocked),priority:Math.max(0,Math.min(100,Number(rule.priority)||0)),note:String(rule.note||'').slice(0,200)};}
    if(config.nodes.every(node=>nodes[node.id]?.blocked))return json(res,400,{error:'모든 RPC 노드를 동시에 차단할 수 없습니다.'});
    const policy=await savePolicy({nodes});cache={at:0,data:null,pending:null};await audit({action:'policy-updated',ip,nodes});return json(res,200,{ok:true,policy});
  }
  if(req.method==='POST'&&url.pathname==='/api/admin/refresh'){cache={at:0,data:null,pending:null};await audit({action:'snapshot-refresh',ip});return json(res,200,{ok:true});}
  return json(res,404,{error:'관리 API를 찾을 수 없습니다.'});
}

async function purchaseApi(req,res,url){
  const user=aahUser(req);if(!user)return json(res,401,{error:'AAH 로그인이 필요합니다.'});
  if(!await dbReady())return json(res,503,{error:'데이터베이스 연결 대기 중'});
  const userId=String(user.id||user.userId||user.email||user.username||'').slice(0,200);if(!userId)return json(res,401,{error:'AAH 사용자 식별값을 확인할 수 없습니다.'});
  if(req.method==='GET'){
    const rows=await query('SELECT id,wallet_address,amount_aah,amount_ieum,deposit_code,status,deposit_confirmed_at,payout_tx_hash,created_at,updated_at FROM ieum_purchase_orders WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50',[userId]);
    return json(res,200,{items:rows.rows,bank:IEUM_BANK,automaticBankVerification:false});
  }
  if(req.method==='POST'){
    if(!sameOrigin(req))return json(res,403,{error:'허용되지 않은 Origin입니다.'});
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'application/json만 허용합니다.'});
    const input=await readJson(req),wallet=String(input.walletAddress||'').trim().toLowerCase(),amount=Number(input.amount);
    if(!validAddress(wallet))return json(res,400,{error:'올바른 IEUM 받기 주소를 입력하세요.'});
    if(!Number.isSafeInteger(amount)||amount<1||amount>1_000_000)return json(res,400,{error:'구매 수량은 1~1,000,000 AAH의 정수로 입력하세요.'});
    let code,created;for(let attempt=0;attempt<10&&!created;attempt++){code=String(randomInt(10_000_000,100_000_000));try{created=(await query("INSERT INTO ieum_purchase_orders(user_id,wallet_address,amount_aah,amount_ieum,deposit_code) VALUES($1,$2,$3,$3,$4) RETURNING id,wallet_address,amount_aah,amount_ieum,deposit_code,status,created_at",[userId,wallet,amount,code])).rows[0];}catch(error){if(error?.code!=='23505')throw error;}}
    if(!created)return json(res,503,{error:'입금 확인코드를 만들지 못했습니다. 다시 시도하세요.'});
    return json(res,201,{order:created,bank:IEUM_BANK,instruction:`입금자명에 ${code} 숫자만 입력하세요.`,automaticBankVerification:false});
  }
  return json(res,405,{error:'허용되지 않은 HTTP 메서드입니다.'});
}

async function explorerApi(req,res,url){
  if(!await dbReady()) return json(res,503,{error:'익스플로러 데이터베이스 연결 대기 중'});
  const path=url.pathname;
  if(path==='/api/explorer/status'){
    const [blocks,txs,addresses,state]=await Promise.all([query('SELECT count(*) count,max(height) height FROM blocks'),query('SELECT count(*) count FROM transactions'),query('SELECT count(*) count FROM address_balances'),query("SELECT value,updated_at FROM explorer_state WHERE key='last_height'")]);
    return json(res,200,{blocks:blocks.rows[0],transactions:txs.rows[0].count,addresses:addresses.rows[0].count,indexer:state.rows[0]||null});
  }
  if(path==='/api/explorer/blocks'){
    const count=await query('SELECT count(*) count FROM blocks');const page=paging(url,count.rows[0].count);const rows=await query('SELECT height,hash,parent_hash,producer,timestamp,tx_count,size_bytes FROM blocks ORDER BY height DESC LIMIT $1 OFFSET $2',[page.limit,page.offset]);return json(res,200,{items:rows.rows,pagination:page});
  }
  if(path==='/api/explorer/transactions'){
    const count=await query('SELECT count(*) count FROM transactions');const page=paging(url,count.rows[0].count);const rows=await query(`SELECT t.hash,t.block_height,t.tx_index,t.sender,t.recipient,t.value,t.fee,t.nonce,b.timestamp FROM transactions t JOIN blocks b ON b.height=t.block_height ORDER BY t.block_height DESC,t.tx_index DESC LIMIT $1 OFFSET $2`,[page.limit,page.offset]);return json(res,200,{items:rows.rows,pagination:page});
  }
  if(path==='/api/explorer/top-addresses'){
    const rows=await query('SELECT address,balance,locked,tx_count,last_seen_height FROM address_balances ORDER BY balance DESC LIMIT $1',[limitOf(url,100,100)]);return json(res,200,{items:rows.rows.map(r=>({...r,...(addressLabel(r.address)||{})}))});
  }
  if(path==='/api/explorer/search'){
    const term=normalizeExplorerTerm(url.searchParams.get('q'));
    const type=explorerTermType(term);
    if(type==='block-height') return json(res,200,{type:'block',target:`/api/explorer/block/${term}`});
    if(type==='hash'){const block=await query('SELECT 1 FROM blocks WHERE lower(hash)=lower($1)',[term]);return json(res,200,block.rows[0]?{type:'block',target:`/api/explorer/block/hash/${term}`}:{type:'transaction',target:`/api/explorer/transaction/${term}`});}
    if(type==='address') return json(res,200,{type:'address',target:`/api/explorer/address/${term}`});
    return json(res,400,{error:'블록 높이, 트랜잭션 해시 또는 주소를 입력하세요.'});
  }
  let match=path.match(/^\/api\/explorer\/block\/(\d+)$/);
  if(match){const block=await query('SELECT * FROM blocks WHERE height=$1',[match[1]]);if(!block.rows[0])return json(res,404,{error:'블록을 찾을 수 없습니다.'});const txs=await query('SELECT * FROM transactions WHERE block_height=$1 ORDER BY tx_index',[match[1]]);return json(res,200,{...block.rows[0],transactions:txs.rows});}
  match=path.match(/^\/api\/explorer\/block\/hash\/(0x[0-9a-f]{64})$/i);
  if(match){const block=await query('SELECT * FROM blocks WHERE lower(hash)=lower($1)',[match[1]]);if(!block.rows[0])return json(res,404,{error:'블록을 찾을 수 없습니다.'});const txs=await query('SELECT * FROM transactions WHERE block_height=$1 ORDER BY tx_index',[block.rows[0].height]);return json(res,200,{...block.rows[0],transactions:txs.rows});}
  match=path.match(/^\/api\/explorer\/transaction\/(0x[0-9a-f]{64})$/i);
  if(match){const row=await query(`SELECT t.*,b.timestamp,b.hash block_hash FROM transactions t JOIN blocks b ON b.height=t.block_height WHERE lower(t.hash)=lower($1)`,[match[1]]);return row.rows[0]?json(res,200,row.rows[0]):json(res,404,{error:'트랜잭션을 찾을 수 없습니다.'});}
  match=path.match(/^\/api\/explorer\/address\/(0x[0-9a-f]{40}|ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59})$/i);
  if(match){const [account,txs]=await Promise.all([query('SELECT * FROM address_balances WHERE lower(address)=lower($1)',[match[1]]),query(`SELECT t.*,b.timestamp FROM transactions t JOIN blocks b ON b.height=t.block_height WHERE lower(sender)=lower($1) OR lower(recipient)=lower($1) ORDER BY block_height DESC,tx_index DESC LIMIT $2 OFFSET $3`,[match[1],limitOf(url),offsetOf(url)])]);return account.rows[0]?json(res,200,{account:{...account.rows[0],...(addressLabel(account.rows[0].address)||{})},transactions:txs.rows}):json(res,404,{error:'주소를 찾을 수 없습니다.'});}
  if(path.startsWith('/api/explorer/address/'))return json(res,400,{error:'IEUM 주소는 0x로 시작하는 40자리 또는 ieum1로 시작하는 64자 양자내성 계정 주소여야 합니다. 64자리 값은 거래·블록 해시 또는 검증자 식별자일 수 있습니다.'});
  if(path==='/api/explorer/tokens'){const rows=await query(TOKEN_LIST_SQL,[['IEUM-20'],limitOf(url),offsetOf(url)]);return json(res,200,{supported:true,items:rows.rows});}
  if(path==='/api/explorer/nfts'){const rows=await query(TOKEN_LIST_SQL,[['IEUM-721','IEUM-1155'],limitOf(url),offsetOf(url)]);return json(res,200,{supported:true,items:rows.rows});}
  if(path==='/api/explorer/nodes'){const rows=await query('SELECT * FROM discovered_nodes ORDER BY online DESC,name');return json(res,200,{discoveryMode:'configured+peer-rpc-ready',items:rows.rows});}
  return json(res,404,{error:'API not found'});
}

// AAH → IEUM 이관 청구(1:1). 스냅샷 파일이 없으면 "준비 중"으로 답합니다.
const AAH_SNAPSHOT_PATH=process.env.AAH_SNAPSHOT_PATH||join(root,'snapshots/aah-snapshot.json');
let aahSnapshot;const aahSnap=()=>{if(aahSnapshot===undefined){try{aahSnapshot=loadSnapshot(AAH_SNAPSHOT_PATH);}catch(error){console.error(`AAH 스냅샷 읽기 실패: ${error.message}`);aahSnapshot=null;}}return aahSnapshot;};
const claimView=r=>r&&{ieumAddress:r.ieum_address,amountWei:String(r.amount_wei),paidTx:r.paid_tx||null,paidAt:r.paid_at||null,updatedAt:r.updated_at};
async function aahMigrationApi(req,res,url){
  const snap=aahSnap();
  if(req.method==='GET'&&url.pathname==='/api/aah-migration'){
    if(!snap)return json(res,200,{ready:false,chainId:AAH_CHAIN_ID,ratio:'1:1'});
    const c=(await query(`SELECT count(*)::int claims,coalesce(sum(amount_wei),0)::text claimed,count(paid_tx)::int paid,coalesce(sum(amount_wei) FILTER (WHERE paid_tx IS NOT NULL),0)::text paid_wei FROM aah_migration_claims WHERE snapshot_height=$1`,[snap.height])).rows[0];
    return json(res,200,{ready:true,chainId:AAH_CHAIN_ID,ratio:'1:1',height:snap.height,blockHash:snap.blockHash,takenAt:snap.takenAt,deadline:snap.deadline||null,closed:deadlinePassed(snap),
      eligible:{holders:snap.holders.size,totalWei:snap.total.toString()},excluded:Object.keys(snap.excluded).length,claims:{count:c.claims,totalWei:c.claimed,paid:c.paid,paidWei:c.paid_wei}});
  }
  const m=url.pathname.match(/^\/api\/aah-migration\/(0x[0-9a-fA-F]{40})$/);
  if(req.method==='GET'&&m){
    if(!snap)return json(res,200,{ready:false});
    const a=m[1].toLowerCase(),row=(await query('SELECT * FROM aah_migration_claims WHERE aah_address=$1',[a])).rows[0];
    return json(res,200,{ready:true,aahAddress:a,height:snap.height,amountWei:(snap.holders.get(a)||0n).toString(),excluded:snap.excluded[a]||null,claim:claimView(row)});
  }
  if(req.method==='GET'&&url.pathname==='/api/aah-migration/message'){
    if(!snap)return json(res,400,{error:'스냅샷 준비 중입니다.'});
    return json(res,200,{message:claimMessage({aahAddress:url.searchParams.get('aah')||'',ieumAddress:url.searchParams.get('ieum')||'',height:snap.height})});
  }
  if(req.method==='POST'&&url.pathname==='/api/aah-migration/claim'){
    const c=checkClaim(snap,await readJson(req,4096));
    const r=await query(`INSERT INTO aah_migration_claims(aah_address,ieum_address,amount_wei,snapshot_height,signature) VALUES($1,$2,$3,$4,$5)
      ON CONFLICT(aah_address) DO UPDATE SET ieum_address=EXCLUDED.ieum_address,signature=EXCLUDED.signature,updated_at=now() WHERE aah_migration_claims.paid_tx IS NULL RETURNING *`,[c.aahAddress,c.ieumAddress,c.amountWei.toString(),c.height,c.signature]);
    if(!r.rows[0])return json(res,409,{error:'이미 지급이 끝난 청구입니다.'});
    return json(res,200,{ok:true,aahAddress:c.aahAddress,claim:claimView(r.rows[0])});
  }
  return json(res,404,{error:'없는 요청입니다.'});
}

async function guildApi(req,res,url){
  if(!await dbReady())return json(res,503,{error:'길드 데이터베이스 연결 대기 중'});
  if(req.method==='GET'&&url.pathname==='/api/guilds'){
    const rows=await query(`SELECT g.*,count(DISTINCT m.wallet)::int member_count,count(DISTINCT e.id)::int event_count,
      (count(DISTINCT m.wallet)*10+count(DISTINCT e.id)*5)::int popularity
      FROM guilds g LEFT JOIN guild_members m ON m.guild_id=g.id LEFT JOIN guild_events e ON e.guild_id=g.id
      GROUP BY g.id ORDER BY popularity DESC,g.created_at ASC LIMIT 100`);
    return json(res,200,{items:rows.rows.map(g=>({...g,capacity:GUILD_CAPACITY[g.level]})),rankNames:['','새싹','길드원','운영진','부길드장','길드장']});
  }
  if(!sameOrigin(req))return json(res,403,{error:'허용되지 않은 Origin입니다.'});
  const user=aahUser(req);if(!user)return json(res,401,{error:'AAH 로그인이 필요합니다.'});
  if(req.method==='POST'&&url.pathname==='/api/guilds'){
    const input=await readJson(req),name=String(input.name||'').trim(),wallet=String(input.ownerWallet||'').trim(),txHash=String(input.paymentTxHash||'').trim();
    if(name.length<2||name.length>30)return json(res,400,{error:'길드명은 2~30자로 입력하세요.'});
    if(!validExplorerAddress(wallet)||!validHash(txHash))return json(res,400,{error:'지갑 주소(0x 또는 ieum1) 또는 결제 거래 해시를 확인하세요.'});
    const found=await query('SELECT hash,block_height,sender,recipient,value FROM transactions WHERE lower(hash)=lower($1)',[txHash]);let paid=found.rows[0];
    if(paid&&(paid.sender.toLowerCase()!==wallet.toLowerCase()||paid.recipient.toLowerCase()!==GUILD_PAYMENT_ADDRESS||BigInt(paid.value)<GUILD_PRICE_WEI))return json(res,400,{error:'입력한 거래가 해당 지갑의 길드 생성 결제가 아닙니다.'});
    if(!paid){
      const compatible=await query(`SELECT t.hash,t.block_height,t.sender,t.recipient,t.value FROM transactions t
        LEFT JOIN guild_payment_receipts r ON lower(r.tx_hash)=lower(t.hash)
        WHERE lower(t.sender)=lower($1) AND lower(t.recipient)=lower($2)
          AND t.value::numeric >= $3::numeric AND r.tx_hash IS NULL
        ORDER BY t.block_height DESC,t.tx_index DESC LIMIT 2`,[wallet,GUILD_PAYMENT_ADDRESS,GUILD_PRICE_WEI.toString()]);
      if(compatible.rows.length===1)paid=compatible.rows[0];
      else if(compatible.rows.length>1)return json(res,409,{error:'사용하지 않은 1 IEUM 결제가 여러 건입니다. Explorer에 표시된 확정 거래 해시를 입력하세요.'});
    }
    if(!paid)return json(res,400,{error:'재단지갑으로 확정된 1 IEUM 결제를 찾지 못했습니다. 인덱서 동기화 상태를 확인하세요.'});
    const used=await query('SELECT 1 FROM guild_payment_receipts WHERE lower(tx_hash)=lower($1)',[paid.hash]);if(used.rows[0])return json(res,409,{error:'이미 사용한 결제 거래입니다.'});
    const identity=String(user.email||user.username||user.sub);
    const client=await pool.connect();try{await client.query('BEGIN');const made=await client.query('INSERT INTO guilds(name,description,region,owner_wallet,owner_aah_user) VALUES($1,$2,$3,$4,$5) RETURNING *',[name,String(input.description||'').slice(0,300),String(input.region||'').slice(0,50),wallet,identity]);await client.query('INSERT INTO guild_members(guild_id,wallet,aah_user,rank) VALUES($1,$2,$3,5)',[made.rows[0].id,wallet,identity]);await client.query('INSERT INTO guild_payment_receipts(tx_hash,guild_id,sender,recipient,amount,block_height) VALUES($1,$2,$3,$4,$5,$6)',[paid.hash,made.rows[0].id,paid.sender,paid.recipient,paid.value,paid.block_height]);await client.query('COMMIT');return json(res,201,{guild:{...made.rows[0],capacity:20},payment:{recipient:GUILD_PAYMENT_ADDRESS,amount:'1 IEUM',finalized:true,transactionHash:paid.hash,submittedHash:txHash}});}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
  }
  if(req.method==='POST'&&url.pathname==='/api/guilds/reports'){
    const input=await readJson(req),type=String(input.targetType||'');if(!['guild','member','event'].includes(type)||!String(input.reason||'').trim())return json(res,400,{error:'신고 대상과 사유를 입력하세요.'});
    const made=await query('INSERT INTO community_reports(reporter_user,reporter_wallet,target_type,target_id,reason,evidence) VALUES($1,$2,$3,$4,$5,$6) RETURNING id,status,reward_status',[String(user.email||user.username||user.sub),validAddress(input.reporterWallet)?input.reporterWallet:null,type,String(input.targetId||'').slice(0,100),String(input.reason).slice(0,500),String(input.evidence||'').slice(0,1000)]);return json(res,201,{report:made.rows[0],notice:'포상은 운영자 심사 후 별도 승인되며 자동 지급되지 않습니다.'});
  }
  return json(res,404,{error:'길드 API를 찾을 수 없습니다.'});
}

const checkinEnabled=()=>checkinAccrualWei>0n&&Boolean(payoutWallet.ready&&voucherRpcUrl);
// 7일 연속 출석이면 그날 적립에 보너스를 더한다(웹 보상 하루 상한 안에서만).
const checkinStreakBonusWei=(()=>{try{const value=BigInt(process.env.IEUM_CHECKIN_STREAK_BONUS_WEI??'5000000000000000');return value>=0n&&value<=ACCRUAL_DAILY_CAP_WEI?value:0n;}catch{return 0n;}})();
export function checkinStreak(previousDays,today){
  // previousDays: 이 계정이 출석한 날짜(YYYY-MM-DD) 목록. 어제부터 끊기지 않은 날 수 + 오늘 1
  const set=new Set(previousDays);let n=1,day=new Date(`${today}T00:00:00Z`);
  for(;;){day=new Date(day.getTime()-86400_000);if(!set.has(day.toISOString().slice(0,10)))break;n++;}
  return n;
}
export const checkinAmountFor=(streak,base=checkinAccrualWei,bonus=checkinStreakBonusWei)=>streak%7===0?base+bonus:base;

// 지갑·출석 화면과 관리자 사고 대응 화면이 함께 쓰는 체인 계정 조회입니다.
async function chainAccountView(address){
  const target=address.toLowerCase(),view={address:target};
  const call=async(method,params)=>{try{return (await rpc(voucherRpcUrl,method,params)).result;}catch(error){return {error:error.message};}};
  const [balance,accrual,freeze]=await Promise.all([call('eth_getBalance',[target,'latest']),call('ieum_accrualStatus',[target]),call('ieum_freezeStatus',[target])]);
  view.balance=typeof balance==='string'?formatVoucherAmount(hexToBigInt(balance)):null;
  view.accrual=accrual?.error?null:{active:accrual.active,locked:formatVoucherAmount(accrual.locked),bond:formatVoucherAmount(accrual.bond),required:formatVoucherAmount(accrual.bondRequired),remaining:formatVoucherAmount(accrual.remaining),todayUsed:formatVoucherAmount(accrual.todayUsed??0),dailyCap:formatVoucherAmount(accrual.dailyCap),minimumDays:accrual.minimumDaysToBond,bonded:accrual.bonded,percent:Number(BigInt(accrual.bond)*1000000n/BigInt(accrual.bondRequired))/10000};
  view.freeze=freeze?.error?null:freeze;
  return view;
}

const uncertainSend=error=>error?.name==='AbortError'||/^HTTP |fetch failed|ECONN|timeout/i.test(String(error?.message||''));

// 하루 1회 출석 적립. 같은 계정·같은 주소는 KST 하루 한 번만 기록하고, 체인이 거절하면 기록을 지워 다시 시도할 수 있게 합니다.
async function payCheckin(identity,address,ip){
  if(!checkinEnabled())throw new Error('출석 적립이 아직 열리지 않았습니다.');
  if(!isPayoutRecipient(address))throw new Error('0x 또는 ieum1로 시작하는 올바른 IEUM 지갑 주소를 입력하세요.');
  const target=normalizeRecipient(address),today=kstDate(),view=await chainAccountView(target);
  if(view.freeze?.frozen)throw new Error('동결된 주소에는 적립할 수 없습니다.');
  if(!view.accrual)throw new Error('체인 적립 상태를 확인하지 못했습니다. 잠시 후 다시 시도하세요.');
  if(view.accrual.bonded)throw new Error('이미 담보 100 IEUM을 모두 채웠어요. 노드 보상을 받고 있는지 확인하세요.');
  const run=async()=>{
    const client=await pool.connect(),id=randomUUID();let signed;
    try{
      await client.query('SELECT pg_advisory_lock($1)',[210040006]);
      const past=(await client.query("SELECT kst_date::text AS d FROM ieum_accrual_checkins WHERE user_id=$1 AND status IN ('sent','confirmed') AND kst_date>=$2::date-70 AND kst_date<$2::date",[identity,today])).rows.map(r=>r.d);
      const streak=checkinStreak(past,today),amountWei=checkinAmountFor(streak);
      try{await client.query('INSERT INTO ieum_accrual_checkins(id,user_id,address,kst_date,amount_wei,status) VALUES($1,$2,$3,$4,$5,$6)',[id,identity,target,today,amountWei.toString(),'paying']);}
      catch(error){if(error.code==='23505')throw new Error('오늘은 이미 출석했어요. 내일 다시 와 주세요.');throw error;}
      const todayWeb=BigInt((await client.query('SELECT coalesce(sum(amount_wei),0)::text AS total FROM ieum_accrual_checkins WHERE address=$1 AND kst_date=$2',[target,today])).rows[0].total);
      if(todayWeb>webAccrualDailyCapWei){await client.query('DELETE FROM ieum_accrual_checkins WHERE id=$1',[id]);throw new Error(`웹 보상은 주소당 하루 ${formatVoucherAmount(webAccrualDailyCapWei)} IEUM까지예요. 내일 다시 와 주세요.`);}
      signed=await payoutWallet.sign({kind:'accrual',to:target,value:amountWei,nonce:await nextPayoutNonce(client,payoutRpc,payoutWallet),rpcCall:payoutRpc});
      await client.query('UPDATE ieum_accrual_checkins SET payout_nonce=$2,payout_raw_tx=$3,payout_hash=$4,payout_from=$5,updated_at=now() WHERE id=$1',[id,signed.nonce,signed.raw,signed.hash,payoutWallet.nonceScope]);
      try{await payoutWallet.submit(payoutRpc,signed.raw);}
      catch(error){
        if(uncertainSend(error)){await client.query("UPDATE ieum_accrual_checkins SET status='uncertain',last_error=$2,updated_at=now() WHERE id=$1",[id,String(error.message).slice(0,500)]);throw new Error(`적립 거래 상태가 불확실합니다. 거래 ${signed.hash}를 확인해 주세요.`);}
        await client.query('DELETE FROM ieum_accrual_checkins WHERE id=$1',[id]);throw new Error(`체인이 적립을 거절했습니다: ${error.message}`);
      }
      await client.query("UPDATE ieum_accrual_checkins SET status='sent',updated_at=now() WHERE id=$1",[id]);
      await audit({action:'accrual-checkin-sent',ip,userId:identity,address:target,txHash:signed.hash,nonce:signed.nonce,streak});
      const bonusNote=amountWei>checkinAccrualWei?` 연속 ${streak}일 출석 보너스 포함이에요.`:` 연속 ${streak}일째예요.`;
      return {ok:true,date:today,streak,amount:formatVoucherAmount(amountWei),txHash:signed.hash,explorerUrl:`${voucherExplorerUrl}${signed.hash}`,message:`${formatVoucherAmount(amountWei)} IEUM이 잠긴 적립으로 들어갑니다.${bonusNote} 1~2블록 뒤 진행 막대에 반영돼요.`};
    }finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();}
  };
  const payout=voucherPayout.then(run,run);voucherPayout=payout.catch(()=>{});return payout;
}

async function confirmCheckins(identity){
  const rows=(await query("SELECT id,payout_hash FROM ieum_accrual_checkins WHERE user_id=$1 AND status='sent' AND payout_hash IS NOT NULL LIMIT 10",[identity])).rows;
  for(const row of rows){try{const receipt=(await rpc(voucherRpcUrl,'eth_getTransactionReceipt',[row.payout_hash])).result;if(receipt)await query("UPDATE ieum_accrual_checkins SET status='confirmed',updated_at=now() WHERE id=$1",[row.id]);}catch{}}
}

// 투명성 대시보드: 공개해도 되는 합계와 공개 주소 잔액만 모은다(개인 주소·IP는 내보내지 않음). 60초 캐시.
let transparencyCache={at:0,data:null,pending:null};
async function transparencyData(){
  if(transparencyCache.data&&Date.now()-transparencyCache.at<60_000)return transparencyCache.data;
  if(transparencyCache.pending)return transparencyCache.pending;
  transparencyCache.pending=(async()=>{
    const one=async(sql,params=[])=>{try{return (await query(sql,params)).rows[0]||null;}catch{return null;}};
    const all=async(sql,params=[])=>{try{return (await query(sql,params)).rows;}catch{return [];}};
    const balance=async address=>{if(!address||!voucherRpcUrl)return null;try{return {address,wei:(await rpc(voucherRpcUrl,'eth_getBalance',[address,'latest'])).result};}catch{return null;}};
    const names=namesContract(),payoutAddress=payoutWallet.address;
    const sum="count(*)::int count,coalesce(sum(amount_wei),0)::text wei";
    const [faucet,checkin,trial,voucher,guilds,webWallets,checkinAddresses,daily,payout,foundation,namesIncome,snap]=await Promise.all([
      one(`SELECT ${sum} FROM ieum_faucet_claims WHERE status='sent'`),
      one(`SELECT ${sum} FROM ieum_accrual_checkins WHERE status IN ('sent','confirmed')`),
      one("SELECT count(*)::int count,coalesce(sum(c.reward_wei),0)::text wei FROM ieum_trial_claims t JOIN ieum_trial_campaigns c ON c.id=t.campaign_id WHERE t.status='paid'"),
      one(`SELECT ${sum} FROM ieum_vouchers WHERE status='claimed'`),
      one('SELECT count(*)::int count,coalesce(sum(amount),0)::text wei FROM guild_payment_receipts'),
      one('SELECT count(*)::int n FROM ieum_web_wallets'),
      one("SELECT count(DISTINCT address)::int n FROM ieum_accrual_checkins WHERE status IN ('sent','confirmed')"),
      all(`SELECT kind,day,sum(wei)::text AS wei FROM (
        SELECT 'faucet' kind,kst_date::text AS day,amount_wei AS wei FROM ieum_faucet_claims WHERE status='sent' AND kst_date>=current_date-15
        UNION ALL SELECT 'checkin',kst_date::text,amount_wei FROM ieum_accrual_checkins WHERE status IN ('sent','confirmed') AND kst_date>=current_date-15
        UNION ALL SELECT 'trial',(t.paid_at AT TIME ZONE 'Asia/Seoul')::date::text,c.reward_wei FROM ieum_trial_claims t JOIN ieum_trial_campaigns c ON c.id=t.campaign_id WHERE t.status='paid' AND t.paid_at>=now()-interval '16 days'
        UNION ALL SELECT 'voucher',(claimed_at AT TIME ZONE 'Asia/Seoul')::date::text,amount_wei FROM ieum_vouchers WHERE status='claimed' AND claimed_at>=now()-interval '16 days'
      ) x GROUP BY kind,day`),
      balance(payoutAddress),balance(FOUNDATION_ADDRESS),names&&voucherRpcUrl?nameIncome(voucherRpcUrl,names).catch(()=>null):null,
      snapshot().catch(()=>null),
    ]);
    const s=snap?.chain?.supply;
    const data=buildTransparency({
      supply:s?{total:s.totalIssuedFormatted,foundation:s.foundationFormatted??null,circulating:s.circulatingFormatted,locked:s.lockedFormatted}:null,
      wallets:{payout,foundation},
      payouts:{faucet,checkin,trial,voucher},
      income:{names:namesIncome,guilds},
      participation:{webWallets:webWallets?.n??null,checkinAddresses:checkinAddresses?.n??null,faucetClaims:faucet?.count??null},
      daily,
    });
    transparencyCache={at:Date.now(),data,pending:null};return data;
  })().catch(error=>{transparencyCache.pending=null;throw error;});
  return transparencyCache.pending;
}

async function learnApi(req,res,url){
  if(req.method!=='GET'||url.pathname!=='/api/learn/progress')return json(res,404,{error:'Not found'});
  const address=String(url.searchParams.get('address')||'').trim();
  if(!isPayoutRecipient(address.toLowerCase()))return json(res,400,{error:'0x 또는 ieum1로 시작하는 올바른 지갑 주소를 입력하세요.'});
  // ieum1 계정의 이름은 계약용 0x 주소(별칭)가 가진다.
  const target=address.toLowerCase(),contract=namesContract(),nameOwner=isPqAddress(target)?pqEvmAlias(target):target;
  const data=await cachedNames(`learn:${target}`,async()=>{
    const pick=r=>r.status==='fulfilled'?r.value:null;
    const [bal,nonce,checkins,guilds,names,primary,accrual]=(await Promise.allSettled([
      rpc(voucherRpcUrl,'eth_getBalance',[target,'latest']).then(r=>r.result),
      rpc(voucherRpcUrl,'eth_getTransactionCount',[target,'latest']).then(r=>Number(r.result)),
      query("SELECT count(*)::int n FROM ieum_accrual_checkins WHERE lower(address)=$1 AND status IN ('sent','confirmed')",[target]).then(r=>r.rows[0].n),
      query('SELECT count(*)::int n FROM guild_members WHERE lower(wallet)=$1',[target]).then(r=>r.rows[0].n),
      contract?ownedNames(voucherRpcUrl,contract,nameOwner).then(x=>x.length):0,
      contract?reverseName(voucherRpcUrl,contract,nameOwner):null,
      rpc(voucherRpcUrl,'ieum_accrualStatus',[target]).then(r=>r.result),
    ])).map(pick);
    return {address:target,primaryName:primary,...questProgress({address:target,balanceWei:bal,nonce,checkins,guilds,names,primaryName:primary,bonded:accrual?.bonded})};
  });
  return json(res,200,data);
}
async function namesApi(req,res,url){
  if(req.method!=='GET')return json(res,405,{error:'GET만 지원합니다.'});
  const contract=namesContract();if(!contract||!voucherRpcUrl)return json(res,200,{enabled:false});
  const kind=url.pathname.slice(11),p=k=>String(url.searchParams.get(k)||'').trim();
  try{
    if(kind==='prices')return json(res,200,{enabled:true,contract,chainId:21004,rpcUrl:'/rpc',prices:await cachedNames('prices',()=>priceTable(voucherRpcUrl,contract))});
    if(kind==='lookup'){const info=await cachedNames(`l:${normalizeName(p('name'))}`,()=>lookupName(voucherRpcUrl,contract,p('name')));return json(res,200,{enabled:true,contract,chainId:21004,...info});}
    if(kind==='reverse'){if(!validAddress(p('address')))return json(res,400,{error:'0x로 시작하는 올바른 지갑 주소를 입력하세요.'});return json(res,200,{enabled:true,address:p('address'),name:await cachedNames(`r:${p('address').toLowerCase()}`,()=>reverseName(voucherRpcUrl,contract,p('address')))});}
    if(kind==='owned'){if(!validAddress(p('address')))return json(res,400,{error:'0x로 시작하는 올바른 지갑 주소를 입력하세요.'});return json(res,200,{enabled:true,address:p('address'),names:await cachedNames(`o:${p('address').toLowerCase()}`,()=>ownedNames(voucherRpcUrl,contract,p('address')))});}
    if(kind==='tx'||kind==='register-tx'){
      const action=kind==='register-tx'?'register':p('action'),years=Number(p('years')||1);
      for(const k of ['owner','addr','from','to'])if(p(k)&&!validAddress(p(k)))return json(res,400,{error:`${k} 주소가 올바르지 않습니다.`});
      if(['register','renew'].includes(action)&&(!Number.isInteger(years)||years<1||years>10))return json(res,400,{error:'기간은 1~10년입니다.'});
      const info=await lookupName(voucherRpcUrl,contract,p('name'));
      if(!info.valid)return json(res,400,{error:'이름은 3~32자 소문자·숫자·하이픈만 쓸 수 있습니다.'});
      if(action==='register'&&!info.available)return json(res,409,{error:'이미 등록됐거나 예약된 이름입니다.'});
      if(action!=='register'&&!info.owner)return json(res,404,{error:'등록되지 않은 이름입니다.'});
      if(['setAddr'].includes(action)&&!p('addr'))return json(res,400,{error:'연결할 주소가 필요합니다.'});
      if(action==='transfer'&&(!p('from')||!p('to')))return json(res,400,{error:'보내는 주소와 받는 주소가 필요합니다.'});
      const valueWei=['register','renew'].includes(action)?BigInt(info.yearlyPriceWei)*BigInt(years):0n;
      return json(res,200,{chainId:21004,action,name:info.name,valueIeum:formatVoucherAmount(valueWei),tx:buildNameTx(contract,action,{name:info.name,owner:p('owner'),addr:p('addr'),from:p('from'),to:p('to'),years,valueWei,key:p('key'),value:p('value')})});
    }
    return json(res,404,{error:'not found'});
  }catch(error){return json(res,502,{error:error.message?.includes('지원하지')?error.message:'이름 서비스 조회에 실패했습니다.'});}
}

// 파일 공증(IeumAttest). 파일은 받지 않고 브라우저가 계산한 SHA-256 해시만 다룹니다.
async function proofApi(req,res,url){
  if(req.method!=='GET')return json(res,405,{error:'GET만 지원합니다.'});
  const contract=attestContract();if(!contract||!voucherRpcUrl)return json(res,200,{enabled:false});
  let [kind,arg='']=url.pathname.slice(11).split('/');
  try{
    if(kind==='status')return json(res,200,{enabled:true,contract,chainId:21004,fileSchema:FILE_SCHEMA});
    if(kind==='hash'){if(!HASH_PATTERN.test(arg))return json(res,400,{error:'파일 해시(0x + 64자리)가 올바르지 않습니다.'});return json(res,200,{enabled:true,hash:arg.toLowerCase(),...await cachedNames(`ph:${arg.toLowerCase()}`,()=>attestationsByHash(voucherRpcUrl,contract,arg))});}
    if(kind==='uid'){if(!HASH_PATTERN.test(arg))return json(res,400,{error:'증명 번호가 올바르지 않습니다.'});const item=await cachedNames(`pu:${arg.toLowerCase()}`,()=>getAttestation(voucherRpcUrl,contract,arg));return item?json(res,200,{enabled:true,item}):json(res,404,{error:'없는 증명 번호예요.'});}
    // 'account'는 공증 API 계정 경로(/api/proof/account/…)가 먼저 가로채므로, 내 기록은 'attester'로 받습니다.
    if(kind==='account'||kind==='attester'){const pqArg=isPqAddress(String(arg).toLowerCase());if(!validAddress(arg)&&!pqArg)return json(res,400,{error:'올바른 지갑 주소(ieum1… 또는 0x…)를 입력하세요.'});
      if(pqArg)arg=pqEvmAlias(String(arg).toLowerCase());return json(res,200,{enabled:true,address:arg,...await cachedNames(`pa:${arg.toLowerCase()}`,()=>attestationsByAttester(voucherRpcUrl,contract,arg))});}
    if(kind==='tx'){const action=url.searchParams.get('action'),value=String(url.searchParams.get('value')||'');
      if(action==='notarize')return json(res,200,{chainId:21004,tx:notarizeTx(contract,value)});
      if(action==='revoke')return json(res,200,{chainId:21004,tx:revokeTx(contract,value)});
      return json(res,400,{error:'지원하지 않는 작업입니다.'});}
    return json(res,404,{error:'not found'});
  }catch(error){return json(res,error.message?.includes('올바르지')?400:502,{error:error.message?.includes('올바르지')?error.message:'증명 기록 조회에 실패했습니다.'});}
}

// 공증 API(1.0.0.58). 고객은 API 키(또는 AAH 로그인)로 해시만 보내고, 공증 지갑(IEUM_PROOF_PQ_SEED)이 대신 서명합니다.
const proofWallet=(()=>{try{return process.env.IEUM_PROOF_PQ_SEED?pqAccountFromSeed(process.env.IEUM_PROOF_PQ_SEED):null;}catch{return null;}})();
const proofReady=()=>Boolean(proofWallet&&attestContract()&&voucherRpcUrl);
const proofCall=()=>rpcCaller(voucherRpcUrl);
const proofKeyHits=new Map();
function proofKeyAllowed(id,limit=60){const now=Date.now(),list=(proofKeyHits.get(id)||[]).filter(t=>now-t<60_000);if(list.length>=limit){proofKeyHits.set(id,list);return false;}list.push(now);proofKeyHits.set(id,list);return true;}
async function notarizeFor(account,body){
  if(!proofReady())throw Object.assign(new Error('공증 API가 아직 준비되지 않았습니다.'),{status:503});
  if(account.disabled)throw Object.assign(new Error('사용이 중지된 계정입니다.'),{status:403});
  const items=normalizeHashes(body?.hashes);
  const client=await pool.connect();let batch;
  try{batch=await reserveBatch(client,account,items);}finally{client.release();}
  try{await submitBatch({pool,call:proofCall(),wallet:proofWallet,contract:attestContract(),batchId:batch.id,pqEvmGas,signPqEvm,pqEvmAlias});}
  catch(error){throw Object.assign(new Error(`체인에 보내지 못했습니다: ${String(error.message).slice(0,160)}`),{status:502});}
  // 블록이 바로 만들어지므로 잠깐 기다려 확정까지 알려 줍니다. 늦으면 sent로 돌려주고 GET으로 다시 확인합니다.
  for(let i=0;i<10;i++){const row=(await query('SELECT * FROM ieum_proof_batches WHERE id=$1',[batch.id])).rows[0];if((await confirmBatch({query,call:proofCall(),contract:attestContract(),batch:row}))!=='sent')break;await new Promise(r=>setTimeout(r,1000));}
  return batchView(query,batch.id,account.id);
}
// 지갑·로그인 없이 무료 공증(1.0.0.94): IP당 한 달 1건, 시스템 계정의 달 한도(기본 3000건) 안에서만.
async function freeProofAccount(){
  const quota=Math.max(0,Number(process.env.IEUM_FREE_PROOF_MONTHLY||3000));
  const acct=await ensureAccount(query,'system:free-proof','IEUM 무료 공증');
  if(Number(acct.monthly_quota)!==quota)await query('UPDATE ieum_proof_accounts SET monthly_quota=$2,display_name=$3 WHERE id=$1',[acct.id,quota,'IEUM 무료 공증']);
  return (await query('SELECT * FROM ieum_proof_accounts WHERE id=$1',[acct.id])).rows[0];
}
async function freeProofApi(req,res){
  if(req.method==='GET')return json(res,200,{ready:proofReady(),perMonth:monthlyLimits()['free-proof']});
  if(req.method!=='POST')return json(res,405,{error:'POST만 받습니다.'});
  if(!proofReady())return json(res,503,{error:'무료 공증이 아직 준비되지 않았어요.'});
  const body=await readJson(req,4_000),hash=String(body?.hash||'').toLowerCase();
  if(!HASH_PATTERN.test(hash))return json(res,400,{error:'파일 지문(0x + 64자리)이 올바르지 않아요.'});
  const existing=await recordsByHash(query,hash);
  if(existing.length)return json(res,200,{already:true,certificate:`/proof/cert?hash=${hash}&batch=${existing[0].batch}`,txHash:existing[0].txHash});
  let gate;try{gate=await consumeMonthly(query,requestIp(req),'free-proof',monthlyLimits()['free-proof']);}catch{return json(res,503,{error:'잠시 후 다시 해 주세요.'});}
  if(!gate.allowed)return json(res,429,{error:`이번 달 무료 공증 ${gate.limit}건을 다 썼어요. 다음 달에 다시 하거나, 로그인해 API(매달 100건 무료)를 쓰세요.`});
  try{
    const view=await notarizeFor(await freeProofAccount(),{hashes:[hash]});
    return json(res,200,{status:view.status,txHash:view.txHash,certificate:view.items[0].certificate,remaining:gate.remaining});
  }catch(error){return json(res,error.status||500,{error:error.status===429?'이번 달 무료 공증 한도가 찼어요. 로그인해 API를 쓰세요.':error.message});}
}
// 공증 배지(1.0.0.71): /badge/0x<해시>.svg. 결과를 10분 기억해 README 이미지 프록시가 자주 불러도 DB·체인을 덜 부른다.
const badgeCache=new Map();
async function badgeRoute(req,res,url){
  const m=url.pathname.match(/^\/badge\/(0x[0-9a-fA-F]{64})\.svg$/);
  if(!m||req.method!=='GET'){res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});return res.end('not found');}
  const hash=m[1].toLowerCase(),lang=badgeLang(url.searchParams.get('lang'));
  let hit=badgeCache.get(hash);
  if(!hit||hit.at<Date.now()-600_000){
    const contract=attestContract();
    let date=null;try{date=await badgeDate({query,hash,onChain:contract&&voucherRpcUrl?h=>cachedNames(`ph:${h}`,()=>attestationsByHash(voucherRpcUrl,contract,h)):null});}catch{date=hit?.date??null;}
    hit={at:Date.now(),date};if(badgeCache.size>5000)badgeCache.clear();badgeCache.set(hash,hit);
  }
  // 다른 사이트에 이미지로 붙도록 이 응답만 교차 출처를 허용합니다(전역 기본값은 same-origin).
  res.setHeader('cross-origin-resource-policy','cross-origin');
  res.writeHead(200,{'content-type':'image/svg+xml; charset=utf-8','cache-control':`public, max-age=${hit.date?3600:600}`,'x-content-type-options':'nosniff'});
  res.end(badgeSvg({date:hit.date,lang}));
}
async function proofV1Api(req,res,url){
  const [kind,arg='']=url.pathname.slice('/api/proof/v1/'.length).split('/');
  try{
    if(kind==='plans'&&req.method==='GET')return json(res,200,{plans:PLANS,reports:REPORT_TIERS,currency:'USDT',networks:payNetworks(payCfg),months:MONTHS,ready:proofReady(),wallet:proofWallet?.address||null,attester:proofWallet?pqEvmAlias(proofWallet.address):null});
    if(kind==='verify'&&req.method==='GET'){if(!HASH_PATTERN.test(arg))return json(res,400,{error:'파일 해시(0x + 64자리)가 올바르지 않습니다.'});return json(res,200,{hash:arg.toLowerCase(),contract:attestContract()||null,records:await recordsByHash(query,arg)});}
    if(kind==='qr'&&req.method==='GET'){
      const hash=String(url.searchParams.get('hash')||''),batch=String(url.searchParams.get('batch')||'');
      if(!HASH_PATTERN.test(hash)||(batch&&!/^[0-9a-f-]{36}$/i.test(batch)))return json(res,400,{error:'파일 해시(0x + 64자리)가 올바르지 않습니다.'});
      const svg=await QRCode.toString(`https://iem.aah.name/proof/cert?hash=${hash.toLowerCase()}${batch?`&batch=${batch}`:''}`,{type:'svg',margin:1,width:160});
      res.writeHead(200,{'content-type':'image/svg+xml','cache-control':'public, max-age=86400'});return res.end(svg);
    }
    const key=readApiKey(req),account=await accountByKey(query,key);
    if(!account)return json(res,401,{error:'API 키가 필요합니다. X-API-Key 헤더로 보내 주세요.'});
    if(!proofKeyAllowed(account.key_id))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
    if(kind==='usage'&&req.method==='GET')return json(res,200,await usageOf(query,account));
    if(kind==='quantum')return await quantumJobsApi(req,res,url,account,url.pathname.slice('/api/proof/v1/quantum/'.length).split('/'));
    if(kind==='notarize'&&req.method==='POST')return json(res,200,await notarizeFor(account,await readJson(req,200_000)));
    if(kind==='batches'&&req.method==='GET'){
      if(!arg)return json(res,200,{items:(await query('SELECT id,status,root,item_count,tx_hash,created_at FROM ieum_proof_batches WHERE account_id=$1 ORDER BY created_at DESC LIMIT 50',[account.id])).rows});
      if(!/^[0-9a-f-]{36}$/i.test(arg))return json(res,400,{error:'묶음 번호가 올바르지 않습니다.'});
      const view=await batchView(query,arg,account.id);return view?json(res,200,view):json(res,404,{error:'없는 묶음입니다.'});
    }
    return json(res,404,{error:'not found'});
  }catch(error){return json(res,error.status||(/올바르지|넣어|최대|빈 해시|본문/.test(error.message)?400:502),{error:error.message});}
}
// 내 공증 계정(AAH 로그인): 키 만들기·지우기, 사용량, 웹에서 여러 파일 공증.
async function proofAccountApi(req,res,url){
  const user=aahUser(req);if(!user)return json(res,401,{error:'AAH 로그인이 필요합니다.'});
  const owner=String(user.email||user.username||user.sub||'');if(!owner)return json(res,401,{error:'로그인 계정을 확인할 수 없습니다.'});
  try{
    const account=await ensureAccount(query,owner,String(user.username||'').slice(0,40));
    const tail=url.pathname.slice('/api/proof/account'.length);
    if(req.method==='GET'&&!tail){
      const keys=(await query('SELECT id,prefix,name,created_at,last_used_at FROM ieum_proof_keys WHERE account_id=$1 AND revoked_at IS NULL ORDER BY created_at',[account.id])).rows;
      const batches=(await query('SELECT id,status,item_count,tx_hash,created_at FROM ieum_proof_batches WHERE account_id=$1 ORDER BY created_at DESC LIMIT 20',[account.id])).rows;
      const orders=(await query('SELECT * FROM ieum_proof_orders WHERE account_id=$1 ORDER BY created_at DESC LIMIT 10',[account.id])).rows.map(orderView);
      return json(res,200,{account:{id:account.id,displayName:account.display_name,plan:account.plan,planUntil:account.plan_until,balance:formatUsdt(account.balance_units||0)},usage:await usageOf(query,account),keys,batches,orders,ledger:await ledgerOf(query,account.id),payments:payNetworks(payCfg),ready:proofReady()});
    }
    if(req.method==='POST'&&tail==='/keys'){
      const n=Number((await query('SELECT count(*)::int n FROM ieum_proof_keys WHERE account_id=$1 AND revoked_at IS NULL',[account.id])).rows[0].n);
      if(n>=MAX_KEYS)return json(res,400,{error:`API 키는 계정당 ${MAX_KEYS}개까지 만들 수 있습니다.`});
      const input=await readJson(req),made=newApiKey();
      await query('INSERT INTO ieum_proof_keys(id,account_id,key_hash,prefix,name) VALUES($1,$2,$3,$4,$5)',[randomUUID(),account.id,made.hash,made.prefix,String(input.name||'').slice(0,40)]);
      await audit({action:'proof-key-created',userId:owner,prefix:made.prefix});
      return json(res,201,{key:made.key,prefix:made.prefix,message:'키는 지금 한 번만 보여 줍니다. 안전한 곳에 저장하세요.'});
    }
    const m=tail.match(/^\/keys\/([0-9a-f-]{36})\/revoke$/i);
    if(req.method==='POST'&&m){await query('UPDATE ieum_proof_keys SET revoked_at=now() WHERE id=$1 AND account_id=$2 AND revoked_at IS NULL',[m[1],account.id]);return json(res,200,{ok:true});}
    if(req.method==='POST'&&tail==='/name'){const input=await readJson(req);await query('UPDATE ieum_proof_accounts SET display_name=$2,updated_at=now() WHERE id=$1',[account.id,String(input.displayName||'').trim().slice(0,40)]);return json(res,200,{ok:true});}
    if(req.method==='POST'&&tail==='/notarize')return json(res,200,await notarizeFor(account,await readJson(req,200_000)));
    if(tail.startsWith('/quantum/'))return await quantumJobsApi(req,res,url,account,tail.slice('/quantum/'.length).split('/'));
    if(tail==='/reviews'||tail.startsWith('/reviews/'))return await reviewAccountApi(req,res,account,tail);
    if(tail==='/contracts'||tail.startsWith('/contracts/')||tail==='/vault'||tail.startsWith('/vault/'))return await contractAccountApi(req,res,account,tail);
    if(req.method==='POST'&&tail==='/orders'){
      if(!proofKeyAllowed(`order:${account.id}`,10))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
      const input=await readJson(req);
      if(input.payWith==='balance'){const order=await payWithBalance(pool,account,{plan:String(input.plan||''),months:input.months});
        await audit({action:'proof-order-balance',userId:owner,orderId:order.id,plan:order.plan,months:order.months,amount:order.price});return json(res,201,{order});}
      const order=await createOrder(query,account,{plan:String(input.plan||''),months:input.months,network:String(input.network||'')},payCfg);
      await audit({action:'proof-order-created',userId:owner,orderId:order.id,plan:order.plan,months:order.months,network:order.network,amount:order.amount});
      return json(res,201,{order});
    }
    const q=tail.match(/^\/orders\/([0-9a-f-]{36})\/qr$/i);
    if(q&&req.method==='GET'){const row=(await query("SELECT * FROM ieum_proof_orders WHERE id=$1 AND account_id=$2 AND network IN ('polygon','tron')",[q[1],account.id])).rows[0];if(!row)return json(res,404,{error:'없는 주문입니다.'});
      const svg=await QRCode.toString(orderView(row).uri,{type:'svg',margin:1,width:200});res.writeHead(200,{'content-type':'image/svg+xml','cache-control':'no-store'});return res.end(svg);}
    const o=tail.match(/^\/orders\/([0-9a-f-]{36})(\/cancel)?$/i);
    if(o&&req.method==='GET'){const row=(await query('SELECT * FROM ieum_proof_orders WHERE id=$1 AND account_id=$2',[o[1],account.id])).rows[0];return row?json(res,200,{order:orderView(row)}):json(res,404,{error:'없는 주문입니다.'});}
    if(o&&o[2]&&req.method==='POST'){await query("UPDATE ieum_proof_orders SET status='cancelled' WHERE id=$1 AND account_id=$2 AND status='pending'",[o[1],account.id]);return json(res,200,{ok:true});}
    const b=tail.match(/^\/batches\/([0-9a-f-]{36})$/i);
    if(req.method==='GET'&&b){const view=await batchView(query,b[1],account.id);return view?json(res,200,view):json(res,404,{error:'없는 묶음입니다.'});}
    return json(res,404,{error:'not found'});
  }catch(error){return json(res,error.status||(/올바르지|넣어|최대|빈 해시|본문/.test(error.message)?400:502),{error:error.message});}
}
// 양자 위험 일괄 확인(1.0.0.64): API 키·AAH 로그인 공통. parts = ['jobs', id?]
async function quantumJobsApi(req,res,url,account,parts){
  if(parts[0]==='watches')return await quantumWatchApi(req,res,account,parts.slice(1));
  if(parts[0]!=='jobs')return json(res,404,{error:'not found'});
  if(req.method==='POST'&&!parts[1]){
    if(!proofKeyAllowed(`qj:${account.id}`,10))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
    const input=await readJson(req,400_000),job=await createJob(pool,account,input.addresses,input.label);
    return json(res,201,{...job,status:'queued',check:`/api/proof/v1/quantum/jobs/${job.id}`});
  }
  if(req.method==='GET'&&!parts[1])return json(res,200,{items:await jobsOf(query,account.id)});
  if(parts[2]==='report'&&/^[0-9a-f-]{36}$/i.test(parts[1]||''))return await quantumReportApi(req,res,url,account,parts[1]);
  if(req.method==='GET'&&/^[0-9a-f-]{36}$/i.test(parts[1]||'')&&!parts[2]){
    const view=await jobView(query,parts[1],account.id);if(!view)return json(res,404,{error:'없는 작업입니다.'});
    if(url.searchParams.get('format')==='csv'){res.writeHead(200,{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="quantum-${view.id.slice(0,8)}.csv"`,'cache-control':'no-store'});return res.end('\ufeff'+toCsv(view));}
    return json(res,200,view);
  }
  return json(res,404,{error:'not found'});
}
// 사용 흐름 측정(1.0.0.68): 브라우저가 단계마다 보내는 신호. IP는 횟수 제한에만 쓰고 저장하지 않습니다.
const funnelBuckets=new Map();
async function funnelApi(req,res){
  if(req.method!=='POST'){res.writeHead(405);return res.end();}
  const ip=requestIp(req),now=Date.now(),b=funnelBuckets.get(ip)||{at:now,n:0};if(now-b.at>60_000){b.at=now;b.n=0;}b.n++;funnelBuckets.set(ip,b);if(funnelBuckets.size>20_000)funnelBuckets.clear();
  if(b.n>60){res.writeHead(429);return res.end();}
  let input;try{input=await readJson(req,1024);}catch{res.writeHead(400);return res.end();}
  const ev=normalizeEvent(input);if(!ev){res.writeHead(400);return res.end();}
  try{
    if(ev.event==='login'){const user=aahUser(req),owner=String(user?.email||user?.username||user?.sub||'');
      if(owner)await query('UPDATE ieum_proof_accounts SET source=$2 WHERE owner=$1 AND source IS NULL',[owner,ev.source]);}
    await recordEvent(query,{event:ev.event,source:ev.source,page:ev.page,vid:ev.vid});
  }catch{}
  res.writeHead(204,{'cache-control':'no-store'});return res.end();
}
// 양자 위험 보고서 PDF(1.0.0.67): POST = 결제(잔액 또는 USDT 주문), GET = PDF(결제한 작업만, ?lang=ko|en)
async function reportAccount(){
  const acct=await ensureAccount(query,'system:quantum-reports','IEUM 양자 위험 보고서');
  if(Number(acct.monthly_quota)<100000)await query('UPDATE ieum_proof_accounts SET monthly_quota=100000,display_name=$2 WHERE id=$1',[acct.id,'IEUM 양자 위험 보고서']);
  return (await query('SELECT * FROM ieum_proof_accounts WHERE id=$1',[acct.id])).rows[0];
}
// 결과 지문을 한 번만 공증합니다. 공증이 아직 안 됐거나 실패했으면 다음 내려받기 때 다시 시도합니다.
async function reportCert(jobId,fingerprint){
  let row=(await query('SELECT * FROM ieum_quantum_reports WHERE job_id=$1',[jobId])).rows[0];
  if(!row)row=(await query('INSERT INTO ieum_quantum_reports(job_id,fingerprint) VALUES($1,$2) ON CONFLICT(job_id) DO UPDATE SET fingerprint=EXCLUDED.fingerprint RETURNING *',[jobId,fingerprint])).rows[0];
  if(!row.batch_id&&proofReady()){
    try{const batch=await notarizeFor(await reportAccount(),{hashes:[row.fingerprint]});
      await query('UPDATE ieum_quantum_reports SET batch_id=$2 WHERE job_id=$1',[jobId,batch.id]);row.batch_id=batch.id;}
    catch(error){console.error(`보고서 지문 공증 실패: ${String(error.message).slice(0,160)}`);}
  }
  if(!row.batch_id)return {fingerprint:row.fingerprint,cert:null};
  const batch=(await query('SELECT tx_hash,status FROM ieum_proof_batches WHERE id=$1',[row.batch_id])).rows[0];
  return {fingerprint:row.fingerprint,cert:{url:`https://iem.aah.name/proof/cert?hash=${row.fingerprint}&batch=${row.batch_id}`,txHash:batch?.tx_hash||null}};
}
async function quantumReportApi(req,res,url,account,jobId){
  if(req.method==='POST'){
    if(!proofKeyAllowed(`qr:${account.id}`,10))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
    const input=await readJson(req);
    const r=await createReportOrder(pool,account,{jobId,network:String(input.payWith||input.network||'')},payCfg);
    if(r.order)await audit({action:'quantum-report-order',accountId:account.id,jobId,orderId:r.order.id,network:r.order.network,paid:r.paid});
    return json(res,r.paid?200:201,{...r,download:r.paid?`/api/proof/v1/quantum/jobs/${jobId}/report?lang=ko`:null});
  }
  if(req.method!=='GET')return json(res,405,{error:'허용되지 않은 요청입니다.'});
  const view=await jobView(query,jobId,account.id);if(!view)return json(res,404,{error:'없는 작업입니다.'});
  if(!view.reportPaid)return json(res,402,{error:'보고서를 먼저 결제해 주세요.',price:formatUsdt(reportPriceUnits(view.total))});
  const lang=url.searchParams.get('lang')==='en'?'en':'ko';
  const {fingerprint,cert}=await reportCert(jobId,fingerprintOf('\ufeff'+toCsv(view)));
  const pdf=await buildReportPdf({view,lang,fingerprint,cert});
  res.writeHead(200,{'content-type':'application/pdf','content-disposition':`attachment; filename="quantum-report-${jobId.slice(0,8)}-${lang}.pdf"`,'cache-control':'no-store'});
  return res.end(pdf);
}
// 양자 위험 주소 감시(1.0.0.65): parts = [id?, 'test'?]
async function quantumWatchApi(req,res,account,parts){
  const [id,action]=parts;
  if(!id){
    if(req.method==='GET')return json(res,200,{items:await watchesOf(query,account.id),email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.owner||'')&&!!alertMailer,hours:watchHours});
    if(req.method==='POST'){if(!proofKeyAllowed(`qw:${account.id}`,20))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
      const w=await createWatch(pool,account,await readJson(req));await audit({action:'quantum-watch-created',accountId:account.id,watchId:w.id});return json(res,201,w);}
    return json(res,405,{error:'허용되지 않은 요청입니다.'});
  }
  if(!/^[0-9a-f-]{36}$/i.test(id))return json(res,400,{error:'감시 번호가 올바르지 않습니다.'});
  if(action==='test'&&req.method==='POST'){const r=await testWatch(query,account,id);return r?json(res,202,r):json(res,404,{error:'없는 감시입니다.'});}
  if(action)return json(res,404,{error:'not found'});
  if(req.method==='GET'){const v=await watchView(query,id,account.id);return v?json(res,200,v):json(res,404,{error:'없는 감시입니다.'});}
  if(req.method==='POST'||req.method==='PATCH'){const r=await updateWatch(pool,account,id,await readJson(req));return r?json(res,200,r):json(res,404,{error:'없는 감시입니다.'});}
  if(req.method==='DELETE')return (await deleteWatch(query,account,id))?json(res,200,{ok:true}):json(res,404,{error:'없는 감시입니다.'});
  return json(res,405,{error:'허용되지 않은 요청입니다.'});
}
const watchHours=Math.max(1,Number(process.env.IEUM_QUANTUM_WATCH_HOURS||6)),postWebhook=webhookPoster();
let watchBusy=false;
async function runQuantumWatch(){
  if(watchBusy)return;watchBusy=true;
  try{await processWatches({pool,check:a=>checkAddress(a,{cfg:quantumCfg}),perTick:Math.max(1,Number(process.env.IEUM_QUANTUM_WATCH_PER_TICK||2)),hours:watchHours});
    await deliverEvents({query,mailer:alertMailer,post:postWebhook});}catch{}finally{watchBusy=false;}
}
let quantumBusy=false;
async function runQuantumBulk(){
  if(quantumBusy)return;quantumBusy=true;
  try{await processJobs({query,check:a=>checkAddress(a,{cfg:quantumCfg}),perTick:Math.max(1,Number(process.env.IEUM_QUANTUM_BULK_PER_TICK||3))});}catch{}finally{quantumBusy=false;}
}
// 양자 위험 주소 확인(1.0.0.62). 주소는 기록하지 않고(DB·로그·URL 없음) 5분만 메모리에 캐시합니다. IP당 분당 20회.
const quantumCfg=quantumConfig(),quantumCache=new Map();
async function quantumApi(req,res,url){
  // 주소가 접속 기록(URL)에 남지 않도록 POST 본문으로만 받습니다.
  if(req.method!=='POST')return json(res,405,{error:'POST로 보내 주세요.'});
  if(!proofKeyAllowed(`qc:${requestIp(req)}`,20))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
  let body;try{body=await readJson(req,1024);}catch{return json(res,400,{error:'요청 본문이 올바르지 않습니다.'});}
  const address=String(body?.address||'').trim().slice(0,100),key=address.toLowerCase(),hit=quantumCache.get(key);
  if(hit&&Date.now()-hit.at<300_000)return json(res,200,{...hit.result,cached:true});
  try{
    const result=await checkAddress(address,{cfg:quantumCfg});
    if(quantumCache.size>2000)quantumCache.delete(quantumCache.keys().next().value);
    quantumCache.set(key,{at:Date.now(),result});return json(res,200,{...result,checkedAt:new Date().toISOString()});
  }catch(error){return json(res,error.status||502,{error:error.status?error.message:'지금은 체인 정보를 가져오지 못했어요. 잠시 후 다시 시도하세요.'});}
}
// 기업 양자 위험 진단(1.0.0.95): 로그인 없는 미리보기(주소 10개), 샘플 보고서, 상담 신청.
let samplePdf=null;
async function quantumAuditApi(req,res,url){
  const sub=url.pathname.slice('/api/quantum/audit'.length);
  if(url.pathname==='/api/quantum/audit/sample.pdf'&&req.method==='GET'){
    if(!samplePdf){const fingerprint=fingerprintOf('\ufeff'+JSON.stringify(SAMPLE_VIEW.items));samplePdf=await buildReportPdf({view:SAMPLE_VIEW,lang:'ko',fingerprint,cert:null,generatedAt:new Date(SAMPLE_VIEW.finishedAt)});}
    res.writeHead(200,{'content-type':'application/pdf','content-disposition':'inline; filename="ieum-quantum-audit-sample.pdf"','cache-control':'public, max-age=3600'});
    return res.end(samplePdf);
  }
  if(req.method!=='POST')return json(res,405,{error:'POST로 보내 주세요.'});
  const ip=requestIp(req);
  if(sub==='/preview'){
    if(!proofKeyAllowed(`qa:${ip}`,3))return json(res,429,{error:'미리보기 요청이 너무 많아요. 잠시 후 다시 시도하세요.'});
    let body;try{body=await readJson(req,8192);}catch{return json(res,400,{error:'요청 본문이 올바르지 않습니다.'});}
    let picked;try{picked=previewAddresses(body?.addresses);}catch(error){return json(res,error.status||400,{error:error.message});}
    const results=[];
    for(const address of picked.list){
      const key=address.toLowerCase(),hit=quantumCache.get(key);
      if(hit&&Date.now()-hit.at<300_000){results.push(hit.result);continue;}
      try{const r=await checkAddress(address,{cfg:quantumCfg});quantumCache.set(key,{at:Date.now(),result:r});results.push(r);}
      catch(error){results.push({address,error:error.status?error.message:'체인 정보를 가져오지 못했어요.'});}
    }
    return json(res,200,{...previewView(results),invalid:picked.invalid,max:PREVIEW_MAX,checkedAt:new Date().toISOString()});
  }
  if(sub==='/inquiry'){
    if(!proofKeyAllowed(`qi:${ip}`,3))return json(res,429,{error:'잠시 후 다시 시도하세요.'});
    let lead;try{lead=normalizeLead(await readJson(req,8192),{ip});}catch(error){return json(res,error.status||400,{error:error.message||'요청 본문이 올바르지 않습니다.'});}
    const recent=await query("SELECT count(*)::int n FROM ieum_audit_leads WHERE ip_hash=$1 AND created_at>now()-interval '1 day'",[lead.ipHash]);
    if(recent.rows[0].n>=3)return json(res,429,{error:'오늘은 이미 여러 번 신청하셨어요. 메일로 연락드릴게요.'});
    const row=await query('INSERT INTO ieum_audit_leads(company,email,size,message,ip_hash) VALUES($1,$2,$3,$4,$5) RETURNING id',[lead.company,lead.email,lead.size,lead.message,lead.ipHash]);
    const to=process.env.ADMIN_NOTIFY_EMAIL||'';
    if(alertMailer&&to)alertMailer.sendMail({to,subject:`[IEUM] 기업 양자 진단 상담 #${row.rows[0].id} · ${lead.company}`,
      text:`회사: ${lead.company}\n이메일: ${lead.email}\n주소 규모: ${lead.size||'-'}\n\n${lead.message||'(내용 없음)'}\n\n목록: https://iem.aah.name/api/admin/audit-leads (관리자 토큰)`}).catch(()=>{});
    await audit({action:'quantum-audit-inquiry',leadId:row.rows[0].id});
    return json(res,201,{ok:true,id:row.rows[0].id});
  }
  return json(res,404,{error:'없는 주소입니다.'});
}
// 보낸 묶음의 영수증을 확인하고, 보내지 못한 채 남은 묶음은 실패로 돌려 사용량을 되돌립니다.
// USDT 결제 확인: 30초마다 만료 처리 후 Polygon·Tron 입금을 읽습니다. 앞 작업이 안 끝났으면 건너뜁니다.
const payCfg=payConfig();let payBusy=false;const payLast={};
async function scanProofPayments(){
  if(payBusy||!payNetworks(payCfg).length)return;payBusy=true;
  try{
    await expireOrders(query).catch(()=>{});
    for(const [network,scan] of [['polygon',scanPolygon],['tron',scanTron]]){
      if(!payCfg[network].enabled)continue;
      try{const r=await scan({query,pool,cfg:payCfg});payLast[network]={at:new Date().toISOString(),ok:true,to:r.to,behind:r.behind??null};
        for(const x of r.results||[])if(x.status==='paid'||x.status==='partial')await audit({action:`proof-order-${x.status}`,network,orderId:x.orderId,accountId:x.accountId,plan:x.plan});}
      catch(error){payLast[network]={at:new Date().toISOString(),ok:false,error:String(error.message).slice(0,200)};}
    }
  }finally{payBusy=false;}
}
async function sweepProofBatches(){
  if(!proofReady())return;
  try{
    for(const batch of (await query("SELECT * FROM ieum_proof_batches WHERE status='sent' ORDER BY created_at LIMIT 50")).rows)await confirmBatch({query,call:proofCall(),contract:attestContract(),batch}).catch(()=>{});
    for(const batch of (await query("UPDATE ieum_proof_batches SET status='failed',last_error='보내지 못한 채 시간이 지났습니다.',updated_at=now() WHERE status='pending' AND created_at<now()-interval '5 minutes' RETURNING *")).rows)await refundBatch(query,batch).catch(()=>{});
  }catch{}
}

// 안전거래(IeumEscrow). 서명은 브라우저 웹 지갑이 하고, 서버는 조회와 거래 데이터만 만듭니다.
async function resolveParty(input,label){
  const value=String(input||'').trim();if(!value)return '';
  if(validAddress(value))return value;
  // ieum1 주소는 계약에서 보이는 별칭(0x)으로 바꿉니다(체인 v12부터 계약 호출은 ieum1 서명만).
  if(isPqAddress(value.toLowerCase()))return pqEvmAlias(value.toLowerCase());
  const names=namesContract();
  if(names&&/\.ieum$/i.test(value)){const info=await lookupName(voucherRpcUrl,names,value);if(info.address)return info.address;throw new Error(`${label} 이름(${value})에 연결된 지갑이 없습니다.`);}
  throw new Error(`${label} 지갑 주소(ieum1… 또는 0x…) 또는 .ieum 이름이 올바르지 않습니다.`);
}
async function escrowApi(req,res,url){
  if(req.method!=='GET')return json(res,405,{error:'GET만 지원합니다.'});
  const contract=escrowContract();if(!contract||!voucherRpcUrl)return json(res,200,{enabled:false});
  let [kind,arg='']=url.pathname.slice(12).split('/');const p=k=>String(url.searchParams.get(k)||'').trim();
  try{
    if(kind==='status')return json(res,200,{enabled:true,contract,chainId:21004,arbiter:defaultArbiter()||null,days:DURATION_DAYS});
    if(kind==='deal'){const deal=await getDeal(voucherRpcUrl,contract,arg);return deal?json(res,200,{enabled:true,deal}):json(res,404,{error:'없는 거래 번호예요.'});}
    if(kind==='account'){const pqArg=isPqAddress(String(arg).toLowerCase());if(!validAddress(arg)&&!pqArg)return json(res,400,{error:'올바른 지갑 주소(ieum1… 또는 0x…)를 입력하세요.'});
      if(pqArg)arg=pqEvmAlias(String(arg).toLowerCase());
      const [list,pending]=await Promise.all([dealsOf(voucherRpcUrl,contract,arg),pendingOf(voucherRpcUrl,contract,arg)]);
      return json(res,200,{enabled:true,address:arg,pending,...list});}
    if(kind==='party')return json(res,200,{address:await resolveParty(p('value'),'판매자')});
    if(kind==='tx'){const action=p('action');
      const opts={id:p('id'),days:p('days'),title:p('title'),amount:p('amount'),toSeller:p('toSeller'),more:p('more'),from:p('from')};
      if(action==='create'){opts.seller=await resolveParty(p('seller'),'판매자');if(!opts.seller)throw new Error('판매자 지갑 주소가 올바르지 않습니다.');opts.arbiter=await resolveParty(p('arbiter'),'중재자');}
      return json(res,200,{chainId:21004,tx:buildEscrowTx(contract,action,opts)});}
    return json(res,404,{error:'not found'});
  }catch(error){const user=/올바르지|없습니다|골라|적어|길어|같아요|달라|지원하지|이어야/.test(error.message||'');return json(res,user?400:502,{error:user?error.message:'안전거래 조회에 실패했습니다.'});}
}

// 브라우저 지갑이 이음체인에 연결할 수 있게 허용된 메서드만 노드로 넘기는 공개 RPC입니다.
const PUBLIC_RPC_METHODS=new Set(['eth_chainId','net_version','eth_blockNumber','eth_getBalance','eth_getCode','eth_call','eth_estimateGas','eth_gasPrice','eth_maxPriorityFeePerGas','eth_feeHistory','eth_getTransactionCount','eth_sendRawTransaction','eth_getTransactionReceipt','eth_getTransactionByHash','eth_getBlockByNumber','eth_getBlockByHash','eth_getLogs','eth_syncing','web3_clientVersion','ieum_feeQuote','ieum_sendSignedTransaction']);
const rpcBuckets=new Map();
function rpcAllowed(ip){const now=Date.now(),b=rpcBuckets.get(ip)||{at:now,n:0};if(now-b.at>60000){b.at=now;b.n=0;}b.n++;rpcBuckets.set(ip,b);if(rpcBuckets.size>10000)rpcBuckets.clear();return b.n<=Number(process.env.IEUM_PUBLIC_RPC_PER_MINUTE||300);}
// IP별 하루 횟수 제한. 한도의 3배를 넘기면 WAF 자동 격리 목록에 올린다. DB 오류 때는 막는 쪽으로 처리한다.
async function dailyGate(ip,kind){
  const limit=dailyLimits()[kind],policy=await loadPolicy();
  if(policy.waf?.rules?.[ip]?.active&&policy.waf.rules[ip].type==='allow')return {allowed:true,limit,remaining:limit};
  let r;try{r=await consumeDaily(query,ip,kind,limit);}catch(error){console.error(`일일 제한 확인 실패: ${error.message}`);return {allowed:false,limit,remaining:0};}
  if(r.allowed)return r;
  await audit({action:'waf-daily-limit',ip,kind,count:r.count,limit});
  if(r.quarantine&&!policy.waf?.quarantine?.[ip]){policy.waf.quarantine={...(policy.waf.quarantine||{}),[ip]:quarantineEntry(kind,r.count,Number(policy.waf.blockTtlSeconds)||3600)};await savePolicy(policy);await audit({action:'waf-quarantine',ip,reason:`daily-limit:${kind}`,count:r.count});}
  return r;
}

const faucetReady=()=>faucetEnabled&&faucetWei>0n&&faucetDailyMax>0&&Boolean(payoutWallet.ready&&voucherRpcUrl);

// 웹 지갑 첫 IEUM: 웹 지갑으로 만든 빈 주소에 한 번만, IP당 하루 횟수와 하루 총 건수를 넘지 않게 준다.
async function claimFaucet(target,ip,captchaToken,legacy=''){
  if(!faucetReady())return [403,{error:'첫 IEUM 받기가 아직 열리지 않았어요.'}];
  if(!(await query('SELECT 1 FROM ieum_web_wallets WHERE address=$1',[target])).rowCount)return [400,{error:'이 웹 지갑에서 만든 주소만 받을 수 있어요.'}];
  if((await query('SELECT 1 FROM ieum_faucet_claims WHERE address=ANY($1)',[[target,legacy].filter(Boolean)])).rowCount)return [409,{error:'이 지갑은 이미 첫 IEUM을 받았어요.'}];
  if(walletCaptcha&&!await verifyTurnstile(captchaToken,ip))return [400,{error:'보안 확인을 다시 해 주세요.'}];
  const gate=await dailyGate(ip,'faucet');
  if(!gate.allowed)return [429,{error:`이 네트워크에서는 오늘 더 받을 수 없어요. (하루 ${gate.limit}번)`}];
  const [balance,nonce,freeze]=await Promise.all([rpc(voucherRpcUrl,'eth_getBalance',[target,'latest']).then(r=>BigInt(r.result)),rpc(voucherRpcUrl,'eth_getTransactionCount',[target,'latest']).then(r=>Number(r.result)),rpc(voucherRpcUrl,'ieum_freezeStatus',[target]).then(r=>r.result).catch(()=>null)]);
  if(freeze?.frozen)return [403,{error:'동결된 주소에는 보낼 수 없어요.'}];
  if(balance>0n||nonce>0)return [409,{error:'처음 쓰는 빈 지갑만 받을 수 있어요.'}];
  const run=async()=>{
    const client=await pool.connect(),today=kstDate();let signed;
    try{
      await client.query('SELECT pg_advisory_lock($1)',[210040006]);
      const used=Number((await client.query('SELECT count(*)::int n FROM ieum_faucet_claims WHERE kst_date=$1',[today])).rows[0].n);
      if(used>=faucetDailyMax)throw new Error('오늘 준비된 첫 IEUM이 모두 나갔어요. 내일 다시 와 주세요.');
      try{await client.query("INSERT INTO ieum_faucet_claims(address,ip,kst_date,amount_wei,status) VALUES($1,$2,$3,$4,'paying')",[target,ip.slice(0,64),today,faucetWei.toString()]);}
      catch(error){if(error.code==='23505')throw new Error('이 지갑은 이미 첫 IEUM을 받았어요.');throw error;}
      const nonceNext=await nextPayoutNonce(client,payoutRpc,payoutWallet);
      signed=await payoutWallet.sign({to:target,value:faucetWei,nonce:nonceNext,rpcCall:payoutRpc});
      await client.query('UPDATE ieum_faucet_claims SET payout_nonce=$2,payout_raw_tx=$3,payout_hash=$4,payout_from=$5,updated_at=now() WHERE address=$1',[target,nonceNext,signed.raw,signed.expectedHash,payoutWallet.nonceScope]);
      let returned;
      try{returned=await payoutWallet.submit(payoutRpc,signed.raw);}
      catch(error){
        if(uncertainSend(error)){await client.query("UPDATE ieum_faucet_claims SET status='uncertain',last_error=$2,updated_at=now() WHERE address=$1",[target,String(error.message).slice(0,500)]);throw new Error(`보낸 결과를 확인하지 못했어요. 거래 ${signed.expectedHash}를 확인해 주세요.`);}
        await client.query('DELETE FROM ieum_faucet_claims WHERE address=$1',[target]);throw new Error(`체인이 지급을 거절했어요: ${error.message}`);
      }
      if(!isPayoutHash(returned,signed.raw,signed.expectedHash)){await client.query("UPDATE ieum_faucet_claims SET status='uncertain',last_error='hash mismatch',updated_at=now() WHERE address=$1",[target]);throw new Error('노드가 돌려준 거래 해시가 예상과 달라요.');}
      await client.query("UPDATE ieum_faucet_claims SET status='sent',updated_at=now() WHERE address=$1",[target]);
      await audit({action:'faucet-sent',ip,address:target,txHash:signed.expectedHash,nonce:nonceNext,amount:formatVoucherAmount(faucetWei)});
      return [200,{ok:true,amount:formatVoucherAmount(faucetWei),txHash:signed.expectedHash}];
    }finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();}
  };
  const payout=voucherPayout.then(run,run);voucherPayout=payout.catch(()=>{});return payout;
}

// Threads 댓글 이벤트(1.0.0.96): 내 게시물 댓글의 주소로 한 번 지급합니다.
const threadsCfg=threadsGiveawayConfig();
const threadsWei=(()=>{try{const v=parseVoucherAmount(threadsCfg.amount);return v>0n&&v<=10n**18n?v:0n;}catch{return 0n;}})();
const threadsState={busy:false,lastRun:null,lastError:null,tokenSource:null,preview:null,stats:{}};
async function threadsToken(){
  const row=(await query('SELECT token,refreshed_at FROM ieum_threads_token WHERE id=1').catch(()=>({rows:[]}))).rows[0];
  if(row?.token){threadsState.tokenSource='db';return row;}
  threadsState.tokenSource=threadsCfg.envToken?'env':null;
  return threadsCfg.envToken?{token:threadsCfg.envToken,refreshed_at:null}:null;
}
async function threadsMaybeRefresh(current){
  if(current.refreshed_at&&Date.now()-new Date(current.refreshed_at).getTime()<REFRESH_EVERY_MS)return current.token;
  try{
    const r=await refreshToken(current.token);
    await query(`INSERT INTO ieum_threads_token(id,token,refreshed_at,expires_at) VALUES(1,$1,now(),now()+($2||' seconds')::interval)
      ON CONFLICT(id) DO UPDATE SET token=EXCLUDED.token,refreshed_at=now(),expires_at=EXCLUDED.expires_at`,[r.token,String(r.expiresIn||0)]);
    await audit({action:'threads-token-refreshed'});return r.token;
  }catch(error){await audit({action:'threads-token-refresh-failed',error:String(error.message).slice(0,200)});return current.token;}
}
async function payThreadsClaim(mediaId,claim){
  const run=async()=>{
    const client=await pool.connect();let signed;
    try{
      await client.query('SELECT pg_advisory_lock($1)',[210040006]);
      try{await client.query("INSERT INTO ieum_threads_claims(media_id,reply_id,username,address,amount_wei,status) VALUES($1,$2,$3,$4,$5,'paying')",[mediaId,claim.replyId,claim.username,claim.address,threadsWei.toString()]);}
      catch(error){if(error.code==='23505')return null;throw error;}
      const freeze=await rpc(voucherRpcUrl,'ieum_freezeStatus',[claim.address]).then(r=>r.result).catch(()=>null);
      if(freeze?.frozen){await client.query("UPDATE ieum_threads_claims SET status='rejected',last_error='frozen',updated_at=now() WHERE reply_id=$1",[claim.replyId]);return null;}
      const nonceNext=await nextPayoutNonce(client,payoutRpc,payoutWallet);
      signed=await payoutWallet.sign({to:claim.address,value:threadsWei,nonce:nonceNext,rpcCall:payoutRpc});
      await client.query('UPDATE ieum_threads_claims SET payout_nonce=$2,payout_raw_tx=$3,payout_hash=$4,payout_from=$5,updated_at=now() WHERE reply_id=$1',[claim.replyId,nonceNext,signed.raw,signed.expectedHash,payoutWallet.nonceScope]);
      let returned;
      try{returned=await payoutWallet.submit(payoutRpc,signed.raw);}
      catch(error){
        if(uncertainSend(error)){await client.query("UPDATE ieum_threads_claims SET status='uncertain',last_error=$2,updated_at=now() WHERE reply_id=$1",[claim.replyId,String(error.message).slice(0,500)]);return null;}
        await client.query("UPDATE ieum_threads_claims SET status='failed',last_error=$2,updated_at=now() WHERE reply_id=$1",[claim.replyId,String(error.message).slice(0,500)]);return null;
      }
      if(!isPayoutHash(returned,signed.raw,signed.expectedHash)){await client.query("UPDATE ieum_threads_claims SET status='uncertain',last_error='hash mismatch',updated_at=now() WHERE reply_id=$1",[claim.replyId]);return null;}
      await client.query("UPDATE ieum_threads_claims SET status='sent',updated_at=now() WHERE reply_id=$1",[claim.replyId]);
      await audit({action:'threads-giveaway-sent',mediaId,username:claim.username,address:claim.address,txHash:signed.expectedHash});
      return {txHash:signed.expectedHash};
    }finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();}
  };
  const payout=voucherPayout.then(run,run);voucherPayout=payout.catch(()=>{});return payout;
}
async function runThreadsGiveaway(){
  if(!threadsCfg.enabled||threadsState.busy||threadsWei===0n||!(payoutWallet.ready&&voucherRpcUrl))return;
  threadsState.busy=true;
  try{
    const current=await threadsToken();if(!current){threadsState.lastError='토큰 없음(THREADS_ACCESS_TOKEN)';return;}
    const token=await threadsMaybeRefresh(current);
    const events=(await query('SELECT media_id,cap FROM ieum_threads_events WHERE enabled ORDER BY created_at')).rows;
    for(const ev of events){
      try{
        const replies=await fetchReplies(token,ev.media_id);
        const taken=(await query('SELECT reply_id,username,address,media_id FROM ieum_threads_claims')).rows;
        const used=taken.filter(t=>t.media_id===ev.media_id).length;
        const cap=Math.min(ev.cap,threadsCfg.cap);
        const stats={};
        const plan=planClaims(replies,{account:threadsCfg.account,remaining:Math.max(0,cap-used),
          taken:{usernames:new Set(taken.map(t=>t.username)),addresses:new Set(taken.map(t=>t.address)),replyIds:new Set(taken.map(t=>t.reply_id))}},stats);
        threadsState.stats[ev.media_id]={...stats,comments:replies.length,at:new Date().toISOString()};
        if(threadsCfg.dryRun){threadsState.preview={mediaId:ev.media_id,comments:replies.length,stats,wouldPay:plan,
          sampleReply:replyText(formatVoucherAmount(threadsWei),'0x'+'0'.repeat(64))};continue;}
        for(const claim of plan){
          const paid=await payThreadsClaim(ev.media_id,claim);
          if(paid?.txHash&&threadsCfg.reply){
            const today=Number((await query("SELECT count(*)::int n FROM ieum_threads_claims WHERE replied_at>=date_trunc('day',now() AT TIME ZONE 'Asia/Seoul') AT TIME ZONE 'Asia/Seoul'")).rows[0].n);
            if(today>=threadsCfg.replyPerDay)continue;
            try{await postReply(token,claim.replyId,replyText(formatVoucherAmount(threadsWei),paid.txHash));await query('UPDATE ieum_threads_claims SET replied=true,replied_at=now() WHERE reply_id=$1',[claim.replyId]);}
            catch(error){await query('UPDATE ieum_threads_claims SET last_error=$2 WHERE reply_id=$1',[claim.replyId,String(error.message).slice(0,300)]);}
          }
        }
        await query('UPDATE ieum_threads_events SET last_checked_at=now(),last_error=NULL WHERE media_id=$1',[ev.media_id]);
      }catch(error){await query('UPDATE ieum_threads_events SET last_checked_at=now(),last_error=$2 WHERE media_id=$1',[ev.media_id,String(error.message).slice(0,300)]);}
    }
    threadsState.lastRun=new Date().toISOString();threadsState.lastError=null;
  }catch(error){threadsState.lastError=String(error.message).slice(0,300);}
  finally{threadsState.busy=false;}
}
// ---------- 첫 외부 노드 이벤트 ----------
const nodeEventCfg=nodeEventConfig();
const nodeEventState={busy:false,lastRunAt:null,lastError:null,candidates:0};
async function snapshotNodeAccruals(){
  const overview=(await rpc(voucherRpcUrl,'ieum_accrualOverview',[])).result;
  const today=kstDate();
  for(const row of (overview?.top||[]).slice(0,200)){
    const address=String(row.address||'').toLowerCase();if(!isPayoutRecipient(address))continue;
    await query(`INSERT INTO ieum_node_event_snapshots(address,kst_date,locked_wei) VALUES($1,$2,$3)
      ON CONFLICT(address,kst_date) DO UPDATE SET locked_wei=greatest(ieum_node_event_snapshots.locked_wei,EXCLUDED.locked_wei),updated_at=now()`,[address,today,String(row.amount)]);
  }
}
async function nodeEventCandidates(){
  const rows=(await query(`SELECT s.address,s.kst_date::text AS day,s.locked_wei::text AS locked,
      coalesce((SELECT sum(c.amount_wei) FROM ieum_accrual_checkins c WHERE c.address=s.address AND c.kst_date=s.kst_date AND c.status IN ('sent','confirmed')),0)::text AS web,
      EXISTS(SELECT 1 FROM ieum_node_event_claims x WHERE x.address=s.address) AS claimed
    FROM ieum_node_event_snapshots s WHERE s.kst_date>=current_date-90 ORDER BY s.address,s.kst_date`)).rows;
  const by=new Map();
  for(const r of rows){if(!by.has(r.address))by.set(r.address,{address:r.address,claimed:r.claimed,rows:[]});by.get(r.address).rows.push({day:r.day,locked:BigInt(r.locked),web:BigInt(r.web)});}
  return [...by.values()].map(c=>({address:c.address,claimed:c.claimed,days:nodeAccrualDays(c.rows)}));
}
const NODE_EVENT_ACTIVE="SELECT count(*)::int n FROM ieum_node_event_claims WHERE status IN ('paying','sent','confirmed','uncertain')";
async function payNodeEvent(winner){
  const run=async()=>{
    const client=await pool.connect();let signed;
    try{
      await client.query('SELECT pg_advisory_lock($1)',[210040006]);
      if(Number((await client.query(NODE_EVENT_ACTIVE)).rows[0].n)>=nodeEventCfg.cap)return null;
      try{await client.query("INSERT INTO ieum_node_event_claims(address,amount_wei,node_days,status) VALUES($1,$2,$3,'paying')",[winner.address,nodeEventCfg.amountWei.toString(),winner.days]);}
      catch(error){if(error.code==='23505')return null;throw error;}
      const freeze=await rpc(voucherRpcUrl,'ieum_freezeStatus',[winner.address]).then(r=>r.result).catch(()=>null);
      if(freeze?.frozen){await client.query("UPDATE ieum_node_event_claims SET status='rejected',last_error='frozen',updated_at=now() WHERE address=$1",[winner.address]);return null;}
      const nonceNext=await nextPayoutNonce(client,payoutRpc,payoutWallet);
      signed=await payoutWallet.sign({to:winner.address,value:nodeEventCfg.amountWei,nonce:nonceNext,rpcCall:payoutRpc});
      await client.query('UPDATE ieum_node_event_claims SET payout_nonce=$2,payout_raw_tx=$3,payout_hash=$4,payout_from=$5,updated_at=now() WHERE address=$1',[winner.address,nonceNext,signed.raw,signed.expectedHash,payoutWallet.nonceScope]);
      let returned;
      try{returned=await payoutWallet.submit(payoutRpc,signed.raw);}
      catch(error){
        await client.query('UPDATE ieum_node_event_claims SET status=$2,last_error=$3,updated_at=now() WHERE address=$1',[winner.address,uncertainSend(error)?'uncertain':'failed',String(error.message).slice(0,500)]);return null;
      }
      if(!isPayoutHash(returned,signed.raw,signed.expectedHash)){await client.query("UPDATE ieum_node_event_claims SET status='uncertain',last_error='hash mismatch',updated_at=now() WHERE address=$1",[winner.address]);return null;}
      await client.query("UPDATE ieum_node_event_claims SET status='sent',updated_at=now() WHERE address=$1",[winner.address]);
      await audit({action:'node-event-sent',address:winner.address,days:winner.days,txHash:signed.expectedHash});
      return {txHash:signed.expectedHash};
    }finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();}
  };
  const payout=voucherPayout.then(run,run);voucherPayout=payout.catch(()=>{});return payout;
}
async function runNodeEvent(){
  if(!nodeEventCfg.enabled||nodeEventState.busy||!voucherRpcUrl)return;
  nodeEventState.busy=true;
  try{
    await snapshotNodeAccruals();
    const candidates=await nodeEventCandidates();nodeEventState.candidates=candidates.filter(c=>c.days>0).length;
    const paid=Number((await query(NODE_EVENT_ACTIVE)).rows[0].n);
    const exclude=new Set([payoutWallet.address,FOUNDATION_ADDRESS].filter(Boolean).map(a=>String(a).toLowerCase()));
    const winners=pickWinners(candidates,{requiredDays:nodeEventCfg.requiredDays,cap:nodeEventCfg.cap,paid,exclude});
    if(!nodeEventCfg.dryRun&&nodeEventCfg.amountWei>0n&&payoutWallet.ready)for(const w of winners)await payNodeEvent(w);
    nodeEventState.lastError=null;
  }catch(error){nodeEventState.lastError=String(error.message||error).slice(0,300);}
  finally{nodeEventState.lastRunAt=new Date().toISOString();nodeEventState.busy=false;}
}
async function nodeEventStatus({admin=false}={}){
  const paid=Number((await query(NODE_EVENT_ACTIVE).catch(()=>({rows:[{n:0}]}))).rows[0].n);
  const base={enabled:nodeEventCfg.enabled,amount:formatVoucherAmount(nodeEventCfg.amountWei),cap:nodeEventCfg.cap,requiredDays:nodeEventCfg.requiredDays,paid,remaining:Math.max(0,nodeEventCfg.cap-paid),candidates:nodeEventState.candidates};
  if(!admin)return base;
  const claims=(await query('SELECT address,node_days,status,payout_hash,last_error,created_at FROM ieum_node_event_claims ORDER BY created_at DESC LIMIT 100').catch(()=>({rows:[]}))).rows;
  const ranking=(await nodeEventCandidates().catch(()=>[])).filter(c=>c.days>0).sort((a,b)=>b.days-a.days).slice(0,50);
  return {...base,dryRun:nodeEventCfg.dryRun,ready:Boolean(payoutWallet.ready),state:nodeEventState,claims,ranking};
}
async function threadsGiveawayStatus(){
  const events=(await query(`SELECT e.media_id,e.label,e.enabled,e.cap,e.permalink,e.last_checked_at,e.last_error,
    count(c.id) FILTER (WHERE c.status='sent')::int sent,count(c.id)::int claims
    FROM ieum_threads_events e LEFT JOIN ieum_threads_claims c ON c.media_id=e.media_id GROUP BY e.media_id ORDER BY e.created_at DESC`)).rows;
  const byStatus=Object.fromEntries((await query('SELECT status,count(*)::int n FROM ieum_threads_claims GROUP BY status')).rows.map(r=>[r.status,r.n]));
  const replied=Number((await query('SELECT count(*)::int n FROM ieum_threads_claims WHERE replied')).rows[0].n);
  return {enabled:threadsCfg.enabled,ready:threadsWei>0n&&Boolean(payoutWallet.ready),amount:formatVoucherAmount(threadsWei),cap:threadsCfg.cap,
    replyPerDay:threadsCfg.replyPerDay,report:{byStatus,replied,skippedLastRun:threadsState.stats},
    reply:threadsCfg.reply,dryRun:threadsCfg.dryRun,preview:threadsCfg.dryRun?threadsState.preview||null:undefined,lastRun:threadsState.lastRun,lastError:threadsState.lastError,tokenSource:threadsState.tokenSource,events};
}

async function walletApi(req,res,url){
  if(req.method==='GET'&&url.pathname==='/api/wallet/config'){const l=dailyLimits();return json(res,200,{chainId:21004,rpcUrl:'/rpc',limits:{walletCreatePerDay:l['wallet-create'],sendPerDay:l['rpc-send']},faucet:{enabled:faucetReady(),amount:formatVoucherAmount(faucetWei),perIpDay:l.faucet},turnstileSiteKey:walletCaptcha?turnstileSiteKey:''});}
  if(req.method!=='POST'||!['/api/wallet/register','/api/wallet/faucet'].includes(url.pathname))return json(res,404,{error:'Not found'});
  if(!sameOrigin(req))return json(res,403,{error:'허용되지 않은 Origin입니다.'});
  const input=await readJson(req),address=String(input.address||'').trim().toLowerCase(),legacy=String(input.legacy||'').trim().toLowerCase(),ip=requestIp(req);
  if(!isPayoutRecipient(address))return json(res,400,{error:'올바른 지갑 주소가 아닙니다.'});
  if(legacy&&!(validAddress(legacy)&&isPqAddress(address)))return json(res,400,{error:'예전 0x 주소가 올바르지 않습니다.'});
  if(url.pathname==='/api/wallet/faucet'){try{const [code,body]=await claimFaucet(address,ip,input.captchaToken,legacy);return json(res,code,body);}catch(error){return json(res,400,{error:error.message});}}
  if((await query('SELECT 1 FROM ieum_web_wallets WHERE address=$1',[address])).rowCount)return json(res,200,{ok:true,existing:true});
  // 예전(0x) 웹 지갑이 같은 복구 문구의 ieum1 주소를 등록할 때는 새 지갑이 아니므로 하루 한도·보안 확인을 쓰지 않는다.
  if(legacy&&(await query('SELECT 1 FROM ieum_web_wallets WHERE address=$1',[legacy])).rowCount){await query('INSERT INTO ieum_web_wallets(address,created_ip) VALUES($1,$2) ON CONFLICT DO NOTHING',[address,ip.slice(0,64)]);await audit({action:'web-wallet-pq-linked',ip,address,legacy});return json(res,201,{ok:true,linked:true});}
  if(walletCaptcha&&!await verifyTurnstile(input.captchaToken,ip))return json(res,400,{error:'보안 확인을 다시 해 주세요.'});
  const gate=await dailyGate(ip,'wallet-create');
  if(!gate.allowed)return json(res,429,{error:`이 네트워크에서는 오늘 지갑을 더 만들 수 없어요. (하루 ${gate.limit}개)`});
  await query('INSERT INTO ieum_web_wallets(address,created_ip) VALUES($1,$2) ON CONFLICT DO NOTHING',[address,ip.slice(0,64)]);
  await audit({action:'web-wallet-created',ip,address});
  return json(res,201,{ok:true,remaining:gate.remaining});
}

const simGuard=createSimGuard();
// ---- 계약·증거 보관(1.0.0.78) ----
// 파일은 받지 않는다. 서명 링크는 메일로만 보내며 만든 사람에게도 보여 주지 않는다(다른 사람이 대신 서명하지 못하게).
const PUBLIC_ORIGIN=process.env.IEUM_PUBLIC_ORIGIN||'https://iem.aah.name';
const contractMailer=alertMailer||(process.env.IEUM_CONTRACT_MAIL_DEV==='1'?{sendMail:async m=>{console.log(`[dev-mail] ${m.to} ${m.subject} attach=${(m.attachments||[]).map(a=>`${a.filename}:${a.content.length}`).join(',')||'-'}\n${m.text}`);if(m.html)await writeFile('/tmp/ieum-dev-mail.html',m.html).catch(()=>{});}}:null);
async function sendMails(list){for(const m of list){try{await contractMailer?.sendMail(m);}catch(error){console.error('계약 메일 실패',error.message);}}}
// 모두 서명하면: 계약서 지문과 서명 기록 지문을 한 묶음으로 공증하고(2건), 모두에게 완료 메일을 보낸다.
async function completeContract(contractId){
  const c=(await query('SELECT * FROM ieum_contracts WHERE id=$1',[contractId])).rows[0];if(!c||c.status!=='completed'||c.batch_id)return;
  const account=(await query('SELECT * FROM ieum_proof_accounts WHERE id=$1',[c.account_id])).rows[0];
  try{
    const client=await pool.connect();let batch;
    try{batch=await reserveBatch(client,account,[{hash:c.doc_hash,label:`계약서: ${c.title}`.slice(0,120)},{hash:c.manifest_hash,label:`서명 기록: ${c.title}`.slice(0,120)}]);}finally{client.release();}
    await query('UPDATE ieum_contracts SET batch_id=$2 WHERE id=$1',[c.id,batch.id]);
    if(proofReady())await submitBatch({pool,call:proofCall(),wallet:proofWallet,contract:attestContract(),batchId:batch.id,pqEvmGas,signPqEvm,pqEvmAlias}).catch(e=>console.error('계약 공증 전송 실패',e.message));
  }catch(error){console.error('계약 공증 실패',error.message);}
  const signers=(await query('SELECT email FROM ieum_contract_signers WHERE contract_id=$1',[c.id])).rows;
  await sendMails(signers.filter(s=>s.email).map(s=>completedMail({contract:c,to:s.email,origin:PUBLIC_ORIGIN})));
}
async function contractAccountApi(req,res,account,tail){
  try{
    if(req.method==='GET'&&tail==='/contracts')return json(res,200,{contracts:await listContracts(query,account.id)});
    if(req.method==='POST'&&tail==='/contracts'){
      if(!proofKeyAllowed(`contract:${account.id}`,10))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
      if(!contractMailer)return json(res,503,{error:'지금은 서명 요청 메일을 보낼 수 없어요. 잠시 후 다시 시도해 주세요.'});
      const input=await readJson(req,15_000_000),attachment=mailAttachment(input.attachment,input.docHash),{contract,tokens}=await createContract(pool,account,input);
      const creator=contract.signers.find(s=>s.creator)?.name||'';
      await sendMails(tokens.map(t=>inviteMail({contract:{...contract,doc_name:contract.docName},signer:t,token:t.token,origin:PUBLIC_ORIGIN,creatorName:creator,attachment})));
      await audit({action:'contract-created',accountId:account.id,contractId:contract.id,signers:tokens.length});
      return json(res,201,{contract});
    }
    let m=tail.match(/^\/contracts\/([0-9a-f-]{36})\/(sign|cancel|remind)$/i);
    if(req.method==='POST'&&m){
      if(m[2]==='cancel'){await cancelContract(query,account.id,m[1]);await audit({action:'contract-cancelled',accountId:account.id,contractId:m[1]});return json(res,200,{ok:true});}
      if(m[2]==='remind'){const input=await readJson(req,15_000_000);
        const doc=(await query('SELECT doc_hash FROM ieum_contracts WHERE id=$1 AND account_id=$2',[m[1],account.id])).rows[0];
        const attachment=doc?mailAttachment(input.attachment,doc.doc_hash):null,{contract,tokens}=await reissueTokens(query,account.id,m[1]);
        const creator=(await query('SELECT coalesce(signed_name,name) n FROM ieum_contract_signers WHERE contract_id=$1 AND is_creator',[m[1]])).rows[0]?.n||'';
        await sendMails(tokens.map(t=>inviteMail({contract,signer:t,token:t.token,origin:PUBLIC_ORIGIN,creatorName:creator,attachment})));return json(res,200,{sent:tokens.length});}
      const input=await readJson(req,120_000);const r=await signAsCreator(pool,account.id,m[1],{...input,ip:requestIp(req),ua:req.headers['user-agent']});
      await audit({action:'contract-signed',contractId:m[1],creator:true});if(r.completed)completeContract(r.contractId).catch(()=>{});
      return json(res,200,r);
    }
    if(req.method==='GET'&&tail==='/vault')return json(res,200,{folders:await listFolders(query,account.id)});
    if(req.method==='POST'&&tail==='/vault'){const input=await readJson(req);return json(res,201,{folder:await createFolder(query,account.id,input.name)});}
    m=tail.match(/^\/vault\/([0-9a-f-]{36})\/items$/i);
    if(req.method==='POST'&&m){
      const folder=(await query('SELECT id FROM ieum_vault_folders WHERE id=$1 AND account_id=$2',[m[1],account.id])).rows[0];if(!folder)return json(res,404,{error:'없는 보관함이에요.'});
      const items=vaultItems((await readJson(req,200_000)).items);
      const batch=await notarizeFor(account,{hashes:items.map(i=>({hash:i.hash,label:i.label}))});
      await addVaultItems(query,folder.id,items,batch.id);
      return json(res,201,{batch});
    }
    return json(res,404,{error:'not found'});
  }catch(error){return json(res,error.status||400,{error:error.message});}
}
async function contractPublicApi(req,res,url){
  try{
    let m=url.pathname.match(/^\/api\/contract-sign\/([A-Za-z0-9_-]{43})$/);
    if(m&&req.method==='GET'){const v=await signView(query,m[1]);return v?json(res,200,v):json(res,404,{error:'없거나 만료된 서명 링크예요. 보낸 사람에게 다시 요청해 주세요.'});}
    if(m&&req.method==='POST'){
      if(!proofKeyAllowed(`sign:${requestIp(req)}`,10))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
      const input=await readJson(req,120_000);const r=await signByToken(pool,m[1],{...input,ip:requestIp(req),ua:req.headers['user-agent']});
      await audit({action:'contract-signed',contractId:r.contractId});if(r.completed)completeContract(r.contractId).catch(()=>{});
      return json(res,200,r);
    }
    m=url.pathname.match(/^\/api\/contract\/([A-Za-z0-9_-]{16})$/);
    if(m&&req.method==='GET'){const v=await publicContract(query,m[1]);if(!v)return json(res,404,{error:'없는 계약이에요.'});
      // 완료 PDF의 서명 확인서에 넣을 증명서 QR(PNG data URL)
      const certUrl=`${PUBLIC_ORIGIN}/contract/${v.publicId}`;return json(res,200,{...v,certUrl,qr:await QRCode.toDataURL(certUrl,{margin:1,width:240,errorCorrectionLevel:'M'})});}
    m=url.pathname.match(/^\/api\/vault\/([A-Za-z0-9_-]{16})$/);
    if(m&&req.method==='GET'){const v=await publicFolder(query,m[1]);return v?json(res,200,v):json(res,404,{error:'없는 보관함이에요.'});}
    return json(res,404,{error:'not found'});
  }catch(error){return json(res,error.status||400,{error:error.message});}
}

// ---- 계약 배포 검토(1.0.0.74) ----
// 판정은 노드 시뮬레이션(eth_call·eth_estimateGas)을 쓰므로 시뮬레이션 보호 장치(동시 개수·IP 한도)를 같이 쓴다.
let trustedSources=null;
async function templateSources(){
  if(trustedSources)return trustedSources;const set=new Set();
  for(const n of ['IeumToken.sol','IeumBadge.sol','GameItems.sol','Escrow.sol','MatchEscrow.sol','ScriptPiggy.ieum','ScriptCoin.ieum','ScriptTemplates.ieum','ScriptEscrow.ieum'])
    try{set.add((await readFile(join(root,'contracts/templates',n),'utf8')).replace(/\r\n/g,'\n').trim());}catch{}
  return trustedSources=set;
}
async function guardedAssess(input,ip){
  if(!simGuard.allowIp(ip))throw Object.assign(new Error('검사 요청이 너무 많습니다. 잠시 후 다시 시도하세요.'),{status:429});
  const release=await simGuard.acquire();if(!release)throw Object.assign(new Error('검사 요청이 몰려 있습니다. 잠시 후 다시 시도하세요.'),{status:429});
  try{return await assess({call:proofCall(),query,parse:ieumParse,trusted:await templateSources(),...input});}finally{release();}
}
// 양자 위험 공유 카드(1.0.0.76): /og/quantum-<위험도>-<언어>.png. 16장뿐이라 처음 그린 뒤 메모리에 둔다.
const shareCards=new Map();
async function shareCardRoute(req,res,url){
  const m=url.pathname.match(/^\/og\/quantum-(high|medium|low|none)-(ko|en|ja|zh)\.png$/);
  if(!m||!['GET','HEAD'].includes(req.method)){res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});return res.end('not found');}
  let png=shareCards.get(m[0]);
  if(!png){png=await sharp(Buffer.from(shareCardSvg({risk:m[1],lang:m[2],fonts:{regular:trialFont,bold:trialBoldFont}}))).png().toBuffer();shareCards.set(m[0],png);}
  res.writeHead(200,{'content-type':'image/png','cache-control':'public, max-age=86400','content-length':png.length,'x-content-type-options':'nosniff'});
  return res.end(req.method==='HEAD'?undefined:png);
}
async function reviewAssessApi(req,res,url){
  if(req.method!=='POST')return json(res,405,{error:'POST만 받습니다.'});
  try{
    const input=await readJson(req,600_000),check=url.pathname.endsWith('/check');
    const from=/^0x[0-9a-f]{40}$/i.test(String(input.from||''))?String(input.from):isPqAddress(String(input.from||''))?pqEvmAlias(String(input.from)):undefined;
    const r=await guardedAssess({data:input.data,from,...(check?{}:{source:String(input.source||'').slice(0,200_000),lang:input.lang==='ieum'?'ieum':'solidity'})},requestIp(req));
    return json(res,200,r);
  }catch(error){return json(res,error.status||400,{error:error.message});}
}
async function reviewAccountApi(req,res,account,tail){
  try{
    if(req.method==='GET'&&tail==='/reviews')return json(res,200,{reviews:await listReviews(query,account.id)});
    if(req.method==='POST'&&tail==='/reviews'){
      if(!proofKeyAllowed(`review:${account.id}`,10))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
      const input=await readJson(req,600_000);const lang=input.lang==='ieum'?'ieum':'solidity';
      const from=isPqAddress(String(input.from||''))?pqEvmAlias(String(input.from)):/^0x[0-9a-f]{40}$/i.test(String(input.from||''))?String(input.from):undefined;
      const v=await guardedAssess({data:input.deployData||input.bytecode,from,source:String(input.source||'').slice(0,200_000),lang},requestIp(req));
      if(v.verdict==='ok')return json(res,400,{error:v.approved?'이미 승인된 코드예요. 바로 배포할 수 있어요.':'검토가 필요 없는 계약이에요. 바로 배포할 수 있어요.'});
      if(v.verdict==='fail')return json(res,400,{error:`검토로도 배포할 수 없어요: ${v.reasons.map(r=>r.title).join(', ')}`,reasons:v.reasons});
      const review=await createReview(query,account,{bytecode:input.bytecode,source:input.source,lang,name:input.name,deployer:from,reasons:v.reasons});
      await audit({action:'contract-review-requested',accountId:account.id,reviewId:review.id,codeHash:review.codeHash});
      return json(res,201,{review});
    }
    const m=tail.match(/^\/reviews\/([0-9a-f-]{36})\/pay$/i);
    if(req.method==='POST'&&m){
      if(!proofKeyAllowed(`order:${account.id}`,10))return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});
      const input=await readJson(req);
      const r=await createReviewOrder(pool,account,{reviewId:m[1],kind:input.kind==='advice'?'advice':'review',network:String(input.payWith||input.network||'')},payCfg);
      await audit({action:'contract-review-order',accountId:account.id,reviewId:m[1],kind:input.kind,orderId:r.order?.id,paid:r.paid});
      return json(res,r.paid?200:201,r);
    }
    return json(res,404,{error:'not found'});
  }catch(error){return json(res,error.status||400,{error:error.message,...(error.reasons?{reasons:error.reasons}:{})});}
}
// /rpc로 들어온 ieum1 계약 배포(PqEvm, to 비어 있음)는 판정이 ok일 때만 노드로 보낸다.
async function deployGate(params,ip){
  const tx=Array.isArray(params)?params[0]:null;
  if(!tx||tx.action?.type!=='pq_evm'||String(tx.to||'')!=='')return null;
  let v;try{v=await guardedAssess({data:tx.action.data,from:isPqAddress(String(tx.from||''))?pqEvmAlias(String(tx.from)):undefined},ip);}
  catch(error){return error.status===429?error.message:'계약 검사를 하지 못했어요. 잠시 후 다시 시도하세요.';}
  if(v.verdict==='ok')return null;
  return v.verdict==='fail'?`배포할 수 없는 계약이에요: ${v.reasons.map(r=>r.title).join(', ')}`:`검토가 필요한 계약이에요(${v.reasons.map(r=>r.title).join(', ')}). 개발 놀이터 https://iem.aah.name/dev 에서 검토를 요청해 주세요.`;
}

async function publicRpc(req,res){
  const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'content-type'};
  if(req.method==='OPTIONS'){res.writeHead(204,cors);return res.end();}
  const send=(code,body)=>{res.writeHead(code,{...cors,'content-type':'application/json'});res.end(JSON.stringify(body));};
  if(req.method!=='POST')return send(405,{error:'POST only'});
  if(!voucherRpcUrl)return send(503,{error:'rpc unavailable'});
  if(!rpcAllowed(requestIp(req)))return send(429,{jsonrpc:'2.0',id:null,error:{code:-32005,message:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'}});
  let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>131072)return send(413,{error:'too large'});}
  let body;try{body=JSON.parse(raw);}catch{return send(400,{jsonrpc:'2.0',id:null,error:{code:-32700,message:'parse error'}});}
  const batch=Array.isArray(body)?body:[body];if(!batch.length||batch.length>20)return send(400,{error:'batch 1~20'});
  if(batch.filter(item=>SIM_METHODS.has(item?.method)).length>simGuard.cfg.perBatch)return send(400,{jsonrpc:'2.0',id:null,error:{code:-32600,message:`한 번에 보낼 수 있는 시뮬레이션은 ${simGuard.cfg.perBatch}개까지입니다.`}});
  const out=await Promise.all(batch.map(async item=>{const id=item?.id??null;
    if(!PUBLIC_RPC_METHODS.has(item?.method))return {jsonrpc:'2.0',id,error:{code:-32601,message:'허용되지 않은 메서드입니다.'}};
    if(SIM_METHODS.has(item.method)){
      if(!simGuard.allowIp(requestIp(req)))return {jsonrpc:'2.0',id,error:{code:-32005,message:'시뮬레이션 요청이 너무 많습니다. 잠시 후 다시 시도하세요.'}};
      const release=await simGuard.acquire();
      if(!release)return {jsonrpc:'2.0',id,error:{code:-32005,message:'시뮬레이션 요청이 몰려 있습니다. 잠시 후 다시 시도하세요.'}};
      try{return {jsonrpc:'2.0',id,result:(await rpc(voucherRpcUrl,item.method,capGas(item.params,simGuard.cfg.gas),15000)).result};}
      catch(error){return {jsonrpc:'2.0',id,error:{code:-32000,message:String(error.message||error).slice(0,300)}};}
      finally{release();}
    }
    if(['eth_sendRawTransaction','ieum_sendSignedTransaction'].includes(item.method)){const gate=await dailyGate(requestIp(req),'rpc-send');if(!gate.allowed)return {jsonrpc:'2.0',id,error:{code:-32005,message:`오늘 이 네트워크에서 보낼 수 있는 거래 수(${gate.limit}건)를 넘었어요.`}};}
    if(item.method==='ieum_sendSignedTransaction'){const blocked=await deployGate(item.params,requestIp(req));if(blocked)return {jsonrpc:'2.0',id,error:{code:-32003,message:blocked}};}
    try{return {jsonrpc:'2.0',id,result:(await rpc(voucherRpcUrl,item.method,Array.isArray(item.params)?item.params:[],15000)).result};}
    catch(error){return {jsonrpc:'2.0',id,error:{code:-32000,message:String(error.message||error).slice(0,300)}};}}));
  return send(200,Array.isArray(body)?out:out[0]);
}

async function rewardApi(req,res,url){
  if(!sameOrigin(req))return json(res,403,{error:'허용되지 않은 Origin입니다.'});
  if(req.method==='GET'&&url.pathname==='/api/rewards/accrual'){const address=normalizeRecipient(url.searchParams.get('address'));if(!isPayoutRecipient(address))return json(res,400,{error:'0x 또는 ieum1로 시작하는 올바른 지갑 주소를 입력하세요.'});return json(res,200,{...await chainAccountView(address),checkin:{enabled:checkinEnabled(),amount:formatVoucherAmount(checkinAccrualWei),streakBonus:formatVoucherAmount(checkinStreakBonusWei),webDailyCap:formatVoucherAmount(webAccrualDailyCapWei)}});}
  const user=aahUser(req);if(!user)return json(res,401,{error:'AAH 로그인이 필요합니다.'});
  if(req.method==='GET'&&url.pathname==='/api/rewards/checkin/me'){const identity=String(user.email||user.username||user.sub);await confirmCheckins(identity);const rows=(await query('SELECT kst_date::text,address,amount_wei::text,status,payout_hash,created_at FROM ieum_accrual_checkins WHERE user_id=$1 ORDER BY kst_date DESC LIMIT 30',[identity])).rows;return json(res,200,{today:kstDate(),items:rows.map(row=>({date:row.kst_date,address:row.address,amount:formatVoucherAmount(row.amount_wei),status:row.status,txHash:row.payout_hash,createdAt:row.created_at}))});}
  if(req.method==='POST'&&url.pathname==='/api/rewards/checkin'){const input=await readJson(req);return json(res,200,await payCheckin(String(user.email||user.username||user.sub),String(input.address||'').trim(),requestIp(req)));}
  if(req.method==='POST'&&url.pathname==='/api/rewards/sns-claims'){
    if(!String(req.headers['content-type']||'').startsWith('application/json'))return json(res,415,{error:'application/json만 허용합니다.'});
    const policy=await loadPolicy(),identity=String(user.email||user.username||user.sub);let claim=sanitizeSnsClaim(await readJson(req),{userId:identity,ip:requestIp(req)});assertSnsClaimUnique(claim,policy.snsClaims||[]);claim=await verifySnsClaim(claim);
    policy.snsClaims=[...(policy.snsClaims||[]),claim].slice(-10000);await savePolicy(policy);await audit({action:'sns-claim-submitted',ip:requestIp(req),claimId:claim.id,userId:identity,address:claim.address,platform:claim.platform});return json(res,201,{claim,notice:'계정당 1회 신청되었습니다. SNS API 자동 확인 또는 관리자 검토 후 승인되며 현재 합의 신규 발행은 비활성입니다.'});
  }
  if(req.method==='GET'&&url.pathname==='/api/rewards/sns-claims/me'){
    const identity=String(user.email||user.username||user.sub),policy=await loadPolicy();return json(res,200,{items:(policy.snsClaims||[]).filter(item=>item.userId===identity)});
  }
  return json(res,404,{error:'보상 API를 찾을 수 없습니다.'});
}

export function hexToBigInt(value) {
  if (typeof value !== 'string' || !/^0x[0-9a-f]+$/i.test(value)) throw new Error('invalid hex quantity');
  return BigInt(value);
}

export function formatUnits(value, decimals = 18, maxFractionDigits = 8) {
  const n = typeof value === 'bigint' ? value : BigInt(value);
  if (!Number.isInteger(decimals) || decimals < 0) throw new Error('decimals must be a non-negative integer');
  if (!Number.isInteger(maxFractionDigits) || maxFractionDigits < 0) throw new Error('maxFractionDigits must be a non-negative integer');
  const negative=n<0n;const absolute=negative?-n:n;
  const shownDecimals=Math.min(decimals,maxFractionDigits);const discardedDecimals=decimals-shownDecimals;
  const roundingUnit=10n**BigInt(discardedDecimals);
  const rounded=discardedDecimals>0?(absolute+roundingUnit/2n)/roundingUnit:absolute;
  const displayScale=10n**BigInt(shownDecimals);const whole=rounded/displayScale;
  const fraction=shownDecimals>0?(rounded%displayScale).toString().padStart(shownDecimals,'0').replace(/0+$/,''):'';
  return `${negative?'-':''}${whole}${fraction?`.${fraction}`:''}`;
}

async function rpc(url, method, params = []) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const started = performance.now();
  try {
    const response = await fetch(url, {
      method: 'POST', headers: {'content-type':'application/json'}, signal: controller.signal,
      body: JSON.stringify({jsonrpc:'2.0', id: ++rpcId, method, params})
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const body = await response.json();
    if (body.error) throw new Error(body.error.message || `RPC ${body.error.code}`);
    return { result: body.result, latencyMs: Math.round(performance.now() - started) };
  } finally { clearTimeout(timer); }
}

async function voucherPublicApi(req,res,url){
  if(!await dbReady())return json(res,503,{error:'잠시 후 다시 시도해 주세요.'});
  if(req.method==='GET'&&url.pathname==='/api/vouchers/summary'){const rows=await query("SELECT count(*)::int AS count,coalesce(sum(amount_wei),0)::text AS issued_wei,coalesce(sum(amount_wei) FILTER(WHERE status='claimed'),0)::text AS claimed_wei,coalesce(sum(amount_wei) FILTER(WHERE status IN ('issued','claiming')),0)::text AS outstanding_wei,count(*) FILTER(WHERE status='claimed')::int AS claimed_count FROM ieum_vouchers"),s=rows.rows[0];return json(res,200,{count:s.count,claimedCount:s.claimed_count,issued:formatVoucherAmount(s.issued_wei),claimed:formatVoucherAmount(s.claimed_wei),outstanding:formatVoucherAmount(s.outstanding_wei),notice:'상품권 누적 발행액이며 IEUM 체인 총발행량과는 별개입니다.'});}
  const match=url.pathname.match(/^\/api\/vouchers\/([2-9A-HJ-NP-Z]{10})(?:\/(claim|image\.(?:svg|png)))?$/);if(!match)return json(res,404,{error:'상품권을 찾을 수 없습니다.'});
  const publicId=match[1],action=match[2]||'status',token=String(url.searchParams.get('token')||'');if(!token||voucherPepper.length<32)return json(res,404,{error:'올바르지 않은 상품권 링크입니다.'});
  const found=await query('SELECT * FROM ieum_vouchers WHERE public_id=$1 AND token_hash=$2',[publicId,voucherDigest(token,voucherPepper)]),voucher=found.rows[0];if(!voucher)return json(res,404,{error:'올바르지 않은 상품권 링크입니다.'});
  const expired=voucher.expires_at&&new Date(voucher.expires_at)<=new Date();if(expired&&voucher.status==='issued')await query("UPDATE ieum_vouchers SET status='expired',updated_at=now() WHERE id=$1",[voucher.id]);const status=expired&&voucher.status==='issued'?'expired':voucher.status;
  if((action==='image.svg'||action==='image.png')&&req.method==='GET'){
    let code='';if(action==='image.png'){if(!voucher.secret_ciphertext||voucherArchiveKey.length<32)return json(res,409,{error:'이 상품권은 교환번호 포함 이미지로 복원할 수 없습니다.'});code=decryptVoucherSecret(voucher.secret_ciphertext,voucherArchiveKey).code;}
    const svg=await voucherFrontSvg(voucher,publicId,token,code),download=url.searchParams.get('download')==='1',date=new Date(voucher.created_at).toISOString().slice(2,10).replaceAll('-',''),base=`IEUM_${cleanDownloadPart(formatVoucherAmount(voucher.amount_wei))}_${date}_A_${publicId}`;
    if(action==='image.png'){const png=await sharp(Buffer.from(svg)).png({compressionLevel:9,palette:true}).toBuffer();res.writeHead(200,{'content-type':'image/png','content-disposition':`attachment; filename="${base}.png"`,'cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(png);}
    res.writeHead(200,{'content-type':'image/svg+xml; charset=utf-8','content-disposition':`${download?'attachment':'inline'}; filename="${base}.svg"`,'cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(svg);
  }
  if(action==='status'&&req.method==='GET')return json(res,200,{publicId,amount:formatVoucherAmount(voucher.amount_wei),status,expiresAt:voucher.expires_at,claimedAt:voucher.claimed_at,txHash:voucher.payout_tx_hash,explorerUrl:voucher.payout_tx_hash?`${voucherExplorerUrl}${voucher.payout_tx_hash}`:null});
  if(action==='claim'&&req.method==='POST'){
    const input=await readJson(req),address=String(input.address||'').trim(),code=String(input.code||'');if(!isPayoutRecipient(address))return json(res,400,{error:'0x 또는 ieum1로 시작하는 올바른 IEUM 주소를 입력하세요.'});if(!voucherCodeMatches(code,voucher.code_hash,voucherPepper)){await query('UPDATE ieum_vouchers SET claim_attempts=claim_attempts+1,updated_at=now() WHERE id=$1',[voucher.id]);return json(res,400,{error:'교환번호가 올바르지 않습니다.'});}
    const run=async()=>{if(!payoutWallet.ready||!voucherRpcUrl)throw new Error('상품권 지급 지갑이 아직 설정되지 않았습니다.');const client=await pool.connect();let raw='',expectedHash='',nonce=0;try{await client.query('SELECT pg_advisory_lock($1)',[210040006]);await client.query('BEGIN');const locked=(await client.query('SELECT * FROM ieum_vouchers WHERE id=$1 FOR UPDATE',[voucher.id])).rows[0];if(locked.status==='claimed'){await client.query('ROLLBACK');return{already:true,txHash:locked.payout_tx_hash};}if(locked.status!=='issued'||(locked.expires_at&&new Date(locked.expires_at)<=new Date())){await client.query('ROLLBACK');throw new Error('이미 사용·취소·만료되었거나 처리 중인 상품권입니다.');}nonce=await nextPayoutNonce(client,payoutRpc,payoutWallet);const target=normalizeRecipient(address),signed=await payoutWallet.sign({to:target,value:locked.amount_wei,nonce,rpcCall:payoutRpc});raw=signed.raw;expectedHash=signed.expectedHash;await client.query("UPDATE ieum_vouchers SET status='claiming',claimed_address=$2,payout_nonce=$3,payout_raw_tx=$4,payout_expected_hash=$5,payout_from=$6,last_error=null,updated_at=now() WHERE id=$1",[voucher.id,target,nonce,raw,expectedHash,payoutWallet.nonceScope]);await client.query('COMMIT');let returnedHash;try{returnedHash=await payoutWallet.submit(payoutRpc,raw);}catch(error){await query('UPDATE ieum_vouchers SET last_error=$2,updated_at=now() WHERE id=$1',[voucher.id,String(error.message||error).slice(0,500)]);throw new Error(`지급 거래 상태가 불확실합니다. 예상 거래 ${expectedHash}를 관리자가 확인해야 합니다.`);}if(!isPayoutHash(returnedHash,raw,expectedHash))throw new Error('노드가 반환한 거래 해시가 로컬 서명 해시와 다릅니다.');await query("UPDATE ieum_vouchers SET status='claimed',payout_tx_hash=$2,claimed_at=now(),updated_at=now(),last_error=null WHERE id=$1",[voucher.id,expectedHash]);await audit({action:'voucher-claimed',ip:requestIp(req),publicId,address,txHash:expectedHash,nonce});return{txHash:expectedHash};}catch(error){await client.query('ROLLBACK').catch(()=>{});if(expectedHash)await query('UPDATE ieum_vouchers SET last_error=$2,updated_at=now() WHERE id=$1',[voucher.id,String(error.message||error).slice(0,500)]).catch(()=>{});throw error;}finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();}};
    const payout=voucherPayout.then(run,run);voucherPayout=payout.catch(()=>{});const result=await payout;return json(res,200,{ok:true,already:Boolean(result.already),txHash:result.txHash,explorerUrl:`${voucherExplorerUrl}${result.txHash}`});
  }
  return json(res,405,{error:'허용되지 않은 요청입니다.'});
}

async function payTrialClaim(claim,campaign,ip){
  const run=async()=>{if(!payoutWallet.ready||!voucherRpcUrl)throw new Error('체험 지급 지갑이 설정되지 않았습니다.');const client=await pool.connect();let signed;try{await client.query('SELECT pg_advisory_lock($1)',[210040006]);const locked=(await client.query('SELECT * FROM ieum_trial_claims WHERE id=$1',[claim.id])).rows[0];if(locked.status==='paid')return locked.payout_tx_hash;if(locked.status!=='queued')throw new Error('이메일 확인 상태가 지급 가능한 상태가 아닙니다.');const nonce=await nextPayoutNonce(client,payoutRpc,payoutWallet);signed=await payoutWallet.sign({to:normalizeRecipient(locked.address),value:campaign.reward_wei,nonce,rpcCall:payoutRpc});await client.query("UPDATE ieum_trial_claims SET status='paying',payout_nonce=$2,payout_raw_tx=$3,payout_expected_hash=$4,payout_from=$5,email_verification_token_hash=null,updated_at=now() WHERE id=$1",[claim.id,nonce,signed.raw,signed.expectedHash,payoutWallet.nonceScope]);const returned=await payoutWallet.submit(payoutRpc,signed.raw);if(!isPayoutHash(returned,signed.raw,signed.expectedHash))throw new Error('노드가 반환한 거래 해시가 예상값과 다릅니다.');await client.query("UPDATE ieum_trial_claims SET status='paid',payout_tx_hash=$2,paid_at=now(),updated_at=now() WHERE id=$1",[claim.id,signed.expectedHash]);await audit({action:'trial-paid',ip,publicId:campaign.public_id,address:locked.address,txHash:signed.expectedHash});return signed.expectedHash;}catch(error){await query("UPDATE ieum_trial_claims SET status='failed',last_error=$2,updated_at=now() WHERE id=$1 AND status='paying'",[claim.id,String(error.message||error).slice(0,500)]).catch(()=>{});throw new Error(`지급 상태 확인이 필요합니다. 관리자에게 신청번호 ${claim.id}를 알려주세요.`);}finally{await client.query('SELECT pg_advisory_unlock($1)',[210040006]).catch(()=>{});client.release();}};
  const payout=voucherPayout.then(run,run);voucherPayout=payout.catch(()=>{});return payout;
}

async function trialPublicApi(req,res,url){
  if(!await dbReady())return json(res,503,{error:'잠시 후 다시 시도해 주세요.'});await query(`WITH expired AS (UPDATE ieum_trial_claims SET status='expired',email_verification_token_hash=null,updated_at=now() WHERE status='pending_email' AND email_verification_expires_at<=now() RETURNING campaign_id), totals AS (SELECT campaign_id,count(*)::numeric count FROM expired GROUP BY campaign_id) UPDATE ieum_trial_campaigns c SET spent_wei=greatest(c.spent_wei-c.reward_wei*t.count,0),updated_at=now() FROM totals t WHERE c.id=t.campaign_id`);const match=url.pathname.match(/^\/api\/trial\/([A-F0-9]{12})(?:\/(claim|image\.png))?$/);if(!match)return json(res,404,{error:'체험 캠페인을 찾을 수 없습니다.'});
  const campaign=(await query('SELECT * FROM ieum_trial_campaigns WHERE public_id=$1',[match[1]])).rows[0];if(!campaign)return json(res,404,{error:'체험 캠페인을 찾을 수 없습니다.'});
  if(req.method==='GET'&&match[2]==='image.png'){const lang=url.searchParams.get('lang')==='en'?'en':'ko',copy=lang==='en'?{intro:'Claim your first IEUM to your own wallet.',steps:'1. Scan QR  2. Prepare Wallet  3. Enter Address',limit:'One claim per wallet · Ends when budget is exhausted',end:'Ends'}:{intro:'처음 만나는 IEUM을 내 지갑으로 받아보세요.',steps:'1. QR 촬영  2. 지갑 준비  3. 주소 입력',limit:'캠페인당 한 지갑 1회 · 예산 소진 시 종료',end:'종료 예정'},claimUrl=`${voucherPublicUrl}/trial/${campaign.public_id}?lang=${lang}`,qr=await QRCode.toString(claimUrl,{type:'svg',margin:3,errorCorrectionLevel:'H'}),placed=qr.trim().replace(/^<svg\s/,'<svg x="760" y="150" width="360" height="360" '),name=String(campaign.name).replace(/[<>&]/g,''),reward=formatVoucherAmount(campaign.reward_wei),end=new Date(campaign.ends_at).toLocaleDateString(lang==='en'?'en-US':'ko-KR',{timeZone:'Asia/Seoul'}),svg=`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><defs><linearGradient id="tg" x2="1" y2="1"><stop stop-color="#071820"/><stop offset="1" stop-color="#16483d"/></linearGradient></defs><rect width="1200" height="630" rx="42" fill="url(#tg)"/><circle cx="120" cy="90" r="180" fill="#45e5b4" opacity=".1"/>${trialSvgText('IEUM FIRST EXPERIENCE',70,85,25,'#46e6b5',700)}${trialSvgText(name,70,165,46,'#ffffff',700)}${trialSvgText(`${reward} IEUM`,70,265,72,'#ffcf70',700)}${trialSvgText(copy.intro,70,320,24,'#b6d2cb')}${trialSvgText(copy.steps,70,385,27,'#ffffff',700)}${trialSvgText(copy.limit,70,445,20,'#9fbab4')}${trialSvgText(`${copy.end} ${end}`,70,485,20,'#9fbab4')}<rect x="745" y="135" width="390" height="390" rx="24" fill="white"/>${placed}${trialSvgText('iem.aah.name · Mainnet 21004',805,570,18,'#b6d2cb')}</svg>`,png=await sharp(Buffer.from(svg)).png({compressionLevel:9,palette:true}).toBuffer(),filename=`IEUM_TRIAL_${lang.toUpperCase()}_${cleanDownloadPart(name)}_${campaign.public_id}.png`;res.writeHead(200,{'content-type':'image/png','content-disposition':`${url.searchParams.get('download')==='1'?'attachment':'inline'}; filename="${filename}"`,'cache-control':'public, max-age=300','x-content-type-options':'nosniff'});return res.end(png);}
  if(req.method==='GET'&&!match[2])return json(res,200,{campaign:trialView(campaign),turnstileSiteKey:campaign.captcha_required?turnstileSiteKey:'',cardPngUrl:`/api/trial/${campaign.public_id}/image.png?download=1`});
  if(req.method!=='POST'||!url.pathname.endsWith('/claim'))return json(res,405,{error:'허용되지 않은 요청입니다.'});if(trialFingerprintKey.length<32)return json(res,503,{error:'체험 지급 보안키가 설정되지 않았습니다.'});if(!trialMailer)return json(res,503,{error:'이메일 확인 발송 설정이 완료되지 않았습니다.'});
  const input=await readJson(req),address=String(input.address||'').trim(),email=normalizeEmail(input.email),deviceId=String(input.deviceId||'').trim().slice(0,160),ip=requestIp(req),country=requestCountry(req),ipHash=trialHash(ip),deviceHash=trialHash(deviceId),marketingConsent=input.marketingConsent===true;if(!isPayoutRecipient(address))return json(res,400,{error:'0x 또는 ieum1로 시작하는 올바른 IEUM 지갑 주소를 입력하세요.'});if(!validEmail(email))return json(res,400,{error:'이메일 주소를 올바르게 입력하세요.'});if(input.privacyConsent!==true)return json(res,400,{error:'체험 지급에 필요한 개인정보 수집·이용에 동의해 주세요.'});if(deviceId.length<16)return json(res,400,{error:'기기 확인 정보가 없습니다. 브라우저 저장 기능을 허용한 뒤 다시 시도하세요.'});if(campaign.captcha_required&&!await verifyTurnstile(input.captchaToken,ip))return json(res,400,{error:'사람 확인(CAPTCHA)을 완료하세요.'});
  const client=await pool.connect(),claimId=randomUUID(),token=createVerificationToken(),tokenHash=verificationDigest(token),expiresAt=new Date(Date.now()+trialEmailVerificationMinutes*60_000);try{await client.query('BEGIN');const locked=(await client.query('SELECT * FROM ieum_trial_campaigns WHERE id=$1 FOR UPDATE',[campaign.id])).rows[0],now=Date.now();if(locked.status!=='active'||new Date(locked.starts_at)>now||new Date(locked.ends_at)<=now)throw new Error('현재 진행 중인 체험 캠페인이 아닙니다.');if(BigInt(locked.spent_wei)+BigInt(locked.reward_wei)>BigInt(locked.budget_wei))throw new Error('캠페인 예산이 소진되었습니다.');const checks=(await client.query("SELECT count(*) FILTER(WHERE ip_hash=$2 AND created_at>=date_trunc('day',now()))::int AS ip_day,count(*) FILTER(WHERE device_hash=$3 AND created_at>=date_trunc('day',now()))::int AS device_day,count(*) FILTER(WHERE ip_hash=$2 AND created_at>now()-interval '5 minutes')::int AS burst,max(created_at) FILTER(WHERE ip_hash=$2 OR device_hash=$3) AS last_at FROM ieum_trial_claims WHERE campaign_id=$1 AND status NOT IN ('rejected','expired')",[locked.id,ipHash,deviceHash])).rows[0];if(checks.ip_day>=locked.ip_daily_limit)throw new Error('이 네트워크의 오늘 체험 지급 횟수를 초과했습니다.');if(checks.device_day>=locked.device_daily_limit)throw new Error('이 기기의 오늘 체험 지급 횟수를 초과했습니다.');if(checks.burst>=locked.burst_limit)throw new Error('짧은 시간에 요청이 많습니다. 잠시 후 다시 시도하세요.');if(checks.last_at&&now-new Date(checks.last_at).getTime()<locked.minimum_wait_seconds*1000)throw new Error(`${locked.minimum_wait_seconds}초 후 다시 시도하세요.`);await client.query(`INSERT INTO ieum_trial_claims(id,campaign_id,address,ip_hash,device_hash,status,email,email_hash,email_verification_token_hash,email_verification_expires_at,privacy_consent_at,marketing_consent,marketing_consent_at,ip_address,country_code) VALUES($1,$2,$3,$4,$5,'pending_email',$6,$7,$8,$9,now(),$10,CASE WHEN $10 THEN now() ELSE null END,$11,$12)`,[claimId,locked.id,address.toLowerCase(),ipHash,deviceHash,email,emailDigest(email),tokenHash,expiresAt.toISOString(),marketingConsent,ip==='unknown'?null:ip,country]);await client.query('UPDATE ieum_trial_campaigns SET spent_wei=spent_wei+reward_wei,updated_at=now() WHERE id=$1',[locked.id]);await client.query('COMMIT');}catch(error){await client.query('ROLLBACK').catch(()=>{});if(error.code==='23505')return json(res,409,{error:'이 지갑 또는 이메일은 이 캠페인에 이미 신청했습니다.'});return json(res,409,{error:error.message});}finally{client.release();}
  const verifyUrl=`${voucherPublicUrl}/trial/verify?token=${encodeURIComponent(token)}`;try{await trialMailer.send({to:email,verifyUrl,campaignName:campaign.name,expiresAt});}catch(error){await query('DELETE FROM ieum_trial_claims WHERE id=$1',[claimId]);await query('UPDATE ieum_trial_campaigns SET spent_wei=greatest(spent_wei-reward_wei,0),updated_at=now() WHERE id=$1',[campaign.id]);await audit({action:'trial-email-send-failed',ip,claimId,error:String(error.message||error).slice(0,160)});return json(res,503,{error:'확인 메일을 보내지 못했습니다. 잠시 후 다시 신청해 주세요.'});}await audit({action:'trial-email-sent',ip,country,publicId:campaign.public_id,claimId,marketingConsent});return json(res,202,{ok:true,pendingEmail:true,message:'확인 메일을 보냈습니다. 메일의 링크에서 확인을 완료하면 IEUM이 지급됩니다.',expiresAt});
}

async function trialEmailVerifyApi(req,res){
  if(req.method!=='POST')return json(res,405,{error:'확인 버튼을 눌러 진행해 주세요.'});if(!sameOrigin(req))return json(res,403,{error:'허용되지 않은 Origin입니다.'});if(!await dbReady())return json(res,503,{error:'잠시 후 다시 시도해 주세요.'});const input=await readJson(req),tokenHash=verificationDigest(input.token),ip=requestIp(req),client=await pool.connect();let claim,campaign;try{await client.query('BEGIN');claim=(await client.query('SELECT * FROM ieum_trial_claims WHERE email_verification_token_hash=$1 FOR UPDATE',[tokenHash])).rows[0];if(!claim)throw new Error('확인 링크가 올바르지 않거나 이미 사용되었습니다.');if(claim.status!=='pending_email')throw new Error('이미 처리된 신청입니다.');if(new Date(claim.email_verification_expires_at)<=new Date()){await client.query("UPDATE ieum_trial_claims SET status='expired',email_verification_token_hash=null,updated_at=now() WHERE id=$1",[claim.id]);await client.query('UPDATE ieum_trial_campaigns SET spent_wei=greatest(spent_wei-reward_wei,0),updated_at=now() WHERE id=$1',[claim.campaign_id]);await client.query('COMMIT');return json(res,410,{error:'이메일 확인 기한이 지났습니다. 체험 페이지에서 다시 신청해 주세요.'});}campaign=(await client.query('SELECT * FROM ieum_trial_campaigns WHERE id=$1',[claim.campaign_id])).rows[0];await client.query("UPDATE ieum_trial_claims SET status='queued',email_verified_at=now(),updated_at=now() WHERE id=$1",[claim.id]);await client.query('COMMIT');}catch(error){await client.query('ROLLBACK').catch(()=>{});return json(res,409,{error:error.message});}finally{client.release();}await audit({action:'trial-email-verified',ip,claimId:claim.id,publicId:campaign.public_id});const txHash=await payTrialClaim(claim,campaign,ip);return json(res,200,{ok:true,txHash,explorerUrl:`${voucherExplorerUrl}${txHash}`});
}

async function inspectNode(node) {
  const started = Date.now();
  try {
    const [status, identity, protocol, finalized, storage, pool] = await Promise.all([
      rpc(node.rpcUrl, 'ieum_nodeStatus'), rpc(node.rpcUrl, 'ieum_networkIdentity'),
      rpc(node.rpcUrl, 'ieum_protocolVersion'), rpc(node.rpcUrl, 'ieum_finalizedBlock'),
      rpc(node.rpcUrl, 'ieum_getStorageStatus'), rpc(node.rpcUrl, 'txpool_status')
    ]);
    return {...node, online:true, checkedAt:new Date().toISOString(), latencyMs:status.latencyMs,
      status:status.result, identity:identity.result, protocol:protocol.result,
      finalized:finalized.result, storage:storage.result,
      txpool:{pending:Number(hexToBigInt(pool.result.pending)),bytes:Number(hexToBigInt(pool.result.bytes))}};
  } catch (error) {
    return {...node, online:false, checkedAt:new Date().toISOString(), latencyMs:Date.now()-started,
      error:error.name === 'AbortError' ? 'RPC timeout' : error.message};
  }
}

async function inspectWallets(primary) {
  if (!primary) return [];
  return Promise.all((config.wallets || []).filter(w => /^0x[0-9a-f]{40}$/i.test(w.address)).map(async wallet => {
    try {
      const [balance, nonce] = await Promise.all([
        rpc(primary.rpcUrl,'eth_getBalance',[wallet.address,'latest']),
        rpc(primary.rpcUrl,'eth_getTransactionCount',[wallet.address,'latest'])
      ]);
      return {...wallet, online:true,balanceRaw:hexToBigInt(balance.result).toString(),
        balance:formatUnits(hexToBigInt(balance.result),config.unitDecimals),nonce:Number(hexToBigInt(nonce.result))};
    } catch (error) { return {...wallet,online:false,error:error.message}; }
  }));
}

async function inspectChain(primary) {
  if (!primary) return {available:false};
  try {
    const [supply, validators, production, balances, holderReward] = await Promise.all([
      rpc(primary.rpcUrl, 'ieum_supplyStatus'),
      rpc(primary.rpcUrl, 'ieum_validatorStatus', [Number(config.validatorWindow) || 1000]),
      inspectProduction(primary),
      rpc(primary.rpcUrl, 'ieum_addressBalances', [0, Math.min(Number(config.accountLimit) || 100, 1000)]),
      rpc(primary.rpcUrl, 'ieum_holderRewardStatus').catch(()=>({result:null}))
    ]);
    const decimals = supply.result.decimals ?? config.unitDecimals ?? 18;
    const vesting = await vestingStatus((method,params)=>rpc(primary.rpcUrl,method,params).then(r=>r.result));
    return {
      available:true,
      supply:{...supply.result,totalIssuedFormatted:formatUnits(supply.result.Bal_All??supply.result.totalIssued,decimals),
        circulatingFormatted:formatUnits(circulatingWei(supply.result,vesting?.balance)??0n,decimals),foundationLockedFormatted:vesting?formatUnits(vesting.balance,decimals):null,foundationFormatted:supply.result.Bal_Foundation==null?null:formatUnits(supply.result.Bal_Foundation,decimals),lockedFormatted:formatUnits(supply.result.Bal_Lock_All??supply.result.locked,decimals)},
      supplyPlan:SUPPLY_PLAN,foundationAddress:FOUNDATION_ADDRESS,vesting,
      holderReward:holderReward.result,
      validators:validators.result,
      validatorMinimumSamples:Math.max(1,Number(config.validatorMinimumSamples)||20),
      production,
      accounts:{...balances.result,accounts:(balances.result.accounts || []).map(account=>({...account,
        balanceFormatted:formatUnits(account.balance,decimals)}))}
    };
  } catch (error) {
    return {available:false,error:error.message};
  }
}

const quantity=value=>typeof value==='string'&&value.startsWith('0x')?Number(BigInt(value)):Number(value);
export async function inspectProduction(primary){
  const tip=Number(primary?.status?.height);if(!Number.isFinite(tip)||tip<1)return {sampleBlocks:0,averageBlockTimeSeconds:null,estimatedMissedSlots:0,producerBlocks:{},genesisExcluded:true};
  const count=Math.min(Math.max(Number(config.productionWindow)||100,2),tip);
  const heights=Array.from({length:count},(_,index)=>tip-index).filter(height=>height>0);
  const blocks=(await Promise.all(heights.map(async height=>{try{return (await rpc(primary.rpcUrl,'eth_getBlockByNumber',[`0x${height.toString(16)}`,false])).result;}catch{return null;}}))).filter(Boolean)
    .map(block=>({height:quantity(block.number),timestamp:quantity(block.timestamp),producer:block.miner||block.producer||'unknown'})).sort((a,b)=>a.height-b.height);
  return summarizeProduction(blocks,{eventDriven:config.eventDrivenBlocks!==false,targetSeconds:Number(config.targetBlockSeconds)||3});
}
export function summarizeProduction(blocks,{eventDriven=true,targetSeconds=3}={}){
  const intervals=blocks.slice(1).map((block,index)=>Math.max(0,block.timestamp-blocks[index].timestamp));
  const producerBlocks={};for(const block of blocks)producerBlocks[block.producer]=(producerBlocks[block.producer]||0)+1;
  return {sampleBlocks:blocks.length,intervalSamples:intervals.length,averageBlockTimeSeconds:intervals.length?intervals.reduce((sum,value)=>sum+value,0)/intervals.length:null,estimatedMissedSlots:eventDriven?null:intervals.reduce((sum,value)=>sum+Math.max(0,Math.floor(value/Math.max(1,targetSeconds))-1),0),producerBlocks,genesisExcluded:true,eventDriven};
}

async function recentFlow(primary, tip) {
  if (!primary || !Number.isFinite(tip)) return [];
  const count = Math.min(Math.max(Number(config.historyBlocks)||20,1),100);
  const heights = Array.from({length:Math.min(count,tip+1)},(_,i)=>tip-i);
  const blocks = await Promise.all(heights.map(async h => {
    try { return (await rpc(primary.rpcUrl,'eth_getBlockByNumber',[`0x${h.toString(16)}`,true])).result; }
    catch { return null; }
  }));
  return blocks.filter(Boolean).flatMap(block => (block.transactions || []).map(tx => ({
    hash:tx.hash,from:tx.from,to:tx.to,valueRaw:hexToBigInt(tx.value || '0x0').toString(),
    value:formatUnits(hexToBigInt(tx.value || '0x0'),config.unitDecimals),blockNumber:Number(hexToBigInt(block.number)),timestamp:block.timestamp || null
  }))).slice(0,200);
}

function buildAlerts(nodes, chain) {
  const alerts=[]; const online=nodes.filter(n=>n.online);
  nodes.filter(n=>!n.online).forEach(n=>alerts.push({level:'critical',message:`${n.name} RPC 응답 없음: ${n.error}`}));
  if (online.length) {
    const heights=online.map(n=>n.status.height); const max=Math.max(...heights);
    online.filter(n=>max-n.status.height>2).forEach(n=>alerts.push({level:'warning',message:`${n.name} 블록 높이가 ${max-n.status.height} 뒤처짐`}));
    const identities=new Set(online.map(n=>`${n.identity.chainId}:${n.identity.genesisHash}`));
    if (identities.size>1) alerts.push({level:'critical',message:'노드 간 chainId 또는 genesisHash 불일치'});
    const versions=new Set(online.map(n=>n.status?.version).filter(Boolean));
    if (versions.size>1) alerts.push({level:'critical',message:`노드 간 Chain 버전 불일치: ${[...versions].join(' / ')}`});
    online.filter(n=>n.status.syncing).forEach(n=>alerts.push({level:'warning',message:`${n.name} 동기화 진행 중`}));
    online.filter(n=>n.status.peers<1).forEach(n=>alerts.push({level:'warning',message:`${n.name} 연결 피어 없음`}));
    online.forEach(n=>{
      const storage=n.storage||{};
      if (storage.latest_checkpoint_height != null && storage.latest_certified_snapshot_height !== storage.latest_checkpoint_height) alerts.push({level:'critical',message:`${n.name} 최신 체크포인트 ${storage.latest_checkpoint_height}가 아직 2/3 인증되지 않음`});
      if (storage.certified_snapshot_count === 0 && storage.latest_checkpoint_height != null) alerts.push({level:'critical',message:`${n.name} 인증 snapshot 없음`});
    });
  }
  if (chain?.available) {
    const minimum=Math.max(1,Number(config.validatorMinimumSamples)||20);
    (chain.validators?.validators || []).filter(v=>v.eligibleBlocks>0 && v.eligibleBlocks<minimum)
      .forEach(v=>alerts.push({level:'info',message:`검증자 ${v.id} 서명률 표본 부족 (${v.eligibleBlocks}/${minimum} 블록)`}));
    // 인증서에는 2/3 초과 정족수만큼의 서명만 저장되므로 서명률 100%는 기대할 수 없다.
    // 공정 몫(정족수/검증자 수)의 절반 미만이거나, 서명·생성이 모두 0이면 이상으로 본다.
    const validators=chain.validators?.validators || [],producers=chain.production?.producerBlocks || {};
    const quorum=Math.floor(validators.length*2/3)+1,fairShare=validators.length?quorum/validators.length*100:100;
    validators.filter(v=>v.eligibleBlocks>=minimum).forEach(v=>{
      if (v.signedBlocks===0 && !(producers[v.id]>0)) alerts.push({level:'critical',message:`검증자 ${v.id} 최근 서명·블록 생성 없음`});
      else if (v.signingRatePercent<fairShare/2) alerts.push({level:'warning',message:`검증자 ${v.id} 서명 참여 낮음 ${v.signingRatePercent.toFixed(2)}% (정상 기준 약 ${fairShare.toFixed(0)}%)`});
    });
    if (!chain.production?.eventDriven && chain.production?.intervalSamples>0 && chain.production.averageBlockTimeSeconds>6) alerts.push({level:'warning',message:`평균 블록 생성 시간이 ${chain.production.averageBlockTimeSeconds.toFixed(2)}초입니다.`});
  }
  return alerts;
}

async function snapshot() {
  const ttl=(Number(config.refreshSeconds)||10)*1000;
  if (cache.data && Date.now()-cache.at<ttl) return cache.data;
  if (cache.pending) return cache.pending;
  cache.pending=(async()=>{
    const policy=await loadPolicy();const configured=applyPolicy(config.nodes,policy);const nodes=await Promise.all(configured.map(inspectNode));
    const primary=nodes.find(n=>n.online&&!n.admin.blocked); const tip=primary?.status?.height;
    const [wallets,transactions,chain]=await Promise.all([inspectWallets(primary),recentFlow(primary,tip),inspectChain(primary)]);
    const health=diagnoseNodes(nodes,healthHistory,Date.now(),Math.max(10,Number(config.stuckDetectionSeconds)||20)*1000);healthHistory=health.next;
    const chainVersions=[...new Set(nodes.filter(n=>n.online).map(n=>n.status?.version).filter(Boolean))];
    const data={generatedAt:new Date().toISOString(),symbol:config.unitSymbol||'IEUM',decimals:config.unitDecimals??18,
      managerVersion,chainVersion:chainVersions.length===1?chainVersions[0]:null,chainVersions,nodes,wallets,transactions,chain,diagnostics:health.diagnostics,alerts:buildAlerts(nodes,chain),summary:{onlineNodes:nodes.filter(n=>n.online).length,totalNodes:nodes.length,
      height:tip??null,chainId:primary?.identity?.chainId??null,peers:nodes.reduce((s,n)=>s+(n.status?.peers||0),0),
      pending:nodes.reduce((s,n)=>s+(n.txpool?.pending||0),0)}};
    cache={at:Date.now(),data,pending:null}; return data;
  })().catch(error=>{cache.pending=null;throw error});
  return cache.pending;
}

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8','.sh':'text/plain; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.ttf':'font/ttf'};
export const server=http.createServer((req,res)=>handleRequest(req,res).catch(error=>{
  // 요청 하나의 예기치 못한 오류로 Manager 전체가 죽지 않게 막습니다.
  console.error(`요청 처리 오류 ${req.method} ${String(req.url).slice(0,200)}: ${error?.stack||error}`);
  if(!res.headersSent)json(res,500,{error:'일시적인 서버 오류입니다. 잠시 후 다시 시도하세요.'});else res.end();
}));
async function handleRequest(req,res){
  res.setHeader('x-content-type-options','nosniff'); res.setHeader('referrer-policy','no-referrer');
  res.setHeader('x-frame-options','DENY');res.setHeader('permissions-policy','camera=(), microphone=(), geolocation=()');
  res.setHeader('cross-origin-resource-policy','same-origin');
  res.setHeader('content-security-policy',"default-src 'self'; style-src 'self'; script-src 'self' https://challenges.cloudflare.com; connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; img-src 'self' data:");
  const url=new URL(req.url,'http://localhost');
  const policy=await loadPolicy(),clientIp=requestIp(req),decision=wafDecision(policy,clientIp,{path:url.pathname,userAgent:req.headers['user-agent']});
  if(decision.action!=='allow'){await audit({action:`waf-${decision.action}`,ip:clientIp,method:req.method,path:url.pathname.slice(0,512),score:decision.score,reasons:decision.reasons,userAgent:String(req.headers['user-agent']||'').slice(0,300)});if(decision.action==='block'){
    // 새로 걸린 공격 패턴만 격리에 넣는다. 이미 격리·수동 차단 중인 요청으로 만료 시각을 계속 늘리면 영원히 풀리지 않는다.
    if(!decision.reasons.some(r=>r==='quarantine'||r==='manual-block')){policy.waf.quarantine[clientIp]={score:decision.score,reasons:decision.reasons,createdAt:new Date().toISOString(),expiresAt:new Date(Date.now()+Number(policy.waf.blockTtlSeconds||3600)*1000).toISOString()};await savePolicy(policy);}
    return json(res,403,{error:'WAF에서 요청을 차단했습니다.'});}}
  if(!rateAllowed(req,url.pathname.startsWith('/api/admin/')?30:180)){await audit({action:'waf-rate-limit',ip:requestIp(req),method:req.method,path:url.pathname});return json(res,429,{error:'요청이 너무 많습니다. 잠시 후 다시 시도하세요.'});}
  if(url.pathname.length>512||/[\\\0]/.test(url.pathname)||/(?:\.\.|%2e%2e|wp-admin|wp-login|\.env|\.git)/i.test(req.url)){await audit({action:'waf-path-block',ip:requestIp(req),method:req.method,path:url.pathname.slice(0,512)});return json(res,403,{error:'WAF에서 요청을 차단했습니다.'});}
  if(url.pathname.startsWith('/api/admin/')){try{return await adminApi(req,res,url);}catch(error){await audit({action:'admin-error',ip:requestIp(req),error:error.message});return json(res,400,{error:error.message});}}
  if(url.pathname==='/api/session')return json(res,200,{admin:Boolean(aahAdmin(req))});
  if(url.pathname.startsWith('/api/guilds')){try{return await guildApi(req,res,url);}catch(error){return json(res,400,{error:error.message});}}
  if(url.pathname.startsWith('/api/aah-migration')){try{return await aahMigrationApi(req,res,url);}catch(error){return json(res,400,{error:error.message});}}
  if(url.pathname.startsWith('/api/names/'))return await namesApi(req,res,url);
  if(url.pathname==='/api/funnel')return await funnelApi(req,res);
  if(url.pathname.startsWith('/go/')){const to=goRedirect(url.pathname,url.searchParams);res.writeHead(to?302:404,{...(to?{location:to,'cache-control':'no-store'}:{'content-type':'text/plain; charset=utf-8'}),'x-robots-tag':'noindex, nofollow'});return res.end(to?'':'not found');}
  if(url.pathname==='/api/quantum/check')return await quantumApi(req,res,url);
  if(url.pathname.startsWith('/api/quantum/audit/'))return await quantumAuditApi(req,res,url);
  if(req.method==='GET'&&url.pathname==='/api/node-event')return json(res,200,await nodeEventStatus());
  if(req.method==='GET'&&url.pathname==='/api/threads-giveaway'){const st=await threadsGiveawayStatus();
    // 최근 지급: Threads 이름은 공개하지 않고 받은 주소와 거래만 보여 줍니다.
    const recent=(await query("SELECT address,payout_hash,updated_at FROM ieum_threads_claims WHERE status='sent' AND payout_hash IS NOT NULL ORDER BY updated_at DESC LIMIT 20")).rows.map(r=>({address:r.address,txHash:r.payout_hash,at:r.updated_at}));
    return json(res,200,{enabled:st.enabled,amount:st.amount,events:st.events.filter(e=>e.enabled).map(e=>({cap:e.cap,sent:e.sent,remaining:Math.max(0,Math.min(e.cap,st.cap)-e.claims),permalink:e.permalink||null})),recent});}

  if(url.pathname==='/api/contract-review/assess'||url.pathname==='/api/contract-review/check')return await reviewAssessApi(req,res,url);
  if(url.pathname.startsWith('/api/contract-sign/')||url.pathname.startsWith('/api/contract/')||url.pathname.startsWith('/api/vault/'))return await contractPublicApi(req,res,url);
  if(url.pathname.startsWith('/badge/'))return await badgeRoute(req,res,url);
  if(url.pathname.startsWith('/og/quantum-'))return await shareCardRoute(req,res,url);
  if(url.pathname==='/api/proof/free')return await freeProofApi(req,res);
  if(url.pathname.startsWith('/api/proof/v1/'))return await proofV1Api(req,res,url);
  if(url.pathname==='/api/proof/account'||url.pathname.startsWith('/api/proof/account/'))return await proofAccountApi(req,res,url);
  if(url.pathname.startsWith('/api/proof/'))return await proofApi(req,res,url);
  if(url.pathname.startsWith('/api/escrow/'))return await escrowApi(req,res,url);
  if(url.pathname.startsWith('/api/learn/'))return await learnApi(req,res,url);
  if(url.pathname.startsWith('/api/wallet/'))return await walletApi(req,res,url);
  if(url.pathname==='/api/dev/releases'){if(req.method!=='GET')return json(res,405,{error:'GET만 지원합니다.'});return json(res,200,await devReleases.get());}
  {const key=indexNowKey();if(key&&url.pathname===`/${key}.txt`){res.writeHead(200,{'content-type':'text/plain; charset=utf-8','cache-control':'public, max-age=3600'});return res.end(key);}}
  if(url.pathname==='/api/community'){if(req.method!=='GET')return json(res,405,{error:'GET만 지원합니다.'});return json(res,200,communityLinks());}
  if(url.pathname==='/api/transparency'){if(req.method!=='GET')return json(res,405,{error:'GET만 지원합니다.'});return json(res,200,await transparencyData());}
  if(url.pathname==='/vendor/ethers.umd.min.js'){const body=await readFile(join(root,'node_modules/ethers/dist/ethers.umd.min.js'));res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'public, max-age=86400'});return res.end(body);}
  if(url.pathname==='/vendor/soljson.js'){const body=await readFile(join(root,'node_modules/solc/soljson.js'));res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'public, max-age=604800, immutable'});return res.end(body);}
  if(url.pathname==='/dev-worker.js'){
    // solc(WebAssembly)는 이 워커 안에서만 돌므로 wasm 허용을 워커 응답에만 줍니다.
    res.setHeader('content-security-policy',"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'");
    const body=await readFile(join(root,'public/dev-worker.js'));res.writeHead(200,{'content-type':'text/javascript; charset=utf-8','cache-control':'no-cache'});return res.end(body);
  }
  const devTemplate=/^\/dev\/templates\/((?:IeumToken|IeumBadge|GameItems|Escrow|MatchEscrow)\.sol|(?:ScriptPiggy|ScriptCoin|ScriptTemplates|ScriptEscrow)\.ieum)$/.exec(url.pathname);
  if(devTemplate){const body=await readFile(join(root,`contracts/templates/${devTemplate[1]}`));res.writeHead(200,{'content-type':'text/plain; charset=utf-8','cache-control':'public, max-age=300'});return res.end(body);}
  if(url.pathname==='/rpc')return await publicRpc(req,res);
  if(url.pathname.startsWith('/api/rewards/')){try{return await rewardApi(req,res,url);}catch(error){return json(res,400,{error:error.message});}}
  if(url.pathname==='/api/purchases'){try{return await purchaseApi(req,res,url);}catch(error){return json(res,400,{error:error.message});}}
  if(url.pathname.startsWith('/api/vouchers/')){try{return await voucherPublicApi(req,res,url);}catch(error){return json(res,400,{error:error.message});}}
  if(url.pathname==='/api/trial-email/verify'){try{return await trialEmailVerifyApi(req,res);}catch(error){return json(res,400,{error:error.message});}}
  if(url.pathname.startsWith('/api/trial/')){try{return await trialPublicApi(req,res,url);}catch(error){return json(res,400,{error:error.message});}}
  if(!['GET','HEAD'].includes(req.method))return json(res,405,{error:'허용되지 않은 HTTP 메서드입니다.'});
  if(req.url==='/api/health'){res.writeHead(200,{'content-type':'application/json'});return res.end(JSON.stringify({ok:true}));}
  if(req.url.startsWith('/api/explorer/')){try{return await explorerApi(req,res,new URL(req.url,'http://localhost'));}catch(error){return json(res,500,{error:error.message});}}
  if(req.url==='/api/snapshot'){
    try{res.writeHead(200,{'content-type':'application/json','cache-control':'no-store'});return res.end(JSON.stringify(await snapshot()));}
    catch(error){res.writeHead(503,{'content-type':'application/json'});return res.end(JSON.stringify({error:error.message}));}
  }
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const detailRoutes=new Set(['/nodes','/validators','/accounts','/transactions','/explorer']);const entityRoute=/^\/(?:tx|address|block)\/[^/]+$/;const adminRoutes=/^\/admin(?:\/dashboard|\/rpc|\/waf|\/blocked|\/audit|\/peers|\/rewards)?$/;
  const requested = pathname === '/' ? 'index.html' : pathname==='/admin/peers'?'peers.html':pathname==='/admin/incidents'?'incidents-admin.html':pathname==='/admin/funnel'?'funnel-admin.html':pathname==='/admin/reviews'?'reviews-admin.html':pathname==='/aah'?'aah-migration.html':pathname==='/checkin'?'checkin.html':pathname==='/names'?'names.html':pathname==='/learn'?'learn.html':pathname==='/join'?'join.html':pathname==='/wallet'?'wallet.html':pathname==='/transparency'?'transparency.html':pathname==='/dev'?'dev.html':pathname==='/dev/quickstart'?'quickstart.html':pathname==='/quantum'?'quantum.html':pathname==='/en/quantum'?'en-quantum.html':pathname==='/ja/quantum'?'ja-quantum.html':pathname==='/zh/quantum'?'zh-quantum.html':pathname==='/ja/quantum/check'?'ja-quantum-check.html':pathname==='/zh/quantum/check'?'zh-quantum-check.html':pathname==='/quantum/check'?'quantum-check.html':pathname==='/quantum/audit'?'quantum-audit.html':pathname==='/event/threads'?'event-threads.html':pathname==='/node'?'node.html':pathname==='/privacy'?'privacy.html':pathname==='/terms'?'terms.html':pathname==='/en/quantum/check'?'en-quantum-check.html':pathname==='/proof/api'?'proof-api.html':pathname==='/proof/cert'?'proof-cert.html':pathname==='/contracts'?'contracts.html':pathname==='/contracts/templates'?'contract-templates.html':pathname==='/contracts/sample'?'contract-sample.html':/^\/contracts\/templates\/[a-z-]{2,30}$/.test(pathname)?`contract-template-${pathname.split('/').pop()}.html`:/^\/sign\/[A-Za-z0-9_-]{43}$/.test(pathname)?'sign.html':/^\/contract\/[A-Za-z0-9_-]{16}$/.test(pathname)?'contract-cert.html':pathname==='/vault'?'vault.html':/^\/vault\/[A-Za-z0-9_-]{16}$/.test(pathname)?'vault-cert.html':pathname==='/proof'||/^\/proof\/0x[0-9a-fA-F]{64}$/.test(pathname)?'proof.html':pathname==='/escrow'||/^\/escrow\/[1-9]\d{0,9}$/.test(pathname)?'escrow.html':pathname==='/admin/vouchers'?'vouchers-admin.html':pathname==='/admin/trial-campaigns'?'trial-campaigns-admin.html':pathname==='/admin/trial-audience'?'trial-audience-admin.html':pathname==='/trial/verify'?'trial-verify.html':/^\/voucher\/[2-9A-HJ-NP-Z]{10}$/.test(pathname)?'voucher.html':/^\/trial\/[A-F0-9]{12}$/.test(pathname)?'trial.html':detailRoutes.has(pathname)||entityRoute.test(pathname)?'detail.html':adminRoutes.test(pathname)?'admin.html':pathname.replace(/^\//, '');
  const safe=normalize(requested).replace(/^(\.\.(\/|\\|$))+/,''); const path=join(root,'public',safe);
  try{let body=await readFile(path);const contentType=mime[extname(path)]||'application/octet-stream';if(contentType.startsWith('text/html')&&/^\/trial\/[A-F0-9]{12}$/.test(pathname)){const campaign=(await query('SELECT * FROM ieum_trial_campaigns WHERE public_id=$1',[pathname.slice(-12)])).rows[0];let html=body.toString('utf8'),metadata=campaign?trialMetadata(campaign):'<meta name="robots" content="noindex,nofollow">';html=html.replace('</head>',`${metadata}</head>`);if(campaign)html=html.replace('<title>IEUM 첫 체험</title>',`<title>${escapeMeta(campaign.name)} · ${escapeMeta(formatVoucherAmount(campaign.reward_wei))} IEUM 첫 체험</title>`);body=Buffer.from(html);}if(/^\/(privacy|terms)(\.html)?$/.test(pathname))body=Buffer.from(legalPage(body.toString('utf8')));if(seoMeta&&contentType.startsWith('text/html')&&!pathname.startsWith('/admin'))body=Buffer.from(injectVerification(body.toString('utf8'),seoMeta));if(/^\/(?:(en|ja|zh)\/)?quantum\/check$/.test(pathname)&&url.searchParams.get('r'))body=Buffer.from(shareMeta(body.toString('utf8'),pathname.match(/^\/(en|ja|zh)\//)?.[1]||'ko',url.searchParams.get('r')));if(contentType.startsWith('text/html')&&pathname.startsWith('/admin/')){let html=body.toString('utf8');if(!html.includes('/admin-nav.css'))html=html.replace('</head>','<link rel="stylesheet" href="/admin-nav.css?v=10014"></head>');if(!html.includes('/admin-nav.js'))html=html.replace('</body>','<script src="/admin-nav.js?v=10068"></script></body>');body=Buffer.from(html);}res.writeHead(200,{'content-type':contentType,'cache-control':'public, max-age=300'});res.end(body);}
  catch{res.writeHead(404);res.end('Not found');}
}
// 개인정보처리방침·약관의 문의처. 공개 저장소에 주소를 넣지 않도록 환경 변수로 받고, 없으면 GitHub 이슈로 안내한다.
const contactEmail=/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(process.env.IEUM_CONTACT_EMAIL||'')?process.env.IEUM_CONTACT_EMAIL:'';
export function legalPage(html,email=contactEmail){
  if(email)return html.replaceAll('{{CONTACT_EMAIL}}',escapeMeta(email));
  return html.replace(/<a href="mailto:\{\{CONTACT_EMAIL\}\}">\{\{CONTACT_EMAIL\}\}<\/a>/g,'<a href="https://github.com/c4ei/ieum-manager/issues">GitHub Issues</a>');
}
// 방침에 적은 대로 남용 방지 IP 기록은 90일만 둔다.
export const purgeIpUsage=query=>Promise.all([query("DELETE FROM ieum_ip_daily_usage WHERE day<current_date-90"),query("UPDATE ieum_web_wallets SET created_ip='' WHERE created_ip<>'' AND created_at<now()-interval '90 days'")]);
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  // 1.0.0.19 테이블이 없으면 상품권·체험 지급의 nonce 예약 쿼리도 실패하므로 시작할 때 멱등 마이그레이션을 적용합니다.
  // 1.0.0.46은 19·28이 만든 테이블에 열을 더하므로 순서대로 적용합니다. 하나가 실패해도 다음 것을 시도합니다.
  (async()=>{for(const version of ['1.0.0.19','1.0.0.27','1.0.0.28','1.0.0.46','1.0.0.54','1.0.0.55','1.0.0.58','1.0.0.59','1.0.0.61','1.0.0.64','1.0.0.65','1.0.0.67','1.0.0.68','1.0.0.74','1.0.0.78','1.0.0.79','1.0.0.82','1.0.0.93','1.0.0.95','1.0.0.96','1.0.0.97','1.0.0.98','1.0.0.103']){try{await query(await readFile(join(root,`db/migrate-${version}.sql`),'utf8'));console.log(`DB ${version} 스키마 확인 완료`);}catch(error){console.error(`DB ${version} 스키마 적용 실패: ${error.message}`);}}})();
  server.listen(port,host,()=>console.log(`IEUM Manager listening on http://${host}:${port}`));
  setInterval(sweepProofBatches,5000).unref();
  setInterval(scanProofPayments,30_000).unref();
  setInterval(runQuantumBulk,2000).unref();
  setInterval(()=>purgeOldJobs(query).catch(()=>{}),3600_000).unref();
  setInterval(()=>purgeFunnel(query).catch(()=>{}),3600_000).unref();
  setInterval(()=>purgeIpUsage(query).catch(()=>{}),3600_000).unref();
  setInterval(runQuantumWatch,10_000).unref();
  setInterval(runThreadsGiveaway,threadsCfg.pollMs).unref();
  setInterval(runNodeEvent,nodeEventCfg.pollMs).unref();setTimeout(runNodeEvent,60_000).unref();
  setInterval(()=>purgeWatchEvents(query).catch(()=>{}),3600_000).unref();
  // 토큰이 없으면 봇은 켜지지 않는다. 롱폴링이라 웹 경로를 따로 열지 않는다.
  createTelegramBot({cfg:telegramConfig(),snapshot,query}).start();
}
