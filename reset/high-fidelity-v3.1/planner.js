const cityPlaces = city => Object.values(places).filter(p => p.city === city);
const getPlace = row => places[row?.place];
const rowName = row => row?.name || getPlace(row)?.name || '自由时间';
const uid = () => globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2);
const stop = (place, extra = {}) => ({id:uid(),place,...extra});
function clockMinutes(input) {
  const parts=String(input||'').match(/^(\d{1,2}):(\d{2})$/);
  return parts && Number(parts[1])<24 && Number(parts[2])<60 ? Number(parts[1])*60+Number(parts[2]) : null;
}
const toClock = n => String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const yen = n => n === 0 ? '免费选项' : '约 '+n.toLocaleString('zh-CN')+' 日元 / 人';
const profile = (text,tags=[],model=null,city='',party=null) => readIntent(text,tags,model,city,party);
function km(a,b) {
  if (!a || !b || a.city !== b.city) return null;
  return Math.hypot((a.lat-b.lat)*111,(a.lon-b.lon)*111*Math.cos(a.lat*Math.PI/180));
}
const kindTags = {咖啡:['咖啡'],酒藏:['酒精']};
function features(p) {
  return [...p.tags,...(kindTags[p.kind]||[]),p.indoors?'室内':'户外',...(/酒藏|酒吧/.test(p.name)?['酒精']:[])];
}
function allowedPlace(p,pref) {
  const tags=features(p);
  return !(pref.excludedPlaces||[]).includes(p.id) &&
    !(pref.excluded||[]).some(tag=>tags.includes(tag)) &&
    (!(pref.exclusive||[]).length || pref.exclusive.some(tag=>tags.includes(tag)));
}
function fit(p,pref,saved) {
  const tags=features(p);
  let score=(pref.tags||[]).reduce((value,tag)=>value+(tags.includes(tag)?4:0),0);
  if((pref.strongTags||[]).some(tag=>tags.includes(tag))) score+=12;
  if((pref.desiredPlaces||[]).includes(p.id)) score+=15;
  if(saved.includes(p.id)) score+=8;
  if(pref.cost==='节省') score-=p.cost/300;
  if(pref.restrictions?.indoors && p.indoors) score+=4;
  if(pref.company==='带孩子'&&p.tags.includes('亲子')) score+=6;
  if(pref.company==='和长辈'&&p.kind==='咖啡') score+=2;
  return score;
}
function knownCost(row) {
  if(Number.isFinite(row.cost)&&row.cost>=0) return row.cost;
  if(row.fixed || row.block || !getPlace(row)) return null;
  return getPlace(row).cost;
}
const priced = rows => rows.reduce((sum,row)=>sum+(knownCost(row)??0),0);
const flatRows = days => days.flatMap(d=>d.rows);
const scheduledCount = rows => rows.filter(r=>!r.block).length;
function dayWindow(trip,index) {
  return {
    start:index===0 ? (clockMinutes(trip.logistics?.ready)??570) : 570,
    end:index===trip.length-1 ? (clockMinutes(trip.logistics?.leave)??1155) : 1155
  };
}
function tripWeekday(trip,index) {
  if(!/^\d{4}-\d{2}-\d{2}$/.test(trip.start||'')) return null;
  const start=new Date(trip.start+'T00:00:00Z');
  return (start.getUTCDay()+index)%7;
}
function suggestedVisit(p,trip,index,end=null) {
  const fact=venueFacts[p.id];
  if(fact?.usuallyClosed?.includes(tripWeekday(trip,index))) return false;
  return end===null||(!fact?.conservativeEnd||end<=fact.conservativeEnd);
}
function preservedRows(day,replaceLegacy=false) {
  return (day?.rows||[]).filter(r=>r.fixed || (r.origin!=='suggested' && !(replaceLegacy && r.origin==='legacy-unknown')));
}
function ordinaryTheme(rows,placeArea) {
  const p=rows.map(getPlace).filter(Boolean);
  const tags=new Set(p.flatMap(x=>x.tags));
  if(!p.length) return placeArea==='预约日'?'为预约留出余量':'按自己的节奏走';
  if(tags.has('散步')&&tags.has('咖啡')) return '从树影走到一杯咖啡';
  if(tags.has('文化')&&tags.has('生活')) return '从一处展陈或旧迹，走入当地日常';
  if(tags.has('夜景')) return '把亮灯时分留给这一天';
  if(p.some(x=>x.kind==='展览')) return '看一场展，再慢慢走';
  if(tags.has('散步')) return '在街巷和绿地之间慢慢走';
  return '用半天认识一个街区';
}
const pause = (type,name,start,minutes,note) => stop('',{origin:'suggested',block:type,name,slot:{start,end:start+minutes},note});
function planBudgetConflicts(days,pref) {
  const conflicts=[];
  for(const budget of pref.budgets||[]) {
    if(unresolvedBudget(budget,pref)) continue;
    const factor=budget.unit==='group'?pref.partySize:1;
    const groups=budget.period==='trip'?[{label:'整趟',cost:priced(flatRows(days))}]:
      days.flatMap((day,i)=>budget.period==='day'?[{label:'第 '+(i+1)+' 天',cost:priced(day.rows)}]:
        day.rows.map(row=>({label:'第 '+(i+1)+' 天 · '+rowName(row),cost:knownCost(row)??0})));
    for(const group of groups) {
      const diff=group.cost*factor-budget.amount;
      if(diff>0) conflicts.push(group.label+' 已保留的安排超出「'+budgetLabel(budget)+'」'+diff.toLocaleString('zh-CN')+' 日元。');
    }
  }
  return conflicts;
}
function generate(trip,tripPref,{replaceLegacy=false}={}) {
  const kept=trip.days.map(day=>preservedRows(day,replaceLegacy));
  const used=new Set(flatRows(kept.map(rows=>({rows}))).map(r=>r.place).filter(Boolean));
  const distinctAreas=new Set(), covered=new Set(), bookingsTotal=kept.reduce((v,rows)=>v+priced(rows),0);
  let total=bookingsTotal;
  const days=Array.from({length:trip.length},(_,i)=>{
    const temporary=tripPref.scoped?.filter(m=>m.scope==='temporary')||[];
    const inherited=key=>(tripPref[key]||[]).filter(tag=>!temporary.some(m=>m.tag===tag)||tripPref.matches.some(m=>m.tag===tag&&m.scope!=='temporary'));
    const pref=i===0?tripPref:{...tripPref,tags:inherited('tags'),exclusive:inherited('exclusive'),strongTags:inherited('strongTags'),excluded:inherited('excluded')};
    const catalog=cityPlaces(trip.city).filter(p=>allowedPlace(p,pref));
    const existing=kept[i]||[], window=dayWindow(trip,i);
    const anchorTime=r=>clockMinutes(r.time)??r.slot?.start??null;
    const hard=existing.filter(r=>anchorTime(r)!==null).sort((a,b)=>anchorTime(a)-anchorTime(b));
    const first=hard[0], anchor=getPlace(first), base=places[trip.logistics?.base];
    const hardCutoff=first?Math.min(window.end,anchorTime(first)-75):window.end;
    const leaveAfternoon=pref.afternoonFree&&(dayMention(pref.text)!==null?i===dayMention(pref.text):pref.scope!=='temporary'||i===0);
    const cutoff=leaveAfternoon?Math.min(hardCutoff,720):hardCutoff;
    const movable=existing.filter(r=>anchorTime(r)===null);
    let dayCost=priced(existing);
    const slow=pref.restrictions?.lowWalking||pref.pace==='慢一点';
    const limit=slow?3:pref.pace==='多走走'?4:3;
    const pool=catalog.filter(p=>!used.has(p.id)&&suggestedVisit(p,trip,i)&&(!first || (anchor && km(anchor,p)<=1.4)));
    const rank=(p,near)=>fit(p,pref,trip.saved||[])+(p.tags.some(tag=>pref.strongTags.includes(tag)&&!covered.has(tag))?14:0)
      -(near?(km(near,p)??4)*(slow?6:3):0) - (distinctAreas.has(p.area)?7:0);
    const ranked=[...pool].sort((a,b)=>rank(b,anchor||base)-rank(a,anchor||base));
    const eligible=(p)=>budgetAllows(pref,p.cost,dayCost+p.cost,total+p.cost);
    const wantsNight=pref.tags.includes('夜景')&&!covered.has('夜景时段');
    const nightStart=Math.max(1080,window.start);
    const evening=wantsNight&&ranked.find(p=>p.tags.includes('夜景')&&nightStart+p.minutes<=cutoff&&eligible(p)&&suggestedVisit(p,trip,i,nightStart+p.minutes));
    const visitCutoff=evening?Math.min(cutoff,nightStart-45):cutoff;
    const initial=ranked.find(p=>p!==evening&&eligible(p)&&window.start+p.minutes<=visitCutoff&&
      (!evening||p.area===evening.area)&&(wantsNight?!p.tags.includes('夜景'):true)&&suggestedVisit(p,trip,i,window.start+p.minutes));
    const neighborhood=initial ? ranked.filter(p=>p!==evening&&(!wantsNight||!p.tags.includes('夜景'))&&p.area===initial.area&&(km(initial,p)||0)<=(slow?1.65:2.5)) : [];
    const rows=[], visits=[], windowRoom=visitCutoff-window.start;
    let cursor=window.start, usedKm=0, current=initial, meal=false;
    const addMeal=()=>{
      const lunchAt=Math.max(720,cursor);
      if(!meal && lunchAt+60<=visitCutoff && window.start<=800 && lunchAt<855) {
        rows.push(pause('meal','午餐，留在这一带',lunchAt,60,'餐厅和餐费由你选择。'));
        cursor=lunchAt+60;meal=true;
      }
    };
    while (current && visits.length<limit && windowRoom>=current.minutes) {
      const previous=visits.at(-1), distance=km(previous,current)??0;
      const transfer=previous? (slow?30:20)+Math.ceil(distance*14/5)*5 : 0;
      let start=cursor+transfer;
      if(start<720&&start+current.minutes>755) {addMeal();start=cursor+transfer;}
      if(start>735&&!meal){addMeal();start=cursor+transfer;}
      if(start+current.minutes>visitCutoff || !eligible(current) || !suggestedVisit(current,trip,i,start+current.minutes)) break;
      rows.push(stop(current.id,{origin:'suggested',slot:{start,end:start+current.minutes},pending:true}));
      visits.push(current);used.add(current.id);
      current.tags.forEach(tag=>covered.add(tag));
      usedKm+=distance;cursor=start+current.minutes;dayCost+=current.cost;total+=current.cost;
      const last=current;
      current=neighborhood.filter(p=>!used.has(p.id)&&eligible(p)&&usedKm+(km(last,p)??10)<=(slow?2.4:4))
        .sort((a,b)=>(rank(b,last)+(visits.some(v=>v.kind===b.kind)?-6:0))-(rank(a,last)+(visits.some(v=>v.kind===a.kind)?-6:0)))
        .find(p=>{const end=cursor+p.minutes+(slow?30:20)+(km(last,p)??0)*14;return end<=visitCutoff&&suggestedVisit(p,trip,i,end);});
    }
    addMeal();
    if(evening&&eligible(evening)) {
      if(nightStart-cursor>=25) rows.push(pause('free','傍晚前自由时间',cursor,nightStart-cursor,'留出移动余量，路线待核对。'));
      rows.push(stop(evening.id,{origin:'suggested',slot:{start:nightStart,end:nightStart+evening.minutes},pending:true,note:'傍晚时段建议，开放、日落与返程待核对。'}));
      used.add(evening.id);covered.add('夜景时段');total+=evening.cost;
      cursor=nightStart+evening.minutes;visits.push(evening);
    }
    if(leaveAfternoon&&hardCutoff>Math.max(720,window.start)) rows.push(pause('free','下午留空',Math.max(720,window.start),Math.max(0,hardCutoff-Math.max(720,window.start)),'按你的偏好留白。已有安排单独保留。')); 
    const breakMinutes=slow?55:35;
    if(cutoff-cursor>=breakMinutes+25){
      rows.push(pause('rest',slow?'坐一会儿，留出休息':'留给街角和偶遇',cursor,breakMinutes,'想歇就歇，也可以临时改变主意。'));
      cursor+=breakMinutes;
    }
    if(cutoff-cursor>=25) rows.push(pause('free','自由时间',cursor,cutoff-cursor,'用来吃点东西、散步或直接回去。'));
    if(first && hardCutoff>window.start && anchorTime(first)<=window.end) {
      rows.push(pause('buffer',first.fixed?'去签到，预留路上时间':'为已有安排留出路上时间',hardCutoff,anchorTime(first)-hardCutoff,'请核实实际地点和交通。'));
    }
    if(visits.length) distinctAreas.add(visits[0].area);
    const area=visits.length?cities[trip.city].groups[visits[0].area]:existing.length&&first?'预约日':'自由安排';
    const merged=[...rows,...hard,...movable].sort((a,b)=>(a.slot?.start??clockMinutes(a.time)??1440)-(b.slot?.start??clockMinutes(b.time)??1440));
    return {area,theme:ordinaryTheme(merged,area),rows:merged,
      notice:first && !anchor?'集合点待补充，已为预约留出时间。':
        hard.some(r=>anchorTime(r)<window.start||anchorTime(r)>window.end)?'已有预约在你填写的活动时间之外，请核对。':''};
  });
  if(tripPref.tags.includes('夜景')&&!covered.has('夜景时段')&&days.length)
    days[0].notice=[days[0].notice,'当前活动窗口、预算或地点条件不足，夜景时段待确认。'].filter(Boolean).join(' ');
  return days;
}
function statedWindow(text) {
  const raw=text.match(/(?:有空|空闲|只有|还有|能待)\s*(?:(\d{1,3})\s*分|(半|一|两|[1-8])\s*(?:个)?小时)/);
  if(!raw) return null;
  if(raw[1]) return Number(raw[1]);
  return {半:30,一:60,两:120}[raw[2]] || Number(raw[2])*60;
}
function alternatives(trip,day,selected,query,inputs) {
  const parsed=profile(query,[],inputs.model,trip.city,trip.pref.partySize);
  const pref={...trip.pref,
    excluded:values([...(trip.pref.excluded||[]),...parsed.excluded]),
    excludedPlaces:values([...(trip.pref.excludedPlaces||[]),...parsed.excludedPlaces]),
    exclusive:parsed.exclusive.length?parsed.exclusive:trip.pref.exclusive,
    budgets:[...(trip.pref.budgets||[]),...parsed.budgets]
  };
  const from=places[inputs.from], excluded=new Set(day.rows.map(r=>r.place));
  const weather=(/雨|下雪|太晒|太热/.test(query)&&!/雨停|没下雨|不下雨/.test(query)) || parsed.restrictions.indoors;
  const switchView=parsed.excluded.includes('高处')||/接受.{0,6}(街上|街景|地面)/.test(query);
  const keepHigh=!switchView&&(parsed.strongTags.includes('高处')||(trip.pref.strongTags||[]).includes('高处')&&selected?.tags.includes('高处'));
  const now=clockMinutes(inputs.now);
  const nextFixed=day.rows.filter(r=>r.fixed&&r.time).sort((a,b)=>a.time.localeCompare(b.time)).find(r=>now===null||clockMinutes(r.time)>=now);
  const deadline=Math.min(inputs.window||statedWindow(query)||Infinity,nextFixed&&now!==null?clockMinutes(nextFixed.time)-now:Infinity);
  const wanted=parsed.tags.length?parsed.tags:trip.pref.tags;
  const mentionedClosed=/关闭|关门|临休|不开/.test(query);
  const repl=day.rows.find(r=>inputs.replaceId===r.id && !r.fixed);
  const cap=parsed.cost==='节省' ? 1200:null;
  const pendingBudget=pref.budgets.some(b=>unresolvedBudget(b,pref));
  const candidates=cityPlaces(trip.city).filter(p=>suggestedVisit(p,trip,Math.max(0,trip.days.indexOf(day)))&&p.id!==from?.id&&!excluded.has(p.id)&&allowedPlace(p,pref)&&
    !(mentionedClosed&&query.includes(p.name))&&(!weather||p.indoors)&&(!keepHigh||p.tags.includes('高处'))&&
    (!cap||p.cost<=cap)&&!pendingBudget&&budgetAllows(pref,p.cost,priced(day.rows)+p.cost-(knownCost(repl||{})||0),
      priced(flatRows(trip.days))+p.cost-(knownCost(repl||{})||0)));
  const results=candidates.map(p=>{
    const distance=km(from,p);
    const estimate=distance!==null&&distance<=2?Math.ceil(distance*21/5)*5+5:null;
    const remaining=km(p,getPlace(nextFixed));
    const onward=!nextFixed?0:remaining!==null&&remaining<=2?Math.ceil(remaining*21/5)*5+5:null;
    const total=estimate===null||onward===null?null:p.minutes+estimate+onward+(nextFixed?15:0);
    const infeasible=Number.isFinite(deadline)&&(p.minutes>deadline||(total!==null&&total>deadline));
    const feasible=!infeasible&&total!==null&&(!nextFixed||now!==null);
    const match=wanted.filter(tag=>features(p).includes(tag));
    const score=match.length*10-(distance??3)*4-((parsed.cost||pref.cost)==='节省'?p.cost/500:0)+(from?.area===p.area?6:0);
    return {p,distance,estimate,onward,total,feasible,infeasible,match,score};
  }).sort((a,b)=>Number(a.infeasible)-Number(b.infeasible)||Number(b.feasible)-Number(a.feasible)||b.score-a.score);
  return {results:results.slice(0,3),deadline,nextFixed,from,weather,keepHigh,cap,parsed,pendingBudget};
}
