const policyFields=['studyWeb','studyApps','restWeb','restApps'];
const modeNames={off:'不限制',blacklist:'黑名单',whitelist:'白名单'};
const modeHelp=[
  '不限制　自由使用，不消耗娱乐额度',
  '黑名单　仅限制名单中的网站或软件',
  '白名单　仅允许名单中的网站或软件直接使用'
].join('\n');

function currentMode(kind){
  return state.settings[(study()?'study':'rest')+kind];
}
function restrictedGroups(){
  const groups=[];
  if(currentMode('Web')!=='off')groups.push('entSites');
  if(currentMode('Apps')!=='off')groups.push('apps');
  return groups;
}
function targetTabs(group){
  const names={entSites:'网站',apps:'软件'};
  const options=restrictedGroups().map(key=>[key,names[key]]);
  return options.length>1?tabs(Object.fromEntries(options),group,'targetType'):'';
}
function listForKind(kind){
  const white=['allowedApps','studySites'].includes(state.list);
  return kind==='web'?(white?'studySites':'entSites'):(white?'allowedApps':'apps');
}
function modeStat(kind){
  const web=kind==='Web';
  const mode=currentMode(kind);
  if(mode==='off')return [web?'网站':'软件','不限制'];
  const white=mode==='whitelist';
  const key=web?(white?'studySites':'entSites'):(white?'allowedApps':'apps');
  return [types[key],state.lists[key].length+(web?' 站':' 项')];
}
function helpButton(label,text){
  return '<button type="button" class="help" aria-label="'+label+'说明" data-hint="'+nodeText(text)+'">?</button>';
}
function modeSection(prefix,title){
  const rows=['Web','Apps'].map(kind=>{
    const name=prefix+kind;
    const label=kind==='Web'?'网站限制':'软件限制';
    const choices=Object.entries(modeNames).map(([mode,text])=>
      '<label><input type="radio" name="'+name+'" value="'+mode+'" '+
      (state.settings[name]===mode?'checked':'')+'><span>'+text+'</span></label>').join('');
    return '<div class="settingRow">'+label+helpButton(title+label,modeHelp)+
      '<div class="segments" role="radiogroup" aria-label="'+title+label+'">'+choices+'</div></div>';
  }).join('');
  return '<section class="modes"><h2>'+title+'</h2>'+rows+'</section>';
}

const hint=$('#hint');
let hintTimer, hintAnchor;
function hideHint(){
  clearTimeout(hintTimer);
  hintAnchor?.removeAttribute('aria-describedby');
  hintAnchor=null;
  hint.hidden=true;
}
function revealHint(anchor){
  hideHint();
  hintAnchor=anchor;
  anchor.setAttribute('aria-describedby','hint');
  hint.textContent=anchor.dataset.hint;
  hint.hidden=false;
  const rect=anchor.getBoundingClientRect();
  const left=Math.max(8,Math.min(rect.left+rect.width/2-hint.offsetWidth/2,innerWidth-hint.offsetWidth-8));
  const top=rect.bottom+8+hint.offsetHeight<=innerHeight-8?rect.bottom+8:rect.top-hint.offsetHeight-8;
  hint.style.left=left+'px';
  hint.style.top=Math.max(8,top)+'px';
}
document.addEventListener('pointerover',event=>{
  const button=event.target.closest('.help');
  if(!button||button===hintAnchor)return;
  hideHint();
  hintTimer=setTimeout(()=>revealHint(button),250);
});
document.addEventListener('pointerout',event=>{
  if(event.target.closest('.help'))hideHint();
});
document.addEventListener('focusin',event=>{
  if(event.target.matches('.help'))revealHint(event.target);
  else hideHint();
});
document.addEventListener('focusout',event=>{
  if(event.target.matches('.help'))hideHint();
});
document.addEventListener('click',event=>{
  if(event.target.matches('.help'))revealHint(event.target);
  else hideHint();
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&!hint.hidden){
    hideHint();
    event.stopImmediatePropagation();
  }
},true);
function repositionHint(){
  if(hintAnchor && hintAnchor===document.activeElement && hintAnchor.matches(':focus-visible')){
    revealHint(hintAnchor);
  }else hideHint();
}
window.addEventListener('resize',repositionHint);
window.addEventListener('blur',hideHint);
document.addEventListener('scroll',repositionHint,true);
$('#homeMark').addEventListener('click',event=>{
  if(!reduced.matches)event.currentTarget.animate(
    [{transform:'scale(.88)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:320});
});
