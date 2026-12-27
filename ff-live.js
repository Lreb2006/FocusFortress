// The renderer only displays engine snapshots. No local timers can grant or revoke access.
const state={page:'今日',list:'entSites',search:'',pass:null,slots:[],history:[]};
const fields={
  daily:['每日娱乐额度','分钟',720],studyWait:['学习时等待','秒',1800],
  studyMax:['学习时单次上限','分钟',240],restWait:['休息时等待','秒',1800],
  restMax:['休息时单次上限','分钟',240]
};
const toggles={tomatoEnabled:'番茄 ToDo 联动<small id="tomatoStatus" class="minor"></small>',autostart:'登录时启动'};
const clockSeconds=()=>{
  const t=new Date();
  return t.getHours()*3600+t.getMinutes()*60+t.getSeconds();
};
const study=()=>gate?gate.study:state.study;
const singleMax=()=>state.config[study()?'studyMax':'restMax'];
const daily=()=>state.config.daily;
const remaining=()=>gate?gate.remaining:state.remaining;
const limit=()=>gate?gate.limit:state.limit;
const waitLeft=()=>gate?.deadline ? left(gate.deadline) : gate?.seconds||0;
// Native snapshots can arrive late. Keep the digits aligned with the same
// deadline between messages, without making any access decisions here.
let digitTimer;
function syncDigits(){
  clearTimeout(digitTimer);
  const waiting=gate?.state==='wait';
  const end=waiting ? gate.deadline : state.paused ? state.pauseUntil : state.pass?.end;
  if(!end)return;
  const ms=Math.max(0,end-Date.now());
  const sec=Math.ceil(ms/1000);
  const nodes=waiting ? $$('.digits',layer) : $$('.passLine .digits,.pauseLine .digits');
  for(const node of nodes)roll(node,sec);
  if(role==='strip')main.style.setProperty('--left',Math.min(1,ms/(1000*state.pass.total)));
  if(ms>0)digitTimer=setTimeout(syncDigits,ms-(sec-1)*1000);
}
function spent(){
  const active=state.pass?Math.max(0,Math.min(Date.now(),state.pass.end)-state.pass.start):0;
  return Math.floor((state.spent+active)/1000);
}
function record(row){
  const t=new Date(row.at);
  return {
    start:`${t.getFullYear()}/${pad(t.getMonth()+1)}/${pad(t.getDate())}  ${pad(t.getHours())}:${pad(t.getMinutes())}`,
    type:'',name:row.name,seconds:Math.max(1,Math.round(row.ms/1000))
  };
}
let ready=false;
let role='';
let sequence=0;
const requests=new Map();
function command(op,parameters={},done){
  const id=++sequence;
  if(done)requests.set(id,done);
  bridge.postMessage({op,id,...parameters});
}
let saving=false;
function confirmModes(config,commit){
  if(config.lists[3].length||![config.studyApps,config.restApps].includes('whitelist')){
    commit();
    return;
  }
  dialog('软件白名单为空','<p>启用后，除系统必要窗口、浏览器和本程序外，其他受管软件都需要申请使用。</p>'+
    '<div class="between">'+button('仍然启用','confirmEmpty','quiet')+button('添加软件','addAllowed','solid')+'</div>','emptyList');
  $('[data-action=confirmEmpty]').onclick=()=>{closeLayer();commit();};
  $('[data-action=addAllowed]').onclick=()=>{state.list='allowedApps';openCatalog();};
}
function save(config,done,autostart,revision=state.revision){
  if(saving)return;
  saving=true;
  command('configure',{config,revision,autostart},reply=>{
    saving=false;
    if(!reply.error)done?.();
  });
}
function settingsFooter(){
  return '<div class="shelf between">'+button('切换主题','tray','small')+
    button('添加扩展','extension','small')+(state.update?button(state.update.version?'查看更新':'检查更新','updates','small'):'')+
    button('退出程序','quit','small')+'</div></form>';
}
let seenUpdate='';
function openUpdate(){
  const info=state.update;
  seenUpdate=info.version||'';
  show(`<section role="dialog" aria-labelledby="updateTitle" class="dialog">
    <canvas class="ground"></canvas><div class="dialogInside">
      <div class="between"><h2 id="updateTitle"></h2><span class="minor" id="updateCurrent"></span></div>
      <div id="updateNotes"></div>
      <div id="updateStatus" role="status"></div>
      <progress id="updateProgress" aria-label="下载进度" max="100"></progress>
      <div class="between">${button('稍后','later','quiet')}${button('下载更新','updateAction','solid')}</div>
    </div></section>`,'update');
  syncUpdate();
}
function syncUpdate(){
  const info=state.update;
  if(!info)return;
  const {phase,version,changes,size,percent}=info;
  const entry=$('[data-action=updates]');
  if(entry)entry.textContent=version?'查看更新':'检查更新';
  if(!modal && !saving && !state.updateBusy && !state.pass && state.page==='今日' &&
      phase==='available' && !info.dismissed && seenUpdate!==version){
    openUpdate();
    return;
  }
  if(modal!=='update')return;
  if(version)seenUpdate=version;
  const blocked=phase==='ready' && state.updateBusy;
  const messages={
    checking:'正在检查更新',current:'已是最新版本',error:'无法连接 GitHub，请稍后重试',
    downloading:'正在下载 '+percent+'%',failed:'下载或校验失败，请重试',
    ready:blocked?'请先结束当前等待或娱乐':'下载完成，已通过校验',installing:'正在重启',
    available:size?(size/1048576).toFixed(1)+' MB':''
  };
  $('#updateTitle').textContent=version?'发现新版本 '+version:'检查更新';
  $('#updateCurrent').textContent='当前版本 '+info.current;
  $('#updateNotes').textContent=(changes||[]).join('\n');
  $('#updateStatus').textContent=messages[phase]||'';
  const progress=$('#updateProgress');
  progress.hidden=phase!=='downloading';
  progress.value=percent||0;
  const action=$('[data-action=updateAction]');
  const label={available:'下载更新',ready:'安装并重启',failed:'重新下载',error:'重试'}[phase];
  action.hidden=!label;
  action.disabled=blocked;
  action.textContent=label||'';
  $('[data-action=later]').textContent=version?'稍后':'关闭';
}
function dismissUpdate(){
  command('dismissUpdate');
  closeLayer();
}
function checkUpdate(){
  state.update={current:state.update.current,phase:'checking'};
  command('checkUpdate');
  if(modal==='update')syncUpdate();
  else openUpdate();
}
const browserNames={edge:'Edge',chrome:'Chrome'};
let guideBrowser='edge';
let fromPicker=false;
function extensionGuide(browser){
  guideBrowser=browser;
  const name=browserNames[browser];
  const address=browser+'://extensions/';
  const mode=browser==='edge'?'开发人员模式':'开发者模式';
  const load=browser==='edge'?'加载解压缩的扩展':'加载已解压的扩展程序';
  const folder=nodeText(state.extensionPath);
  show(`<section role="dialog" aria-label="添加扩展" class="dialog">
    <canvas class="ground"></canvas><div class="dialogInside">
      <div class="between"><h2>添加扩展</h2>${button('关闭','closeGuide','quiet')}</div>
      <div class="between">${tabs(browserNames,browser,'guideBrowser')}<strong id="guideStatus" role="status"></strong></div>
      <div class="guideStep"><b>在 ${name} 地址栏粘贴并回车</b>
        <div class="between"><span>${address}</span>${button('复制地址','copyExtension','small',browser)}</div>
      </div>
      <div class="guideStep"><b>开启「${mode}」，点击「${load}」</b>
        <p>在文件夹选择窗口粘贴下方路径，确认选择。</p>
        <div class="between"><span>${folder}</span>${button('复制路径','copyExtension','small','folder')}</div>
      </div>
      <div class="guideStep"><b id="guideHint"></b>
        <div class="between">${button('打开扩展目录','openFolder','quiet')}${button('完成','closeGuide','solid')}</div>
      </div>
    </div>
  </section>`,'extensionGuide');
  syncSettings();
}
function closeGuide(){
  if(fromPicker&&!state.pass&&!state.paused&&remaining())picker();
  else closeLayer();
  fromPicker=false;
}
function syncSettings(){
  if(modal==='extensionGuide'){
    const connected=state.webBrowsers?.includes(guideBrowser);
    const name=browserNames[guideBrowser];
    $('#guideStatus').textContent=name+(connected?' 已连接':' 等待连接');
    $('#guideStatus').classList.toggle('connected',!!connected);
    $('#guideHint').textContent=connected?'连接成功，刷新之前打开的网页即可。':'安装后，在 '+name+' 打开或刷新一个普通网页。';
  }
  if(!$('#connection'))return;
  const browsers=state.webBrowsers?.map(b=>browserNames[b]).join('、');
  $('#connection').textContent=state.webSeen?(browsers||'扩展')+' 已连接':'扩展未连接';
  const status={running:'正在专注',idle:'空闲',unknown:'未检测到',stopped:'已停止'};
  $('#tomatoStatus').textContent=state.config.tomatoEnabled?(status[state.tomato]||'未检测到'):'';
}
function picker(){
  const groups=restrictedGroups();
  if(!groups.length){closeLayer();return;}
  if(!groups.includes(group))group=groups[0];
  const web=group==='entSites';
  let rows=state.lists[group].map((item,i)=>state.direct?.[group]?.includes(i)?'':button('<b>'+nodeText(displayName(item))+'</b><span>'+
    nodeText(web?item.name:'切换到窗口')+'</span>','target','target',i)).join('');
  if(web&&!state.webSeen)rows='<div class="between"><p>浏览器扩展未连接</p>'+button('添加扩展','extension','small')+'</div>';
  else if(!rows)rows=button('添加'+types[group],'manage','small');
  dialog('申请娱乐',targetTabs(group)+
    '<div class="targets">'+rows+'</div>','choose');
}
function dashboard(data){
  const first=state.revision===undefined;
  const rulesChanged=first||state.revision!==data.revision;
  const passChanged=state.pass?.ticket!==data.pass?.ticket;
  const modeChanged=state.paused!==data.paused||state.study!==data.study||state.manual!==data.manual||state.viaTomato!==data.viaTomato;
  const statusChanged=state.webSeen!==data.webSeen||state.tomato!==data.tomato;
  const reset=state.spent!==data.spent||Boolean(state.remaining)!==Boolean(data.remaining);
  const skinOnly=!first&&rulesChanged&&JSON.stringify({...state.config,skin:data.config.skin})===JSON.stringify(data.config);
  const oldSkin=theme;
  Object.assign(state,data);
  if(data.config){
    const c=data.config;
    state.lists={studySites:c.lists[0],entSites:c.lists[1],apps:c.lists[2],allowedApps:c.lists[3]};
    state.slots=c.slots;
    state.settings={pauseMinutes:5,...c,autostart:data.autostart};
    if(first)drawThumbnails();
    if(first||oldSkin!==c.skin)setTheme(c.skin);
  }
  if(data.log)state.history=data.log.map(record);
  if(rulesChanged&&!skinOnly&&!saving&&modal){
    closeLayer();
    notify('设置已更新，请重新选择');
  }
  if(modal==='choose'){
    if(state.paused||state.pass||!remaining())closeLayer();
    else if(statusChanged||rulesChanged||modeChanged)picker();
  }
  const refreshPage=rulesChanged&&!skinOnly||
    (state.page==='今日'&&(passChanged||modeChanged||reset))||
    (state.page==='记录'&&(passChanged||reset))||
    (state.page==='作息'&&modeChanged);
  if(refreshPage){
    render();
  }else if(passChanged){
    $('#floating').innerHTML=state.pass?passLine():'';
  }
  syncSettings();
  for(const node of $$('.remain'))node.textContent=Math.ceil(remaining()/60);
  for(const node of $$('.spent'))node.textContent=duration(spent());
  for(const node of $$('.clockNow'))node.textContent=timelineInfo();
  for(const node of $$('.needle'))node.style.left=clockSeconds()/864+'%';
  if($('.status span'))$('.status span').textContent=mode()+' '+clock();
  updateColors();
  if(reduced.matches&&state.pass&&state.page==='今日'&&!modal)redraw();
  syncUpdate();
}
function gateCommand(action,seconds){
  if(gate)bridge.postMessage({op:'gate',action,ticket:gate.ticket,seconds});
}
function receiveGate(data){
  const changed=gate?.state!==data.state||gate.ticket!==data.ticket||gate.skin!==data.skin;
  const oldLimit=gate?.limit;
  gate=data;
  if(theme!==data.skin||!ready)setTheme(data.skin);
  if(data.state==='wait'){
    const needsFocus=!data.focused&&(data.study||data.seconds===data.total);
    if(!changed){
      roll($('.digits',layer),waitLeft());
      $('#focusHint').hidden=!needsFocus;
      return;
    }
    show(`<section class="waiting" role="dialog" aria-label="等待">
      <canvas class="ground"></canvas>
      <canvas class="beam shield"></canvas>
      <div class="breathingArea"><canvas class="breath"></canvas>
        <div class="waitReadout"><canvas class="scene"></canvas>${elapsed(waitLeft())}<div>${nodeText(data.name)}</div>
          <small id="focusHint" ${needsFocus?'':'hidden'}>点击开始等待</small>
        </div>
      </div>
      <div class="waitActions">${button('取消访问','cancel','cancelWait')}</div>
    </section>`,'wait');
    return;
  }
  if(data.state==='choose'){
    if(changed||Math.floor(oldLimit/60)!==Math.floor(data.limit/60)||oldLimit%60===0&&oldLimit!==data.limit){
      const previous=$('#custom input')?.value;
      chooseTime();
      if(previous&&$('#custom input'))$('#custom input').value=previous;
    }else{
      $('#max').textContent='本次最多 '+duration(limit());
      $('#leftToday').textContent='今日剩余 '+duration(remaining());
      const full=$('.presets .small');
      if(full){
        full.textContent='用满 '+duration(limit());
        full.dataset.i=limit();
      }
    }
    return;
  }
  if(!changed)return;
  if(data.state==='busy'){
    dialog('正在使用 '+nodeText(data.current),button('结束并切换','switch','solid'),'busy');
  }else{
    dialog(data.remaining?'暂时无法使用':'今日额度已用完','<p>'+nodeText(data.name)+'</p>','denied');
  }
}
function receiveStrip(data){
  const changed=!state.pass||state.pass.ticket!==data.ticket||theme!==data.skin;
  state.pass=data;
  if(changed){
    theme=data.skin;
    applyPalette();
    const label=data.name.replace(/\.exe$/i,'')||data.name;
    main.innerHTML='<div class="passLine"><b title="'+nodeText(data.name)+'">'+nodeText(label)+'</b>'+
      elapsed(data.seconds)+button('提前结束','finish','small')+'</div>'+
      '<div class="timeTrack" aria-hidden="true"><i></i><canvas class="timeSpark"></canvas></div>';
    redraw();
  }
  main.classList.toggle('warning',data.warning);
}
function receive({data:message}){
  const {event,data,id,error}=message;
  if(event==='focus'){
    if(!message.value)gateCommand('lost');
    return;
  }
  if(event==='cancel'){gateCommand('cancel');return;}
  if(!ready){
    if(!['gate','strip','state'].includes(event))return;
    role=event;
    document.body.classList.add('surface-'+event);
  }
  if(event==='state')dashboard(data);
  if(event==='gate')receiveGate(data);
  if(event==='strip')receiveStrip(data);
  syncDigits();
  if(error)notify(error);
  const callback=requests.get(id);
  requests.delete(id);
  callback?.(message);
  if(!ready){
    ready=true;
    bridge.postMessage('ready');
    bridge.postMessage({op:'shown'});
    document.fonts.ready.then(sizeView);
  }
}
document.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target;
  const values=Object.fromEntries(new FormData(form));
  if(form.id==='custom'){
    gateCommand('approve',Number($('input',form).value)*60);
  }else if(form.id==='config'){
    const config={...state.config};
    for(const id of Object.keys(fields))config[id]=Number(values[id]);
    config.pauseMinutes=Number(values.pauseMinutes);
    for(const id of policyFields)config[id]=values[id];
    for(const id of Object.keys(toggles))if(id!=='autostart')config[id]=Boolean(values[id]);
    confirmModes(config,()=>save(config,()=>notify('已保存'),Boolean(values.autostart)));
  }else if(form.id==='editor')saveEditor(values);
});
document.addEventListener('click',e=>{
  const btn=e.target.closest('button');
  if(!btn){
    if(e.target===layer&&role==='state'&&modal&&!saving){
      if(modal==='extensionGuide')closeGuide();
      else if(modal==='update')dismissUpdate();
      else closeLayer();
    }
    return;
  }
  if(btn.dataset.themeId){
    if(theme!==btn.dataset.themeId)save({...state.config,skin:btn.dataset.themeId});
    return;
  }
  const {action:name,i}=btn.dataset;
  if(btn.matches('.action,.solid,.selected')&&!reduced.matches){
    const rect=btn.getBoundingClientRect();
    burst(e.detail?e.clientX:rect.left+rect.width/2,e.detail?e.clientY:rect.top+rect.height/2,theme);
  }
  if(!name)return;
  if(role==='gate'){
    if(name==='cancel'||name==='switch')gateCommand(name);
    if(name==='allow')gateCommand('approve',Number(i));
    return;
  }
  if(name==='finish'){
    if(state.pass)command('end',{ticket:state.pass.ticket});
    return;
  }
  if(role!=='state'||saving)return;
  switch(name){
    case 'updates':
      if(['current','error','idle'].includes(state.update.phase))checkUpdate();
      else openUpdate();
      return;
    case 'later':dismissUpdate();return;
    case 'updateAction':{
      if(state.update.phase==='error'){checkUpdate();return;}
      const op={available:'downloadUpdate',failed:'downloadUpdate',ready:'installUpdate'}[state.update.phase];
      if(op){btn.disabled=true;command(op);}
      return;
    }
    case 'tray':case 'menu':togglePopover(name);return;
    case 'nav':state.page=i;render();syncSettings();return;
    case 'pause':command('pause',{value:!state.paused});return;
    case 'manual':command('manual',{value:!state.manual});return;
    case 'apply':group=restrictedGroups()[0];picker();return;
    case 'targetType':group=i;picker();return;
    case 'target':
      if(group==='apps')bridge.postMessage('forward-focus');
      command(group==='apps'?'activate':'visit',{index:Number(i),revision:state.revision},reply=>{
        if(!reply.error&&modal==='choose')closeLayer();
      });
      return;
    case 'manage':closeLayer();state.page='名单';state.list=group;state.search='';render();openCatalog();return;
    case 'cancel':closeLayer();return;
    case 'extension':fromPicker=modal==='choose';extensionGuide('edge');return;
    case 'guideBrowser':extensionGuide(i);return;
    case 'closeGuide':closeGuide();return;
    case 'openFolder':command('extension');return;
    case 'copyExtension':
      command('copyExtension',{target:i},reply=>{
        if(reply.error)return;
        const label=btn.textContent;
        btn.textContent='已复制';
        btn.disabled=true;
        setTimeout(()=>{btn.textContent=label;btn.disabled=false;},1450);
      });
      return;
    case 'quit':dialog('退出程序',button('退出并停止限制','confirmQuit','solid'),'quit');return;
    case 'confirmQuit':command('quit');return;
    case 'slot':editSlot(Number(i));return;
    case 'toggleSlot':{
      const config=structuredClone(state.config);
      config.slots[i].enabled=!config.slots[i].enabled;
      save(config);
      return;
    }
    default:handleListAction(name,i,btn);
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(role==='gate')gateCommand('cancel');
    else if(role==='state'&&!saving){
      if(!$('#tray').hidden||!$('#pages').hidden)closePopovers();
      else if(modal==='extensionGuide')closeGuide();
      else if(modal==='update')dismissUpdate();
      else if(modal)closeLayer();
      else if(state.page!=='今日'){state.page='今日';render();}
    }
    return;
  }
  if(role!=='state'||e.defaultPrevented||e.target.matches('input,textarea')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    const n=themeNames.length;
    const index=(themeNames.indexOf(theme)+(e.key==='ArrowLeft'?-1:1)+n)%n;
    $('[data-theme-id="'+themeNames[index]+'"]').click();
  }
});
bridge.addEventListener('message',receive);
bridge.postMessage({op:'init'});
