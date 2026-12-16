// The host supplies the system commands. The same HTML also works offline in a browser.
const bridge=window.chrome?.webview && (location.protocol==='about:' || new URLSearchParams(location.search).get('native')==='1') ? window.chrome.webview : null;
if(bridge){
  document.documentElement.classList.add('native');
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)stopAnimations();
    else redraw();
  });
  for(const side of ['n','ne','e','se','s','sw','w','nw']){
    const handle=document.createElement('div');
    handle.className='resize '+side;
    handle.style.cursor=side+'-resize';
    handle.onmousedown=e=>{
      e.stopPropagation();
      if(e.button===0)bridge.postMessage('resize:'+side);
    };
    document.body.append(handle);
  }
  document.addEventListener('mousedown',e=>{
    if(e.button===0 && e.target.matches('.surface-strip .passLine>b')){
      e.preventDefault();
      bridge.postMessage('drag');
      return;
    }
    if(e.button!==0 || e.target.closest('button,input,label,form,.popover,.band,.row,.digits,.passLine'))return;
    if(e.clientX>=innerWidth-14 || e.clientY>=innerHeight-10)return;
    e.preventDefault();
    bridge.postMessage(e.detail===2?'maximize':'drag');
  });
  for(const control of $$('[data-window]')){
    control.onclick=()=>bridge.postMessage(control.dataset.window);
  }
}

function closePopovers(){
  $('#tray').hidden=true;
  $('#pages').hidden=true;
  $('#menuButton').setAttribute('aria-expanded','false');
  $('#themesButton').setAttribute('aria-expanded','false');
}
function togglePopover(kind){
  const tray=kind==='tray';
  const menu=tray?$('#tray'):$('#pages');
  const opening=menu.hidden;
  closePopovers();
  if(!opening)return;
  menu.hidden=false;
  const control=tray?$('#themesButton'):$('#menuButton');
  control.setAttribute('aria-expanded','true');
  const first=tray?$('[aria-pressed=true]',menu):$('.selected',menu);
  first?.focus({preventScroll:true});
  first?.scrollIntoView({block:'nearest'});
}
document.addEventListener('click',e=>{
  if(!e.target.closest('[data-action="tray"],[data-action="menu"]'))closePopovers();
},true);
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('.popover,.controls,[data-action="tray"]'))closePopovers();
});
function timelineInfo() {
  const now=clockSeconds()/60;
  const next=state.slots.filter(slot=>slot.enabled).flatMap(slot=>[minutes(slot.start),minutes(slot.end)])
      .filter(min=>min>now && inSlot(min)!==inSlot(min-.01)).sort((a,b)=>a-b)[0];
  if(state.manual||state.viaTomato||state.paused||next===undefined)return '当前 '+clock();
  return mmss(next)+(inSlot(now)?' 休息':' 开始学习');
}
function attachTimeline(){
  const axis=$('.band');
  if(!axis)return;
  const probe=$('output',axis);
  let minute=Math.floor(clockSeconds()/60);
  function show(min){
    minute=Math.min(1439,Math.max(0,min));
    probe.textContent=mmss(minute)+'  '+(inSlot(minute)?'学习':'休息');
    probe.hidden=false;
    const pos=axis.clientWidth*minute/1440;
    const half=probe.offsetWidth/2;
    probe.style.left=Math.max(half,Math.min(axis.clientWidth-half,pos))+'px';
    axis.style.setProperty('--x',pos+'px');
  }
  axis.onpointermove=event=>{
    const rect=axis.getBoundingClientRect();
    show(Math.floor((event.clientX-rect.left)/rect.width*1440));
  };
  axis.onpointerleave=axis.onblur=()=>probe.hidden=true;
  axis.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    show(minute+(e.key==='ArrowLeft'?-15:15));
  };
}
