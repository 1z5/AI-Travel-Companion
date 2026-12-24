async function scaledImage(file) {
  const bmp=await createImageBitmap(file);
  const canvas=document.createElement('canvas'), ratio=Math.min(1,1440/Math.max(bmp.width,bmp.height));
  canvas.width=Math.max(1,Math.round(bmp.width*ratio));canvas.height=Math.max(1,Math.round(bmp.height*ratio));
  canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);
  bmp.close();
  return canvas.toDataURL('image/jpeg',.76);
}
function journalView(t) {
  return '<main class="wrap journal">'+banner('留住这一刻',esc(t.name)+' · 仅你可见','')+
    '<div class="journal-layout"><section><div class="section-heading"><div><p class="eyebrow">旅行札记</p><h2>你带回来的东西</h2></div></div>'+
    '<div class="journal-actions"><label class="primary file-button">'+icon('capture')+' 从相册选照片<input aria-label="从相册选照片" type="file" onchange="importMoments(this)" accept="image/*" multiple></label><button class="ghost" onclick="momentSheet()">写一句原话</button></div>'+
    (t.moments.length?'<div class="contact-sheet">'+t.moments.map(m=>'<button class="contact" onclick="momentSheet(\''+m.id+'\')">'+(m.src?'<img src="'+esc(m.src)+'" alt="已选择的照片">':'<div class="contact-note">“'+esc(m.caption)+'”</div>')+
    '<span>'+(m.private?'已隐藏':m.demo?'示例照片':m.day==null?'私人瞬间':'第 '+(m.day+1)+' 天')+'</span></button>').join('')+'</div>':'<div class="empty journal-empty"><span>'+icon('capture')+'</span><b>先留一张，或者一句。</b><p>当天的感受、计划外的停留，都可以在这里收起来。</p></div>')+'</section><aside class="journal-aside">'+
    '<button class="aside-link" onclick="go(\'memory\')">'+icon('book')+' 看回忆作品 '+icon('arrow')+'</button><p class="subtle">相册只会交给旅间你主动选中的照片。作品使用照片与原话，也可以只保留其中一种。</p></aside></div></main>';
}
async function importMoments(input) {
  const t=trip(), files=[...input.files];
  if(!files.length) return;
  input.disabled=true;
  const results=await Promise.allSettled(files.map(scaledImage));
  const additions=results.filter(r=>r.status==='fulfilled').map(r=>({id:uid(),src:r.value,caption:'',day:null}));
  if(!additions.length) {input.disabled=false;return notifyUser('图片未能读取，请试试 JPEG 或 PNG');}
  t.moments.push(...additions);
  if(!persist()){ t.moments.splice(-additions.length);input.disabled=false;return; }
  if(t===trip()) render();
  notifyUser('已留下 '+additions.length+' 张照片'+(additions.length<files.length?'，部分图片未能读取':''));
}
function momentSheet(id='') {
  const t=trip(),m=t.moments.find(m=>m.id===id);
  sheet(m?.src?'这张照片':'留一句原话',(m?.src?'<img class="moment-preview" src="'+esc(m.src)+'" alt="选中的照片">':'')+
    '<form onsubmit="saveMoment(event,\''+id+'\')"><label>'+ (m?.src?'原话 <small>选填</small>':'原话')+'<textarea name="caption" rows="3" maxlength="240" placeholder="记得什么，就写什么。">'+esc(m?.caption)+'</textarea></label><label>旅程日期 <small>选填</small><select name="day"><option value="">不标注日期</option>'+(m?.day==null?dayOptions(-1):dayOptions(m.day))+'</select></label>'+
    '<label class="checkbox"><input type="checkbox" name="private" '+(m?.private?'checked':'')+'> 只留在札记，隐藏于作品</label><button class="primary wide">保存这一刻</button></form>'+
    (m?'<div class="sheet-actions secondary-actions"><button type="button" class="text-btn destructive" onclick="removeMoment(\''+m.id+'\')">从札记移除</button></div>':''),'私人札记');
}
function saveMoment(e,id) {
  e.preventDefault();
  const t=trip(), f=e.target.elements, m=t.moments.find(n=>n.id===id);
  const caption=f.caption.value.trim();
  if(!m?.src&&!caption) return notifyUser('先写一句想留下的话');
  const next={...m,id:id||uid(),caption,day:f.day.value===''?null:Number(f.day.value),private:f.private.checked};
  const old=t.moments;
  t.moments=m?old.map(x=>x===m?next:x):[...old,next];
  if(!persist()){t.moments=old;return;}
  closeSheet();render();notifyUser('已留下这一刻');
}
function removeMoment(id) {
  const t=trip();
  if(!confirm('从这段旅程移除这一刻？系统相册中的原片会保留。')) return;
  t.moments=t.moments.filter(m=>m.id!==id);
  if(t.cover===id) delete t.cover;
  if(t.pair?.id===id) delete t.pair;
  commit('已从札记移除');
}
function volume(t) {
  const visible=t.moments.filter(m=>!m.private);
  const pictures=visible.filter(m=>m.src);
  const cover=pictures.find(m=>m.id===t.cover)||pictures[0];
  const source=t.context.sources.find(s=>s.id===t.pair?.sourceId);
  const pair=source?.text.includes(t.pair.text) && pictures.find(m=>m.id===t.pair.id);
  const title=t.bookTitle||(t.demo?'等灯亮的日子':t.name);
  return {pictures,visible,cover,pair,title,source};
}
function figure(m) {
  return '<figure><img src="'+esc(m.src)+'" alt="旅行选片">'+(m.caption?'<figcaption>'+esc(m.caption)+'</figcaption>':'')+'</figure>';
}
function bookContents(t, editorialControls=false) {
  const v=volume(t), lead=v.pair||v.pictures[0];
  const other=v.pictures.filter(m=>m!==lead);
  const two=other.slice(0,2);
  const lines=v.visible.filter(m=>!m.src&&m.caption);
  const label=t.demo?'示例旅行 · 东京':'私人旅行作品';
  let html='<div class="book-cover '+(v.cover?'has-image':'')+'">'+(v.cover?'<img src="'+esc(v.cover.src)+'" alt="旅行作品封面">':'')+
    '<div><span>'+esc(label)+'</span><h2>'+esc(v.title)+'</h2><p>'+esc(dateLine(t))+'</p></div></div>';
  if(lead) html+='<article class="plate"><div class="plate-image">'+figure(lead)+'</div><div class="plate-text"><span class="eyebrow">'+(t.demo&&lead.src===photos.night?'SHINJUKU, AFTER DARK':lead.day==null?'TRAVEL KEEPSAKE':'第 '+(lead.day+1)+' 天')+'</span><h3>'+(t.demo&&lead.src===photos.night?'在楼下':'留住一瞬')+'</h3>'+
    (v.pair?'<blockquote>“'+esc(t.pair.text)+'”<cite>'+esc(sourceLabel(v.source))+'</cite></blockquote>':'')+
    (editorialControls&&bookSources(t).length?'<button class="text-btn" onclick="pairSheet()">'+(v.pair?'调整配文':'试着配一句原话')+'</button>':'')+'</div></article>';
  if(two.length===2) html+='<article class="book-diptych"><h3>'+(t.demo?'穿过街巷':'并在一起的两页')+'</h3><div>'+two.map(figure).join('')+'</div></article>';
  const singles=other.slice(two.length===2?2:0);
  html+=singles.map(m=>'<article class="book-single">'+figure(m)+'</article>').join('');
  html+=lines.map(m=>'<article class="book-words"><blockquote>“'+esc(m.caption)+'”<cite>旅中的原话'+(m.day==null?'':' · 第 '+(m.day+1)+' 天')+'</cite></blockquote></article>').join('');
  const sampleCredits = t.demo ? '<p>示例照片 · Intrepid / Patrick Beznoska / ayumi kubo / Aleksandar Pasaric</p>' : '';
  return html+'<section class="colophon">'+wordmark+'<p>'+v.pictures.length+' 幅选片 · '+(lines.length+v.pictures.filter(m=>m.caption).length+(v.pair?1:0))+' 处原话</p>'+sampleCredits+'</section>';
}
function memoryView(t) {
  const print=volume(t);
  return '<main class="wrap memory"><div class="section-heading"><div><p class="eyebrow">'+(t.phase==='after'?'已收卷':'作品预览')+'</p><h1>旅行回忆</h1></div><button class="text-btn" onclick="bookEdit()">编辑作品 '+icon('arrow')+'</button></div>'+
  (print.visible.length?'<div class="art-book">'+bookContents(t,true)+'</div><div class="memory-actions"><button class="ghost" onclick="go(\'journal\')">回到札记</button><button class="primary" onclick="exportBook(this)">保存离线小册 ↓</button></div>':
    '<div class="empty memory-empty"><div>'+icon('book')+'</div><b>旅程的一页，等你来写。</b><p>一张照片、一句想留下的话，都可以成为第一篇。</p><button class="primary" onclick="go(\'journal\')">挑一张照片 '+icon('arrow')+'</button></div>')+'</main>';
}
function pairSheet(sourceId='') {
  const t=trip(),v=volume(t), source=bookSource(t,sourceId||t.pair?.sourceId);
  if(!source) return;
  const excerpt=t.pair?.sourceId===source.id?t.pair.text:source.text.split(/[。！？]/)[0]||source.text;
  const options=bookSources(t).map(s=>'<option value="'+s.id+'" '+(s.id===source.id?'selected':'')+'>'+sourceLabel(s)+' · '+esc(s.text.slice(0,25))+'</option>').join('');
  sheet('照片与原话一起读','<form onsubmit="savePair(event)"><label>从哪段原话里选？<select name="source" onchange="pairSheet(this.value)">'+options+'</select></label><label>原话摘句<textarea name="quote" rows="2" required>'+esc(excerpt)+'</textarea></label>'+
    (modelEnabled?'<button type="button" class="text-btn" onclick="suggestExcerpt(this)">让本机模型选一句</button>':'')+
    '<label>放在哪张照片旁？<select name="photo">'+v.pictures.map((m,i)=>'<option value="'+m.id+'" '+(m===v.pair?'selected':'')+'>选片 '+(i+1)+'</option>').join('')+'</select></label>'+
    '<div class="pair-strip">'+v.pictures.map(m=>'<img src="'+esc(m.src)+'" alt="可配文的选片">').join('')+'</div><div class="sheet-actions"><button type="button" class="ghost" onclick="dropPair()">只留照片</button><button class="primary">和原话并读</button></div></form><p class="subtle">这是你选定的编排。</p>');
}
async function suggestExcerpt(button) {
  const source=bookSource(trip(),button.form.elements.source.value);
  const result=await askLocalModel(source.text,button,'excerpt');
  if(!button.isConnected||!dialog.open) return;
  if(!result?.quote || !source.text.includes(result.quote)) return notifyUser('本机模型没有找到合适的原话，可手动摘一句');
  button.form.elements.quote.value=result.quote;
}
function savePair(e) {
  e.preventDefault();
  const t=trip(),f=e.target.elements, source=bookSource(t,f.source.value);
  const text=f.quote.value.trim();
  if(!text || !source?.text.includes(text)) return notifyUser('请选择原话中的连续片段。');
  t.pair={id:f.photo.value,text,sourceId:source.id};
  commit('原话已收入作品');
}
function dropPair(){delete trip().pair;commit('作品已保留为纯照片页');}
function bookEdit() {
  const t=trip(),v=volume(t);
  sheet('编辑旅行作品','<form onsubmit="saveBookEdit(event)"><label>作品名称<input name="title" maxlength="50" value="'+esc(v.title)+'"></label>'+
    (v.pictures.length?'<label>封面选片<select name="cover">'+v.pictures.map((m,i)=>'<option value="'+m.id+'" '+(v.cover===m?'selected':'')+'>选片 '+(i+1)+'</option>').join('')+'</select></label>':'')+
    '<button class="primary wide">完成编辑</button></form><button class="ghost wide" onclick="go(\'journal\')">编辑题注或隐藏照片</button>');
}
function saveBookEdit(e) {
  e.preventDefault();
  const f=e.target.elements;
  trip().bookTitle=f.title.value.trim();
  trip().cover=f.cover?.value;
  commit('作品编辑已保存');
}
let mediaLoaded;
function demoMedia() {
  mediaLoaded ||= new Promise((resolve,reject)=>{
    const js=document.createElement('script');
    js.src='demo-media.js';js.onload=()=>resolve(window.demoMedia);js.onerror=()=>{mediaLoaded=null;reject(new Error('示例图片未载入'))};
    document.head.append(js);
  });
  return mediaLoaded;
}
async function exportBook(button) {
  button.disabled=true;
  const t=trip(),v=volume(t);
  try {
    let markup=bookContents(t);
    const demo=v.pictures.filter(m=>m.src.startsWith('assets/'));
    if(demo.length) {
      const media=await demoMedia();
      for(const m of demo) markup=markup.replaceAll('src="'+esc(m.src)+'"','src="'+media[m.src]+'"');
    }
    const blob=new Blob(['<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>',esc(v.title),'</title><style>',bookPalette(),printStyle,'</style><main class="art-book">',markup,'</main></html>'],{type:'text/html'});
    const url=URL.createObjectURL(blob), a=document.createElement('a');
    a.href=url;a.download=(v.title||'旅行回忆')+'.html';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),15000);
    notifyUser('已生成离线小册');
  } catch { notifyUser('导出未完成，重新打开作品再试'); }
  finally {button.disabled=false;}
}
function bookPalette() {
  const style=getComputedStyle(document.documentElement);
  const tokens=['paper','ink','charcoal','warm-ink','accent','book-paper','book-endpaper','photo-scrim','serif','sans'];
  return ':root{'+tokens.map(name=>'--'+name+':'+style.getPropertyValue('--'+name).trim()+';').join('')+'}';
}
const printStyle=`
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 var(--sans)}
figure{margin:0}
img{display:block;width:100%;height:auto}
h2,h3{font-family:var(--serif);line-height:1.1}
h2{font-size:clamp(38px,8vw,84px);margin:.25em 0}
h3{font-size:clamp(32px,6vw,58px);margin:.4em 0}
.art-book{max-width:950px;margin:auto;overflow-wrap:anywhere}
.book-cover{position:relative;background:var(--charcoal);color:var(--book-paper);min-height:70vh;display:grid;align-items:end;isolation:isolate}
.book-cover>img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-2}
.book-cover.has-image:after{content:"";position:absolute;inset:0;background:linear-gradient(0deg,var(--photo-scrim),transparent 67%);z-index:-1}
.book-cover div{padding:8%}
.plate,.book-diptych,.book-single,.book-words{padding:8%;background:var(--book-paper)}
.plate{display:grid;grid-template-columns:1.5fr 1fr;gap:7%;align-items:end}
.plate-text{padding-top:20px}
.eyebrow,.book-cover span{font-size:11px;letter-spacing:.1em}
.plate-text .eyebrow{color:var(--warm-ink)}
.book-diptych{background:var(--charcoal);color:var(--book-paper)}
.book-diptych>div{display:grid;grid-template-columns:1fr 1fr;gap:8%;align-items:center}
.book-diptych figure:nth-child(2){margin-top:16%}
figcaption{font-size:.85em;padding-top:8px}
.book-single img{max-height:75vh;object-fit:contain}
.book-words{text-align:center}
blockquote{font:clamp(20px,4vw,36px)/1.6 var(--serif);margin:20px 0;color:var(--warm-ink)}
cite{display:block;font:12px var(--sans);margin-top:12px}
.colophon{text-align:center;padding:55px 22px;background:var(--book-endpaper);font-size:13px}
.wordmark{display:inline-flex;align-items:baseline;gap:.65em;white-space:nowrap;font-size:24px}
.wordmark b{position:relative;padding-inline-end:.18em;font:700 1em/1.25 var(--serif);letter-spacing:.015em}
.wordmark b::after{content:"";position:absolute;inset:.06em 0 auto auto;width:.26em;height:.26em;background:var(--accent);clip-path:polygon(0 0,100% 0,100% 100%)}
.wordmark em{font:italic .55em/1 Georgia,serif;color:var(--warm-ink)}
.colophon p{margin:4px}
@media(max-width:600px){.plate{display:block}.book-cover{min-height:65vh}}
@media print{.book-cover,.plate,.book-diptych,.book-single,.book-words{break-after:page}}
`;
