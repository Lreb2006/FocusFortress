const state={
  page:'今日', list:'studySites', pauseStarted:null, manual:false, search:'',
  get paused(){return this.pauseStarted!==null;},
  get pauseUntil(){
    if(!this.paused||this.settings.pauseUnlimited)return null;
    return this.pauseStarted+this.settings.pauseMinutes*60000;
  },
  slots:FF.slots, lists:{...FF.lists,allowedApps:[]},
  settings:{...FF.settings,pauseMinutes:5,pauseUnlimited:false,studyWeb:'blacklist',studyApps:'blacklist',restWeb:'off',restApps:'off'},
  history:FF.records.slice(0,4).reverse().map(row=>({...row,seconds:row.min*60})),
  used:FF.quota.usedMin*60, pass:null
};
const fields={
  dailyQuotaMin:['每日娱乐额度','分钟',720],studyWaitSec:['学习时等待','秒',1800],
  studyMaxOnceMin:['学习时单次上限','分钟',240],restWaitSec:['休息时等待','秒',1800],
  restMaxOnceMin:['休息时单次上限','分钟',240]
};
const toggles={tomatoLink:'番茄 ToDo 联动',autoStart:'登录时启动'};
const clockStart=Date.now();
const clockSeconds=()=> (FF.status.demoMinutesFromMidnight*60+Math.floor((Date.now()-clockStart)/1000))%86400;
const spent=()=>state.used+(state.pass?state.pass.seconds-passLeft():0);
const daily=()=>state.settings.dailyQuotaMin;
const remaining=()=>Math.max(0,daily()*60-spent());
const study=()=>state.manual||inSlot(clockSeconds()/60);
const singleMax=()=>state.settings[study()?'studyMaxOnceMin':'restMaxOnceMin'];
function limit(){
  const now=clockSeconds();
  let max=Math.min(remaining(),singleMax()*60,(14400-now+86400)%86400||86400);
  if(!study())for(const slot of state.slots)if(slot.enabled)max=Math.min(max,(minutes(slot.start)*60-now+86400)%86400);
  return max;
}

const waitLeft=()=>gate?left(gate.end):0;
function listRows(){
  return state.lists[state.list].map((item,i)=>{
    if(![item.name,item.note,item.path].join(' ').toLowerCase().includes(state.search.toLowerCase()))return '';
    return '<div class="row"><b class="initial">'+nodeText(item.name[0]?.toUpperCase())+'</b><div class="grow"><b>'+nodeText(item.name)+'</b><small>'+nodeText(item.note||item.path||'')+'</small></div>'+button('编辑','item','small',i)+'</div>';
  }).join('')||'<p class="minor">暂无条目</p>';
}
function picker(){
  const current=state.lists[group];
  const rows=current.map((item,i)=>button('<b>'+nodeText(item.name)+'</b><span>'+nodeText(item.note)+'</span>','target','target',i)).join('');
  dialog('申请娱乐',targetTabs(group)+
    '<div class="targets">'+(rows||'<p>暂无条目</p>')+'</div>','choose');
}
function beginWait(item,kind){
  if(state.paused||!remaining()||state.pass){
    notify(state.paused?'限制已暂停':state.pass?'已有使用中的项目':'今日额度已用完');
    return;
  }
  const total=state.settings[study()?'studyWaitSec':'restWaitSec'];
  gate={name:item.name,type:kind==='apps'?'软件':'网站',total,end:Date.now()+total*1000};
  show(`<section class="waiting" role="dialog" aria-label="等待">
    <canvas class="ground"></canvas>
    <canvas class="beam shield"></canvas>
    <div class="breathingArea">
      <canvas class="breath"></canvas>
      <div class="waitReadout"><canvas class="scene"></canvas>${elapsed(total)}<div>${nodeText(gate.name)}</div></div>
    </div>
    <div class="waitActions">${button('取消访问','cancel','cancelWait')}${button('跳过等待','skip','skip')}</div>
  </section>`,'wait');
}
function allow(seconds){
  if(!gate||state.pass||!Number.isInteger(seconds)||seconds<1||seconds>limit()){
    notify('时长已变化，请重新选择');chooseTime();return;
  }
  state.pass={name:gate.name,type:gate.type,seconds,start:clock(),end:Date.now()+seconds*1000};
  closeLayer();state.page='今日'; render();
}
function finish(){
  const pass=state.pass;
  if(!pass)return;
  const seconds=pass.seconds-passLeft();
  state.used+=seconds;
  state.history.unshift({...pass,seconds});
  state.pass=null;
  render();
}

function editItem(i){
  editing=i;
  const item=state.lists[state.list][i]||{name:'',path:'',note:'',includeSub:true};
  const app=state.list==='apps'||state.list==='allowedApps';
  const field=(label,id,required=false)=>'<label>'+label+'<input name="'+id+'" value="'+nodeText(item[id]||'')+'" '+(required?'required':'')+'></label>';
  dialog(i<0?'添加条目':'编辑条目',field(app?'软件名称':'域名','name',true)+field('备注','note')+
    (app?field('程序路径','path'):'<label>包含子域名<input type="checkbox" name="includeSub" '+(item.includeSub?'checked':'')+'></label>'),'item','保存');
}
document.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target;
  const values=Object.fromEntries(new FormData(form));
  if(form.id==='custom'){allow(Number($('input',form).value)*60);return;}
  if(form.id==='config'){
    const previousEnd=state.pauseUntil;
    Object.assign(state.settings,pauseSettings(form));
    if([previousEnd,state.pauseUntil].some(end=>end!==null&&end<=Date.now())){
      state.pauseStarted=null;
    }
    for(const id of Object.keys(fields))state.settings[id]=Number(values[id]);
    for(const id of Object.keys(toggles))state.settings[id]=Boolean(values[id]);
    for(const id of policyFields)state.settings[id]=values[id];
    if(state.pass && spent()>=daily()*60)finish();
    render();notify('预览设置已保存');return;
  }
  if(form.id!=='editor')return;
  const slots=modal==='slot';
  if(slots&&values.start===values.end){notify('开始和结束时间不能相同');return;}
  const list=slots?state.slots:state.lists[state.list];
  if(!slots&&!values.name.trim()){notify('请输入名称');return;}
  if(!slots)values.name=values.name.trim();
  if(slots)values.enabled=list[editing]?.enabled??true;
  else values.includeSub=Boolean(values.includeSub);
  list[editing<0?list.length:editing]=values;
  if(slots)list.sort((a,b)=>a.start.localeCompare(b.start));
  state.search='';
  closeLayer();render();
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn){
    if(e.target===layer&&['choose','slot','item'].includes(modal))closeLayer();
    return;
  }
  if(btn.dataset.themeId){
    setTheme(btn.dataset.themeId);
    try{history.replaceState(null,'','#'+theme)}catch{}
    return;
  }
  const {action:name,i}=btn.dataset;
  if(btn.matches('.action,.solid,.selected')&&!reduced.matches){
    const rect=btn.getBoundingClientRect();
    burst(e.detail?e.clientX:rect.left+rect.width/2,e.detail?e.clientY:rect.top+rect.height/2,theme);
  }
  if(name==='tray'||name==='menu'){togglePopover(name);return;}
  if(!name)return;
  switch(name){
    case 'nav':
      state.page=i;break;
    case 'pause':
      if(state.pass)finish();
      state.pauseStarted=state.paused?null:Date.now();
      break;
    case 'finish':finish();return;
    case 'apply': group=restrictedGroups()[0];picker();return;
    case 'targetType':group=i;picker();return;
    case 'target':beginWait(state.lists[group][i],group);return;
    case 'skip':chooseTime();return;
    case 'allow':allow(Number(i));return;
    case 'cancel':closeLayer();return;
    case 'manual':state.manual=!state.manual;break;
    case 'toggleSlot':state.slots[i].enabled=!state.slots[i].enabled;break;
    case 'slot':editSlot(Number(i));return;
    case 'kind':state.list=listForKind(i);state.search='';break;
    case 'list':state.list=i;state.search='';break;
    case 'item':editItem(Number(i));return;
    case 'delete':
      if(btn.textContent==='删除'){btn.textContent='确认删除';return;}
      (modal==='slot'?state.slots:state.lists[state.list]).splice(editing,1);
      closeLayer();break;
    case 'reset':
      if(bridge)bridge.postMessage('reset');else location.reload();
      return;
  }
  render();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(!$('#tray').hidden||!$('#pages').hidden)closePopovers();
    else if(modal)closeLayer();
    else if(state.page!=='今日'){state.page='今日';render();}
    return;
  }
  if(e.defaultPrevented)return;
  if(e.target.matches('input,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    const n=themeNames.length;
    const index=(themeNames.indexOf(theme)+(e.key==='ArrowLeft'?-1:1)+n)%n;
    $('[data-theme-id="'+themeNames[index]+'"]').click();
  }
});
window.addEventListener('hashchange',()=>setTheme(location.hash.slice(1)));
let lastMinute=clock(),lastLeft=0;
function tick(){
  if(state.pauseUntil){
    const sec=left(state.pauseUntil);
    if(!sec){
      state.pauseStarted=null;
      if(state.page==='今日')render();
    }else{
      const digits=$('.pauseLine .digits');
      if(digits)roll(digits,sec);
    }
  }
  if(modal==='wait'){
    const sec=waitLeft();
    if(!sec)chooseTime();
    else roll($('.digits',layer),sec);
  }else if(modal==='duration'){
    if($('#max'))$('#max').textContent='本次最多 '+duration(limit());
  }
  if(state.pass){
    const sec=passLeft();
    if(!sec||remaining()<=0){ finish();notify('本次使用已结束'); }
    else if(sec!==lastLeft){
      lastLeft=sec;
      for(const digits of $$('.passLine .digits'))roll(digits,sec);
      for(const node of $$('.remain'))node.textContent=Math.ceil(remaining()/60);
      for(const node of $$('.spent'))node.textContent=duration(spent());
      updateColors();
      if(reduced.matches && sec%5===0)redraw();
    }
  }
  if(lastMinute!==clock()){
    lastMinute=clock();
    const max=$('.specs div:last-child b');
    if(max)max.textContent=singleMax()+' min';
    for(const node of $$('.clockNow'))node.textContent=timelineInfo();
    for(const node of $$('.needle'))node.style.left=clockSeconds()/864+'%';
    if($('.status span'))$('.status span').textContent=mode()+' '+lastMinute;
  }
}
drawThumbnails();
applyPalette();
render();
document.fonts.ready.then(sizeView);
setInterval(tick,200);

function settingsFooter(){
  return '<div class="shelf between">'+button('切换主题','tray','small')+'<span class="minor">离线预览</span>'+button('重置预览','reset','small')+'</div></form>';
}
