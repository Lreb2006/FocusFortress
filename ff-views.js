const pages=['今日','作息','名单','记录','设置'];
const types={studySites:'网站白名单',entSites:'网站黑名单',apps:'软件黑名单',allowedApps:'软件白名单'};

const pad=n=>String(n).padStart(2,'0');

const minutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
const mmss=n=>pad(Math.floor(n/60))+':'+pad(n%60);
const clock=()=>mmss(Math.floor(clockSeconds()/60));
const duration=s=>(s>=60?Math.floor(s/60)+' 分':'')+(s%60?' '+s%60+' 秒':s?'钟':'0 秒');
const nodeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const left=end=>Math.max(0,Math.ceil((end-Date.now())/1000));
const passLeft=()=>state.pass?left(state.pass.end):0;

const ratio=()=>remaining()/(daily()*60);
function inSlot(value){
  return state.slots.some(({start,end,enabled})=>{
    if(!enabled)return false;
    const a=minutes(start),b=minutes(end);
    return a<b?value>=a&&value<b:value>=a||value<b;
  });
}

const mode=()=>state.paused?'已暂停':study()?'学习时段':'休息时段';

const layer=$('#layer');
const main=$('#main');
let gate=null;
let modal='';
let group='entSites';
let editing=-1;
let notifyId;

function notify(text){
  clearTimeout(notifyId);
  $('#toast').textContent=text;
  notifyId=setTimeout(()=>$('#toast').textContent='',2300);
}
function button(label,action,cls='',index=''){
  return '<button type="button" class="'+cls+'" data-action="'+action+'" data-i="'+index+'">'+label+'</button>';
}
function action(label,name,index=''){
  return button('<canvas class="beam"></canvas><span>'+label+'</span>',name,'action',index);
}
function switcher(label,enabled,name,index){
  return button('<span>'+label+'</span><i></i>',name,'toggle '+(enabled?'on':''),index)
    .replace('<button','<button role="switch" aria-checked="'+enabled+'"');
}
function elapsed(sec){
  return '<span class="digits" data-time="'+sec+'">'+mmss(sec).split('').map(d=>d===':'?'<span>:</span>':'<b><i>'+d+'</i></b>').join('')+'</span>';
}
function roll(node,sec){
  if(Number(node.dataset.time)===sec)return;
  const before=mmss(Number(node.dataset.time));
  const next=mmss(sec);
  node.dataset.time=sec;
  if(before.length!==next.length){node.outerHTML=elapsed(sec);return;}
  [...node.children].forEach((digit,i)=>{
    if(before[i]===next[i])return;
    digit.innerHTML='<i class="out">'+before[i]+'</i><i class="in">'+next[i]+'</i>';
    digit.querySelector('.out').onanimationend=e=>e.currentTarget.remove();
  });
}
function timeline(){
  const strokes=Array.from({length:96},(_,i)=>'<i class="'+(inSlot(i*15+7.5)?'active':'')+'"></i>').join('');
  return `<section class="timeline">
    <div class="between"><b>24 小时学习作息</b><strong class="clockNow">${timelineInfo()}</strong></div>
    <div class="band" tabindex="0" aria-label="查看各时刻作息">
      ${strokes}<canvas class="wave"></canvas><span class="needle" style="left:${clockSeconds()/864}%"></span>
      <output class="probe" hidden></output>
    </div>
    <div class="ticks">${[0,6,12,18,24].map(n=>'<span>'+pad(n)+':00</span>').join('')}</div>
  </section>`;
}
function passLine(){
  return '<div class="passLine"><b>'+nodeText(state.pass.name)+'</b>'+elapsed(passLeft())+button('提前结束','finish','small')+'</div>';
}
function pauseLine(){
  if(!state.pauseUntil){
    return state.settings.pauseUnlimited?'<strong>已暂停，需手动恢复</strong>':'<strong>限制已暂停</strong>';
  }
  return '<span class="pauseLine minor"><span role="timer" aria-label="距离自动恢复">'+
    elapsed(left(state.pauseUntil))+'</span>后自动恢复</span>';
}
function home(){
  const count=Math.ceil(remaining()/60);
  const limited=restrictedGroups().length>0;
  const specs=[modeStat('Web'),modeStat('Apps')];
  if(limited)specs.push(['单次上限',singleMax()+' min']);
  const cta=state.pass?passLine():state.paused?pauseLine():!limited?'<span></span>':!remaining()?'<strong>今日额度已用完</strong>':action('申请娱乐','apply');
  return `<div class="hero">
    <div class="status"><i></i><span>${mode()} ${clock()}</span></div>
    <div class="balance"><strong class="remain ${count>=100?'long':''}">${count}</strong><span>min left / ${daily()}m</span></div>
    <canvas class="scene"></canvas>
    <div class="specs">${specs.map(([label,value])=>'<div><span>'+label+'</span><b>'+value+'</b></div>').join('')}</div>
  </div>
  <section class="quota">
    <canvas class="quota-base"></canvas><canvas class="quota-fx"></canvas>
    <div class="quota-label"><b>ENTERTAINMENT QUOTA</b><span><span class="remain">${count}</span> / ${daily()} 分钟剩余</span></div>
    <strong class="percent"></strong>
  </section>
  ${timeline()}
  <div class="shelf between">${cta}${button(state.paused?'恢复限制':'暂停限制','pause','subtle')}</div>`;
}
function title(label,controls=''){
  return '<div class="pageTitle between"><h1>'+label+'</h1><canvas class="scene"></canvas><div class="commands">'+controls+'</div></div>';
}
function schedulePage(){
  return title('学习作息',switcher('手动开启学习',state.manual,'manual')+helpButton('手动学习','不受固定作息影响，直到手动关闭')+button('添加时段','slot','solid',-1))+
    '<div class="rows">'+state.slots.map((slot,i)=>
    '<div class="row"><strong>'+slot.start+' 至 '+slot.end+'</strong><span class="minor">'+(slot.start>slot.end?'次日':'')+'</span>'+
    switcher('启用',slot.enabled,'toggleSlot',i)+button('编辑','slot','small',i)+'</div>').join('')+'</div>'+timeline();
}
function tabs(items,selected,name){
  return '<div class="tabs">'+Object.entries(items).map(([id,text])=>button(text,name,id===selected?'selected':'',id)).join('')+'</div>';
}
function listPage(){
  const apps=['apps','allowedApps'].includes(state.list);
  const keys=apps?['apps','allowedApps']:['entSites','studySites'];
  const options=Object.fromEntries(keys.map(key=>[key,types[key].slice(2)+' '+state.lists[key].length]));
  return title('名单','<input type="search" id="filter" placeholder="搜索域名或软件名" value="'+nodeText(state.search)+'">'+button('添加条目','item','solid',-1))+
    '<div class="listFilters">'+tabs({web:'网站',software:'软件'},apps?'software':'web','kind')+
    tabs(options,state.list,'list')+'</div><div class="rows" id="entries">'+listRows()+'</div>';
}

function recordsPage(){
  return title('使用记录','<b>今日已用 <span class="spent">'+duration(spent())+'</span></b>')+
    (state.pass?passLine():'')+'<div class="rows">'+state.history.map(row=>'<div class="row"><time>'+row.start+'</time><span class="minor">'+row.type+'</span><b class="grow">'+nodeText(row.name)+'</b><b>'+duration(row.seconds)+'</b></div>').join('')+'</div>';
}
function settingSwitch(id){
  return '<input id="'+id+'" role="switch" type="checkbox" name="'+id+'" '+(state.settings[id]?'checked':'')+'>';
}
function numberSetting(id,label,unit,max,help,disabled=false,suffix=''){
  return '<div class="settingRow"><label for="'+id+'">'+label+'</label>'+helpButton(label,help)+
    '<input id="'+id+'" name="'+id+'" type="number" required min="1" max="'+max+'" value="'+state.settings[id]+'"'+
    (disabled?' disabled':'')+'><span>'+unit+'</span>'+suffix+'</div>';
}
document.addEventListener('change',event=>{
  if(event.target.id!=='pauseUnlimited')return;
  const minutes=event.target.form.elements.pauseMinutes;
  if(!minutes.validity.valid)minutes.value=minutes.defaultValue;
  minutes.disabled=event.target.checked;
});
function pauseSettings(form){
  // Disabled fields are absent from FormData. Keep the last valid duration.
  return {
    pauseMinutes:form.elements.pauseMinutes.valueAsNumber,
    pauseUnlimited:form.elements.pauseUnlimited.checked
  };
}
function settingsPage(){
  const pause=numberSetting('pauseMinutes','暂停时长','分钟',1440,
    '不限时需手动恢复。关闭后，时长从本次暂停开始计算。',
    state.settings.pauseUnlimited,'<label class="pauseToggle">不限时'+settingSwitch('pauseUnlimited')+'</label>');
  const inputs=Object.entries(fields).map(([id,[label,unit,max]])=>{
    const help=label.includes('等待')?'申请娱乐后需要等待的时间':label.includes('上限')?'每次申请最多可以使用的时间':'网站与软件每天共用的娱乐时间';
    return numberSetting(id,label,unit,max,help);
  }).join('');
  const options=Object.entries(toggles).map(([id,label])=>
    '<div class="settingRow"><label for="'+id+'">'+label+'</label>'+
    (id.startsWith('tomato')?helpButton('番茄 ToDo 联动','检测到番茄 ToDo 正在专注时进入学习状态'):'')+
    settingSwitch(id)+'</div>').join('');
  return '<form id="config">'+title('设置','<button class="solid">保存设置</button>')+
    '<div class="cols"><div>'+modeSection('study','学习时段')+modeSection('rest','休息时段')+pause+
    '<small class="minor" id="connection"></small></div><div>'+inputs+options+'</div></div>'+
    settingsFooter();
}
function updateColors(){
  if(!$('.quota'))return;
  const value=ratio();
  $('.percent').textContent=Math.round(value*100)+'%';
  $('.quota').style.setProperty('--fill',value*100+'%');
}
function render(){
  hideHint();
  $('#pages').innerHTML=pages.map(page=>button(page,'nav',page===state.page?'selected':'',page)).join('');
  const content={'今日':home,'作息':schedulePage,'名单':listPage,'记录':recordsPage,'设置':settingsPage};
  main.className=state.page==='今日'?'home':'detail';
  main.innerHTML='<div class="inside">'+content[state.page]()+'</div>';
  main.scrollTop=0;
  attachTimeline();
  $('#floating').innerHTML=state.pass&&state.page!=='记录'&&state.page!=='今日'?passLine():'';
  updateColors();
  redraw();
}
function show(body,kind){
  hideHint();
  modal=kind;
  layer.hidden=false;
  main.inert=true;
  closePopovers();
  $('#menuButton').hidden=true;
  $('#floating').inert=true;
  layer.className=kind;
  layer.innerHTML=body;
  redraw();
  if(kind==='wait'){
    layer.tabIndex=-1;
    layer.focus({preventScroll:true});
  }else $('input:not([type=checkbox]),button',layer)?.focus({preventScroll:true});
}
function closeLayer(){
  modal='';
  gate=null;
  layer.hidden=true;
  layer.innerHTML='';
  main.inert=false;
  $('#menuButton').hidden=false;
  $('#floating').inert=false;
  redraw();
}
function dialog(label,body,kind,saveText){
  const contents=saveText?'<form id="editor">'+body+'<div class="between">'+(editing>=0?button('删除','delete','danger'):'<span></span>')+'<button class="solid">'+saveText+'</button></div></form>':body;
  show('<section role="dialog" aria-label="'+label+'" class="dialog"><canvas class="ground"></canvas><div class="dialogInside">'+
    '<div class="between"><h2>'+label+'</h2>'+button('取消','cancel','quiet')+'</div>'+contents+'</div></section>',kind);
}

function chooseTime(){
  const max=limit();
  const options=[1,3,5,10,20].filter(n=>n*60<=max);
  const extra=max%60||!options.includes(max/60)?button('用满 '+duration(max),'allow','small',max):'';
  show(`<section class="dialog timeBox" role="dialog" aria-label="选择使用时长">
    <canvas class="ground"></canvas><div class="dialogInside">
    <div class="between"><b>${mode()}</b>${button('取消访问','cancel','quiet')}</div>
    <div class="timeTitle"><h2>${nodeText(gate.name)}</h2><canvas class="scene"></canvas></div>
    <div class="presets">${options.map(n=>button(n+' 分钟','allow','solid',n*60)).join('')}${extra}</div>
    ${max>=60?'<form id="custom"><input aria-label="自定义分钟" placeholder="自定义" type="number" required min="1" max="'+Math.floor(max/60)+'">分钟<button class="small">确认使用</button></form>':''}
    <div class="between minor"><span id="max">本次最多 ${duration(max)}</span><span id="leftToday">今日剩余 ${duration(remaining())}</span></div>
    </div></section>`,'duration');
}

function editSlot(i){
  editing=i;
  const slot=state.slots[i]||{start:'07:00',end:'08:00'};
  dialog(i<0?'添加时段':'编辑时段',
    '<label>开始时间<input type="time" name="start" required value="'+slot.start+'"></label>'+
    '<label>结束时间<input type="time" name="end" required value="'+slot.end+'"></label>','slot','保存');
}

function sizeView(){
  redraw();
}

function setTheme(key) {
  if(!themes[key])return;
  theme=key;
  applyPalette();sizeView();
  if(!reduced.matches)$$('.scene,.quota,.timeline,.shelf').forEach((node,i)=>{
    node.animate([{opacity:.25,translate:'0 7px'},{opacity:1,translate:'0 0'}],{duration:310,delay:i*45,fill:'backwards',easing:'ease-out'});
  });
}


document.addEventListener('input',e=>{
  if(e.target.id==='filter'){state.search=e.target.value;$('#entries').innerHTML=listRows();}
});

let resizeFrame;
window.addEventListener('resize',()=>{
  cancelAnimationFrame(resizeFrame);
  resizeFrame=requestAnimationFrame(sizeView);
});
