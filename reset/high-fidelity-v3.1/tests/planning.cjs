const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const scripts = ['places.js','intent.js','planner.js','context.js','patch.js']
  .map(file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8')).join('\n');
const api = vm.runInNewContext(scripts + '\n({profile,generate,getPlace,budgetAllows,unresolvedBudget,priced,flatRows,stop,patchPlan,prepareContext,setPreferences,bookSource,alternatives,clockMinutes,toClock,planBudgetConflicts})', {structuredClone});
let passed=0;
function check(label, test) {test();console.log('PASS',label);passed++;}
const json = value => JSON.parse(JSON.stringify(value));
function setup(text='', city='东京', length=5) {
  return api.prepareContext({city,length,pref:{text,tags:[]},days:Array.from({length},()=>({area:'自由安排',rows:[]})),saved:[],moments:[]});
}
const placesFor = t=>t.days.flatMap(d=>d.rows.map(api.getPlace).filter(Boolean));
check('Explicit exclusions win over words, chips, saved places and contradictory model hints',()=>{
  const pref=api.profile('我不喜欢咖啡，不想去高处，只想散步',['咖啡'],{hints:[{tag:'高处',evidence:'不想去高处'}]},'东京');
  assert.deepEqual(json(pref.excluded),['咖啡','高处']);
  assert.deepEqual(json(pref.tags),['散步']);
  const t=setup();t.saved=['kuracafe','metro'];t.days=api.generate(t,pref);
  assert.ok(placesFor(t).length>=5);
  assert.ok(placesFor(t).every(p=>!p.tags.includes('咖啡')&&!p.tags.includes('高处')));
});
check('Negative list scope and place-specific exclusion',()=>{
  const p=api.profile('别安排咖啡和观景台，跳过浅草寺，但想去美术馆',[],null,'东京');
  assert.deepEqual(json(p.excluded),['咖啡','高处']);
  assert.ok(p.excludedPlaces.includes('senso')&&p.tags.includes('文化'));
});
check('Double negation and only outdoor wording',()=>{
  const p=api.profile('不是不喜欢咖啡，但我不想爬高处。');
  assert.ok(p.tags.includes('咖啡'));
  assert.ok(p.excluded.includes('高处'));
});
check('Numeric budget qualifier and currency do not get invented',()=>{
  const pref=api.profile('预算 5000');
  assert.equal(pref.budgets[0].period,'unknown');
  assert.equal(pref.budgets[0].currency,'unknown');
  assert.equal(api.unresolvedBudget(pref.budgets[0],pref),true);
  assert.equal(api.budgetAllows(pref,200,200,200),false);
});
check('Total, daily, stop, person and group get independent accounting',()=>{
  const p=api.profile('我们两个人。总预算 5,000 日元，每人每天 2000 日元，单次人均 800 日元');
  assert.deepEqual(json(p.budgets.map(b=>[b.amount,b.period,b.unit,b.currency])),[[5000,'trip','group','JPY'],[2000,'day','person','JPY'],[800,'stop','person','JPY']]);
  assert.equal(p.partySize,2);
  assert.equal(api.budgetAllows(p,800,1800,2500),true);
  assert.equal(api.budgetAllows(p,800,1800,2600),false);
  assert.equal(api.budgetAllows(p,800,2010,2200),false);
  assert.equal(api.budgetAllows(p,900,1000,1100),false);
});
check('Multi-day cumulative cost remains within trip budget and uncertainty gets free suggestions',()=>{
  const t=setup('和朋友慢慢逛，想看展和咖啡，总预算5000日元。我们两个人');
  t.days=api.generate(t,t.pref);
  assert.ok(api.priced(api.flatRows(t.days))*2<=5000);
  const x=setup('预算 800 人民币');
  x.days=api.generate(x,x.pref);
  assert.equal(api.priced(api.flatRows(x.days)),0);
});
check('Five-day slow plan has multiple themes, meals, breaks, open time and travel windows',()=>{
  const t=setup('散步和当地生活，想慢慢逛');t.logistics={ready:'14:00',leave:'13:00',base:'senso'};
  t.days=api.generate(t,t.pref);
  assert.ok(t.days.every(d=>d.theme&&d.rows.length));
  assert.ok(t.days.slice(1,4).every(d=>d.rows.some(r=>r.block==='meal')&&d.rows.some(r=>r.block==='rest')&&d.rows.some(r=>r.block==='free')));
  assert.ok(t.days[0].rows.every(r=>r.slot.start>=840));
  assert.ok(t.days[4].rows.every(r=>r.slot.end<=780));
  for(const d of t.days) d.rows.forEach((r,i)=>{if(i)assert.ok(r.slot.start>=d.rows[i-1].slot.end)});
});
check('Replanning retains identities, appointment constraints and manual activity',()=>{
  const t=setup('想看展');
  const booking=api.stop('westcafe',{fixed:true,time:'18:10',cost:500});
  const custom=api.stop('',{name:'购买指定车票'});
  t.days[1].rows=[booking];t.days[3].rows=[custom];
  const result=api.generate(t,t.pref);
  assert.equal(result[1].rows.find(r=>r.fixed),booking);
  assert.equal(result[3].rows.find(r=>r.id===custom.id),custom);
  assert.ok(result[1].rows.filter(r=>r.place&&!r.fixed).every(r=>r.slot.end<=1015));
  const noLocation=api.stop('',{name:'集合地点稍后确认',time:'16:00',fixed:true});
  t.days[2].rows=[noLocation];
  const narrowed=api.generate(t,t.pref);
  assert.ok(narrowed[2].notice && narrowed[2].rows.filter(r=>r.place).length===0);
});
check('Rest, afternoon patch and move affect only their explicit dates',()=>{
  const t=setup('喜欢城市散步，慢一点');t.days=api.generate(t,t.pref);
  const snapshot=JSON.stringify(t.days);
  const rest=api.patchPlan(t,1,'','午餐之后想休息两小时');
  assert.deepEqual(json(rest.changes.map(c=>c.index)),[1]);
  assert.ok(rest.changes[0].rows.some(r=>r.name==='午餐后休息'&&r.slot.end-r.slot.start===120));
  const edit=api.patchPlan(t,0,'','第二天下午安排得太满了');
  assert.deepEqual(json(edit.changes.map(c=>c.index)),[1]);
  const row=t.days[1].rows.find(r=>r.place);
  const move=api.patchPlan(t,1,row.id,'把这个地方移到明天');
  assert.deepEqual(json(move.changes.map(c=>c.index)),[1,2]);
  assert.ok(move.changes[1].rows.some(r=>r.id===row.id&&r.pending&&!r.slot));
  assert.equal(JSON.stringify(t.days),snapshot);
});
check('Local edit refuses collisions with booking and replacement respects exclusion',()=>{
  const t=setup('咖啡生活', '东京',3);t.days=api.generate(t,t.pref);
  const i=t.days.findIndex(d=>d.rows.some(r=>api.getPlace(r)?.kind==='咖啡'));
  const changed=api.patchPlan(t,i,'','不想再去咖啡馆了，换一种体验');
  assert.ok(changed.changes[0].rows.every(r=>api.getPlace(r)?.kind!=='咖啡'));
  t.days[0].rows.push(api.stop('',{time:api.toClock((t.days[0].rows.find(r=>r.block==='meal')?.slot.end||780)+30),fixed:true}));
  assert.ok(api.patchPlan(t,0,'','午餐后休息两小时').error);
});
check('Historical sources survive changed planning preference and migrated pairing',()=>{
  const t=setup('想拍东京一扇一扇亮起来');
  const id=t.context.wish;
  api.setPreferences(t,api.profile('想去看展',[],null,'东京'));
  assert.equal(api.bookSource(t,id).text,'想拍东京一扇一扇亮起来');
  assert.notEqual(t.context.current,id);
  const old=api.prepareContext({city:'东京',pref:{text:'想去看展'},pair:{id:'p',text:'旧愿望'}},true);
  assert.equal(api.bookSource(old,old.pair.sourceId).text,'旧愿望');
});
check('Unknown route cannot become viable and known lower bound cannot overrun deadline',()=>{
  const t=setup();
  t.days[0].rows.push(api.stop('',{name:'预约',time:'18:10',fixed:true}));
  const near=api.alternatives(t,t.days[0],null,'想看书',{from:'metro',now:'18:00',window:20});
  assert.ok(near.results.length&&near.results.every(r=>r.infeasible&&!r.feasible));
  const missing=api.alternatives(t,t.days[0],null,'看看有什么',{from:'',now:'15:00',window:60});
  assert.ok(missing.results.every(r=>!r.feasible&&r.total===null));
});
check('Conditional exclusions stay conditional; only confirmed scope affects the draft',()=>{
  const p=api.profile('如果下雨就不去高处。我只想去看展',[],{hints:[{tag:'高处',evidence:'如果下雨就不去高处'}]},'东京');
  assert.equal(p.excluded.length,0);
  assert.equal(p.conditions.length,1);
  assert.deepEqual(json(p.tags),['文化']);
  assert.equal(api.profile('今天只想休息').scope,'temporary');
});
check('Adjacent budget statements retain separate periods',()=>{
  const profile=api.profile('总预算 5000 日元 每次 500 日元');
  assert.deepEqual(json(profile.budgets.map(b=>b.period)),['trip','stop']);
});
check('Dated draft takes account of official typical closure where available',()=>{
  const t=setup('专程去东京国立博物馆', '东京',3);
  t.start='2027-04-05'; // Monday in Tokyo's printed calendar.
  const days=api.generate(t,t.pref);
  assert.ok(days[0].rows.every(r=>r.place!=='tnm'));
  assert.ok(days.slice(1).some(d=>d.rows.some(r=>r.place==='tnm')));
});
console.log(passed+' test groups passed');
check('V3.1.1 budget sentence keeps group, CNY, amount and exclusions; retained cost explains overage',()=>{
  const p=api.profile('两个人总预算8000元人民币，不含机票');
  assert.equal(p.partySize,2);
  assert.deepEqual(json(p.budgets.map(b=>[b.period,b.unit,b.amount,b.currency,b.omitted])),[['trip','group',8000,'CNY','机票']]);
  assert.equal(api.budgetAllows(p,300,300,300),false);
  const t=setup('人均总预算5000日元');
  t.days[0].rows=[api.stop('',{name:'已付款',fixed:true,time:'10:00',cost:6000})];
  const days=api.generate(t,t.pref);
  assert.match(api.planBudgetConflicts(days,t.pref)[0],/1,000 日元/);
  assert.ok(days.slice(1).some(d=>d.rows.some(r=>api.getPlace(r)?.cost===0)));
});
check('Morning appointment permits rest; afternoon check-in buffer names conflict',()=>{
  const t=setup();
  const booking=api.stop('',{name:'上午展览预约',fixed:true,time:'10:00'});
  t.days[1].rows=[booking];
  const patch=api.patchPlan(t,0,'','第二天午餐后休息两小时');
  assert.equal(patch.changes[0].index,1);
  assert.equal(patch.changes[0].rows[0],booking);
  t.days[1].rows.push(api.stop('',{name:'摄影集合',fixed:true,time:'15:30'}));
  assert.match(api.patchPlan(t,1,'','午餐后休息两小时').error,/摄影集合.*75/);
});
check('Comma condition, mixed scope and unsupported category are explicit',()=>{
  const p=api.profile('如果下雨，就不去高处。我一直不喜欢咖啡，今天只想散步。避开网红景点。');
  assert.equal(p.conditions[0],'如果下雨，就不去高处');
  assert.deepEqual(json(p.excluded),['咖啡']);
  assert.ok(p.scoped.some(m=>m.scope==='ongoing'&&m.tag==='咖啡')&&p.scoped.some(m=>m.scope==='temporary'&&m.tag==='散步'));
  assert.match(p.unsure,/网红/);
});
check('Afternoon stays free, night is scheduled late or announced as unknown, shorter visit fits',()=>{
  const t=setup('下午什么都不想安排');
  const days=api.generate(t,t.pref);
  assert.ok(days.every(d=>d.rows.filter(r=>r.place).every(r=>r.slot.end<=720)));
  const n=setup('想看东京夜景');
  assert.ok(api.generate(n,n.pref).some(d=>d.rows.some(r=>api.getPlace(r)?.tags.includes('夜景')&&r.slot.start>=1080)));
  n.length=1;n.logistics={ready:'14:00',leave:'14:43'};
  n.pref=api.profile('专程去东京国立博物馆，想看东京夜景',[],null,'东京');n.days=n.days.slice(0,1);
  const [short]=api.generate(n,n.pref);
  assert.ok(short.rows.some(r=>r.place&&r.slot.end<=883));
  assert.match(short.notice,/夜景时段待确认/);
});
check('Rain adjusts named day and marks alternatives provisional',()=>{
  const t=setup('散步');
  const outdoor=api.stop('ueno',{origin:'suggested',slot:{start:600,end:720}});
  const fixed=api.stop('',{name:'签到',fixed:true,time:'17:00'});
  t.days[1].rows=[outdoor,fixed];const prior=JSON.stringify(t.days);
  const patch=api.patchPlan(t,0,'','第二天下雨了，重新安排一下');
  assert.equal(patch.changes[0].index,1);
  assert.ok(patch.changes[0].rows.every(r=>!r.place||api.getPlace(r).indoors&&r.pending));
  assert.ok(patch.changes[0].rows.includes(fixed));
  assert.equal(JSON.stringify(t.days),prior);
  assert.match(api.patchPlan(t,0,'','第二天雨天'.replace('第二','第三')).error,/补充/);
});
check('Legacy unknown rows can be replaced without removing manual data or pair',()=>{
  const t={city:'东京',length:1,pref:{text:'以前想喝咖啡'},saved:[],days:[{rows:[api.stop('kuracafe'),api.stop('',{id:'manual',name:'自行安排'}),api.stop('',{id:'fixed',fixed:true,time:'17:00'})]}],pair:{id:'p',text:'以前想喝咖啡'}};
  api.prepareContext(t,true);
  const pref=api.profile('不喜欢咖啡',[],null,'东京');
  assert.ok(api.generate(t,pref)[0].rows.some(r=>r.place==='kuracafe'));
  const [next]=api.generate(t,pref,{replaceLegacy:true});
  assert.ok(next.rows.some(r=>r.id==='fixed')&&next.rows.some(r=>r.id==='manual')&&!next.rows.some(r=>r.place==='kuracafe'));
  assert.equal(api.bookSource(t,t.pair.sourceId).text,'以前想喝咖啡');
});
check('Daily group total preserves cadence and applies the cap to all three travellers',()=>{
  const pref=api.profile('三个人每天合计 10000 日元');
  assert.equal(pref.partySize,3);
  assert.deepEqual(json(pref.budgets.map(b=>[b.period,b.unit,b.amount,b.currency])),[['day','group',10000,'JPY']]);
  assert.ok(api.budgetAllows(pref,500,3333,12000));
  assert.equal(api.budgetAllows(pref,500,3334,12000),false);
  const unscoped=api.profile('三个人合计 10000 日元');
  assert.equal(unscoped.budgets[0].period,'unknown');
  assert.equal(unscoped.budgets[0].unit,'group');
});
check('An explicit trip cap and a daily cap are retained and enforced independently',()=>{
  const t=setup('整趟 5000 日元，每天不超过 1000 日元','东京',7);
  assert.deepEqual(json(t.pref.budgets.map(b=>[b.period,b.unit,b.amount,b.currency])),[
    ['trip','person',5000,'JPY'],['day','person',1000,'JPY']
  ]);
  assert.ok(api.budgetAllows(t.pref,500,1000,5000));
  assert.equal(api.budgetAllows(t.pref,500,900,5100),false);
  assert.equal(api.budgetAllows(t.pref,500,1100,2000),false);
  const days=api.generate(t,t.pref);
  assert.ok(days.every(day=>api.priced(day.rows)<=1000));
  assert.ok(api.priced(api.flatRows(days))<=5000);
});
console.log(passed+' total test groups passed');
