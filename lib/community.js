// 커뮤니티 공개 링크. 텔레그램 공개 초대 링크(https://t.me/...)만 허용한다.
const TG=/^https:\/\/t\.me\/[A-Za-z0-9_+\/-]{1,64}$/;
const pick=v=>{const s=String(v||'').trim();return TG.test(s)?s:null;};
export function communityLinks(env=process.env){
  return {telegramChannel:pick(env.IEUM_TELEGRAM_CHANNEL_URL),telegramGroup:pick(env.IEUM_TELEGRAM_GROUP_URL)};
}
