import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {TEMPLATES,templateBySlug,defaults,validate,signerOrder,blocksOf,hangulMoney,moneyKo,MIN_WAGE,MAX_INTEREST} from '../public/contract-templates.js';
import {PAGES} from '../lib/site-pages.js';
import {GO_TARGETS} from '../lib/funnel.js';

test('금액은 한글과 숫자로 함께 적는다',()=>{
  assert.equal(hangulMoney(10000000),'일천만');assert.equal(hangulMoney(12345000),'일천이백삼십사만오천');assert.equal(hangulMoney(300000000),'삼억');
  assert.equal(moneyKo(5000000),'금 오백만원정 (₩5,000,000)');assert.match(moneyKo(''),/____/);
});
test('서식은 우선순위 순서이고 빈칸·기본값으로도 문서가 만들어진다',()=>{
  assert.deepEqual(TEMPLATES.map(t=>t.rank),TEMPLATES.map((_,i)=>i+1));
  assert.equal(new Set(TEMPLATES.map(t=>t.slug)).size,TEMPLATES.length);
  for(const t of TEMPLATES){
    for(const v of [{},defaults(t,new Date('2027-01-05T00:00:00Z'))]){
      const b=blocksOf(t,v);assert.equal(b[0].t,'title',t.slug);assert.ok(b.some(x=>x.t==='sign'),t.slug);
      const nums=b.filter(x=>x.t==='item'&&/^제\d+조$/.test(x.n)).map(x=>x.n);nums.forEach((n,i)=>assert.equal(n,`제${i+1}조`,t.slug));
    }
    assert.ok(t.faq.length>=2&&t.points.length&&t.cautions.length&&t.seoTitle&&t.seoDesc,t.slug);
    assert.ok(PAGES.some(p=>p.path===`/contracts/templates/${t.slug}`),t.slug);
    assert.equal(GO_TARGETS[`t-${t.slug}`],`/contracts/templates/${t.slug}`);
  }
});
test('최저임금·이자 상한·연소근로자 검사',()=>{
  assert.equal(MIN_WAGE[2027],10700);assert.equal(MAX_INTEREST,20);
  const pt=templateBySlug('part-time');
  const low=validate(pt,{...defaults(pt),start_date:'2027-01-05',wage:'9000',hours_월:'5'});assert.ok(low.some(x=>x.level==='error'&&/10,700원/.test(x.text)));
  const ok=validate(pt,{...defaults(pt),start_date:'2027-01-05',wage:'10700',hours_월:'5'});assert.ok(!ok.some(x=>x.level==='error'));
  assert.ok(validate(pt,{...defaults(pt),teen:true,hours_월:'8',hours_화:'8',hours_수:'8',hours_목:'8',hours_금:'8'}).some(x=>/35시간/.test(x.text)));
  const lb=templateBySlug('labor');
  assert.ok(validate(lb,{...defaults(lb),start_date:'2027-01-02',wage_type:'월급',wage:'2000000'}).some(x=>x.level==='error'));
  assert.ok(!validate(lb,{...defaults(lb),start_date:'2027-01-02',wage_type:'월급',wage:'2240000'}).some(x=>x.level==='error'));
  const ln=templateBySlug('loan');
  assert.ok(validate(ln,{...defaults(ln),rate:'25'}).some(x=>x.level==='block'));
  assert.ok(!validate(ln,{...defaults(ln),rate:'20'}).some(x=>x.level==='block'));
  assert.ok(validate(ln,{...defaults(ln),use_guarantor:true}).some(x=>/최고액/.test(x.text)));
  assert.deepEqual(signerOrder(ln,{use_guarantor:true},'borrower').map(p=>p.key),['borrower','lender','guarantor']);
  assert.deepEqual(signerOrder(ln,{},'lender').map(p=>p.key),['lender','borrower']);
});
test('서식 페이지는 생성 결과와 같다',()=>{
  execFileSync(process.execPath,[new URL('../scripts/contract-templates.mjs',import.meta.url).pathname,'--check'],{stdio:'pipe'});
});
