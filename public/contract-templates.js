// 계약서 서식(1.0.0.83): 서식 정의·문구·검사. 브라우저(작성·PDF)와 Node(SEO 페이지 생성)가 함께 쓴다. DOM을 쓰지 않는다.
// 문구는 법령이 정한 필수 기재사항을 바탕으로 이음이 직접 쓴 일반 서식이며 법률 자문이 아니다.

export const MIN_WAGE={2026:10320,2027:10700};           // 최저임금 시간급(고용노동부 고시)
export const MAX_INTEREST=20;                            // 이자제한법 최고이자율(연 %, 2021.7.7 시행 대통령령)
export const BLANK='__________';

// ---- 값 꾸미기 ----
const has=v=>v!=null&&String(v).trim()!=='';
export const val=(v,blank=BLANK)=>has(v)?String(v).trim():blank;
const num=v=>{const n=Number(String(v??'').replace(/[^\d.]/g,''));return Number.isFinite(n)&&String(v??'').trim()!==''?n:null;};
const comma=n=>Math.round(n).toLocaleString('ko-KR');
export function dateKo(v,blank='______년 ____월 ____일'){
  const m=String(v||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);return m?`${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`:blank;
}
const timeKo=v=>{const m=String(v||'').match(/^(\d{2}):(\d{2})$/);return m?`${Number(m[1])}시${m[2]!=='00'?` ${Number(m[2])}분`:''}`:'____시';};
// 금액을 한글로(고쳐 쓰기 어렵게 "일천" 처럼 일을 붙인다): 12,345,000 → 일천이백삼십사만오천
export function hangulMoney(n){
  n=Math.floor(Number(n));if(!Number.isFinite(n)||n<=0)return '';
  const d=['','일','이','삼','사','오','육','칠','팔','구'],small=['','십','백','천'],big=['','만','억','조','경'];
  let out='',i=0;
  while(n>0){const g=n%10000;n=Math.floor(n/10000);
    if(g){let s='';for(let k=3;k>=0;k--){const x=Math.floor(g/10**k)%10;if(x)s+=d[x]+small[k];}out=s+big[i]+out;}i++;}
  return out;
}
export const moneyKo=v=>{const n=num(v);return n?`금 ${hangulMoney(n)}원정 (₩${comma(n)})`:'금 ____________원정 (₩____________)';};
const check=(on,label)=>`${on?'■':'□'} ${label}`;
const pct=v=>has(v)?`${String(v).trim()}%`:'____%';

// ---- 당사자 입력 묶음 ----
const party=(key,label,{biz=false,birth=false,phone=true}={})=>[
  ...(biz?[{id:`${key}_company`,label:`${label} 사업체명`,party:key}]:[]),
  {id:`${key}_name`,label:biz?`${label} 대표자 이름`:`${label} 이름`,party:key,required:true,placeholder:'홍길동'},
  ...(birth?[{id:`${key}_birth`,label:`${label} 생년월일`,party:key,type:'date'}]:[]),
  {id:`${key}_addr`,label:`${label} 주소`,party:key,placeholder:'서울시 ○○구 ○○로 00'},
  ...(phone?[{id:`${key}_phone`,label:`${label} 연락처`,party:key,placeholder:'010-0000-0000'}]:[]),
];
const signParty=(v,key,label,{biz=false,birth=false}={})=>({key,label,lines:[
  ...(biz?[['사업체명',val(v[`${key}_company`])]]:[]),
  [biz?'대표자':'성명',val(v[`${key}_name`])],...(birth?[['생년월일',dateKo(v[`${key}_birth`],'______')]]:[]),
  ['주소',val(v[`${key}_addr`])],['연락처',val(v[`${key}_phone`])]]});

// ---- 근로계약 공통 ----
const DAYS=['월','화','수','목','금','토','일'];
function weeklyHours(v){
  // 요일별 시간표(단시간) 또는 하루 시간 × 근무일
  if(v.schedule){let t=0;for(const d of DAYS){const h=num(v[`hours_${d}`]);if(h)t+=h;}return t||null;}
  const s=v.start_time,e=v.end_time;if(!s||!e)return null;
  const mins=t=>{const [h,m]=t.split(':').map(Number);return h*60+m;};
  let day=(mins(e)-mins(s)+1440)%1440-(num(v.break_minutes)||0);
  const days=num(v.days_per_week);return day>0&&days?day/60*days:null;
}
function dailyHours(v){const s=v.start_time,e=v.end_time;if(!s||!e)return null;const m=t=>{const [h,mm]=t.split(':').map(Number);return h*60+mm;};const d=(m(e)-m(s)+1440)%1440-(num(v.break_minutes)||0);return d>0?d/60:null;}
// 시급 환산: 월급은 (주 소정근로시간 + 주휴시간) × 4.345주, 일급은 하루 근로시간으로 나눈다.
function hourlyOf(v){
  const pay=num(v.wage),type=v.wage_type||'시간급';if(!pay)return null;
  if(type==='시간급')return pay;
  if(type==='일급'){const h=dailyHours(v);return h?pay/h:null;}
  if(type==='월급'){const w=weeklyHours(v);if(!w)return null;const paid=w>=15?w+w/5:w;return pay/(Math.min(paid,48)*4.345);}
  return null;
}
function wageWarn(v){
  const out=[],year=Number(String(v.start_date||'').slice(0,4))||new Date().getFullYear(),min=MIN_WAGE[year]||MIN_WAGE[2027];
  const h=hourlyOf(v);
  if(h&&h+0.5<min)out.push({level:'error',text:`${year}년 최저임금은 시간당 ${comma(min)}원이에요. 지금 조건은 시간당 약 ${comma(h)}원으로 최저임금보다 적어요(최저임금보다 적게 정한 부분은 무효예요).`});
  const w=weeklyHours(v);
  if(w&&w>52)out.push({level:'error',text:`주 근로시간이 ${Math.round(w)}시간이에요. 1주 근로시간은 연장근로를 더해도 52시간을 넘을 수 없어요.`});
  return out;
}
const wageLines=(v)=>[
  `임금 : ${val(v.wage_type,'시간급')} ${has(v.wage)?`${comma(num(v.wage))}원`:'__________원'}`,
  `상여금 : ${has(v.bonus)?`있음 (${v.bonus})`:'없음'}`,
  `그 밖의 수당 : ${has(v.allowance)?`있음 (${v.allowance})`:'없음'}`,
  `임금 지급일 : 매월 ${val(v.pay_day,'____')}일 (휴일이면 그 전날 지급)`,
  `지급 방법 : ${check(v.pay_method!=='현금','근로자 명의 계좌로 입금')}   ${check(v.pay_method==='현금','근로자에게 직접 현금 지급')}`,
];
const insuranceLine=v=>`사회보험 : ${check(v.ins_emp!==false,'고용보험')}  ${check(v.ins_acc!==false,'산재보험')}  ${check(v.ins_pen!==false,'국민연금')}  ${check(v.ins_hea!==false,'건강보험')}`;
const laborFields=({period=false,schedule=false}={})=>[
  {section:'계약 기간·일'},
  {id:'start_date',label:period?'계약 시작일':'근로 시작일',type:'date',required:true},
  ...(period?[{id:'end_date',label:'계약 종료일',type:'date',required:true}]:[]),
  {id:'place',label:'근무 장소',placeholder:'○○카페 ○○점',required:true},
  {id:'job',label:'하는 일',placeholder:'음료 제조, 매장 정리',required:true},
  {section:'근로시간·휴일'},
  ...(schedule?[
    {id:'schedule',type:'hidden',value:true},
    ...DAYS.map(d=>({id:`hours_${d}`,label:`${d}요일 근로시간(시간)`,type:'number',step:'0.5',placeholder:'0',group:'days'})),
    {id:'time_note',label:'요일별 시작·끝 시각과 휴게',type:'textarea',placeholder:'월·수·금 10:00~16:00 (휴게 12:00~12:30)'},
  ]:[
    {id:'start_time',label:'시작 시각',type:'time',required:true,value:'09:00'},
    {id:'end_time',label:'끝 시각',type:'time',required:true,value:'18:00'},
    {id:'break_minutes',label:'휴게시간(분)',type:'number',value:'60',help:'4시간마다 30분, 8시간마다 1시간 이상 주어야 해요.'},
    {id:'days_per_week',label:'1주 근무일수',type:'number',value:'5'},
  ]),
  {id:'holiday',label:'주휴일',type:'select',options:['일요일','토요일','월요일','화요일','수요일','목요일','금요일'],value:'일요일',help:'1주 소정근로시간이 15시간 이상이면 유급 주휴일을 줘야 해요.'},
  {section:'임금'},
  {id:'wage_type',label:'임금 형태',type:'select',options:['시간급','일급','월급'],value:schedule?'시간급':'월급'},
  {id:'wage',label:'금액(원)',type:'money',required:true},
  {id:'bonus',label:'상여금(없으면 비워 두기)',placeholder:'명절 상여 각 30만원'},
  {id:'allowance',label:'그 밖의 수당(없으면 비워 두기)',placeholder:'식대 월 20만원'},
  {id:'pay_day',label:'임금 지급일(매월 며칠)',type:'number',value:'10'},
  {id:'pay_method',label:'지급 방법',type:'select',options:['계좌 입금','현금'],value:'계좌 입금'},
  {section:'사회보험'},
  {id:'ins_emp',label:'고용보험',type:'check',value:true},{id:'ins_acc',label:'산재보험',type:'check',value:true},
  {id:'ins_pen',label:'국민연금',type:'check',value:true},{id:'ins_hea',label:'건강보험',type:'check',value:true},
  {section:'특약(선택)'},{id:'extra',label:'그 밖에 정한 내용',type:'textarea',placeholder:'수습 3개월(수습 중에도 최저임금 이상 지급) 등'},
  {section:'사업주'},...party('boss','사업주',{biz:true}),
  {section:'근로자'},...party('worker','근로자',{birth:true}),
  {section:'계약일'},{id:'sign_date',label:'계약일',type:'date',required:true,today:true},
];
function laborBody(v,{title,intro,period=false,schedule=false,teen=false}){
  const b=[{t:'title',text:title},
    {t:'p',text:`${val(v.boss_company||v.boss_name)}(이하 "사업주")과(와) ${val(v.worker_name)}(이하 "근로자")은 다음과 같이 근로계약을 맺는다.${intro?` ${intro}`:''}`},
    {t:'item',n:'1',label:period?'근로계약기간':'근로 시작일',text:period?`${dateKo(v.start_date)}부터 ${dateKo(v.end_date)}까지`:`${dateKo(v.start_date)}부터 (기간을 정하지 않음)`},
    {t:'item',n:'2',label:'근무 장소',text:val(v.place)},
    {t:'item',n:'3',label:'하는 일',text:val(v.job)}];
  if(schedule){
    b.push({t:'item',n:'4',label:'근로일과 근로일별 근로시간',text:'아래 표와 같이 정하며, 휴게시간은 근로시간 도중에 준다.'},
      {t:'table',head:['',...DAYS],rows:[['근로시간',...DAYS.map(d=>has(v[`hours_${d}`])&&num(v[`hours_${d}`])?`${v[`hours_${d}`]}시간`:'-')]]});
    if(has(v.time_note))b.push({t:'p',text:`시작·끝 시각과 휴게 : ${v.time_note}`,indent:true});
    b.push({t:'p',text:`1주 소정근로시간 : ${weeklyHours(v)?`${Math.round(weeklyHours(v)*10)/10}시간`:'____시간'}  ·  주휴일 : 매주 ${val(v.holiday,'____')}`,indent:true});
  }else{
    b.push({t:'item',n:'4',label:'소정근로시간',text:`${timeKo(v.start_time)}부터 ${timeKo(v.end_time)}까지 (휴게시간 ${val(v.break_minutes,'____')}분)`},
      {t:'item',n:'5',label:'근무일·휴일',text:`1주 ${val(v.days_per_week,'__')}일 근무, 주휴일은 매주 ${val(v.holiday,'____')}`});
  }
  let n=schedule?5:6;
  b.push({t:'item',n:String(n++),label:'임금',text:''},...wageLines(v).map(text=>({t:'p',text:`- ${text}`,indent:true})));
  if(schedule)b.push({t:'p',text:'- 정한 근로시간을 넘겨 일하면 법정 근로시간 안이라도 통상임금의 50% 이상을 더해 지급한다.',indent:true});
  b.push({t:'item',n:String(n++),label:'연차 유급휴가',text:schedule?'근로기준법에서 정한 바에 따라 소정근로시간에 비례하여 준다.':'근로기준법에서 정한 바에 따라 준다.'},
    {t:'item',n:String(n++),label:'사회보험',text:insuranceLine(v).replace('사회보험 : ','')},
    {t:'item',n:String(n++),label:'계약서 교부',text:'사업주는 계약을 맺으면서 이 계약서 사본을 근로자가 요구하지 않아도 근로자에게 준다(근로기준법 제17조).'},
    {t:'item',n:String(n++),label:'성실 이행',text:'사업주와 근로자는 이 계약과 취업규칙, 단체협약을 지키고 성실하게 이행한다.'});
  if(teen)b.push({t:'item',n:String(n++),label:'연소근로자',text:'근로자가 18세 미만이면 사업주는 가족관계기록사항에 관한 증명서와 친권자(후견인)의 동의서를 사업장에 갖추어 둔다. 1일 7시간, 1주 35시간을 넘겨 일하게 할 수 없다(당사자 합의 시 1일 1시간, 1주 5시간 한도 연장).'});
  if(has(v.extra))b.push({t:'item',n:String(n++),label:'특약',text:v.extra});
  b.push({t:'item',n:String(n++),label:'그 밖의 사항',text:'이 계약에 정하지 않은 사항은 근로기준법 등 노동관계법령에 따른다.'},
    {t:'date',text:dateKo(v.sign_date)},
    {t:'sign',parties:[signParty(v,'boss','사업주',{biz:true}),signParty(v,'worker','근로자',{birth:true})]});
  return b;
}
const laborCommonFaq=[
  {q:'근로계약서는 꼭 써야 하나요?',a:'네. 사업주는 임금·소정근로시간·휴일·연차휴가·근무 장소와 업무를 서면으로 정해 근로자에게 줘야 해요(근로기준법 제17조). 쓰지 않거나 주지 않으면 500만원 이하 벌금 대상이고, 기간제·단시간 근로자는 과태료도 따로 부과될 수 있어요.'},
  {q:'전자서명으로 맺은 근로계약서도 효력이 있나요?',a:'근로기준법은 서면에 전자문서를 포함한다고 정하고 있어요. 이음에서 서명하면 계약서 지문과 서명 기록이 이음체인에 남고, 서명이 들어간 PDF를 근로자에게 바로 줄 수 있어요.'},
  {q:`2027년 최저임금은 얼마인가요?`,a:`2027년 최저임금은 시간당 ${comma(MIN_WAGE[2027])}원(월 209시간 기준 2,236,300원)이에요. 2026년은 시간당 ${comma(MIN_WAGE[2026])}원이에요. 이 서식은 근로 시작일의 연도 기준으로 최저임금보다 적으면 알려 드려요.`},
];

// ---- 서식 목록(우선순위 순) ----
export const TEMPLATES=[
  {slug:'labor',rank:1,category:'근로',name:'표준 근로계약서 (정규직)',short:'근로계약서',
    seoTitle:'근로계약서 양식 무료 작성 · 정규직 표준 근로계약서 PDF와 전자서명',
    seoDesc:'정규직(기간을 정하지 않은) 근로계약서를 빈칸만 채워 PDF로 만들고, 근로자에게 메일로 서명받아요. 근로기준법 필수 기재사항과 2027년 최저임금 검사 포함.',
    keywords:['근로계약서 양식','표준근로계약서','정규직 근로계약서','근로계약서 작성법'],
    intro:'기간을 정하지 않고 채용하는 직원과 맺는 근로계약서예요. 근로기준법이 꼭 적으라고 정한 임금, 소정근로시간, 휴일, 연차휴가, 근무 장소와 업무가 모두 들어 있어요.',
    points:['근로 시작일, 근무 장소, 하는 일','시작·끝 시각과 휴게시간, 1주 근무일수, 주휴일','임금 형태와 금액, 상여금·수당, 지급일과 방법','연차 유급휴가, 사회보험, 계약서 교부'],
    cautions:['임금이 최저임금보다 적으면 그 부분은 무효예요. 이 서식은 시급으로 바꿔 계산해 알려 드려요.','휴게시간은 4시간 일하면 30분, 8시간 일하면 1시간 이상이에요.','계약서는 근로자에게 꼭 한 부 줘야 해요. 서명이 끝나면 서명 완료 PDF를 그대로 주면 돼요.'],
    faq:laborCommonFaq,parties:[{key:'boss',label:'사업주'},{key:'worker',label:'근로자'}],creatorDefault:'boss',
    fields:laborFields(),warn:v=>wageWarn(v),body:v=>laborBody(v,{title:'근로계약서'})},
  {slug:'part-time',rank:2,category:'근로',name:'아르바이트·단시간 근로계약서',short:'알바 계약서',
    seoTitle:'알바 근로계약서 양식 · 단시간 근로계약서 무료 작성과 전자서명 (2027 최저시급 10,700원)',
    seoDesc:'아르바이트·파트타임(1주 40시간 미만) 근로계약서를 요일별 근로시간까지 채워 PDF로 만들고 메일로 서명받아요. 18세 미만 연소근로자 조항, 최저시급 검사 포함.',
    keywords:['알바 근로계약서','단시간 근로계약서','아르바이트 계약서 양식','파트타임 근로계약서'],
    intro:'1주 40시간보다 적게 일하는 아르바이트·파트타임 근로자와 맺는 계약서예요. 단시간 근로자는 "근로일과 근로일별 근로시간"을 반드시 적어야 해서 요일별 시간표가 들어가요.',
    points:['계약 기간(정하지 않으면 시작일만)','요일별 근로시간 표와 시작·끝 시각, 휴게','시급과 지급일, 초과근로 가산(50% 이상)','주휴일(1주 15시간 이상이면 유급), 사회보험'],
    cautions:['정한 시간보다 더 일하면 1일 8시간 안이라도 50% 이상 더 줘야 해요.','18세 미만은 친권자 동의서와 가족관계증명서를 갖춰야 하고 1일 7시간, 1주 35시간까지예요.','1주 15시간 이상 일하면 주휴수당이 생겨요.'],
    faq:[...laborCommonFaq,{q:'고등학생 알바도 근로계약서를 써야 하나요?',a:'네. 18세 미만이면 근로계약서에 더해 친권자(후견인) 동의서와 가족관계증명서를 사업장에 갖춰야 해요. 이 서식에서 "18세 미만"을 고르면 연소근로자 조항이 들어가요.'}],
    parties:[{key:'boss',label:'사업주'},{key:'worker',label:'근로자'}],creatorDefault:'boss',
    fields:[...laborFields({period:true,schedule:true}).map(f=>f.id==='end_date'?{...f,required:false,label:'계약 종료일(정하지 않으면 비워 두기)'}:f),{section:'근로자 나이'},{id:'teen',label:'근로자가 18세 미만이에요',type:'check'}],
    warn:v=>{const w=wageWarn(v),h=weeklyHours(v);
      if(h&&h>=40)w.push({level:'warn',text:'1주 40시간 이상이면 단시간 근로자가 아니에요. 정규직이나 계약직 서식을 쓰세요.'});
      if(v.teen&&h&&h>35)w.push({level:'error',text:'18세 미만은 1주 35시간까지예요(합의해도 40시간까지).'});
      if(v.teen)for(const d of DAYS){const x=num(v[`hours_${d}`]);if(x&&x>7){w.push({level:'warn',text:`18세 미만은 1일 7시간까지예요(${d}요일 ${x}시간, 합의 시 8시간까지).`});break;}}
      return w;},
    body:v=>laborBody(v,{title:'단시간 근로계약서',period:has(v.end_date),schedule:true,teen:Boolean(v.teen)})},
  {slug:'fixed-term',rank:3,category:'근로',name:'기간제(계약직) 근로계약서',short:'계약직 계약서',
    seoTitle:'계약직 근로계약서 양식 · 기간제 근로계약서 무료 작성과 전자서명',
    seoDesc:'계약 기간이 정해진 계약직(기간제) 근로계약서를 PDF로 만들고 메일로 서명받아요. 근로계약기간과 필수 기재사항, 최저임금 검사 포함.',
    keywords:['계약직 근로계약서','기간제 근로계약서 양식','계약직 계약서'],
    intro:'계약 기간을 정해 채용하는 계약직(기간제) 근로자용이에요. 근로계약기간을 시작일과 종료일로 분명히 적어요.',
    points:['근로계약기간(시작일~종료일)','근무 장소와 업무, 근로시간·휴게, 근무일·주휴일','임금과 지급 방법, 연차휴가, 사회보험'],
    cautions:['기간제 근로자를 2년을 넘겨 계속 쓰면 기간의 정함이 없는 근로자로 봐요(예외 있음).','기간제·단시간 근로자의 근로조건을 서면으로 적지 않으면 과태료가 바로 부과될 수 있어요.'],
    faq:laborCommonFaq,parties:[{key:'boss',label:'사업주'},{key:'worker',label:'근로자'}],creatorDefault:'boss',
    fields:laborFields({period:true}),warn:v=>{const w=wageWarn(v);if(v.start_date&&v.end_date&&v.end_date<v.start_date)w.push({level:'error',text:'계약 종료일이 시작일보다 앞서요.'});return w;},
    body:v=>laborBody(v,{title:'기간제 근로계약서',period:true})},
  {slug:'daily',rank:4,category:'근로',name:'일용직 근로계약서',short:'일용직 계약서',
    seoTitle:'일용직 근로계약서 양식 · 하루 단위 근로계약서 무료 작성과 전자서명',
    seoDesc:'하루 단위로 일하는 일용 근로자와 맺는 근로계약서를 일급·근로시간·근로일까지 채워 PDF로 만들고 서명받아요.',
    keywords:['일용직 근로계약서','일용직 계약서 양식','일용근로계약서'],
    intro:'하루 단위로 고용하는 일용 근로자용이에요. 일하는 날, 일급, 근로시간과 휴게를 분명히 적어요. 건설 현장은 건설업 전용 조항(퇴직공제 등)을 따로 확인하세요.',
    points:['근로일(기간)과 근무 장소, 하는 일','시작·끝 시각과 휴게시간','일급과 지급일·방법, 사회보험'],
    cautions:['일당도 시간으로 나눠 최저임금 이상이어야 해요.','하루 8시간을 넘기면 연장근로 가산(50%)이 붙어요(5인 이상 사업장).'],
    faq:laborCommonFaq,parties:[{key:'boss',label:'사업주'},{key:'worker',label:'근로자'}],creatorDefault:'boss',
    fields:laborFields({period:true}).map(f=>f.id==='wage_type'?{...f,value:'일급'}:f.id==='start_date'?{...f,label:'첫 근로일'}:f.id==='end_date'?{...f,label:'마지막 근로일'}:f.id==='pay_day'?{...f,label:'임금 지급일(매월 며칠, 매일 지급이면 비워 두기)',value:''}:f),
    warn:v=>wageWarn(v),body:v=>laborBody(v,{title:'일용 근로계약서',period:true})},
  {slug:'freelance',rank:5,category:'일·용역',name:'프리랜서 용역(업무위탁) 계약서',short:'프리랜서 계약서',
    seoTitle:'프리랜서 계약서 양식 · 외주 용역 계약서 무료 작성과 전자서명',
    seoDesc:'디자인·개발·영상·강의 같은 외주 일을 맡길 때 쓰는 프리랜서 용역 계약서. 업무 범위, 대금과 지급일, 원천징수 3.3%, 결과물 권리, 비밀유지까지 채워 PDF로 만들고 서명받아요.',
    keywords:['프리랜서 계약서','용역 계약서 양식','외주 계약서','업무위탁 계약서'],
    intro:'일의 결과물을 받고 대가를 주는 외주·프리랜서 계약서예요. 무엇을 언제까지 만들지, 얼마를 언제 주는지, 고칠 범위와 결과물 권리를 분명히 적어 다툼을 줄여요.',
    points:['업무 내용과 결과물, 납품 기한','대금, 지급 시기(선금·잔금), 세금(원천징수 3.3%)','수정 횟수, 검수 기간, 결과물 권리, 비밀유지, 해지'],
    cautions:['출퇴근 시간과 업무 지시를 받는 등 실제로 근로자처럼 일하면 이름이 용역 계약이어도 근로기준법이 적용될 수 있어요.','사업자가 개인 프리랜서에게 대금을 줄 때는 보통 3.3%(사업소득 3% + 지방소득세 0.3%)를 원천징수해요.'],
    faq:[{q:'프리랜서 계약서에 꼭 넣어야 할 것은?',a:'업무 범위와 결과물, 납품 기한, 대금과 지급 시기, 수정·검수 기준, 결과물 권리(저작권) 귀속, 비밀유지, 계약 해지와 손해배상이에요. 이 서식에 모두 들어 있어요.'},{q:'선금은 얼마가 적당한가요?',a:'법으로 정한 비율은 없어요. 보통 30~50%를 선금으로 받고 잔금은 검수 후에 받는 경우가 많아요.'},{q:'결과물 저작권은 누구에게 가나요?',a:'계약서에 정한 대로 따라요. 이 서식은 "대금을 모두 받으면 맡긴 사람에게 넘긴다"를 기본으로 하고, 포트폴리오 사용 여부를 고를 수 있어요.'}],
    parties:[{key:'client',label:'맡기는 사람(갑)'},{key:'freelancer',label:'일하는 사람(을)'}],creatorDefault:'client',
    fields:[{section:'일의 내용'},{id:'title',label:'용역 이름',placeholder:'쇼핑몰 상세페이지 디자인',required:true},
      {id:'scope',label:'업무 내용과 결과물',type:'textarea',required:true,placeholder:'상세페이지 3종 디자인, 원본 파일(PSD) 포함'},
      {id:'start_date',label:'시작일',type:'date'},{id:'due_date',label:'납품 기한',type:'date',required:true},
      {id:'revisions',label:'무료 수정 횟수',type:'number',value:'2'},{id:'review_days',label:'검수 기간(일)',type:'number',value:'7'},
      {section:'대금'},{id:'fee',label:'총 대금(원)',type:'money',required:true},{id:'vat',label:'부가세',type:'select',options:['별도','포함','해당 없음(개인 간)'],value:'해당 없음(개인 간)'},
      {id:'deposit',label:'선금(원, 없으면 비워 두기)',type:'money'},{id:'deposit_date',label:'선금 지급일',type:'date'},
      {id:'balance_when',label:'잔금 지급 시기',value:'검수 완료 후 7일 이내'},{id:'account',label:'받을 계좌',placeholder:'○○은행 000-0000-0000 (예금주)'},
      {id:'withholding',label:'원천징수 3.3% 후 지급',type:'check',value:true},
      {section:'권리·비밀'},{id:'ip',label:'결과물 권리',type:'select',options:['대금을 모두 받으면 갑에게 넘긴다','을이 가지고 갑에게 사용을 허락한다'],value:'대금을 모두 받으면 갑에게 넘긴다'},
      {id:'portfolio',label:'을이 포트폴리오로 써도 돼요',type:'check',value:true},
      {section:'특약(선택)'},{id:'extra',label:'그 밖에 정한 내용',type:'textarea'},
      {section:'갑(맡기는 사람)'},...party('client','갑'),{section:'을(일하는 사람)'},...party('freelancer','을'),
      {section:'계약일'},{id:'sign_date',label:'계약일',type:'date',required:true,today:true}],
    warn:v=>{const w=[],fee=num(v.fee),dep=num(v.deposit);if(fee&&dep&&dep>fee)w.push({level:'error',text:'선금이 총 대금보다 커요.'});if(v.start_date&&v.due_date&&v.due_date<v.start_date)w.push({level:'error',text:'납품 기한이 시작일보다 앞서요.'});return w;},
    body:v=>{const fee=num(v.fee),dep=num(v.deposit);return [{t:'title',text:'용역(업무위탁) 계약서'},
      {t:'p',text:`${val(v.client_name)}(이하 "갑")과 ${val(v.freelancer_name)}(이하 "을")은 아래 용역에 관하여 다음과 같이 계약한다.`},
      {t:'item',n:'제1조',label:'용역',text:`${val(v.title)}`},{t:'p',text:`업무 내용과 결과물 : ${val(v.scope)}`,indent:true},
      {t:'item',n:'제2조',label:'기간',text:`${has(v.start_date)?`${dateKo(v.start_date)}부터 `:''}${dateKo(v.due_date)}까지 결과물을 갑에게 넘긴다.`},
      {t:'item',n:'제3조',label:'대금',text:`${moneyKo(v.fee)} (부가세 ${val(v.vat,'별도')})`},
      ...(dep?[{t:'p',text:`- 선금 : ${moneyKo(dep)}, ${dateKo(v.deposit_date)}까지 지급`,indent:true},{t:'p',text:`- 잔금 : ${fee?moneyKo(fee-dep):moneyKo('')}, ${val(v.balance_when)} 지급`,indent:true}]
        :[{t:'p',text:`- 지급 시기 : ${val(v.balance_when)} 전액 지급`,indent:true}]),
      {t:'p',text:`- 받을 계좌 : ${val(v.account)}`,indent:true},
      ...(v.withholding!==false?[{t:'p',text:'- 갑이 원천징수 의무자이면 관계 법령에 따라 세금(사업소득 3%, 지방소득세 0.3%)을 떼고 지급한다.',indent:true}]:[]),
      {t:'item',n:'제4조',label:'검수와 수정',text:`갑은 결과물을 받은 날부터 ${val(v.review_days,'7')}일 안에 검수하고, 그 기간에 이의가 없으면 검수를 마친 것으로 본다. 을은 처음 합의한 범위 안에서 ${val(v.revisions,'2')}회까지 무료로 고친다. 범위를 넘는 수정과 추가 작업은 따로 합의한다.`},
      {t:'item',n:'제5조',label:'결과물 권리',text:v.ip==='을이 가지고 갑에게 사용을 허락한다'?'결과물의 저작권은 을이 가지며, 갑은 이 계약의 목적 안에서 기간 제한 없이 쓸 수 있다.':'결과물의 저작권 등 권리는 갑이 대금을 모두 지급하면 갑에게 넘어간다.'},
      {t:'p',text:v.portfolio!==false?'을은 갑의 영업비밀이 드러나지 않는 범위에서 결과물을 포트폴리오로 쓸 수 있다.':'을은 갑의 동의 없이 결과물을 포트폴리오 등 다른 용도로 쓰지 않는다.',indent:true},
      {t:'item',n:'제6조',label:'비밀유지',text:'갑과 을은 이 계약으로 알게 된 상대방의 영업상 비밀을 계약이 끝난 뒤에도 다른 사람에게 알리지 않는다.'},
      {t:'item',n:'제7조',label:'독립 수행',text:'을은 자기 책임과 방법으로 업무를 하며, 갑은 근로시간이나 업무 방법을 지시하지 않는다.'},
      {t:'item',n:'제8조',label:'해지',text:'한쪽이 계약을 어기고 7일 이상 기간을 정해 고치라고 알렸는데도 고치지 않으면 상대방은 계약을 해지할 수 있다. 갑의 사정으로 해지하면 갑은 그때까지 한 일에 대한 대금을 지급한다.'},
      {t:'item',n:'제9조',label:'손해배상',text:'한쪽이 계약을 어겨 상대방에게 손해를 입히면 이를 배상한다.'},
      ...(has(v.extra)?[{t:'item',n:'제10조',label:'특약',text:v.extra}]:[]),
      {t:'item',n:has(v.extra)?'제11조':'제10조',label:'그 밖의 사항',text:'이 계약에 정하지 않은 사항은 갑과 을이 합의하여 정하고, 합의가 안 되면 민법 등 관계 법령과 일반 관례에 따른다.'},
      {t:'date',text:dateKo(v.sign_date)},{t:'sign',parties:[signParty(v,'client','갑'),signParty(v,'freelancer','을')]}];}},
  {slug:'sale',rank:6,category:'물건',name:'물품 매매 계약서 (중고 직거래)',short:'중고 거래 계약서',
    seoTitle:'중고거래 계약서 양식 · 물품 매매 계약서 무료 작성과 전자서명',
    seoDesc:'중고 직거래나 개인 간 물건을 사고팔 때 쓰는 매매 계약서. 물건 상태와 하자 고지, 금액, 인도일, 환불 조건을 적어 PDF로 만들고 서명받아요.',
    keywords:['중고거래 계약서','물품 매매 계약서 양식','개인간 매매계약서','중고 직거래 계약서'],
    intro:'중고 물건이나 개인 간 물건을 사고팔 때 쓰는 계약서예요. 판매자가 알고 있는 하자를 적어 두면 나중에 "몰랐다"는 다툼을 줄일 수 있어요. 자동차·부동산처럼 등록·등기가 필요한 물건은 전용 서식을 쓰세요.',
    points:['물건 이름·모델·일련번호와 상태, 알린 하자','금액과 지급 방법, 계약금','건네는 날과 방법, 소유권, 환불 조건'],
    cautions:['사진을 함께 남겨 두면 좋아요. 이음 증거 보관함에 사진 지문을 기록할 수 있어요.','판매자가 알면서 숨긴 하자는 계약서와 상관없이 책임질 수 있어요.'],
    faq:[{q:'중고거래도 계약서를 써야 하나요?',a:'법으로 꼭 써야 하는 건 아니지만, 금액이 크거나 하자 다툼이 걱정되면 물건 상태와 환불 조건을 적어 두는 게 좋아요.'},{q:'택배 거래도 쓸 수 있나요?',a:'네. 건네는 방법에 "택배"와 보내는 날을 적으면 돼요. 받은 뒤 확인 기간도 정해 두세요.'}],
    parties:[{key:'seller',label:'파는 사람(매도인)'},{key:'buyer',label:'사는 사람(매수인)'}],creatorDefault:'seller',
    fields:[{section:'물건'},{id:'item',label:'물건 이름',placeholder:'노트북 ○○ 15인치',required:true},{id:'model',label:'모델·일련번호',placeholder:'모델명 / S/N'},
      {id:'condition',label:'상태',type:'textarea',placeholder:'2024년 구입, 배터리 사이클 120회, 화면 이상 없음'},{id:'defects',label:'알린 하자(없으면 "없음")',type:'textarea',placeholder:'왼쪽 모서리 찍힘'},
      {id:'accessories',label:'함께 주는 것',placeholder:'충전기, 박스'},
      {section:'금액'},{id:'price',label:'매매 대금(원)',type:'money',required:true},{id:'deposit',label:'계약금(원, 없으면 비워 두기)',type:'money'},
      {id:'pay_method',label:'지급 방법',type:'select',options:['계좌 이체','현금','안전거래(에스크로)'],value:'계좌 이체'},
      {section:'건네기'},{id:'delivery_date',label:'건네는 날',type:'date',required:true},{id:'delivery_method',label:'건네는 방법',type:'select',options:['직접 만나서','택배','퀵'],value:'직접 만나서'},
      {id:'inspect_days',label:'받은 뒤 확인 기간(일)',type:'number',value:'3'},
      {id:'refund',label:'환불 조건',type:'select',options:['알리지 않은 하자가 확인 기간 안에 발견되면 환불','단순 변심 환불 없음, 알리지 않은 하자만 환불','환불 없음(현 상태 그대로 매매)'],value:'단순 변심 환불 없음, 알리지 않은 하자만 환불'},
      {section:'특약(선택)'},{id:'extra',label:'그 밖에 정한 내용',type:'textarea'},
      {section:'파는 사람'},...party('seller','매도인'),{section:'사는 사람'},...party('buyer','매수인'),
      {section:'계약일'},{id:'sign_date',label:'계약일',type:'date',required:true,today:true}],
    warn:v=>{const w=[],p=num(v.price),d=num(v.deposit);if(p&&d&&d>p)w.push({level:'error',text:'계약금이 매매 대금보다 커요.'});return w;},
    body:v=>{const p=num(v.price),d=num(v.deposit);return [{t:'title',text:'물품 매매 계약서'},
      {t:'p',text:`매도인 ${val(v.seller_name)}(이하 "매도인")과 매수인 ${val(v.buyer_name)}(이하 "매수인")은 아래 물건을 다음과 같이 사고판다.`},
      {t:'item',n:'제1조',label:'물건',text:`${val(v.item)}${has(v.model)?` (${v.model})`:''}`},
      {t:'p',text:`- 상태 : ${val(v.condition)}`,indent:true},{t:'p',text:`- 매도인이 알린 하자 : ${val(v.defects,'없음')}`,indent:true},{t:'p',text:`- 함께 주는 것 : ${val(v.accessories,'없음')}`,indent:true},
      {t:'item',n:'제2조',label:'매매 대금',text:`${moneyKo(v.price)}, ${val(v.pay_method)}`},
      ...(d?[{t:'p',text:`- 계약금 ${moneyKo(d)}은 계약할 때, 잔금 ${p?moneyKo(p-d):moneyKo('')}은 물건을 건넬 때 지급한다.`,indent:true}]:[{t:'p',text:'- 대금은 물건을 건넬 때 모두 지급한다.',indent:true}]),
      {t:'item',n:'제3조',label:'건네기',text:`매도인은 ${dateKo(v.delivery_date)}에 ${val(v.delivery_method)}(으)로 물건을 넘기고, 대금을 모두 받으면 소유권도 넘어간다.`},
      {t:'item',n:'제4조',label:'확인과 환불',text:`매수인은 물건을 받은 날부터 ${val(v.inspect_days,'3')}일 안에 상태를 확인한다. 환불 조건 : ${val(v.refund)}. 환불할 때 매수인은 받은 그대로 돌려주고 매도인은 받은 대금을 돌려준다.`},
      {t:'item',n:'제5조',label:'보증',text:'매도인은 물건이 자기 소유이고 다른 사람의 권리(담보, 압류, 할부 미납 등)가 없음을 확인한다.'},
      ...(d?[{t:'item',n:'제6조',label:'계약 해제',text:'잔금을 주기 전까지 매수인은 계약금을 포기하고, 매도인은 계약금의 두 배를 돌려주고 계약을 해제할 수 있다.'}]:[]),
      ...(has(v.extra)?[{t:'item',n:'특약',label:'특약',text:v.extra}]:[]),
      {t:'p',text:'이 계약에 정하지 않은 사항은 민법과 일반 관례에 따른다.'},
      {t:'date',text:dateKo(v.sign_date)},{t:'sign',parties:[signParty(v,'seller','매도인'),signParty(v,'buyer','매수인')]}];}},
  {slug:'loan',rank:7,category:'돈',name:'차용증 (금전소비대차 계약서)',short:'차용증',
    seoTitle:'차용증 양식 · 개인 간 돈 빌릴 때 차용증 무료 작성과 전자서명 (최고이자율 연 20%)',
    seoDesc:'개인 간 돈을 빌려주고 빌릴 때 쓰는 차용증. 금액을 한글·숫자로 적고, 이자(연 20% 이하), 갚는 날, 지연이자, 기한이익 상실까지 채워 PDF로 만들고 메일로 서명받아요.',
    keywords:['차용증 양식','차용증 쓰는법','금전소비대차계약서','개인간 차용증'],
    intro:'돈을 빌려주고 빌릴 때 쓰는 계약서예요. 빌린 금액, 이자, 갚는 날과 방법을 적어 두면 나중에 빌려준 사실과 조건을 증명하기 쉬워요. 이음에서 서명하면 언제 누가 동의했는지 이음체인에 남아요.',
    points:['빌려준 금액(한글과 숫자 함께)과 빌려준 날, 받은 방법','이자율(연 20% 이하)과 이자 내는 날','갚는 날과 방법, 늦게 갚을 때 지연이자','기한이익 상실(이자 연체 시 남은 돈 한꺼번에), 연대보증인(선택)'],
    cautions:['이자는 연 20%를 넘을 수 없어요. 넘는 부분은 무효이고, 이미 냈다면 원금에 넣거나 돌려받을 수 있어요.','이자를 정하지 않으면 개인 간에는 이자가 없는 것으로 봐요. 지연이자는 따로 정하지 않으면 법정이율(연 5%)이에요.','가족 간 큰 금액은 증여로 볼 수 있어요. 이자와 갚는 기록을 남기고 세무 상담을 받아 보세요.','계좌로 보내고 받은 기록을 함께 남겨 두세요.'],
    faq:[{q:'차용증에 꼭 들어가야 할 것은?',a:'빌려주는 사람과 빌리는 사람, 금액, 빌려준 날, 갚는 날, 이자(있으면), 갚는 방법이에요. 금액은 고쳐 쓰지 못하게 한글과 숫자를 함께 적는 게 좋아요.'},{q:'개인 간 이자는 얼마까지 받을 수 있나요?',a:'이자제한법에 따라 연 20%까지예요. 이 서식은 20%를 넘으면 PDF를 만들지 않아요.'},{q:'공증을 받아야 효력이 있나요?',a:'아니요. 차용증은 당사자 서명만으로도 효력이 있어요. 공증(공정증서)은 소송 없이 바로 강제집행할 수 있게 해 주는 것이고, 이음의 기록은 언제 누가 동의했는지 증명하는 존재 증명이에요.'},{q:'돈을 갚으면 어떻게 하나요?',a:'"변제 확인서"를 함께 쓰세요. 받은 금액과 남은 금액을 적고 빌려준 사람이 서명하면 돼요.'}],
    parties:[{key:'lender',label:'빌려주는 사람(채권자)'},{key:'borrower',label:'빌리는 사람(채무자)'},{key:'guarantor',label:'연대보증인',optional:true}],creatorDefault:'lender',
    fields:[{section:'빌린 돈'},{id:'amount',label:'빌려준 금액(원)',type:'money',required:true},{id:'lend_date',label:'빌려준 날',type:'date',required:true},
      {id:'lend_method',label:'건넨 방법',type:'select',options:['계좌 이체','현금'],value:'계좌 이체'},{id:'purpose',label:'쓰는 곳(선택)',placeholder:'전세 보증금 일부'},
      {section:'이자'},{id:'rate',label:'이자율(연 %, 이자 없으면 0)',type:'number',step:'0.1',value:'0'},{id:'interest_day',label:'이자 내는 날(매월 며칠)',type:'number'},
      {section:'갚기'},{id:'due_date',label:'갚는 날',type:'date',required:true},{id:'repay_type',label:'갚는 방식',type:'select',options:['갚는 날에 한꺼번에','매월 나누어'],value:'갚는 날에 한꺼번에'},
      {id:'installment',label:'매월 갚을 금액(원, 나누어 갚을 때)',type:'money'},{id:'account',label:'갚을 계좌',placeholder:'○○은행 000-0000-0000 (예금주)'},
      {id:'late_rate',label:'지연이자(연 %, 비우면 법정이율)',type:'number',step:'0.1'},
      {id:'accel',label:'이자나 할부금을 2회 이상 밀리면 남은 돈을 한꺼번에 갚기',type:'check',value:true},
      {section:'특약(선택)'},{id:'extra',label:'그 밖에 정한 내용',type:'textarea'},
      {section:'빌려주는 사람'},...party('lender','채권자'),{section:'빌리는 사람'},...party('borrower','채무자',{birth:true}),
      {section:'연대보증인(선택)'},{id:'use_guarantor',label:'연대보증인을 둬요',type:'check'},...party('guarantor','연대보증인',{birth:true}).map(f=>({...f,required:false,when:'use_guarantor'})),
      {id:'guarantee_limit',label:'보증 최고액(원)',type:'money',when:'use_guarantor',help:'보증은 최고액을 서면으로 정해야 효력이 있어요(민법 제428조의3).'},
      {section:'작성일'},{id:'sign_date',label:'작성일',type:'date',required:true,today:true}],
    warn:v=>{const w=[],r=num(v.rate),l=num(v.late_rate);
      if(r!=null&&r>MAX_INTEREST)w.push({level:'block',text:`이자율은 연 ${MAX_INTEREST}%를 넘을 수 없어요(이자제한법). 넘는 부분은 무효예요.`});
      if(l!=null&&l>MAX_INTEREST)w.push({level:'block',text:`지연이자도 이자로 보아 연 ${MAX_INTEREST}%를 넘을 수 없어요.`});
      if(v.lend_date&&v.due_date&&v.due_date<v.lend_date)w.push({level:'error',text:'갚는 날이 빌려준 날보다 앞서요.'});
      if(v.use_guarantor&&!num(v.guarantee_limit))w.push({level:'error',text:'연대보증인을 두면 보증 최고액을 적어야 보증이 효력이 있어요.'});
      if(v.repay_type==='매월 나누어'&&!num(v.installment))w.push({level:'warn',text:'매월 갚을 금액을 적어 주세요.'});
      return w;},
    body:v=>{const r=num(v.rate)||0;return [{t:'title',text:'차 용 증'},{t:'p',text:'(금전소비대차 계약서)',center:true},
      {t:'big',text:moneyKo(v.amount)},
      {t:'p',text:`채무자 ${val(v.borrower_name)}은(는) 채권자 ${val(v.lender_name)}에게서 위 금액을 ${dateKo(v.lend_date)} ${val(v.lend_method)}(으)로 빌렸음을 확인하고, 다음과 같이 갚을 것을 약속한다.`},
      ...(has(v.purpose)?[{t:'item',n:'제1조',label:'쓰는 곳',text:v.purpose}]:[]),
      {t:'item',n:'제2조',label:'이자',text:r>0?`연 ${r}%로 하며, 매월 ${val(v.interest_day,'____')}일에 그달 이자를 낸다.`:'이자는 없다.'},
      {t:'item',n:'제3조',label:'갚는 날과 방법',text:v.repay_type==='매월 나누어'?`매월 ${has(v.installment)?moneyKo(v.installment):moneyKo('')}씩 나누어 갚되, ${dateKo(v.due_date)}까지 모두 갚는다.`:`${dateKo(v.due_date)}에 한꺼번에 갚는다.`},
      {t:'p',text:`갚을 계좌 : ${val(v.account)}`,indent:true},
      {t:'item',n:'제4조',label:'지연이자',text:`갚는 날이 지나도 갚지 않으면 남은 원금에 ${has(v.late_rate)?`연 ${v.late_rate}%`:'법정이율'}의 지연이자를 더해 갚는다.`},
      ...(v.accel!==false?[{t:'item',n:'제5조',label:'기한이익 상실',text:'채무자가 이자나 나누어 갚을 돈을 2회 이상 밀리면 채권자의 청구에 따라 남은 원금과 이자를 한꺼번에 갚는다.'}]:[]),
      ...(v.use_guarantor?[{t:'item',n:'제6조',label:'연대보증',text:`연대보증인 ${val(v.guarantor_name)}은(는) 이 채무를 ${moneyKo(v.guarantee_limit)}을 최고액으로 하여 채무자와 연대하여 갚는다.`}]:[]),
      ...(has(v.extra)?[{t:'item',n:'특약',label:'특약',text:v.extra}]:[]),
      {t:'p',text:'이 계약에 정하지 않은 사항은 민법과 이자제한법 등 관계 법령에 따른다.'},
      {t:'date',text:dateKo(v.sign_date)},
      {t:'sign',parties:[signParty(v,'lender','채권자'),signParty(v,'borrower','채무자',{birth:true}),...(v.use_guarantor?[signParty(v,'guarantor','연대보증인',{birth:true})]:[])]}];}},
  {slug:'repayment',rank:8,category:'돈',name:'변제 확인서 (돈 갚은 확인서)',short:'변제 확인서',
    seoTitle:'변제확인서 양식 · 빌린 돈 갚았다는 확인서 무료 작성과 전자서명',
    seoDesc:'빌린 돈을 갚았다는 사실을 채권자에게 확인받는 변제 확인서(영수증). 받은 금액과 남은 금액, 차용증 효력까지 적어 PDF로 만들고 서명받아요.',
    keywords:['변제확인서 양식','채무변제확인서','돈 갚은 확인서','차용금 영수증'],
    intro:'빌린 돈을 일부 또는 전부 갚았을 때 빌려준 사람에게 받는 확인서예요. 다 갚았다면 차용증 효력이 끝났다는 것까지 적어 두면 나중에 다시 청구받는 일을 막을 수 있어요.',
    points:['원래 차용증 날짜와 금액','이번에 받은 금액과 받은 날·방법','남은 금액(다 갚았으면 0원), 차용증 효력'],
    cautions:['계좌로 갚았다면 이체 기록도 함께 보관하세요.','다 갚았다면 원래 차용증을 돌려받거나 파기했다는 내용을 적어 두세요.'],
    faq:[{q:'변제확인서는 누가 서명하나요?',a:'돈을 받은 채권자가 서명해야 해요. 이음에서는 갚은 사람이 확인서를 만들고 채권자에게 서명 요청을 보내면 돼요.'},{q:'일부만 갚았을 때도 쓰나요?',a:'네. 받은 금액과 남은 금액을 적으면 일부 변제 확인서가 돼요.'}],
    parties:[{key:'borrower',label:'갚은 사람(채무자)'},{key:'lender',label:'받은 사람(채권자)'}],creatorDefault:'borrower',
    fields:[{section:'원래 빌린 돈'},{id:'loan_date',label:'차용증 작성일(빌린 날)',type:'date'},{id:'loan_amount',label:'빌린 금액(원)',type:'money',required:true},
      {section:'이번에 갚은 돈'},{id:'paid',label:'받은 금액(원)',type:'money',required:true},{id:'paid_date',label:'받은 날',type:'date',required:true},
      {id:'paid_method',label:'받은 방법',type:'select',options:['계좌 이체','현금'],value:'계좌 이체'},{id:'remain',label:'남은 금액(원, 다 갚았으면 0)',type:'money',value:'0'},
      {id:'void',label:'다 갚아서 차용증 효력이 끝났음을 확인해요',type:'check',value:true},
      {section:'갚은 사람'},...party('borrower','채무자'),{section:'받은 사람'},...party('lender','채권자'),
      {section:'작성일'},{id:'sign_date',label:'작성일',type:'date',required:true,today:true}],
    warn:v=>{const w=[];if(v.void&&num(v.remain))w.push({level:'error',text:'남은 금액이 있으면 "효력이 끝났음"을 고를 수 없어요.'});return w;},
    body:v=>[{t:'title',text:'변제 확인서'},{t:'big',text:moneyKo(v.paid)},
      {t:'p',text:`채권자 ${val(v.lender_name)}은(는) 채무자 ${val(v.borrower_name)}에게서 위 금액을 ${dateKo(v.paid_date)} ${val(v.paid_method)}(으)로 틀림없이 받았음을 확인한다.`},
      {t:'item',n:'1',label:'원래 채무',text:`${has(v.loan_date)?`${dateKo(v.loan_date)} 작성한 차용증에 따른 `:''}${moneyKo(v.loan_amount)}`},
      {t:'item',n:'2',label:'남은 금액',text:num(v.remain)?moneyKo(v.remain):'없음 (모두 갚음)'},
      ...(v.void&&!num(v.remain)?[{t:'item',n:'3',label:'효력',text:'위 채무는 모두 갚았으므로 원래 차용증은 효력을 잃으며, 채권자는 이 채무에 관하여 더는 청구하지 않는다.'}]:[]),
      {t:'date',text:dateKo(v.sign_date)},{t:'sign',parties:[signParty(v,'lender','채권자(받은 사람)'),signParty(v,'borrower','채무자(갚은 사람)')]}]},
];

export const templateBySlug=s=>TEMPLATES.find(t=>t.slug===s)||null;
// 입력 기본값: 오늘 날짜 등
export function defaults(t,today=new Date()){
  const iso=new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10),v={};
  for(const f of t.fields){if(!f.id)continue;if(f.today)v[f.id]=iso;else if(f.value!==undefined)v[f.id]=f.value;}
  return v;
}
// 필수 칸과 서식별 검사. level: block(만들 수 없음)·error(고쳐야 함)·warn(확인)
export function validate(t,v){
  const out=[];
  for(const f of t.fields)if(f.required&&(!f.when||v[f.when])&&!has(v[f.id]))out.push({level:'missing',field:f.id,text:`${f.label}을(를) 적어 주세요.`});
  return [...out,...(t.warn?.(v)||[])];
}
// 서명할 사람: 0=만드는 사람(내 역할), 그다음 나머지(선택 당사자는 쓸 때만)
export function signerOrder(t,v,me=t.creatorDefault){
  const list=t.parties.filter(p=>!p.optional||v[`use_${p.key}`]);
  return [list.find(p=>p.key===me)||list[0],...list.filter(p=>p.key!==me)];
}
// 조항 번호를 빠짐없이 다시 매긴다(선택 조항을 빼도 제1조부터 차례로).
export function blocksOf(t,v){
  let a=0,d=0;
  return t.body(v).map(b=>{
    if(b.t!=='item')return b;
    if(/^제\d+조$/.test(b.n))return {...b,n:`제${++a}조`};
    if(/^\d+$/.test(b.n))return {...b,n:String(++d)};
    return b;
  });
}
