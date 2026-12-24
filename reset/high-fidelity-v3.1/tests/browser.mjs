// Start a disposable Chrome on port 9456 and the local V3.1 server before this test.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const port=process.env.LJ_CHROME_PORT||9456;
const url=process.env.LJ_APP_URL||'http://127.0.0.1:8071/index.html';
const dir=fileURLToPath(new URL('../',import.meta.url));
const finishOnly=process.argv.includes('--finish');
const visualOnly=process.argv.includes('--visual');
const itineraryOnly=process.argv.includes('--itinerary');
const screenshotDir=resolve(process.env.LJ_REVIEW_DIR||dir+(itineraryOnly?'review/itinerary':visualOnly?'review/visual':finishOnly?'review/finish':'review'));
const tab=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page');
const ws=new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve=>ws.onopen=resolve);
let seq=0;
const pending=new Map(), errors=[];
ws.onmessage=({data})=>{
  const m=JSON.parse(data);
  if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}
  if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
};
async function call(method,params={}) {
  const result=await new Promise(resolve=>{pending.set(++seq,resolve);ws.send(JSON.stringify({id:seq,method,params}));});
  if(result.error) throw new Error(result.error.message);
  return result.result;
}
async function run(expression) {
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
  if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);
  return r.result.value;
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const check=async(expression,label)=>{assert.ok(await run(expression),label);console.log('PASS',label)};
const click=async text=>{
  await check('(()=>{const scope=document.querySelector("#sheet").open?document.querySelector("#sheet"):document.querySelector("#root");const button=[...scope.querySelectorAll("button")].find(b=>b.textContent.includes('+JSON.stringify(text)+'));button?.click();return !!button})()','press '+text);
  await wait(100);
};
const set=(name,value)=>run('document.querySelector("#sheet form").elements.namedItem('+JSON.stringify(name)+').value='+JSON.stringify(value));
const mobile=(width,height)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<700});
const screenshot=async name=>{
  await run("document.querySelector('#toast')?.setAttribute('hidden','')");
  await wait(180);
  const r=await call('Page.captureScreenshot',{format:'png'});
  await fs.writeFile(screenshotDir+'/'+name+'.png',Buffer.from(r.data,'base64'));
};
async function go(page){await run('go('+JSON.stringify(page)+')');await wait(150);}
async function checkContrast(label,selector,under=selector) {
  const colors=await run(`(() => {
    const text=getComputedStyle(document.querySelector(${JSON.stringify(selector)}));
    const back=getComputedStyle(document.querySelector(${JSON.stringify(under)}));
    return {text:text.color,background:back.backgroundColor,opacity:text.opacity};
  })()`);
  assert.equal(colors.opacity,'1',label+' text opacity');
  const parse=color=>{
    assert.match(color,/^rgb\(/,label+' uses an opaque color');
    return color.match(/\d+/g).map(Number);
  };
  const foreground=parse(colors.text), background=parse(colors.background);
  const luminance=rgb=>rgb.map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4)
    .reduce((sum,n,i)=>sum+n*[0.2126,0.7152,0.0722][i],0);
  const [a,b]=[luminance(foreground),luminance(background)].sort((x,y)=>y-x);
  const ratio=(a+0.05)/(b+0.05);
  assert.ok(ratio>=4.5,label+' contrast '+ratio.toFixed(2));
  const hex=rgb=>'#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
  console.log('PASS',label,hex(foreground),hex(background),ratio.toFixed(2)+':1');
}
async function newTripWithBudget(text,length=5) {
  await go('home');
  await click('规划新旅行');await set('city','东京');await click('下一步');
  await set('length',String(length));await click('下一步');
  await set('wish',text);await click('生成 '+length+' 天');
}
async function itineraryContrast(width) {
  const selected='.days button[aria-pressed=true]';
  await checkContrast(width+' trip primary','.journey-bar .primary');
  await checkContrast(width+' selected date label',selected+' small',selected);
  await checkContrast(width+' selected navigation','.tabbar [aria-current=page] span','.tabbar');
  await checkContrast(width+' booking time','.booking-clock time','.booking-strip');
  await checkContrast(width+' booking name','.booking-detail b','.booking-strip');
}
async function runFinish() {
  await fs.mkdir(screenshotDir,{recursive:true});
  await call('Runtime.enable');await mobile(390,844);await call('Page.navigate',{url});await wait(380);
  await run("localStorage.removeItem(storageKey);history.replaceState(null,'','#home');location.reload()");
  await wait(300);
  const viewports=[[390,844],[430,932],[1440,1000]];
  for(const [width,height] of viewports) {
    await mobile(width,height);
    await checkContrast(width+' home primary','.home .launch .primary');
    await screenshot('home-'+width);
  }
  await call('DOM.enable');await call('CSS.enable');
  const doc=await call('DOM.getDocument');
  const primary=await call('DOM.querySelector',{nodeId:doc.root.nodeId,selector:'.home .launch .primary'});
  await call('CSS.forcePseudoState',{nodeId:primary.nodeId,forcedPseudoClasses:['hover']});
  await checkContrast('home primary hover','.home .launch .primary');
  await call('CSS.forcePseudoState',{nodeId:primary.nodeId,forcedPseudoClasses:[]});
  await mobile(390,844);
  await newTripWithBudget('三个人每天合计 10000 日元');
  await check('!dialog.open&&trip().pref.partySize===3&&trip().pref.budgets.length===1&&trip().days.every(d=>priced(d.rows)*3<=10000)','daily group budget creates a plan within the group cap');
  await click('整趟偏好与预算');
  await check('dialog.innerText.includes("3 人")&&dialog.innerText.includes("每天 · 全同行 · 10,000 日元")','daily group budget is displayed from the real form');
  await screenshot('budget-daily-group-390');

  await newTripWithBudget('整趟 5000 日元，每天不超过 1000 日元',7);
  await check('!dialog.open&&trip().pref.budgets.length===2&&trip().days.every(d=>priced(d.rows)<=1000)&&priced(flatRows(trip().days))<=5000','real itinerary honours trip and daily caps together');
  await click('整趟偏好与预算');
  await check('dialog.innerText.includes("整趟 · 人均 · 5,000 日元")&&dialog.innerText.includes("每天 · 人均 · 1,000 日元")','trip and daily caps are displayed separately');
  await screenshot('budget-combined-390');
  await run('closeSheet()');
  await click('＋ 安排');await set('name','晚间摄影预约');await set('time','19:30');await set('cost','6000');
  await run('dialog.querySelector("[name=fixed]").checked=true');await click('加入行程');
  for(const [width,height] of viewports) {
    await mobile(width,height);
    await itineraryContrast(width);
    await checkContrast(width+' meal time','.quiet-stop[data-block="meal"] > span','.quiet-stop[data-block="meal"]');
    await checkContrast(width+' free time','.quiet-stop[data-block="free"] > span','.quiet-stop[data-block="free"]');
    await check('document.documentElement.scrollWidth<=innerWidth&&document.querySelector(".booking-strip").getBoundingClientRect().bottom<document.querySelector(".companion").getBoundingClientRect().top','booking strip is ahead of the assistant, without horizontal overflow at '+width);
    await screenshot('trip-'+width);
  }
  await mobile(390,844);
  await click('整趟偏好与预算');await click('更新整趟偏好');
  await set('refine','想看看当地生活');await click('预览行程草案');
  await check('dialog.innerText.includes("晚间摄影预约")&&[...dialog.querySelectorAll(".schedule-notice")].some(p=>p.textContent.includes("整趟")&&p.textContent.includes("1,000 日元"))&&[...dialog.querySelectorAll(".schedule-notice")].some(p=>p.textContent.includes("第 1 天")&&p.textContent.includes("5,000 日元"))','retained reservation reports distinct day and trip overages');
  await screenshot('budget-overage-390');
  await click('采用这份草案');
  await check('trip().pref.budgets.length===2&&currentDay().rows.some(r=>r.fixed&&r.cost===6000)','replan keeps both caps and the fixed reservation');

  await newTripWithBudget('预算 5000');
  await check('dialog.innerText.includes("先确认预算口径")&&[...dialog.querySelectorAll(".budget-item select")].some(s=>s.value==="unknown")','vague budget still asks for clarification');
  await screenshot('budget-clarify-390');
  await newTripWithBudget('两个人总预算8000元人民币，不含机票');
  await check('!dialog.open&&trip().pref.partySize===2','precise CNY budget keeps two travellers and skips clarification');
  await click('整趟偏好与预算');
  await check('dialog.innerText.includes("整趟 · 全同行 · 8,000 元人民币")&&dialog.innerText.includes("机票不计入")&&dialog.innerText.includes("无法校验日元")','CNY budget preserves scope, exclusions and conversion limit');
}
async function checkBrand() {
  await check(`(async()=>{
    const favicon=document.querySelector('link[rel="icon"]');
    const img=new Image();img.src=favicon.href;await img.decode();
    return favicon.getAttribute('href')==='assets/wordmark-tab.svg'&&img.naturalWidth===16&&img.naturalHeight===16&&
      document.querySelector('.brand .wordmark b')?.textContent==='旅间'&&
      getComputedStyle(document.querySelector('.brand b'),'::after').backgroundColor==='rgb(224, 107, 67)';
  })()`,'real header uses the cut-corner wordmark and its 16px favicon loads');
}
async function runItinerary() {
  await fs.mkdir(screenshotDir,{recursive:true});
  await call('Runtime.enable');await call('Network.enable');
  await mobile(390,844);await call('Page.navigate',{url});await wait(350);
  await go('home');await checkBrand();await screenshot('home-after-390');
  await click('打开东京示例');
  await check(`(()=>{
    const real={city:'东京',start:'2026-11-11'};
    const day={rows:[{fixed:true,time:'10:00'},{fixed:true,time:'18:10'}]};
    const result=featuredBooking(real,day,2,true,new Date('2026-11-13T08:15:00Z'));
    return result?.row.time==='18:10'&&result.label==='下一项预约'&&
      !featuredBooking(real,day,2,true,new Date('2026-11-13T09:11:00Z'))&&
      featuredBooking(real,day,2,false,new Date('2026-11-13T08:15:00Z')).label==='当天预约';
  })()`,'Tokyo date and local cutoff pick the next appointment, with a neutral label on other days');
  for(const [width,height] of [[390,844],[430,932],[1440,1000]]) {
    await mobile(width,height);await run('daySet(2);scrollTo(0,0)');
    await check(`(()=>{
      const hero=document.querySelector('.journey-overview');
      const booking=hero.nextElementSibling;
      return hero.querySelector('p').textContent==='东京 · 第 3 天 / 共 5 天'&&hero.querySelector('h1').textContent==='新宿'&&
        booking.querySelector('time').dateTime==='18:10'&&booking.innerText.includes('签到截止')&&
        booking.getBoundingClientRect().bottom<300&&document.querySelector('.day-section h2').textContent==='今天的安排';
    })()`,'current day and next check-in are at the top at '+width);
    await itineraryContrast(width);
    await check(`(()=>{
      const tabs=document.querySelector('.tabbar');
      const active=tabs.querySelector('[aria-current=page]');
      const indicator=getComputedStyle(active,'::before');
      const dates=document.querySelector('.days');
      return document.documentElement.scrollWidth<=innerWidth&&dates.scrollWidth<=dates.clientWidth+1&&tabs.children.length===4&&
        getComputedStyle(tabs).backgroundColor==='rgb(252, 251, 247)'&&indicator.backgroundColor==='rgb(224, 107, 67)'&&indicator.width==='22px';
    })()`,'all five dates and the opaque four-tab bar fit at '+width);
    const headingAt=await run('document.querySelector(".day-section h2").getBoundingClientRect().top');
    await screenshot('trip-after-'+width);
    await click('第 2 天');
    await check(`!document.querySelector('.booking-strip')&&
      document.querySelector('.journey-overview h1').textContent==='上野・谷中'&&
      document.querySelector('.days [aria-pressed=true] small').textContent==='第 2 天'&&
      document.querySelector('.days [aria-current=date] small').textContent==='第 3 天当前'&&
      document.querySelector('.day-section h2').textContent==='第 2 天的安排'&&
      document.querySelector('.day-section h2').getBoundingClientRect().top<${headingAt}-60`,
    'day without an appointment brings the schedule up and the real current date stays marked at '+width);
    await screenshot('trip-switched-'+width);
    await run('scrollTo(0,document.documentElement.scrollHeight)');
    await check(`(()=>{
      const top=document.querySelector('.tabbar').getBoundingClientRect().top;
      return ['.timeline .stop:last-child','.map-expand','.route-aside .aside-link'].every(selector=>
        document.querySelector(selector).getBoundingClientRect().bottom<top);
    })()`,'last stop, map control and capture entry can all clear the fixed bar at '+width);
    await screenshot('trip-bottom-'+width);
    if(width===390) {
      await click('展开位置');await check('dialog.open&&dialog.querySelector(".map-panel")','the map control at the bottom opens the map');
      await run('closeSheet()');
    }
    await click('回到当前');
    await check('scrollY===0&&document.querySelector(".booking-strip time").dateTime==="18:10"','return to the current day puts the booking back in view');
  }
  await mobile(390,844);
  await click('第 2 天');await click('设为当前');
  await check('!document.querySelector(".booking-strip")&&document.querySelector(".day-section h2").textContent==="今天的安排"','a current day with no appointments starts with today’s schedule');
  await screenshot('trip-today-no-booking-390');
  await click('第 3 天');await click('设为当前');
  await click('第 2 天');await run('location.reload()');await wait(300);
  await check('document.querySelector(".journey-overview h1").textContent==="新宿"&&document.querySelector(".booking-clock time").dateTime==="18:10"','reopening the itinerary restores the saved current day');
  await click('查看预约');
  await check('dialog.open&&dialog.querySelector("h2").textContent==="夜间摄影散步"&&dialog.querySelector("[name=time]").value==="18:10"&&dialog.querySelector("[name=fixed]").checked','the featured booking opens the existing fixed appointment with the same deadline');
  await screenshot('booking-390');
  await run('closeSheet()');await click('随身材料');
  await check('dialog.open&&!!dialog.querySelector(".saved-material summary")','the materials sheet lists the original appointment material');
  await run('dialog.querySelector(".saved-material summary").click()');
  await check('dialog.querySelector(".saved-material[open] p").innerText.includes("18:10")','the original appointment text remains available');
  await run('closeSheet()');await click('想换个走法');
  await check('dialog.open','the assistant entry still opens');
  await run('closeSheet()');await go('memory');await verifyOfflineBook();
}
async function runVisual() {
  await fs.mkdir(screenshotDir,{recursive:true});
  await call('Runtime.enable');
  await call('Network.enable');
  await call('Network.setCacheDisabled',{cacheDisabled:true});
  await mobile(390,844);await call('Page.navigate',{url});await wait(350);
  await go('home');
  await checkBrand();
  await click('打开东京示例');
  await go('journal');
  if(!await run('trip().moments.some(m=>m.caption==="走到街角，停下来看看光。")')) {
    await click('写一句原话');await set('caption','走到街角，停下来看看光。');await click('保存这一刻');
  }
  for(const [width,height] of [[390,844],[430,932],[1440,1000]]) {
    await mobile(width,height);
    for(const page of ['home','trip','discover','journal','memory']) {
      await go(page);
      await check('document.documentElement.scrollWidth<=innerWidth',page+' no horizontal overflow at '+width);
      if(page==='home') await checkContrast(width+' home primary','.launch .primary');
      if(page==='trip') {
        await itineraryContrast(width);
        await check('document.querySelector(".booking-strip").getBoundingClientRect().bottom<document.querySelector(".companion").getBoundingClientRect().top','fixed booking precedes assistant at '+width);
      }
      if(width===390||(width===430&&page==='trip')||(width===1440&&page==='journal')) await screenshot(page+'-'+width);
    }
  }
  await mobile(390,844);await go('trip');await run('scrollTo(0,document.documentElement.scrollHeight)');await wait(180);
  await check('document.querySelector(".route-aside").getBoundingClientRect().bottom<document.querySelector(".tabbar").getBoundingClientRect().top','map controls scroll above the opaque tab bar');
  await run('openDayMap()');
  await check('getComputedStyle(dialog.querySelector(".map-field polyline")).stroke==="rgb(166, 83, 55)"','map overlay uses the warm route stroke');
  await screenshot('map-390');
  await run('toggleBasemap()');
  const mapReady='[...dialog.querySelectorAll(".street-tiles img")].length>0&&[...dialog.querySelectorAll(".street-tiles img")].every(i=>i.naturalWidth>0)';
  for(let tries=0;tries<24&&!await run(mapReady);tries++) await wait(400);
  await check(mapReady,'original GSI basemap still loads');
  await run('closeSheet()');await go('trip');
  await click('整趟偏好与预算');
  await check('dialog.open&&dialog.querySelector(".intent-list")','budget sheet opened');
  await screenshot('budget-390');
  await run('closeSheet();assistSheet()');
  await click('带入新宿排队');await click('看看附近的选项');
  await check('dialog.open&&dialog.innerText.includes("时间紧，先去签到")','assistant prioritises check-in');
  await screenshot('assistant-390');
  await run('closeSheet()');await go('discover');await click('散步');
  await check('getComputedStyle(document.querySelector(".place-type[data-kind=散步]")).backgroundColor==="rgb(245, 239, 232)"','walk tiles use warm neutral');
  await run('placeSheet("tnm")');
  await check('dialog.querySelector(".venue-source")','venue source hint displayed');
  await screenshot('place-390');
  await run('closeSheet()');await go('memory');await click('编辑作品');
  await check('dialog.open&&dialog.querySelector("[name=title]")','book edit sheet displayed');
  await screenshot('edit-390');
  await run('closeSheet()');
  await newTripWithBudget('预算 5000');
  await check('dialog.querySelector(".budget-item select").value==="unknown"&&getComputedStyle(dialog.querySelector(".budget-item select")).backgroundColor==="rgb(253, 240, 230)"','budget confirmation uses the warm notice colour');
  await go('home');
  await click('我正在旅行');await set('city','东京');await click('下一步');await click('下一步');
  await check('document.querySelector(".empty")','blank itinerary state displayed');
  await go('discover');await click('已收藏');
  await check('document.querySelector(".empty")','empty collection state displayed');
  await go('journal');await check('document.querySelector(".journal-empty")','empty journal state displayed');
  await go('memory');await check('getComputedStyle(document.querySelector(".memory-empty")).backgroundColor==="rgb(250, 248, 244)"','empty book uses warm neutral');
  await go('home');await click('打开东京示例');await go('memory');
  await verifyOfflineBook();
}
async function verifyOfflineBook() {
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:screenshotDir});
  const started=Date.now();
  await click('保存离线小册');await wait(950);
  const book=screenshotDir+'/等灯亮的日子.html';
  const exported=await fs.stat(book);
  assert.ok(exported.size>500000&&exported.mtimeMs>=started-100,'download was freshly generated');
  await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  try {
    await call('Page.navigate',{url:'file://'+book});await wait(420);
    await check('document.images.length===5&&[...document.images].every(i=>i.naturalWidth>0&&i.src.startsWith("data:image/"))','fresh exported HTML opens offline with five embedded photographs');
    await check('getComputedStyle(document.querySelector(".book-diptych")).backgroundColor==="rgb(38, 36, 33)"&&getComputedStyle(document.querySelector(".plate")).backgroundColor==="rgb(247, 241, 230)"&&document.querySelector(".colophon .wordmark b").textContent==="旅间"&&getComputedStyle(document.querySelector(".colophon .wordmark b"),"::after").backgroundColor==="rgb(224, 107, 67)"','offline export includes the same charcoal, warm paper and cut-corner wordmark');
    await run('document.querySelector(".colophon").scrollIntoView({block:"center"})');
    await screenshot('book-offline-390');
  } finally {
    await call('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  }
}
async function runFull() {
  await call('Runtime.enable');await mobile(390,844);
  await call('Page.navigate',{url});await wait(300);
  await run("localStorage.removeItem(storageKey);history.replaceState(null,'','#home');location.reload()");
  await wait(300);await screenshot('01-首次打开-390');
  await mobile(430,932);await screenshot('12-首页-430');
  await mobile(1440,1000);await screenshot('13-桌面首页');
  await mobile(390,844);
  await click('规划新旅行');await set('city','东京');await click('下一步');await click('下一步');
  await set('wish','两个人总预算8000元人民币，不含机票');await click('生成 5 天');
  await check('!dialog.open&&trip().pref.partySize===2&&trip().pref.budgets[0].currency==="CNY"','precise CNY budget skips ambiguity form');
  await click('整趟偏好与预算');
  await check('dialog.innerText.includes("2 人")&&dialog.innerText.includes("整趟 · 全同行 · 8,000 元人民币")&&dialog.innerText.includes("机票不计入")&&dialog.innerText.includes("无法校验日元")','CNY details shown from actual form');
  await screenshot('14-人民币预算-390');await go('home');
  await click('规划新旅行');await set('city','日本');await click('下一步');await set('length','5');await set('start','2027-04-08');
  await set('ready','14:00');await set('leave','13:00');await click('下一步');
  await set('wish','我不喜欢咖啡，不想去高处，只想散步。和妈妈慢慢走，预算 5000');
  await click('生成 5 天');
  await check('dialog.textContent.includes("先确认预算口径")','ambiguous budget prompts for confirmation');
  await check('[...dialog.querySelectorAll(".budget-item select")].every(s=>s.value==="unknown")','ambiguous fields remain unset until confirmation');
  await screenshot('02-预算口径-390');
  await set('currency0','JPY');await set('period0','trip');await set('unit0','person');await set('party','2');
  await click('用这个口径继续');
  await check('trip().days.length===5 && trip().pref.excluded.includes("咖啡") && trip().pref.excluded.includes("高处") && trip().pref.budgets[0].period==="trip" && trip().days.flatMap(d=>d.rows.map(getPlace).filter(Boolean)).every(p=>allowedPlace(p,trip().pref))','five-day plan respects intent and budget');
  await run('daySet(1)');await screenshot('03-第二天行程-390');
  await click('＋ 安排');await set('name','上午美术馆预约');await set('time','10:00');await set('cost','6000');
  await run('dialog.querySelector("[name=fixed]").checked=true');await click('加入行程');
  await run('window.morning=JSON.stringify(currentDay().rows.find(r=>r.time==="10:00"))');
  await run('window.cleanOther=JSON.stringify(trip().days.filter((_,i)=>i!==1))');
  await click('用一句话调整这段');await set('edit','午餐之后想休息两小时');await click('预览局部改动');
  await screenshot('04-局部调整-390');await click('返回修改');
  await check('dialog.querySelector("[name=edit]").value==="午餐之后想休息两小时"','patch input remains when going back');
  await click('预览局部改动');await click('应用局部改动');
  await check('trip().days[1].rows.some(r=>r.name==="午餐后休息"&&r.slot.end-r.slot.start===120) && JSON.stringify(currentDay().rows.find(r=>r.time==="10:00"))===window.morning && JSON.stringify(trip().days.filter((_,i)=>i!==1))===window.cleanOther','only selected day changed');
  await click('＋ 安排');await set('name','已订摄影课');await set('time','15:30');await run('dialog.querySelector("[name=fixed]").checked=true');
  await click('加入行程');
  await click('用一句话调整这段');await set('edit','午餐后休息两小时');await click('预览局部改动');
  await check('dialog.innerText.includes("已订摄影课")&&dialog.innerText.includes("75 分钟")','real check-in buffer conflict names the booking');
  await run('closeSheet()');
  await run('window.fixed=structuredClone(currentDay().rows.find(r=>r.fixed));window.wish=trip().context.wish');
  await click('整趟偏好与预算');await screenshot('05-意图与原话-390');await click('更新整趟偏好');
  await set('refine','想看展，步调松一点');await click('预览行程草案');
  await check('dialog.innerText.includes("1,000 日元")&&dialog.innerText.includes("超出")','6000 JPY retained reservation visibly exceeds 5000 JPY');
  await screenshot('15-预算超限-390');await click('采用这份草案');
  await check('JSON.stringify(currentDay().rows.find(r=>r.fixed))===JSON.stringify(window.fixed)&&trip().context.sources.find(s=>s.id===window.wish).text.includes("只想散步") && trip().pref.text==="想看展，步调松一点"','appointment and original words survive replan');
  await mobile(430,932);await screenshot('06-预约日-430');
  await run('location.reload()');await wait(250);
  await check('trip().context.sources.length>=3&&trip().days[1].rows.some(r=>r.fixed)','persisted history and appointment survive reload');
  await go('home');await click('打开东京示例');await click('想换个走法');await click('带入新宿排队');await click('看看附近的选项');
  await check('dialog.textContent.includes("时间紧，先去签到")','booking first when sample conflicts');
  await screenshot('07-途中建议-430');
  await run('dialog.querySelector(".fallback-choices").open=true');
  await click('仅收藏备选');
  await check('dialog.querySelectorAll("select option").length===1 && dialog.querySelector("select").value==="save"','impossible option cannot change plan');
  await click('返回建议');await click('调整条件');
  await check('dialog.querySelector("[name=now]").value==="17:15"&&dialog.querySelector("[name=query]").value.includes("50")','route, time and text return from decision preview');
  await run('closeSheet()');
  await go('memory');await click('试着配一句原话');await click('和原话并读');
  await check('document.querySelector(".plate blockquote")?.textContent.includes("想拍东京")','work still pairs a real demo source');
  await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:dir+'/review'});
  await click('保存离线小册');await wait(950);
  const exportPath=dir+'/review/等灯亮的日子.html';
  assert.ok((await fs.stat(exportPath)).size>500000);
  await call('Page.navigate',{url:'file://'+exportPath});await wait(250);
  await check('document.images.length===5 && [...document.images].every(img=>img.naturalWidth>0)','standalone book loads all photographs');
  await call('Page.navigate',{url:url+'#trip'});await wait(250);
  await mobile(1440,1000);await screenshot('08-桌面行程');
  for(const width of [390,430,1440]){
    await mobile(width,width===390?844:width===430?932:1000);
    for(const page of ['trip','discover','journal','memory']){await go(page);await check('document.documentElement.scrollWidth<=innerWidth',page+' no horizontal overflow at '+width);}
  }
  await mobile(390,844);await go('trip');await run('daySet(0);scrollTo(0,document.documentElement.scrollHeight)');await wait(180);
  await check('document.querySelector(".route-aside").getBoundingClientRect().bottom<document.querySelector(".tabbar").getBoundingClientRect().top','final map controls can scroll above fixed navigation');
  await run('openDayMap();toggleBasemap()');
  const mapReady='[...dialog.querySelectorAll(".street-tiles img")].length>0&&[...dialog.querySelectorAll(".street-tiles img")].every(i=>i.naturalWidth>0)';
  for(let tries=0;tries<35&&!await run(mapReady);tries++) await wait(400);
  await check(mapReady,'real GSI street tiles render');
  await screenshot('09-真实街道底图-390');
  await call('Network.enable');await call('Network.setCacheDisabled',{cacheDisabled:true});
  await call('Network.setBlockedURLs',{urls:['*cyberjapandata.gsi.go.jp*']});
  await run('closeSheet();daySet(3);openDayMap();toggleBasemap()');await wait(400);
  await check('!!dialog.querySelector(".map-panel.tiles-failed .pin")','map keeps pins when network tiles fail');
  await call('Network.setBlockedURLs',{urls:[]});await call('Network.setCacheDisabled',{cacheDisabled:false});
  await go('memory');await check('!!document.querySelector(".plate blockquote")','pair still present after reload');
  await go('trip');await click('整趟偏好与预算');await click('更新整趟偏好');await set('refine','想去看不同的展览');await click('预览行程草案');await click('采用这份草案');
  await go('memory');await check('document.querySelector(".plate blockquote")?.textContent.includes("想拍东京")','existing confirmed pair survives a new preference in the actual book');
  await go('home');
  await run(`window.oldV2=JSON.stringify({active:'fixture-v2',trips:[{id:'fixture-v2',city:'东京',name:'V2 导入测试',length:1,start:'',phase:'after',activeDay:0,saved:[],materials:[],days:[{area:'浅草',rows:[{id:'old-coffee',place:'kuracafe'},{id:'old-fixed',name:'约好的演出',place:'',time:'18:00',fixed:true},{id:'old-manual',name:'自己约的书店',place:''}]}],pref:{text:'新偏好'},moments:[{id:'v2-photo',src:'assets/night.jpg',caption:'原始题注'}],pair:{id:'v2-photo',text:'曾经的愿望'}}]});localStorage.setItem('lj.v2.trips',window.oldV2);render()`);
  await click('从当前地址复制');
  await check(`localStorage.getItem('lj.v2.trips')===window.oldV2 && state.trips.find(t=>t.id==='fixture-v2').moments[0].caption==='原始题注'`,'copy retains V2 source bytes and photo caption');
  await click('V2 导入测试');
  await check('document.querySelector(".plate blockquote")?.textContent.includes("曾经的愿望")','legacy accepted pairing remains traceable');
  await go('trip');await run('trip().phase="before";render()');await click('整趟偏好与预算');await click('更新整趟偏好');
  await set('refine','不喜欢咖啡');await click('预览行程草案');
  await check('dialog.innerText.includes("保留的 V2 安排与排除偏好冲突")','legacy preserve option discloses conflicting coffee');
  await click('返回偏好');await set('legacy','replace');await click('预览行程草案');await click('采用这份草案');
  await run('location.reload()');await wait(300);
  await check('trip().days[0].rows.some(r=>r.id==="old-manual")&&trip().days[0].rows.some(r=>r.id==="old-fixed")&&!trip().days[0].rows.some(r=>r.id==="old-coffee")&&JSON.parse(localStorage.getItem("lj.v2.trips")).trips[0].days[0].rows[0].id==="old-coffee"','V2 rebuild and refresh preserve original storage, fixed and manual IDs');
  await go('memory');await check('document.querySelector(".plate blockquote")?.textContent.includes("曾经的愿望")','copied V2 pairing lasts after replan and refresh');
  await call('Page.navigate',{url:new URL(url).origin+'/index.html?model=local#home'});await wait(260);
  await click('规划新旅行');await set('city','东京');await click('下一步');await click('下一步');await set('wish','想逛逛巷子里的黑胶唱片店');await click('生成 5 天');
  await wait(720);
  if(process.env.LJ_MODEL_LIVE==='1') await check('trip().pref.model && trip().pref.matches.some(m=>m.by==="model"&&m.evidence.includes("黑胶唱片店"))','live local model supplements a grounded preference');
  else {
    await check('trip().days.length===5 && !trip().pref.model','local model unavailable: planner falls back to rules');
    console.log('UNVERIFIED live inference: no local model running');
  }
  await screenshot('11-慢旅行全天-390');
  await click('整趟偏好与预算');await screenshot('10-本机模型线索-390');
  await run('closeSheet();window.removed=currentDay().rows.find(r=>r.place&&!r.fixed).id;rowSheet(window.removed)');
  await click('移除安排');await check('!currentDay().rows.some(r=>r.id===window.removed)','remove a flexible activity');
  await run('document.querySelector("#toast button").click()');
  await check('currentDay().rows.some(r=>r.id===window.removed)','undo restores the same activity identity');
}
try {
  if(itineraryOnly) await runItinerary();
  else if(visualOnly) await runVisual();
  else if(finishOnly) await runFinish();
  else await runFull();
  assert.deepEqual(errors,[]);
} finally {ws.close();}
