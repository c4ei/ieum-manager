// 이음 배우기(/learn) 퀘스트: 체인과 DB에서 모은 사실(facts)만으로 진행도를 계산한다.
export const LEVELS=['씨앗','새싹','줄기','나무','숲'];

export const QUESTS=[
  {id:'wallet',stage:'입문',title:'지갑 주소 만들기',learn:'주소는 계좌번호, 개인키는 도장이에요. 개인키는 나만 가져요.',href:'/start.html',action:'지갑 준비하기'},
  {id:'first-ieum',stage:'입문',title:'첫 IEUM 받기',learn:'잔액은 서버가 아니라 체인 원장에 기록돼요.',href:'/checkin',action:'출석으로 받기'},
  {id:'first-send',stage:'입문',title:'첫 송금 보내기',learn:'거래마다 서명하고 아주 적은 수수료(가스)를 내요.',href:'/start.html',action:'지갑에서 보내기'},
  {id:'name',stage:'소유',title:'내 이름.ieum 사기',learn:'희소한 것은 비싸요. 짧은 이름이 비싼 이유예요.',href:'/names',action:'이름 고르기'},
  {id:'primary',stage:'소유',title:'대표 이름 정하기',learn:'NFT를 가지면 직접 설정을 바꿀 권한이 생겨요.',href:'/names',action:'대표 이름 설정'},
  {id:'checkin3',stage:'함께',title:'출석 3일 하기',learn:'꾸준한 참여가 쌓이는 구조를 경험해요.',href:'/checkin',action:'오늘 출석'},
  {id:'guild',stage:'함께',title:'길드 들어가기',learn:'사람이 모여야 네트워크 가치가 커져요.',href:'/guilds.html',action:'길드 보기'},
  {id:'bond',stage:'기여',title:'보상 잠금 풀기',learn:'받은 보상은 조건을 채워야 쓸 수 있어요. 공짜 돈은 없어요.',href:'/rewards.html',action:'잠금 상태 보기'},
  {id:'validator',stage:'기여',title:'검증자 도전하기',learn:'블록을 검증해 네트워크를 지키고 그 대가를 받아요.',href:'/validators',action:'검증자 알아보기'},
];

const positive=v=>{try{return BigInt(v||0)>0n;}catch{return false;}};

export function questProgress(facts={}){
  const done={
    wallet:Boolean(facts.address),
    'first-ieum':positive(facts.balanceWei)||Number(facts.nonce||0)>0||Number(facts.checkins||0)>0,
    'first-send':Number(facts.nonce||0)>0,
    name:Number(facts.names||0)>0,
    primary:Boolean(facts.primaryName),
    checkin3:Number(facts.checkins||0)>=3,
    guild:Number(facts.guilds||0)>0,
    bond:Boolean(facts.bonded),
    validator:Boolean(facts.validator),
  };
  const quests=QUESTS.map(q=>({...q,done:done[q.id]}));
  const count=quests.filter(q=>q.done).length;
  const level=Math.min(LEVELS.length-1,Math.floor(count*LEVELS.length/(QUESTS.length+1)));
  const next=quests.find(q=>!q.done)||null;
  return {quests,completed:count,total:quests.length,level:LEVELS[level],levelIndex:level,next:next&&{id:next.id,title:next.title,href:next.href}};
}
