function addSaying(t,text,kind) {
  if(!text.trim()) return null;
  const source={id:uid(),kind,text,createdAt:new Date().toISOString(),source:'user'};
  t.context.sources.push(source);
  return source.id;
}
function prepareContext(t,isLegacy=false) {
  if(t.context) return t;
  t.context={sources:[],current:null,wish:null,baseline:null,changes:[]};
  const previous=t.pref||{text:'',tags:[]};
  const source=addSaying(t,previous.text||'',isLegacy?'legacy':'wish');
  t.context.current=source;
  if(!isLegacy) t.context.wish=source;
  if(t.pair?.text) {
    const paired=previous.text?.includes(t.pair.text) ? source : addSaying(t,t.pair.text,'legacyPair');
    t.pair.sourceId=paired;
  }
  t.pref=profile(previous.text||'',previous.tags||[],null,t.city,previous.partySize);
  if(isLegacy) for(const day of t.days||[]) for(const row of day.rows) {
    if(!row.origin&&!row.fixed&&!row.time&&!row.name&&row.place) row.origin='legacy-unknown';
  }
  t.logistics ||= {};
  return t;
}
function setPreferences(t,pref,kind='preference') {
  const current=t.context.sources.find(s=>s.id===t.context.current);
  t.pref=pref;
  if(!pref.text) t.context.current=null;
  else if(current?.text!==pref.text) t.context.current=addSaying(t,pref.text,kind);
  if(kind==='wish'&&!t.context.wish) t.context.wish=t.context.current;
}
const sayingLabel = {wish:'出发前的愿望',preference:'旅行偏好原话',legacy:'从 V2 带入的原话',legacyPair:'V2 已确认的配文',adjustment:'局部调整原话',decision:'途中决策原话'};
const sourceLabel = s => sayingLabel[s?.kind]||'你留下的原话';
function notePlan(t,before,action,sourceId=null) {
  if(!t.context.baseline) t.context.baseline=structuredClone(before.some(d=>d.rows.length)?before:t.days);
  const updated=t.days.flatMap((d,i)=>JSON.stringify(d)===JSON.stringify(before[i])?[]:
    [{day:i,before:(before[i]?.rows||[]).map(r=>r.id),after:d.rows.map(r=>r.id)}]);
  if(updated.length) t.context.changes.push({id:uid(),at:new Date().toISOString(),action,updated,sourceId});
}
function bookSources(t) { return t.context.sources.filter(s=> !['adjustment','decision'].includes(s.kind)); }
function bookSource(t,id) {
  const available=bookSources(t);
  return available.find(s=>s.id===id)||available.find(s=>s.id===t.context.wish)||available[0];
}
