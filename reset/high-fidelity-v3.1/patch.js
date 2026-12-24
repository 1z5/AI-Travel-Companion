function dayMention(text) {
  const names=['一','二','三','四','五','六','七','八','九','十','十一','十二','十三','十四'];
  const num=text.match(/第\s*(\d{1,2}|十[一二三四]?|[一二三四五六七八九])\s*[天日]/)?.[1];
  if(num) return /^\d/.test(num) ? Number(num)-1:names.indexOf(num);
  return null;
}
function requestedRest(text) {
  const time=text.match(/(?:休息|歇|坐)[^\d半一两二三]{0,8}(\d{1,3}|半|一|两|二|三)\s*(?:个)?(小时|分)/);
  if(!time) return /午餐之后|午饭后/.test(text)&&/休息/.test(text)?60:null;
  return (Number(time[1])||{半:.5,一:1,两:2,二:2,三:3}[time[1]])*(time[2]==='小时'?60:1);
}
function patchPlan(t, index, rowId, query) {
  const mention=dayMention(query);
  const moving=/移到|挪到|调到|移去/.test(query);
  if(!moving && mention!==null) index=mention;
  if(index<0||index>=t.days.length) return {error:'这段旅行里没有这一天。请核对日期。'};
  const day=t.days[index], available=dayWindow(t,index);
  const original=day.rows, exact=original.find(r=>r.place&&query.includes(rowName(r)));
  const row=original.find(r=>r.id===rowId)||exact;
  if(row?.fixed) return {error:'这项是固定预约。请在预约详情里核对后手动调整。'};
  const pref=profile(query,[],null,t.city,t.pref.partySize);
  if(moving) {
    let dest=/明天|下一天/.test(query)?index+1:/昨天|前一天/.test(query)?index-1:mention;
    if(!row||dest==null) return {error:'请在地点详情打开「用一句话调整」，或写出地点和目标日期。'};
    if(dest===index||dest<0||dest>=t.days.length) return {error:'请指定旅程中另一个日期。'};
    if(row.time) return {error:'这项已有明确时间。请从详情中确认新日期和时间。'};
    const target=t.days[dest];
    if(row.place&&target.rows.some(r=>r.place===row.place)) return {error:'目标日期已经有这个地点。'};
    const cost=knownCost(row);
    if(cost!==null&&!budgetAllows(t.pref,cost,priced(target.rows)+cost,priced(flatRows(t.days)))) return {error:'移动后会超出目标日期已设置的费用上限。'};
    if(target.rows.some(r=>r.fixed)||!row.place||(row.slot&&row.slot.end>dayWindow(t,dest).end)) {
      return {error:'新日期的集合或活动窗口需要核对。可在地点详情手动安排时间。'};
    }
    const moved={...row,slot:undefined,pending:true,origin:'manual'};
    const others=original.filter(r=>r.id!==row.id);
    return {changes:[{index,rows:others},{index:dest,rows:[...target.rows,moved]}], notes:['把「'+rowName(row)+'」移到第 '+(dest+1)+' 天。时间与路线需核对。']};
  }

  const relax=/太满|少走|少排|想慢|慢一点|轻松|减少|腾出/.test(query);
  const rest=requestedRest(query);
  const excluded={...t.pref,excluded:values([...(t.pref.excluded||[]),...pref.excluded]),
    excludedPlaces:values([...(t.pref.excludedPlaces||[]),...pref.excludedPlaces]),exclusive:pref.exclusive};
  let rows=[...original], notes=pref.unsure?[pref.unsure]:[];
  const rain=/下雨了|正在下雨|遇到下雨|雨天/.test(query)&&!/如果|假如|要是/.test(query);
  if(pref.afternoonFree) {
    const start=Math.max(720,available.start);
    rows=rows.filter(r=>r.origin!=='suggested'||r.fixed||['meal','buffer'].includes(r.block)||r.slot?.end<=start);
    const kept=rows.filter(r=>!r.block&&(r.slot?.end>start||!r.slot&&(!r.time||clockMinutes(r.time)>=start)));
    if(!kept.length&&available.end>start) {
      const begin=Math.max(start,...rows.filter(r=>r.block==='meal').map(r=>r.slot.end));
      if(available.end>begin) rows.push(pause('free','下午留空',begin,available.end-begin,'按你的要求留白。'));
    }
    notes.push(kept.length?'下午移开推荐活动。仍保留已有安排：'+kept.map(rowName).join('、')+'。':'下午留空，不安排推荐活动。');
  } else if(rest) {
    if(rest<15||rest>360) return {error:'请输入 15 分钟到 6 小时之间的休息时长。'};
    const start=original.find(r=>r.block==='meal')?.slot?.end||780;
    const end=start+rest;
    if(start<available.start||end>available.end) return {error:'休息时间超出这一天的活动窗口。'};
    const conflict=rows.find(r=>{
      const time=clockMinutes(r.time);
      if(time===null) return false;
      return time>=start && time<end+(r.fixed?75:0);
    });
    if(conflict) return {error:'这段休息与「'+rowName(conflict)+'」'+conflict.time+(conflict.fixed?' 签到或其前 75 分钟交通余量':'的安排')+'冲突。'};
    const overlapBooking=rows.find(r=>r.fixed&&r.slot&&r.slot.end>start&&r.slot.start<end);
    if(overlapBooking) return {error:'这段休息与「'+rowName(overlapBooking)+'」的预约时段重叠。'};
    const overlaps=r=>r.slot&&r.slot.start<end&&r.slot.end>start;
    if(rows.some(r=>overlaps(r)&&r.origin!=='suggested'&&r.block!=='free'&&r.block!=='rest')) return {error:'这段时间与你手动保留的安排重叠。'};
    for(const old of rows.filter(r=>overlaps(r)&&!r.block)) notes.push('把「'+rowName(old)+'」留作备选。');
    rows=rows.flatMap(r=>{
      if(!overlaps(r)) return [r];
      if(!['rest','free'].includes(r.block)) return [];
      const parts=[];
      if(r.slot.start<start) parts.push({...r,slot:{start:r.slot.start,end:start}});
      if(r.slot.end>end) parts.push({...r,id:uid(),slot:{start:end,end:r.slot.end}});
      return parts;
    });
    rows.push(pause('rest','午餐后休息',start,rest,'根据你这次的要求留出。'));
    notes.unshift('午餐后留出 '+rest+' 分钟休息。');
  } else if(relax) {
    const afternoon=/下午|午后|午饭后|午餐后/.test(query);
    const drop=rows.filter(r=>!r.fixed&&!r.time&&!r.block&&r.origin==='suggested'&&(!afternoon||r.slot?.start>=720)).at(-1);
    if(!drop) return {error:'这段没有可自动移开的推荐安排。固定预约和手动安排可以在各自详情调整。'};
    rows=rows.map(r=>r===drop&&r.slot?pause('free','留一段自由时间',r.slot.start,r.slot.end-r.slot.start,'可休息或随机发现。'):r).filter(r=>r!==drop);
    notes.push('把「'+rowName(drop)+'」留作备选，给当天腾出余量。');
  } else if(rain||pref.excluded.length||pref.excludedPlaces.length||(/换|替代/.test(query)&&row)) {
    const targets=rows.filter(r=>!r.fixed&&!r.time&&r.place&&(r===row||(!row&&(rain?r.origin==='suggested'&&!getPlace(r)?.indoors:!allowedPlace(getPlace(r),excluded)))));
    if(!targets.length) return {error:rain?'当天没有可自动替换的户外草案。请补充要替换的地点和可活动时间，预约与手动安排会保留。':'这一天没有符合条件的可替换活动。可以先点一个地点。'};
    if(rain&&targets.some(r=>!r.slot||!getPlace(r))) return {error:'缺少原地点或活动时段，无法核算室内替代。请先补充这些条件。'};
    if(rain) notes.push('按你提供的雨天条件比较同区室内场所，开放与交通均待核对。');
    const used=new Set(flatRows(t.days).map(r=>r.place)); 
    let total=priced(flatRows(t.days)), dayCost=priced(original);
    rows=rows.flatMap(r=>{
      if(!targets.includes(r)) return [r];
      const old=getPlace(r), oldCost=knownCost(r)??0;
      total-=oldCost;dayCost-=oldCost;
      const candidates=cityPlaces(t.city).filter(p=>!used.has(p.id)&&(!rain||p.indoors)&&allowedPlace(p,excluded)&&
        p.area===old.area&&suggestedVisit(p,t,index,r.slot?.end??null)&&(km(old,p)??Infinity)<=1.4&&(!r.slot||p.minutes<=r.slot.end-r.slot.start)&&
        budgetAllows(t.pref,p.cost,dayCost+p.cost,total+p.cost));
      const replacement=candidates.sort((a,b)=>fit(b,pref,t.saved)-fit(a,pref,t.saved))[0];
      if(!replacement) {
        notes.push('移开「'+rowName(r)+'」，保留自由时段。');
        return r.slot?[pause('free','留一段自由时间',r.slot.start,r.slot.end-r.slot.start,'这段可以临时决定。')]:[];
      }
      notes.push('用「'+replacement.name+'」替换「'+rowName(r)+'」，开放与路线待核对。');
      used.add(replacement.id);total+=replacement.cost;dayCost+=replacement.cost;
      return [stop(replacement.id,{slot:r.slot,pending:true,origin:'suggested'})];
    });
  } else {
    return {error:pref.unsure||'可以试试「第二天下午太满了」「午餐后休息两小时」，或打开某一站后说「把这个地方移到明天」。'};
  }
  rows.sort((a,b)=>(a.slot?.start??clockMinutes(a.time)??1440)-(b.slot?.start??clockMinutes(b.time)??1440));
  return {changes:[{index,rows}],notes};
}
