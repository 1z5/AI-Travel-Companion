function logisticsFields(logistics,city) {
  const base=cityPlaces(city).map(p=>'<option value="'+p.id+'" '+(p.id===logistics.base?'selected':'')+'>'+esc(p.name)+'</option>').join('');
  return '<details class="logistics"><summary>已知抵达、返程或住处？</summary><div class="form-grid"><label>首日可开始活动<input name="ready" type="time" value="'+esc(logistics.ready)+'"></label><label>末日最晚结束活动<input name="leave" type="time" value="'+esc(logistics.leave)+'"></label></div>'+
    (base?'<label>住处附近的公共地标<select name="base"><option value="">稍后再选</option>'+base+'</select></label>':'')+
    '<p class="subtle">用可活动的时间安排首尾两天。机场、车站和酒店转场由你确认。</p></details>';
}
function formLogistics(form) {
  return {ready:form.elements.ready.value,leave:form.elements.leave.value,base:form.elements.base?.value||''};
}
function readV2Copy() {
  try {return JSON.parse(localStorage.getItem('lj.v2.trips'))?.trips||[];} catch {return [];}
}
function offerV2Copy() {
  const count=readV2Copy().filter(t=>!state.trips.some(known=>known.id===t.id)).length;
  return count?'<button class="text-btn" onclick="copyV2()">从当前地址复制 '+count+' 段 V2 旅程</button>':'';
}
function copyV2() {
  const incoming=readV2Copy().filter(t=>!state.trips.some(known=>known.id===t.id)).map(t=>prepareContext(t,true));
  const previous=state.trips;
  state.trips=[...previous,...incoming];
  if(!persist()) {state.trips=previous;return;}
  render();notifyUser('已复制 '+incoming.length+' 段旅程，V2 原件仍可打开');
}
function intentSummary(pref) {
  const items=[];
  if(pref.partySize) items.push(['同行',pref.partySize+' 人']);
  if(pref.unsure) items.push(['识别范围',pref.unsure]);
  for(const [scope,label] of [['ongoing','长期偏好'],['temporary','当天意图']]) {
    const lines=values((pref.scoped||[]).filter(m=>m.scope===scope).map(m=>m.evidence));
    if(lines.length) items.push([label,lines.join(' · ')]);
  }
  if(pref.strongTags.length) items.push(['这趟特别想要',pref.strongTags.join('、')]);
  if(pref.tags.length) items.push(['兴趣',pref.tags.filter(tag=>!pref.strongTags.includes(tag)).join('、')]);
  if(pref.excluded.length||pref.excludedPlaces.length) items.push(['明确排除',[...pref.excluded,...pref.excludedPlaces.map(id=>places[id]?.name)].join('、')]);
  if(pref.conflicts.length) items.push(['以排除为准',pref.conflicts.join('、')]);
  if(pref.conditions.length) items.push(['有条件的想法',pref.conditions.join('、')]);
  if(pref.model) items.push(['本机模型','已补充有原文字句的兴趣线索']);
  if(pref.scope==='ongoing') items.push(['偏好来源','你的长期偏好，本次仅保存在这段旅程']);
  const approach=[pref.pace,pref.company,pref.cost].filter(Boolean);
  if(approach.length) items.push(['怎么走',approach.join(' · ')]);
  for(const b of pref.budgets) items.push(['预算',budgetLabel(b)+(b.omitted?' · '+b.omitted+'不计入':'')+(ambiguousBudget(b,pref)?' · 待确认':b.currency==='CNY'?' · 暂无可信换算，无法校验日元参考费用':'')]);
  return items.length?'<dl class="intent-list">'+items.filter(([,value])=>value).map(([label,value])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>':'<p class="subtle">按街区准备一份轻松的走法。</p>';
}
let pendingGeneration;
function checkGeneration(pref, run, back) {
  if(!pref.budgets.some(b=>ambiguousBudget(b,pref))) return run(pref);
  pendingGeneration={pref,run,back};
  const selectField=(label,name,names,value)=>value==='unknown'
    ? '<label>'+label+'<select name="'+name+'">'+Object.entries(names).map(([id,text])=>'<option value="'+id+'" '+(id==='unknown'?'selected':'')+'>'+text+'</option>').join('')+'</select></label>'
    : '<div class="resolved-budget"><small>'+label+'</small><b>'+names[value]+'</b><input type="hidden" name="'+name+'" value="'+value+'"></div>';
  const fields=pref.budgets.map((budget,i)=>{
    if(!ambiguousBudget(budget,pref)) return '<p class="subtle">'+esc(budgetLabel(budget))+'</p>';
    const amount=budget.unclear
      ? '<label>确认金额<input name="amount'+i+'" type="number" min="0" max="100000000" value="'+budget.amount+'" required></label>'
      : '<div class="resolved-budget"><small>金额</small><b>'+budget.amount.toLocaleString('zh-CN')+'</b><input name="amount'+i+'" type="hidden" value="'+budget.amount+'"></div>';
    return '<fieldset class="budget-item"><legend>'+esc(budget.evidence)+'</legend><div class="form-grid">'+amount+
      selectField('币种','currency'+i,{unknown:'币种待确认',JPY:'日元',CNY:'人民币'},budget.currency)+'</div><div class="form-grid">'+
      selectField('适用周期','period'+i,periodName,budget.period)+selectField('计算口径','unit'+i,unitName,budget.unit)+'</div></fieldset>';
  }).join('');
  const party=pref.partySize ? '<input name="party" type="hidden" value="'+pref.partySize+'">' :
    '<label>同行总人数 <small>按“全同行”计算时填写</small><input name="party" type="number" min="1" max="40"></label>';
  sheet('先确认预算口径','<p>这会影响哪些体验能加入计划。</p><form onsubmit="resolveBudget(event)">'+fields+party+
    '<p class="subtle">计划按日元参考费用计算。留下待确认的金额时，草案先安排免费体验。</p><div class="sheet-actions"><button class="ghost" type="button" onclick="pendingGeneration.back()">返回原话</button><button class="primary">用这个口径继续</button></div></form>','行程预算');
}
function resolveBudget(e) {
  e.preventDefault();
  const {pref,run}=pendingGeneration, f=e.target.elements;
  pref.partySize=Number(f.party.value)||null;
  pref.budgets=pref.budgets.map((b,i)=>!f.namedItem('amount'+i)?b:({...b,unclear:false,amount:Number(f.namedItem('amount'+i).value),
    currency:f.namedItem('currency'+i).value,period:f.namedItem('period'+i).value,unit:f.namedItem('unit'+i).value,confirmed:true}));
  run(pref);
}
let replanDraft;
function replanSheet(resume=false) {
  const t=trip();
  if(!cities[t.city]) return sheet('带入你的安排','<p>当前地点库覆盖东京和京都。可以为这段旅行手动加入地点和预约。</p><button class="primary wide" onclick="addStopSheet()">添加安排</button>');
  if(!resume||replanDraft?.id!==t.id) replanDraft={id:t.id,text:t.pref.text,tags:[],logistics:t.logistics};
  sheet('更新这趟旅行的偏好','<form onsubmit="draftPlan(event)"><label>这趟旅行的想法<textarea name="refine" rows="4" maxlength="400" placeholder="例如 和朋友一起，想少走路，人均每天 5000 日元">'+esc(replanDraft.text)+'</textarea></label>'+
    logisticsFields(replanDraft.logistics,t.city)+
    (t.days.some(day=>day.rows.some(row=>row.origin==='legacy-unknown'))?
      '<label>来源不明的 V2 安排<select name="legacy"><option value="keep">保留旧安排</option><option value="replace" '+(replanDraft.replaceLegacy?'selected':'')+'>将来源不明的条目替换为新建议</option></select></label><p class="subtle">固定预约和可识别的手动安排会保留。</p>':'')+
    '<label class="checkbox"><input type="checkbox" name="replacePref" '+(replanDraft.replace?'checked':'')+'> 重设整趟偏好和预算</label>'+
    '<button class="primary wide">'+icon('spark')+' 预览行程草案</button></form><p class="subtle">重新编排推荐项目。固定预约与手动安排会保留。</p>','整趟偏好');
}
async function draftPlan(e) {
  e.preventDefault();
  const t=trip(), form=e.target;
  const text=form.elements.refine.value.trim(), logistics=formLogistics(form);
  const replace=form.elements.replacePref.checked;
  if(t.length===1 && logistics.ready && logistics.leave && logistics.ready>=logistics.leave) return notifyUser('请核对首日的可活动时间。');
  const replaceLegacy=form.elements.legacy?.value==='replace';
  replanDraft={id:t.id,text,logistics,replace,replaceLegacy};
  const model=await askLocalModel(text,e.submitter);
  if(!form.isConnected||!dialog.open||t!==trip()) return;
  const pref=profile(text,text===t.pref.text?t.pref.tags:[],model,t.city,t.pref.partySize);
  if(pref.scope==='temporary'&&!(pref.scoped||[]).some(m=>m.scope==='ongoing')) {
    return sheet('这句更像是今天的想法','<p>可以把它用在当天的安排或带去途中旅伴。</p><div class="sheet-actions"><button class="ghost" onclick="replanSheet(true)">返回偏好</button><button class="primary" onclick="useTemporaryDraft()">调整当天</button></div>');
  }
  if(!replace) {
    pref.excluded=values([...t.pref.excluded,...pref.excluded]);
    pref.excludedPlaces=values([...t.pref.excludedPlaces,...pref.excludedPlaces]);
    pref.tags=pref.tags.filter(tag=>!pref.excluded.includes(tag));
    if(!pref.budgets.length||text===t.pref.text) pref.budgets=t.pref.budgets.map(b=>({...b}));
    else pref.budgets=[...t.pref.budgets.filter(old=>!pref.budgets.some(newBudget=>newBudget.period===old.period&&newBudget.unit===old.unit)),...pref.budgets];
  }
  checkGeneration(pref,chosen=>{
    const days=generate({...t,logistics},chosen,{replaceLegacy});
    const over=planBudgetConflicts(days,chosen);
    const held=days.flatMap(d=>d.rows).filter(r=>r.origin==='legacy-unknown'&&getPlace(r)&&!allowedPlace(getPlace(r),chosen));
    proposal={id:t.id,pref:chosen,days,logistics};
    const costs=priced(flatRows(days));
    sheet('这趟旅行的新草案',intentSummary(chosen)+over.map(message=>'<p role="status" class="schedule-notice">'+esc(message)+' 采用草案仍会保留这些安排。</p>').join('')+(held.length?'<p class="schedule-notice">保留的 V2 安排与排除偏好冲突：'+esc(held.map(rowName).join('、'))+'。可返回选择替换。</p>':'')+'<p class="subtle">已列活动参考 '+costs.toLocaleString('zh-CN')+' 日元 / 人。餐饮、住宿、交通和未知支出另计。</p><ol class="draft-days">'+days.map(d=>'<li><b>'+esc(d.area)+'</b><p>'+esc(d.rows.filter(r=>!r.block).map(rowName).join(' → ')||'自由安排')+'</p></li>').join('')+'</ol><div class="sheet-actions"><button class="ghost" onclick="replanSheet(true)">返回偏好</button><button class="primary" onclick="useProposal()">采用这份草案</button></div>');
  },()=>replanSheet(true));
}
function useTemporaryDraft(){
  const text=replanDraft.text;
  editDaySheet();
  localDraft.text=text;
  editDaySheet('',true);
}
function storePlan(t, mutate, message) {
  const snapshot=structuredClone({days:t.days,context:t.context,pref:t.pref,logistics:t.logistics});
  mutate(snapshot.days);
  if(!persist()){Object.assign(t,snapshot);return false;}
  closeSheet();render();notifyUser(message);return true;
}
function useProposal() {
  const t=trip(), proposed=proposal;
  if(proposed?.id!==t.id) return;
  storePlan(t,before=>{
    t.days=proposed.days;t.logistics=proposed.logistics;
    setPreferences(t,proposed.pref,'preference');
    notePlan(t,before,'重新编排推荐项目',t.context.current);
  },'已采用新草案');
}
function preferenceDetails() {
  const t=trip(), first=bookSource(t,t.context.wish);
  sheet('这趟旅行记得什么',intentSummary(t.pref)+(first?'<blockquote class="journey-quote">“'+esc(first.text)+'”<cite>'+sourceLabel(first)+'</cite></blockquote>':'')+
    '<details class="history"><summary>查看历史原话与调整</summary>'+t.context.sources.map(s=>'<div><small>'+sourceLabel(s)+'</small><p>'+esc(s.text)+'</p><button class="text-btn destructive" onclick="forgetSaying(\''+s.id+'\')">撤回这句原话</button></div>').join('')+
    t.context.changes.slice(-8).reverse().map(c=>'<p class="subtle">'+esc(c.action)+' · 第 '+c.updated.map(d=>d.day+1).join('、')+' 天</p>').join('')+'</details>'+
    '<button class="primary wide" onclick="replanSheet()">更新整趟偏好</button>','旅程语境');
}
function forgetSaying(id) {
  sheet('撤回这句原话？','<p>会移除原文和引用它的作品配文。已经下载的小册是独立副本。</p><div class="sheet-actions"><button class="ghost" onclick="preferenceDetails()">保留</button><button class="primary" onclick="deleteSaying(\''+id+'\')">撤回原话</button></div>');
}
function deleteSaying(id) {
  const t=trip();
  t.context.sources=t.context.sources.filter(s=>s.id!==id);
  if(t.context.current===id){t.context.current=null;t.pref.text='';t.pref.matches=[];t.pref.budgets=t.pref.budgets.map(b=>({...b,evidence:''}));}
  if(t.context.wish===id) t.context.wish=null;
  if(t.pair?.sourceId===id) delete t.pair;
  t.context.changes.forEach(c=>{if(c.sourceId===id)c.sourceId=null;});
  commit('已撤回原话与关联配文');
}
let localDraft, localProposal;
function editDaySheet(rowId='',resume=false) {
  const t=trip();
  if(!resume||localDraft?.id!==t.id) localDraft={id:t.id,index:shownDay,rowId,text:''};
  const row=t.days[localDraft.index].rows.find(r=>r.id===localDraft.rowId);
  sheet(row?'调整「'+esc(rowName(row))+'」':'只改这一段','<form onsubmit="showDayPatch(event)"><label>用一句话说怎么改<textarea name="edit" rows="3" required maxlength="240" placeholder="例如 午餐之后想休息两小时">'+esc(localDraft.text)+'</textarea></label>'+
    '<div class="chips"><button type="button" onclick="this.form.edit.value=\'午餐之后想休息两小时\'">午餐后休息</button><button type="button" onclick="this.form.edit.value=\'今天想少走一点\'">今天少走一点</button>'+
    (row?'<button type="button" onclick="this.form.edit.value=\'把这个地方移到明天\'">移到明天</button>':'')+'</div>'+
    '<button class="primary wide">预览局部改动 '+icon('arrow')+'</button></form><p class="subtle">先预览。固定预约与其他日期会原样保留，跨日移动涉及两天。</p>','第 '+(localDraft.index+1)+' 天 · 局部调整');
}
function showDayPatch(e) {
  e.preventDefault();
  localDraft.text=e.target.elements.edit.value.trim();
  const t=trip();
  const result=patchPlan(t,localDraft.index,localDraft.rowId,localDraft.text);
  if(result.error) return notifyUser(result.error);
  localProposal={id:t.id,text:localDraft.text,...result};
  sheet('确认这几处改动','<ul class="patch-notes">'+result.notes.map(note=>'<li>'+esc(note)+'</li>').join('')+'</ul>'+
    result.changes.map(c=>'<section class="patch-day"><h3>第 '+(c.index+1)+' 天</h3>'+c.rows.map(r=>'<div><small>'+esc(r.time||(r.slot?toClock(r.slot.start):'待定'))+'</small><span>'+esc(rowName(r))+(r.fixed?' · 固定预约':'')+'</span></div>').join('')+'</section>').join('')+
    '<div class="sheet-actions"><button class="ghost" onclick="editDaySheet(\'\',true)">返回修改</button><button class="primary" onclick="applyDayPatch()">应用局部改动</button></div>','局部调整 · 预览');
}
function applyDayPatch() {
  const t=trip();
  if(localProposal?.id!==t.id) return;
  const {changes,text}=localProposal;
  const success=storePlan(t,before=>{
    for(const change of changes) t.days[change.index]={...t.days[change.index],rows:change.rows,theme:ordinaryTheme(change.rows,t.days[change.index].area)};
    const source=addSaying(t,text,'adjustment');
    notePlan(t,before,'局部调整',source);
  },'已应用局部改动');
  if(success){shownDay=changes[0].index;localProposal=null;render();}
}
