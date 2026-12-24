// The default file/HTTP prototype never calls a model. Only the loopback URL enables it.
const modelEnabled = location.hostname === '127.0.0.1' &&
  new URLSearchParams(location.search).get('model') === 'local';
async function askLocalModel(text, button, task='intent') {
  if(!modelEnabled || !text) return null;
  const label=button?.innerHTML;
  if(button) {button.disabled=true;button.textContent='本机模型理解中…';}
  try {
    const response=await fetch('/api/'+task,{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({text}),signal:AbortSignal.timeout(13500)
    });
    if(!response.ok) return null;
    const result=await response.json();
    return (task==='excerpt' ? typeof result.quote==='string' : Array.isArray(result.hints)) ? result : null;
  } catch { return null; }
  finally { if(button) {button.disabled=false;button.innerHTML=label;} }
}
function modelDisclosure() {
  return modelEnabled ? '本机模型可补充有原文依据的兴趣，排除项、费用和时间由程序单独核算。' : '使用东京与京都的本地地点库编排草案。';
}
