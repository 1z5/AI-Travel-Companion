const root = document.querySelector('#root');
const dialog = document.querySelector('#sheet');
const storageKey = 'lj.v3.1.trips';
const escapes = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const esc = x => String(x ?? '').replace(/[&<>"']/g, s => escapes[s]);
const wordmark = '<span class="wordmark"><b>旅间</b><em lang="en">Living Journey</em></span>';
const icons = {
  plan:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16m-11 5h6"/>',
  discover:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
  capture:'<path d="M3 8h4l2-3h6l2 3h4v12H3Z"/><circle cx="12" cy="13.5" r="3"/>',
  book:'<path d="M12 5v16m0-16C9 3 6 3 3 4v15c3-1 6-1 9 2 3-3 6-3 9-2V4c-3-1-6-1-9 1Z"/>',
  spark:'<path d="M12 2c0 7-3 10-10 10 7 0 10 3 10 10 0-7 3-10 10-10-7 0-10-3-10-10Z"/>',
  pin:'<path d="M12 22s7-7 7-12a7 7 0 1 0-14 0c0 5 7 12 7 12Z"/><circle cx="12" cy="10" r="2"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3Zm6-3v15m6-12v15"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
let state;
try { state = JSON.parse(localStorage.getItem(storageKey)); } catch {}
state ||= {trips:[],active:''};
state.trips.forEach(t=>prepareContext(t));
const trip = () => state.trips.find(t=>t.id===state.active);
const activeDayIndex = t => t?.days?.[t.activeDay] ? Number(t.activeDay) : 0;
let shownDay = activeDayIndex(trip()), filter = '为你推荐', discoverNear = '', creation = null, proposal = null;
let markedMap = 0, basemapKey = '';
function notifyUser(message) {
  if (dialog.open) {
    const status=dialog.querySelector('.sheet-status')||document.createElement('p');
    status.className='sheet-status';status.role='status';status.textContent=message;
    dialog.append(status);status.scrollIntoView({block:'nearest'});
    return;
  }
  const box = document.querySelector('#toast');
  box.textContent=message;
  box.hidden=false;
  clearTimeout(notifyUser.timer);
  notifyUser.timer=setTimeout(()=>box.hidden=true,2600);
}
function persist() {
  try { localStorage.setItem(storageKey,JSON.stringify(state)); return true; }
  catch { notifyUser('本机空间不足。请移除一些照片后再试。'); return false; }
}
function route() {
  return ['trip','discover','journal','memory'].includes(location.hash.slice(1)) && trip() ? location.hash.slice(1) : 'home';
}
function go(page) {
  closeSheet();
  const next = page==='home' ? '#home' : '#'+page;
  if(location.hash===next) render();
  else location.hash=next;
}
addEventListener('hashchange',()=>{closeSheet();render();scrollTo(0,0)});
function closeSheet() { if(dialog.open) dialog.close(); }
function sheet(title, body, eyebrow='') {
  dialog.innerHTML='<div class="sheet-head"><div>'+ (eyebrow?'<div class="eyebrow">'+eyebrow+'</div>':'')+'<h2>'+title+'</h2></div><button type="button" class="dismiss" onclick="closeSheet()" aria-label="关闭">×</button></div>'+body;
  if(!dialog.open) dialog.showModal();
  dialog.scrollTop=0;
}
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSheet()}});
function banner(title, sub, photo) {
  return '<header class="trip-banner '+(photo?'has-photo':'')+'">'+(photo?'<img src="'+photo+'" alt="">':'')+'<div><p>'+sub+'</p><h1>'+title+'</h1></div></header>';
}
function header() {
  return '<header class="top"><div class="top-inner"><button class="brand" onclick="go(\'home\')">'+wordmark+'</button><button class="top-library" onclick="go(\'home\');setTimeout(()=>document.querySelector(\'#library\')?.scrollIntoView({behavior:\'smooth\'}),130)">'+icon('book')+' 我的旅行</button></div></header>';
}
function nav(page) {
  const items = [['trip','plan','行程'],['discover','discover','探索'],['journal','capture','留一刻'],['memory','book','回忆']];
  return '<nav class="tabbar" aria-label="旅程导航">'+items.map(([id,glyph,label])=>'<button '+(page===id?'aria-current="page"':'')+' onclick="go(\''+id+'\')">'+icon(glyph)+'<span>'+label+'</span></button>').join('')+'</nav>';
}
function dateLine(t) {
  if (!t.start) return t.length+' 天 · 日期待定';
  const date = new Date(t.start+'T12:00:00');
  const end = new Date(date);
  end.setDate(date.getDate()+t.length-1);
  return (date.getMonth()+1)+'.'+date.getDate()+' – '+(end.getMonth()+1)+'.'+end.getDate()+' · '+t.length+' 天';
}
const phases = {'before':'准备中','during':'旅途中','after':'已收卷'};
function homeView() {
  return '<main class="home"><section class="landing"><img class="landing-photo" src="'+photos.street+'" alt="日光下的东京街巷"><div class="landing-in"><div class="landing-copy"><div class="eyebrow"><i></i> 为每一段真实旅程</div><h1>走进一座城。<br>带走一段故事。</h1><p>从一个旅行念头开始，给计划、偶遇和回忆留在同一段旅程里。</p></div><div class="launch"><button class="primary" onclick="createStart(\'plan\')">'+icon('spark')+' 规划新旅行 '+icon('arrow')+'</button><div class="launch-links"><button onclick="createStart(\'materials\')">我已有计划</button><button onclick="createStart(\'during\')">我正在旅行</button></div></div></div><span class="photo-label">'+icon('pin')+' 东京，日本</span></section>'+
  '<section class="landing-below" id="library"><div class="section-heading"><div><p class="eyebrow">'+(state.trips.length?'YOUR JOURNEYS':'FIRST STOP')+'</p><h2>'+(state.trips.length?'我的旅行':'先去东京看看')+'</h2></div>'+(state.trips.length?'<button class="text-btn" onclick="createStart(\'plan\')">＋ 新旅行</button>':'')+'</div>'+
  (state.trips.length?'<div class="trip-library">'+state.trips.map(t=>'<button class="library-item" onclick="openTrip(\''+t.id+'\')"><div class="library-art">'+(cities[t.city]?'<img src="'+photos[cities[t.city].image]+'" alt="">':'<img class="library-mark" src="assets/wordmark-tab.svg" alt="">')+'</div><div><small>'+phases[t.phase]+(t.demo?' · 示例':'')+'</small><strong>'+esc(t.name)+'</strong><span>'+dateLine(t)+'</span></div>'+icon('chevron')+'</button>').join('')+'</div>':'')+
  '<button class="demo-link" onclick="openDemo()">'+icon('discover')+' <span><b>打开东京示例</b><small>先逛一圈，再决定怎么开始。</small></span>'+icon('arrow')+'</button>'+offerV2Copy()+'</section></main>';
}
function createStart(mode) {
  creation={mode,city:'',start:'',length:5,text:'',tags:[],logistics:{}};
  cityStep();
}
function cityStep() {
  sheet('想去哪里？','<form onsubmit="saveCity(event)"><label for="city-input">目的地</label><input id="city-input" name="city" maxlength="40" required placeholder="搜索或输入目的地" value="'+esc(creation.city)+'"><div class="chips"><button type="button" onclick="this.form.city.value=\'东京\'">东京</button><button type="button" onclick="this.form.city.value=\'京都\'">京都</button></div><p class="subtle">东京、京都可直接生成行程。也可以为其他目的地带入自己的安排。</p><button class="primary wide">下一步 '+icon('arrow')+'</button></form>', '新旅行 · 目的地');
}
function saveCity(e) {
  e.preventDefault();
  const text=e.target.elements.city.value.trim();
  creation.countryOnly=/^日本$/.test(text);
  if(!text) return;
  creation.city=/东京|東京|tokyo|^日本$/i.test(text)?'东京':/京都|kyoto/i.test(text)?'京都':text;
  datesStep();
}
function datesStep() {
  sheet('准备去几天？','<form onsubmit="saveDates(event)"><label for="length">旅行天数</label><input id="length" name="length" type="number" min="1" max="14" required value="'+creation.length+'">'+(creation.countryOnly?'<p class="subtle">先从东京安排这趟日本旅行。</p>':'')+'<label for="start">出发日期 <small>选填</small></label><input id="start" type="date" name="start" value="'+esc(creation.start)+'">'+logisticsFields(creation.logistics,creation.city)+'<div class="sheet-actions"><button type="button" class="ghost" onclick="cityStep()">上一步</button><button class="primary">下一步 '+icon('arrow')+'</button></div></form>','新旅行 · '+esc(creation.city));
}
function saveDates(e) {
  e.preventDefault();
  const f=e.target.elements;
  Object.assign(creation,{length:Number(f.namedItem('length').value),start:f.start.value,logistics:formLogistics(e.target)});
  if(creation.length===1 && creation.logistics.ready && creation.logistics.leave && creation.logistics.ready>=creation.logistics.leave)
    return notifyUser('请把结束活动的时间放在开始之后。');
  if(creation.mode==='plan' && cities[creation.city]) return preferenceStep();
  if(creation.mode==='materials') addEventListener('hashchange',importSheet,{once:true});
  finishCreate(false);
}
const interestExamples = ['咖啡','摄影','美食','生活','散步','文化','亲子','高处'];
function preferenceStep() {
  sheet('这趟想怎么过？', '<form onsubmit="savePreference(event)"><label for="pref-input">说一句你的想法 <small>选填</small></label><textarea id="pref-input" name="wish" rows="3" maxlength="400" placeholder="和妈妈慢慢逛，喜欢咖啡和拍照，每天 5000 日元左右">'+esc(creation.text)+'</textarea><p class="subtle">想找找灵感？先挑一两项喜欢的事。</p><div class="chips">'+interestExamples.map(tag=>'<button type="button" aria-pressed="'+creation.tags.includes(tag)+'" onclick="this.setAttribute(\'aria-pressed\',this.getAttribute(\'aria-pressed\')!==\'true\')">'+tag+'</button>').join('')+'</div><p class="subtle">'+modelDisclosure()+' 具体开放与交通需核对。</p><div class="sheet-actions"><button type="button" class="ghost" onclick="datesStep()">上一步</button><button class="primary">'+icon('spark')+' 生成 '+creation.length+' 天草案</button></div></form>', '新旅行 · '+esc(creation.city));
}
async function savePreference(e) {
  e.preventDefault();
  creation.text=e.target.elements.wish.value.trim();
  creation.tags=[...e.target.querySelectorAll('[aria-pressed=true]')].map(b=>b.textContent);
  const result=await askLocalModel(creation.text,e.submitter);
  if(e.target.isConnected && dialog.open) {
    const pref=profile(creation.text,creation.tags,result,creation.city);
    checkGeneration(pref,confirmed=>finishCreate(true,confirmed),preferenceStep);
  }
}
function makeTrip(info) {
  return prepareContext({id:uid(),city:info.city, name:info.city+'之旅',start:info.start,length:info.length,
    phase:info.mode==='during'?'during':'before', activeDay:0, pref:{text:info.text,tags:info.tags},logistics:info.logistics||{},
    materials:[], saved:[], moments:[], days:Array.from({length:info.length},()=>({area:'自由安排',rows:[]}))});
}
function finishCreate(build,pref=null) {
  const t=makeTrip(creation);
  if(build) {
    setPreferences(t,pref,'wish');
    const before=t.days;
    t.days=generate(t,t.pref);notePlan(t,before,'生成初稿',t.context.current);
  }
  const oldActive=state.active;
  state.trips.unshift(t);state.active=t.id;
  if(!persist()){state.trips.shift();state.active=oldActive;return;}
  openTrip(t.id);
  if(build) notifyUser(modelEnabled&&!pref.model?'已按本地规则生成草案':'旅行草案已生成');
}
function openTrip(id) {
  state.active=id;
  shownDay=activeDayIndex(trip());
  discoverNear='';
  filter='为你推荐';
  persist();
  go(trip().phase==='after'?'memory':'trip');
}
function openDemo() {
  const existing=state.trips.find(t=>t.demo);
  if(existing) return openTrip(existing.id);
  const t=makeTrip({city:'东京',start:'2026-11-13',length:5,text:'想拍东京一扇一扇亮起来。走慢点，钱想留给摄影散步。',tags:['摄影','夜景'],mode:'during'});
  Object.assign(t,{demo:true,name:'东京，等灯亮',activeDay:2});
  t.days=[
    {area:'浅草・藏前',rows:[stop('senso'),stop('sumida'),stop('kuracafe')]},
    {area:'上野・谷中',rows:[stop('ueno'),stop('yanaka')]},
    {area:'新宿',rows:[stop('garden',{time:'10:00'}),stop('metro',{time:'17:00'}),stop('westcafe',{name:'夜间摄影散步',time:'18:10',fixed:true,demo:true})]},
    {area:'清澄白河・两国',rows:[stop('kiyo'),stop('roast')]},
    {area:'丸之内・银座',rows:[stop('maru'),stop('kitte')]}
  ];
  t.moments=[
    {id:uid(),src:photos.night,caption:'',day:2,demo:true},
    {id:uid(),src:photos.street,caption:'',day:1,demo:true},
    {id:uid(),src:photos.detail,caption:'',day:3,demo:true},
    {id:uid(),src:photos.dusk,caption:'',day:4,demo:true}
  ];
  t.cover=t.moments[1].id;
  t.materials.push({title:'夜间摄影散步 · 情境样本',text:'受付締切 18:10　開始 18:30　集合場所 西口広場'});
  t.context.baseline=structuredClone(t.days);
  state.trips.unshift(t);
  openTrip(t.id);
}
const currentDay = () => trip().days[shownDay];
function daySet(index) {
  const focusDate = document.activeElement?.parentElement?.classList.contains('days');
  shownDay=index;
  markedMap=0;
  render();
  if(focusDate) document.querySelector('.days [aria-pressed=true]')?.focus({preventScroll:true});
  else scrollTo(0,0);
}
function phaseSet(phase) {
  const t=trip();
  t.phase=phase;
  if(phase==='during') t.activeDay=shownDay;
  persist();
  closeSheet();
  if(phase==='after') go('memory'); else render();
  notifyUser(phase==='during'?'已进入旅途中':phase==='after'?'旅程已收卷':'已回到旅行准备');
}
function phaseOptions() {
  sheet('旅程进度','<div class="phase-items">'+Object.entries(phases).map(([p,label])=>'<button class="line-button" onclick="phaseSet(\''+p+'\')">'+label+(trip().phase===p?' <small>当前</small>':'')+icon('chevron')+'</button>').join('')+'</div><button class="ghost wide" onclick="tripDetails()">修改旅程日期和名称</button>');
}
function tripDetails() {
  const t=trip();
  sheet('这段旅行','<form onsubmit="saveTripDetails(event)"><label>旅程名称<input required maxlength="45" name="title" value="'+esc(t.name)+'"></label><label>出发日期<input type="date" name="start" value="'+esc(t.start)+'"></label><button class="primary wide">保存修改</button></form>');
}
function saveTripDetails(e) {
  e.preventDefault();
  const f=e.target.elements,name=f.title.value.trim();
  if(!name) return notifyUser('请填写旅程名称');
  Object.assign(trip(),{name,start:f.start.value});
  commit('旅程信息已更新');
}
function mapLink(p) {
  return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.name+' '+p.city+' '+p.station);
}
function routeLink(a,b) {
  return 'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(a.name+' '+a.city)+'&destination='+encodeURIComponent(b.name+' '+b.city);
}
function mapProjection(points) {
  const zoom=14, scale=2**zoom;
  const world=points.map(p=>{
    const sin=Math.sin(p.lat*Math.PI/180);
    return [(p.lon+180)/360*scale,(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*scale];
  });
  const xs=world.map(p=>p[0]),ys=world.map(p=>p[1]);
  const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
  const width=Math.max(.67,(maxX-minX)*1.39,(maxY-minY)*3.4);
  const height=width/2.35,x=(minX+maxX-width)/2,y=(minY+maxY-height)/2;
  return {zoom,width,height,x,y,relative:world.map(([px,py])=>[(px-x)/width*100,(py-y)/height*100])};
}
function markTilesReady(image) {
  const panel=image.closest('.map-panel');
  if(panel&&[...panel.querySelectorAll('.street-tiles img')].every(tile=>tile.naturalWidth>0)) panel.classList.add('tiles-ready');
}
function streetTiles(projection) {
  const {zoom,x,y,width,height}=projection;
  const tiles=[];
  for(let tx=Math.floor(x);tx<Math.ceil(x+width);tx++){
    for(let ty=Math.floor(y);ty<Math.ceil(y+height);ty++){
      const position='left:'+((tx-x)/width*100)+'%;top:'+((ty-y)/height*100)+'%;width:'+(100/width)+'%;height:'+(100/height)+'%';
      tiles.push('<img alt="" referrerpolicy="no-referrer" onload="markTilesReady(this)" onerror="this.closest(\'.map-panel\').classList.add(\'tiles-failed\')" src="https://cyberjapandata.gsi.go.jp/xyz/pale/'+zoom+'/'+tx+'/'+ty+'.png" style="'+position+'">');
    }
  }
  return '<div class="street-tiles" aria-hidden="true">'+tiles.join('')+'</div>';
}
function toggleBasemap() {
  const key=trip().id+':'+shownDay;
  basemapKey=basemapKey===key?'':key;
  openDayMap();
}
function mapView(day, preview=false) {
  const unique = [...new Map(day.rows.map(getPlace).filter(Boolean).map(p=>[p.id,p])).values()];
  if (!unique.length) return '<div class="map-empty">'+icon('map')+'<p>加入地点后，可查看它们的位置关系。</p></div>';
  const projection=mapProjection(unique);
  const selected = unique[markedMap] || unique[0];
  const showStreets=preview && basemapKey===trip().id+':'+shownDay;
  const coordinates=projection.relative;
  const activate=(p,i)=>preview?"placeSheet('"+p.id+"')":"pickMap("+i+")";
  const line=unique.length>1?'<polyline fill="none" stroke="var(--accent-border)" stroke-width="1" stroke-dasharray="1.4 1.8" points="'+coordinates.map(xy=>xy.join(',')).join(' ')+'"/>':'';
  const markers=unique.map((p,i)=>{
    const [x,y]=coordinates[i];
    return '<button class="pin '+(selected===p?'picked':'')+'" style="left:'+x+'%;top:'+y+'%" onclick="'+activate(p,i)+'" aria-label="'+esc(p.name)+'">'+(i+1)+'</button>';
  }).join('');
  const legend=unique.map((p,i)=>'<button onclick="'+activate(p,i)+'">'+(i+1)+' '+esc(p.name)+'</button>').join('');
  const actions=preview
    ? '<div class="map-map-actions"><button class="text-btn" onclick="toggleBasemap()">'+(showStreets?'回到位置示意':'加载街道底图')+'</button>'+(showStreets?'<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noreferrer">地理院タイル ↗</a><span class="tiles-loading" role="status">正在加载街道底图</span><span class="tiles-note" role="status">底图未能加载，位置标记仍可用。</span>':'')+'</div>'
    : '<button class="text-btn map-expand" onclick="openDayMap()">展开位置 ↗</button>';
  return '<div class="map-panel"><div class="map-top"><span>'+icon('map')+' 当天计划地点</span><b>↑ N</b></div>'+
    '<div class="map-field">'+(showStreets?streetTiles(projection):'')+'<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+line+'</svg>'+markers+'</div>'+
    '<div class="map-footer"><span><strong>'+esc(selected.name)+'</strong><small>位置示意 · 虚线为顺序</small></span><a href="'+mapLink(selected)+'" target="_blank" rel="noreferrer">查地图 ↗</a></div>'+
    '<div class="map-legend">'+legend+'</div>'+actions+'</div>';
}
function pickMap(i) { markedMap=i; render(); }
function openDayMap() { sheet('这一天走到哪里',mapView(currentDay(),true)); }
function itineraryRow(row,index) {
  const p=getPlace(row);
  const previous=currentDay().rows.slice(0,index).reverse().find(r=>getPlace(r));
  const prev=getPlace(previous), dist=km(prev,p);
  const windowText=row.time || (row.slot?toClock(row.slot.start)+'–'+toClock(row.slot.end):'时间待定');
  const time='<span class="stop-time'+(row.time?' clock':'')+'">'+esc(windowText)+'</span>';
  if(row.block) return '<article class="stop quiet-stop" data-block="'+esc(row.block)+'">'+time+'<div><b>'+esc(rowName(row))+'</b><small>'+esc(row.note)+'</small></div></article>';
  const routeHint=dist===null?'': '<a class="connection" href="'+routeLink(prev,p)+'" target="_blank" rel="noreferrer">'+icon('map')+' '+(dist<.15?'同一地点附近':'直线约 '+dist.toFixed(1)+' km')+' · 查交通 ↗</a>';
  const kind=row.fixed?'签到截止':p?.kind||'自定安排';
  const detail=p?esc(p.station)+(row.fixed?' · 以预约原件为准':row.note?' · '+esc(row.note):' · 开放待核对'):esc(row.note||'自定义地点');
  return '<article class="stop">'+time+'<button class="stop-main" onclick="rowSheet(\''+row.id+'\')"><span class="stop-mark '+(row.fixed?'fixed':'')+'">'+icon(row.fixed?'lock':'pin')+'</span><span><span class="stop-top">'+kind+(row.demo?' · 情境样本':'')+'</span><b>'+esc(rowName(row))+'</b><small>'+detail+'</small></span></button><button class="more" onclick="rowSheet(\''+row.id+'\')" aria-label="调整 '+esc(rowName(row))+'">···</button>'+routeHint+'</article>';
}
function featuredBooking(t,day,dayIndex,active,now=new Date()) {
  const bookings=day.rows.filter(r=>r.fixed&&clockMinutes(r.time)!==null).sort((a,b)=>clockMinutes(a.time)-clockMinutes(b.time));
  if(!bookings.length) return null;
  if(active&&t.demo) return {row:bookings[0],label:'下一项预约'};
  if(active&&t.start&&['东京','京都'].includes(t.city)) {
    const scheduledDate=new Date(t.start+'T00:00:00Z');
    scheduledDate.setUTCDate(scheduledDate.getUTCDate()+dayIndex);
    const local=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
    const value=type=>local.find(part=>part.type===type)?.value;
    if(Number.isFinite(+scheduledDate)&&scheduledDate.toISOString().slice(0,10)===value('year')+'-'+value('month')+'-'+value('day')) {
      const minutes=Number(value('hour'))*60+Number(value('minute'));
      const row=bookings.find(r=>clockMinutes(r.time)>=minutes);
      return row?{row,label:'下一项预约'}:null;
    }
  }
  return {row:bookings[0],label:'当天预约'};
}
function bookingStrip(booking) {
  const {row,label}=booking;
  const time=toClock(clockMinutes(row.time));
  return '<button class="booking-strip" onclick="rowSheet(\''+row.id+'\')"><span class="booking-clock"><span>'+label+'</span><time datetime="'+time+'">'+time+'</time></span><span class="booking-detail"><b>'+esc(rowName(row))+'</b><span>'+icon('lock')+'签到截止</span></span><span class="booking-link">查看预约 '+icon('chevron')+'</span></button>';
}
function tripView(t) {
  const d=currentDay();
  const cover=t.city==='东京'?photos.street:cities[t.city]?photos[cities[t.city].image]:'';
  const showAssist=t.phase!=='after';
  const currentIndex=activeDayIndex(t);
  const active=t.phase==='during'&&currentIndex===shownDay;
  const interpretation=[...t.pref.tags.slice(0,3),t.pref.pace,t.pref.company].filter(Boolean);
  const cost=priced(d.rows);
  const firstBudget=t.pref.budgets[0];
  const booking=featuredBooking(t,d,shownDay,active);
  const dayLabel='第 '+(shownDay+1)+' 天';
  return '<main class="wrap journey"><header class="journey-overview"><div><p>'+esc(t.city)+' · '+dayLabel+' / 共 '+t.days.length+' 天</p><h1>'+esc(d.area)+'</h1></div>'+
  (cover?'<figure><img src="'+cover+'" alt="">'+(t.demo?'<figcaption>示例旅行</figcaption>':'')+'</figure>':'')+'</header>'+
  (booking?bookingStrip(booking):'')+
  '<div class="journey-controls"><div class="days" role="group" aria-label="旅行天数">'+t.days.map((day,i)=>{
    const isCurrent=t.phase==='during'&&currentIndex===i;
    const label='第 '+(i+1)+' 天';
    return '<button aria-label="'+label+' · '+esc(day.area)+'" aria-pressed="'+(shownDay===i)+'"'+(isCurrent?' aria-current="date"':'')+' onclick="daySet('+i+')"><small>'+label+(isCurrent?'<span>当前</span>':'')+'</small><strong>'+esc(day.area)+'</strong></button>';
  }).join('')+'</div>'+
  '<div class="journey-bar"><button class="state-pill" onclick="phaseOptions()"><i></i>'+phases[t.phase]+' ⌄</button><button class="text-btn" onclick="importSheet()">随身材料'+(t.materials.length?' '+t.materials.length:'')+'</button><button class="primary compact" onclick="'+(t.phase==='before'?'phaseSet(\'during\')':t.phase==='during'?'finishSheet()':'go(\'memory\')')+'">'+(t.phase==='before'?'开始旅行':t.phase==='during'?'收卷':'打开回忆')+'</button></div></div>'+
  '<div class="trip-layout"><section class="day-section"><div class="section-heading"><h2>'+(active?'今天的安排':dayLabel+'的安排')+'</h2><div class="day-tools"><button class="text-btn mobile-map" onclick="openDayMap()">'+icon('map')+' 地图</button><button class="text-btn" onclick="addStopSheet()">＋ 安排</button></div></div>'+
  (d.theme?'<p class="day-theme">'+esc(d.theme)+'</p>':'')+([d.notice,t.pref.unsure].filter(Boolean).length?'<p class="schedule-notice">'+esc([d.notice,t.pref.unsure].filter(Boolean).join(' '))+'</p>':'')+
  (showAssist?'<button class="companion" onclick="'+(t.phase==='before'?'editDaySheet()':'assistSheet()')+'"><span class="spark">'+icon('spark')+'</span><span><b>'+(t.phase==='before'?'用一句话调整这段':'想换个走法？')+'</b><small>'+(t.phase==='before'?'例如午餐后想休息两小时':'天气、排队，或只是想在附近走走')+'</small></span>'+icon('arrow')+'</button>':'')+
  (d.rows.length?'<div class="timeline">'+d.rows.map(itineraryRow).join('')+'</div>':'<div class="empty"><b>这一天还留着空白</b><p>从想去的地方开始，或先生成一份草案。</p><button class="ghost" onclick="replanSheet()">规划这趟旅行 →</button></div>')+
  (showAssist?'<div class="plan-secondary"><button class="text-btn" onclick="preferenceDetails()">整趟偏好与预算</button><small>'+esc(firstBudget?budgetLabel(firstBudget)+(firstBudget.currency==='CNY'?' · 换算待核对':''):interpretation.join(' · '))+'</small>'+
    (t.phase==='during'&&!active?'<button class="text-btn" onclick="daySet('+currentIndex+')">回到当前</button>':'')+'</div>':'')+
  '<div class="day-foot"><span>已列项目参考 · '+cost.toLocaleString('zh-CN')+' 日元 / 人<small>餐饮、交通、住宿及未知费用另计</small></span>'+(t.phase==='during'&&!active?'<button class="text-btn" onclick="setActiveDay()">设为当前</button>':'')+'</div></section>'+
  '<aside class="route-aside">'+mapView(d)+'<p class="subtle">时间是草案时段。地点的开放、票价与路线需核对。</p>'+(t.phase==='during'?'<button class="aside-link" onclick="go(\'journal\')">'+icon('capture')+' 留下一刻 '+icon('arrow')+'</button>':'')+'</aside></div></main>';
}
function setActiveDay() { trip().activeDay=shownDay; persist(); render(); notifyUser('已切换旅途中使用的日期'); }
function finishSheet() {sheet('把这一程收起来？','<p>你的照片与原话会留在回忆里。之后仍可加照片、改编排。</p><button class="primary wide" onclick="phaseSet(\'after\')">结束旅行，打开回忆 '+icon('arrow')+'</button>');}
function dayOptions(index=shownDay) {
  return trip().days.map((d,i)=>'<option value="'+i+'" '+(i===index?'selected':'')+'>第 '+(i+1)+' 天 · '+esc(d.area)+'</option>').join('');
}
function placesOptions(value='') {
  return '<option value="">暂不选地点</option>'+cityPlaces(trip().city).map(p=>'<option value="'+p.id+'" '+(p.id===value?'selected':'')+'>'+esc(p.name)+'</option>').join('');
}
function rowSheet(id) {
  const row=currentDay().rows.find(r=>r.id===id);
  const p=getPlace(row);
  const index=currentDay().rows.indexOf(row);
  const movement = (index>0?'<button type="button" class="ghost" onclick="moveRow(\''+id+'\',-1)">上移</button>':'')+(index<currentDay().rows.length-1?'<button type="button" class="ghost" onclick="moveRow(\''+id+'\',1)">下移</button>':'');
  sheet(esc(rowName(row)),(p?'<p>'+esc(p.desc)+'</p><div class="external"><a href="'+mapLink(p)+'" target="_blank" rel="noreferrer">查看位置 ↗</a><a href="'+p.source+'" target="_blank" rel="noreferrer">地区资料 ↗</a></div>'+officialEvidence(p):'')+
    '<form onsubmit="updateRow(event,\''+id+'\')"><label>名称<input name="name" value="'+esc(row.name||'')+'" placeholder="'+esc(rowName(row))+'" maxlength="60"></label><div class="form-grid"><label>安排在<select name="day">'+dayOptions()+'</select></label><label>'+(row.fixed?'签到截止':'计划时间')+'<input name="time" type="time" value="'+esc(row.time)+'"></label></div><label>已知费用 <small>日元 / 人，选填</small><input name="cost" type="number" min="0" max="10000000" value="'+esc(row.cost)+'"></label><label class="checkbox"><input name="fixed" type="checkbox" '+(row.fixed?'checked':'')+'> 标为固定预约</label><div class="sheet-actions">'+movement+'<button class="primary">保存</button></div></form>'+
    '<div class="sheet-actions secondary-actions"><button class="text-btn destructive" onclick="removeRow(\''+id+'\')">移除安排</button>'+(row.fixed?'':'<button class="text-btn" onclick="editDaySheet(\''+id+'\')">用一句话调整</button><button class="text-btn" onclick="assistSheet(\''+id+'\')">找个替代 →</button>')+'</div>');
}
function updateRow(e,id) {
  e.preventDefault();
  const f=e.target.elements, row=currentDay().rows.find(r=>r.id===id), dest=Number(f.day.value);
  if(f.fixed.checked && !f.time.value) return notifyUser('请填写固定预约的签到时间');
  if(!f.name.value.trim() && !row.place) return notifyUser('请填写安排名称');
  Object.assign(row,{name:f.name.value.trim(),time:f.time.value,fixed:f.fixed.checked,origin:'manual',cost:f.cost.value===''?null:Number(f.cost.value)});
  if(dest!==shownDay||row.time) delete row.slot;
  if(dest!==shownDay) {
    currentDay().rows=currentDay().rows.filter(r=>r.id!==id);
    trip().days[dest].rows.push(row);
    shownDay=dest;
  }
  commit('已保存安排');
}
function moveRow(id,offset) {
  const rows=currentDay().rows, i=rows.findIndex(r=>r.id===id);
  [rows[i],rows[i+offset]]=[rows[i+offset],rows[i]];
  persist();render();rowSheet(id);
}
function commit(msg) { persist();closeSheet();render();notifyUser(msg); }
let undoPlanRemoval;
function removeRow(id) {
  const row=currentDay().rows.find(r=>r.id===id);
  if(row.fixed) return sheet('从行程移除固定预约？','<p>'+esc(rowName(row))+'会从旅程里移除。实际预约由活动方管理。</p><div class="sheet-actions"><button class="ghost" onclick="rowSheet(\''+id+'\')">保留预约</button><button class="primary" onclick="confirmRowRemoval(\''+id+'\')">移除安排</button></div>');
  confirmRowRemoval(id);
}
function confirmRowRemoval(id) {
  const t=trip(),day=shownDay,at=currentDay().rows.findIndex(r=>r.id===id),row=currentDay().rows[at];
  if(!row) return;
  const ok=storePlan(t,before=>{
    t.days[day].rows=t.days[day].rows.filter(r=>r.id!==id);
    notePlan(t,before,'移除安排');
  },'已从行程移除');
  if(!ok) return;
  undoPlanRemoval={tripId:t.id,day,at,row};
  const toast=document.querySelector('#toast');
  const button=document.createElement('button');
  button.type='button';button.textContent='撤销';button.onclick=undoRowRemoval;
  toast.append(button);
  clearTimeout(notifyUser.timer);
  notifyUser.timer=setTimeout(()=>toast.hidden=true,5900);
}
function undoRowRemoval() {
  const t=trip(),previous=undoPlanRemoval;
  if(!previous||t?.id!==previous.tripId||t.days[previous.day].rows.some(r=>r.id===previous.row.id)) return;
  storePlan(t,before=>{
    t.days[previous.day].rows.splice(previous.at,0,previous.row);
    notePlan(t,before,'撤销移除安排');
  },'安排已恢复');
  undoPlanRemoval=null;
}
function addStopSheet() {
  sheet('加入一天的安排','<form onsubmit="addStop(event)"><label>名称 <small>自定地点或预约</small><input name="name" placeholder="例如 18 点前到店取票" maxlength="60"></label><label>关联地点<select name="place">'+placesOptions()+'</select></label><div class="form-grid"><label>安排在<select name="day">'+dayOptions()+'</select></label><label>时间 <small>选填</small><input name="time" type="time"></label></div><label>已知费用 <small>日元 / 人，选填</small><input name="cost" type="number" min="0" max="10000000"></label><label class="checkbox"><input name="fixed" type="checkbox"> 固定预约，此时间为签到截止</label><button class="primary wide">加入行程 '+icon('arrow')+'</button></form>');
}
function addStop(e) {
  e.preventDefault();
  const f=e.target.elements, dest=Number(f.day.value);
  if(!f.name.value.trim()&&!f.place.value) return notifyUser('请输入名称或选一个地点');
  if(f.fixed.checked&&!f.time.value) return notifyUser('请填写固定预约的签到时间');
  trip().days[dest].rows.push(stop(f.place.value,{name:f.name.value.trim(),time:f.time.value,fixed:f.fixed.checked,cost:f.cost.value===''?null:Number(f.cost.value),origin:'manual'}));
  shownDay=dest;
  commit('已加入第 '+(dest+1)+' 天');
}
function importSheet() {
  const t=trip();
  sheet('随身材料','<form onsubmit="saveMaterial(event)"><label>收藏、攻略或预约原文<textarea name="text" rows="3" maxlength="1600" placeholder="例如 浅草寺、藏前咖啡，摄影集合 18:10 签到"></textarea></label><label>截图 <small>选填，仅本机保存</small><input name="attachment" type="file" accept="image/*"></label><button class="primary wide">带入旅程</button></form>'+
    t.materials.map((m,i)=>'<details class="saved-material"><summary>'+esc(m.title)+'</summary><p>'+esc(m.text)+'</p>'+(m.image?'<img class="attachment" src="'+esc(m.image)+'" alt="导入的材料截图">':'')+'<button class="text-btn" onclick="removeMaterial('+i+')">移除材料</button></details>').join(''));
}
async function saveMaterial(e) {
  e.preventDefault();
  const t=trip(), f=e.target.elements, text=f.text.value.trim(), file=f.attachment.files[0];
  if(!text&&!file) return notifyUser('放入一段文字或一张截图');
  const button=e.submitter;
  if(button) button.disabled=true;
  let image='';
  try { if(file) image=await scaledImage(file); } catch { if(button) button.disabled=false; return notifyUser('这张图未能读取，请试试 JPEG 或 PNG'); }
  const matched=cityPlaces(t.city).filter(p=>text.includes(p.name) || (p.id==='kuracafe' && text.includes('藏前咖啡')));
  t.materials.push({title:text.slice(0,30)||'预约或收藏截图',text,image});
  if(!persist()) {t.materials.pop();if(button) button.disabled=false;return;}
  if(t!==trip()||!dialog.open) return;
  const time=text.match(/(\d{1,2}:\d{2})\s*(?:签到|集合)|(?:受付締切|签到截止)\s*[：:]?\s*(\d{1,2}:\d{2})/)?.slice(1).find(Boolean);
  if(matched.length||clockMinutes(time)!==null) {
    sheet('带入你的计划','<form onsubmit="confirmMaterial(event)">'+matched.map(p=>'<label class="checkbox"><input type="checkbox" name="match" value="'+p.id+'" checked> 收藏 '+esc(p.name)+'</label>').join('')+
    (time?'<label>核对提取出的签到时间<input name="time" type="time" value="'+esc(time.padStart(5,'0'))+'"></label><label>预约名称 <small>填写才会加入行程</small><input name="label" maxlength="60" placeholder="例如 夜间摄影散步"></label><label>预约日期<select name="day">'+dayOptions()+'</select></label>':'')+
    '<button class="primary wide">确认使用</button></form><p class="subtle">来自你粘贴的文字。截图保留为原件。</p>');
  } else { commit('材料已带入'); }
}
function confirmMaterial(e) {
  e.preventDefault();
  const t=trip(), f=new FormData(e.target);
  t.saved=[...new Set([...t.saved,...f.getAll('match')])];
  if(f.get('label')?.trim()&&f.get('time')) t.days[Number(f.get('day'))].rows.push(stop('',{name:f.get('label').trim(),time:f.get('time'),fixed:true}));
  commit('已更新收藏与安排');
}
function removeMaterial(i) { trip().materials.splice(i,1);persist();render();importSheet(); }
const filters=['为你推荐','咖啡','街区','散步','室内','已收藏'];
function discoverView(t) {
  const from=places[discoverNear];
  let catalog=cityPlaces(t.city).filter(p=>filter==='已收藏'?t.saved.includes(p.id):allowedPlace(p,t.pref)&&(filter==='室内'?p.indoors:filter==='为你推荐'||p.kind===filter));
  catalog.sort((a,b)=>{
    const weight=p=>fit(p,t.pref,t.saved) - (from?km(from,p)*5:0);
    return weight(b)-weight(a);
  });
  const listed = catalog.slice(0,12);
  return '<main class="wrap discover">'+banner('附近，有点意思。',esc(t.city)+' · 探索',t.city==='东京'?photos.temple:t.city==='京都'?photos.kyoto:'')+
  '<div class="section-heading"><div><h2>想去哪里走走？</h2></div><button class="text-btn" onclick="assistSheet(\'\',true)">让旅伴找 '+icon('spark')+'</button></div>'+
  '<div class="browse-controls"><label>以这里为起点<select onchange="discoverNear=this.value;render()" aria-label="选择探索起点">'+placesOptions(discoverNear)+'</select></label></div><div class="chips browse-chips">'+filters.map(f=>'<button aria-pressed="'+(f===filter)+'" onclick="filter=\''+f+'\';render()">'+f+'</button>').join('')+'</div>'+
  (listed.length?'<div class="discovery-grid">'+listed.map(p=>'<button class="discovery-item" onclick="placeSheet(\''+p.id+'\')"><div class="place-type" data-kind="'+esc(p.kind)+'">'+icon('pin')+'</div><div><small>'+esc(p.kind)+' · '+esc(cities[t.city].groups[p.area])+'</small><b>'+esc(p.name)+'</b><span>'+(from?'直线 '+km(from,p).toFixed(1)+' km · ':'')+yen(p.cost)+'</span></div></button>').join('')+'</div>':'<div class="empty"><b>这里暂时没有条目</b><p>换一个类别看看，或手动把自己的地方加入行程。</p><button class="ghost" onclick="addStopSheet()">添加地点</button></div>')+
  '<p class="subtle">地点库为编辑整理。图片用于呈现城市氛围；费用和营业以官方及现场为准。</p></main>';
}
function officialEvidence(p) {
  const info=venueFacts[p.id];
  if(!info) return '<p class="subtle">营业与票价待核对。费用为计划参考。</p>';
  return '<div class="venue-source"><a href="'+info.url+'" target="_blank" rel="noreferrer">核对官方访客资料 ↗</a><p class="subtle">'+esc(info.note)+'<br>资料核阅 '+info.checked+'</p></div>';
}
function placeSheet(id) {
  const t=trip(),p=places[id], on=t.saved.includes(id);
  sheet(esc(p.name),'<p>'+esc(p.desc)+'</p><p class="subtle">'+esc(p.station)+' · 建议 '+p.minutes+' 分钟 · '+yen(p.cost)+'</p>'+
  '<div class="external"><a href="'+mapLink(p)+'" target="_blank" rel="noreferrer">打开地图 ↗</a><a href="'+p.source+'" target="_blank" rel="noreferrer">地区资料 ↗</a></div>'+officialEvidence(p)+'<form onsubmit="event.preventDefault();applyPlace(\''+id+'\',Number(this.day.value))"><label>加入哪一天？<select name="day">'+dayOptions()+'</select></label><div class="sheet-actions"><button type="button" class="ghost" onclick="toggleSaved(\''+id+'\')">'+(on?'取消收藏':'先收藏')+'</button><button class="primary">加入那一天</button></div></form>','探索 · '+esc(p.kind));
}
function toggleSaved(id) {
  const t=trip();
  const on=t.saved.includes(id);
  t.saved=on?t.saved.filter(s=>s!==id):[...t.saved,id];
  persist();render();placeSheet(id);notifyUser(on?'已取消收藏':'已收藏，生成草案时会优先考虑');
}
function applyPlace(id,index) {
  if(trip().days[index].rows.some(r=>r.place===id)) return notifyUser('这一天已有该地点');
  trip().days[index].rows.push(stop(id));
  commit('已加入第 '+(index+1)+' 天');
}
function assistSheet(replacement='',fromDiscovery=false) {
  let t=trip(),d=currentDay();
  if(!cities[t.city]) return sheet('换个走法','<p>这座城市还没有地点库。你可以手动调整这一天，把新地点加进来。</p><button class="primary wide" onclick="addStopSheet()">加入自己的地点</button>','旅伴 · 地点覆盖');
  const selected=d.rows.find(r=>r.id===replacement);
  const demoInput = t.demo && shownDay===2 && !fromDiscovery;
  const origin = selected?.place || (fromDiscovery?discoverNear:'') || (demoInput?'metro':'');
  sheet(fromDiscovery?'现在想去哪里？':'想怎么改这一段？',
  '<form onsubmit="showAlternatives(event)"><input type="hidden" name="replace" value="'+esc(replacement)+'">'+(demoInput?'<button type="button" class="scenario" onclick="loadQueueExample(this.form)">'+icon('spark')+' 带入新宿排队情境</button>':'')+
  '<label for="question">此刻想做什么？</label><textarea id="question" name="query" rows="3" required maxlength="480" placeholder="例如 下雨了，想找个不贵的室内去处，别耽误下一项预约"></textarea>'+
  '<label>我现在在 <small>选一个附近的地点</small><select name="from">'+placesOptions(origin)+'</select></label>'+
  '<div class="form-grid"><label>此刻时间 <small>选填</small><input type="time" name="now"></label><label>空闲分钟 <small>选填</small><input type="number" name="window" min="5" max="480" placeholder="例如 60"></label></div>'+
  '<button class="primary wide">'+icon('spark')+' 看看附近的选项</button></form><p class="subtle">'+(selected?'正在为「'+esc(rowName(selected))+'」找替代。':'可先看建议，再决定是否改行程。')+' 旅伴原型按地点样本、你提供的情况和当天预约比较。</p>','第 '+(shownDay+1)+' 天 · 旅伴');
}
function loadQueueExample(f) {
  f.elements.query.value='都厅南展望室排队约 50 分钟，我想拍东京亮起来，还排吗？';
  f.elements.from.value='metro';
  f.elements.now.value='17:15';
  f.elements.query.focus();
}
async function showAlternatives(e) {
  e.preventDefault();
  const f=e.target.elements,t=trip(),d=currentDay(), q=f.query.value.trim();
  if(!q) return notifyUser('说一句此刻想做的事');
  const model=await askLocalModel(q,e.submitter);
  if(!e.target.isConnected||!dialog.open||t!==trip()) return;
  const selected = d.rows.find(r=>r.id===f.replace.value);
  const from = places[f.from.value];
  const queued=q.match(/(?:排队|等候|还等)[^\d]{0,7}(\d{1,3})\s*分/)?.[1];
  const replace = selected || (queued ? d.rows.find(r=>!r.fixed && r.place===from?.id) : null);
  const result = alternatives(t,d,getPlace(replace)||from,q,{from:f.from.value,now:f.now.value,window:Number(f.window.value),model,replaceId:replace?.id});
  const r=result.results[0];
  lastAdvice={query:q,result,replacement:replace?.id||'',input:{from:f.from.value,now:f.now.value,window:Number(f.window.value)}};
  previousQuestion={query:q,from:f.from.value,now:f.now.value,window:f.window.value,replace:selected?.id||'',fromDiscovery:route()==='discover'};

  const evidence=[result.from?result.from.name:'起点未提供',result.weather?'优先室内选项':'',result.nextFixed?'保留 '+result.nextFixed.time+' '+rowName(result.nextFixed):'',q.includes('情境')?'用户输入':'',result.pendingBudget?'费用口径待核对':result.cap?'此次节省参考 '+result.cap+' 日元 / 人':''].filter(Boolean);
  const decisionHorizon=Number.isFinite(result.deadline) ? '可比较时间 '+Math.max(0,result.deadline)+' 分钟' : '请按当天约定确认能停留多久';
  const onward=km(from,getPlace(result.nextFixed));
  const walk=onward!==null&&onward<=2?Math.ceil(onward*21/5)*5+5:null;
  const queueTotal=queued&&walk!==null?Number(queued)+walk+25:null;
  const queueConflict=result.nextFixed && queueTotal!==null && queueTotal>result.deadline;
  const noRoom=result.nextFixed && Number.isFinite(result.deadline) && !r?.feasible;
  const title = queueConflict ? (result.keepHigh?'高处与预约，这次难兼顾':'时间紧，先去签到') :
    !r?'这次先留点余地':r.feasible?(result.weather?'把这一段移进室内':'先看看「'+r.p.name+'」'):'先核对，再决定去哪里';
  const queueNote=queued?'<details class="assistant-note"><summary>继续排队会怎样？</summary><p>你提供的等候约 '+Number(queued)+' 分钟。'+(queueTotal!==null&&Number.isFinite(result.deadline)?' 加上观景离场 10 分钟、步行粗估 '+walk+' 分钟和签到余量 15 分钟，合计约 '+queueTotal+' 分钟。':' 缺少可靠入口路线或时间条件。')+'</p></details>':'';
  const keepBooking = noRoom ? '<div class="next-move"><b>'+ (result.keepHigh?'想保留高处视角，先问活动方能否晚到。':'先往签到点走。到了附近如果还有空，再停下来看看。')+'</b>'+
    (getPlace(result.nextFixed)?'<a href="'+mapLink(getPlace(result.nextFixed))+'" target="_blank" rel="noreferrer">查集合点 ↗</a>':'')+'</div>':'';
  const cards=result.results.map((entry,i)=>{
    const p=entry.p;
    const safe=entry.feasible && !entry.infeasible;
    const saveOnly=entry.infeasible||(!safe&&(result.nextFixed||Number.isFinite(result.deadline)));
    const timing=entry.total!==null?'含停留'+(result.nextFixed?'与签到余量':'')+'约 '+entry.total+' 分钟':'路程待核对';
    return '<article class="option"><small>'+(i===0&&safe?'较贴合 · ':'')+(entry.match.length?'符合 '+entry.match.join(' / '):esc(p.kind))+'</small><h3>'+esc(p.name)+'</h3><p>'+esc(p.desc)+'</p><div class="option-meta">'+timing+' · '+yen(p.cost)+(entry.infeasible?' · 超出时间窗口':safe?' · 开放待核对':' · 未取得可靠路线')+'</div><div class="sheet-actions"><a href="'+mapLink(p)+'" target="_blank" rel="noreferrer">查地图 ↗</a><button class="'+(safe?'primary':'ghost')+'" onclick="reviewChange(\''+p.id+'\',\''+esc(replace?.id||'')+'\','+safe+')">'+(saveOnly?'仅收藏备选':safe?'预览改动':'查看待定调整')+'</button></div></article>';
  }).join('');
  sheet(esc(title),'<p class="evidence-line">'+esc(evidence.join(' · '))+'</p><p class="subtle">'+decisionHorizon+'。路线为直线距离换算的粗估，营业、队列和交通需核实。</p>'+keepBooking+'<div class="decision-tools"><button class="text-btn" onclick="closeSheet();notifyUser(\'保留原安排\')">保留原安排</button><button class="text-btn" onclick="editCircumstances()">调整条件</button></div>'+queueNote+(noRoom&&cards?'<details class="fallback-choices"><summary>查看备选，先核对条件</summary>'+cards+'</details>':cards)+(!r?'<p>地点库中暂时没有同时符合条件的地方。可以调整空闲时间，或保留原安排。</p>':''),
  model?'本机模型理解 · 样本核算':modelEnabled?'模型不可用 · 本地规则':'旅伴建议 · 本地规则与样本');
}
let previousQuestion, lastAdvice, previousAdvice;
function backToAdvice() {
  if(!previousAdvice) return;
  dialog.innerHTML=previousAdvice.markup;
  dialog.scrollTop=previousAdvice.scroll;
  dialog.querySelector('.fallback-choices summary')?.focus({preventScroll:true});
}
function editCircumstances() {
  const draft=previousQuestion;
  assistSheet(draft.replace,draft.fromDiscovery);
  const f=dialog.querySelector('form')?.elements;
  if(f) for(const key of ['query','from','now','window']) f.namedItem(key).value=draft[key];
}
function saveOnlyAdvice(advice,id) {
  const option=advice?.results.find(r=>r.p.id===id);
  return !option||option.infeasible||(!option.feasible&&(advice.nextFixed||Number.isFinite(advice.deadline)));
}
function reviewChange(id,replace,safe) {
  previousAdvice={markup:dialog.innerHTML,scroll:dialog.scrollTop};
  const infeasible=saveOnlyAdvice(lastAdvice?.result,id);
  const row=currentDay().rows.find(r=>r.id===replace&&!r.fixed);
  sheet('预览行程改动','<div class="change-preview">'+(row?'<p>原安排 <del>'+esc(rowName(row))+'</del></p>':'')+'<p>第 '+(shownDay+1)+' 天 '+(row?'替换为':'新增')+' <strong>'+esc(places[id].name)+'</strong></p></div>'+
  (safe?'':'<p>请先核实路程、营业和签到条件。可以只收藏，或作为待确认的安排加入。</p>')+'<form onsubmit="event.preventDefault();applyChange(\''+id+'\',\''+replace+'\','+safe+', this.mode.value)">'+
  '<label>怎么处理<select name="mode">'+(infeasible?'':(row?'<option value="replace">替换原安排</option>':'')+'<option value="append">另加到当天</option>')+'<option value="save">仅收藏备选</option></select></label><button class="primary wide">确认</button></form><button class="ghost wide" onclick="backToAdvice()">返回建议</button>');
}
function applyChange(id,replace,safe,mode) {
  const t=trip(), d=currentDay();
  if(mode==='save') {
    t.saved=[...new Set([...t.saved,id])];
    return commit('已收藏备选，原安排保留');
  }
  if(d.rows.some(r=>r.place===id)) return notifyUser('这一天已有这个地点');
  const next=stop(id,{pending:true,origin:'manual'});
  const i=d.rows.findIndex(r=>r.id===replace&&!r.fixed);
  const previous=i>=0&&mode==='replace'?knownCost(d.rows[i])||0:0;
  const budget=lastAdvice?.result.parsed.budgets||[];
  const combined={...t.pref,budgets:[...t.pref.budgets,...budget]};
  const option=lastAdvice?.result.results.find(r=>r.p.id===id);
  if(!option||saveOnlyAdvice(lastAdvice.result,id)) return notifyUser('这项的时间或路线需要确认。可以先收藏。');
  if(!budgetAllows(combined,places[id].cost,priced(d.rows)+places[id].cost-previous,priced(flatRows(t.days))+places[id].cost-previous))
    return notifyUser('加入后会超出已设置的费用口径。可先收藏。');
  const before=structuredClone(t.days);
  if(mode==='replace'&&i>=0) d.rows[i]=next;
  else {
    const fixed=d.rows.findIndex(r=>r.fixed);
    d.rows.splice(fixed<0?d.rows.length:fixed,0,next);
  }
  notePlan(t,before,'采纳途中备选',addSaying(t,lastAdvice.query,'decision'));
  commit('已更新计划。到访由你自己记录。');
}
function render() {
  const p=route(),t=trip();
  root.innerHTML=header()+(p==='home'?homeView():p==='trip'?tripView(t):p==='discover'?discoverView(t):p==='journal'?journalView(t):memoryView(t))+(p==='home'?'':nav(p));
  const tab=document.querySelector('.days [aria-pressed=true]');
  if(tab) {
    const dates=tab.parentElement;
    dates.scrollLeft=Math.max(0,tab.offsetLeft-(dates.clientWidth-tab.offsetWidth)/2);
  }
}
addEventListener('DOMContentLoaded',render);
