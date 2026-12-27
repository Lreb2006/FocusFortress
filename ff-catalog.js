const categories={
  视频:[
    ['哔哩哔哩','bilibili.com','B站 bilibili'],['抖音','douyin.com'],['快手','kuaishou.com'],
    ['爱奇艺','iqiyi.com'],['腾讯视频','v.qq.com'],['优酷','youku.com'],['芒果 TV','mgtv.com'],
    ['YouTube','youtube.com','油管'],['TikTok','tiktok.com'],['Netflix','netflix.com','奈飞'],
    ['虎牙直播','huya.com'],['斗鱼直播','douyu.com'],['Twitch','twitch.tv']
  ],
  社区:[
    ['百度贴吧','tieba.baidu.com','贴吧'],['知乎','zhihu.com'],['小红书','xiaohongshu.com','小红书 xhs'],
    ['微博','weibo.com','新浪微博'],['豆瓣','douban.com'],['虎扑','hupu.com'],['NGA','nga.cn'],
    ['百度百家号','baijiahao.baidu.com'],['今日头条','toutiao.com'],['微信公众号','mp.weixin.qq.com'],
    ['X','x.com','推特 twitter'],['Twitter','twitter.com','推特'],['Reddit','reddit.com'],
    ['Instagram','instagram.com'],['Discord','discord.com'],['Facebook','facebook.com']
  ],
  休闲:[
    ['网易云音乐','music.163.com'],['QQ 音乐','y.qq.com'],['Spotify','spotify.com'],
    ['起点中文网','qidian.com'],['晋江文学城','jjwxc.net'],['番茄小说','fanqienovel.com'],
    ['Steam 商店','store.steampowered.com'],['Steam 社区','steamcommunity.com'],['Epic 游戏商城','store.epicgames.com'],
    ['淘宝','taobao.com'],['京东','jd.com'],['天猫','tmall.com'],['闲鱼','goofish.com']
  ],
  课程:[
    ['中国大学 MOOC','icourse163.org','慕课'],['学堂在线','xuetangx.com'],['国家智慧教育平台','smartedu.cn'],
    ['学习通','chaoxing.com','超星'],['智慧树','zhihuishu.com'],['学银在线','xueyinonline.com'],
    ['网易公开课','open.163.com'],['Coursera','coursera.org'],['edX','edx.org'],
    ['可汗学院','khanacademy.org'],['多邻国','duolingo.com'],['欧路词典','dict.eudic.net'],
    ['有道词典','dict.youdao.com'],['剑桥词典','dictionary.cambridge.org']
  ],
  编程:[
    ['力扣','leetcode.cn','LeetCode'],['LeetCode 国际版','leetcode.com'],['洛谷','luogu.com.cn'],['牛客网','nowcoder.com'],
    ['GitHub','github.com'],['码云','gitee.com'],['MDN','developer.mozilla.org'],['微软 Learn','learn.microsoft.com'],
    ['Stack Overflow','stackoverflow.com'],['菜鸟教程','runoob.com'],['C++ 参考','cppreference.com'],
    ['Python 文档','docs.python.org'],['算法竞赛','codeforces.com'],['掘金','juejin.cn']
  ],
  文献:[
    ['中国知网','cnki.net','CNKI'],['万方数据','wanfangdata.com.cn'],['百度学术','xueshu.baidu.com'],
    ['谷歌学术','scholar.google.com','Google Scholar'],['arXiv','arxiv.org'],['PubMed','pubmed.ncbi.nlm.nih.gov'],
    ['维基百科','wikipedia.org'],['百度百科','baike.baidu.com'],['Zotero','zotero.org'],
    ['Overleaf','overleaf.com'],['IEEE Xplore','ieeexplore.ieee.org'],['ACM 数字图书馆','dl.acm.org']
  ],
  工具:[
    ['Notion','notion.so'],['语雀','yuque.com'],['幕布','mubu.com'],['滴答清单','dida365.com'],
    ['AnkiWeb','ankiweb.net'],['腾讯文档','docs.qq.com'],['飞书','feishu.cn'],['金山文档','kdocs.cn'],
    ['Google 文档','docs.google.com'],['Google 云端硬盘','drive.google.com'],
    ['DeepL 翻译','deepl.com'],['DeepSeek','chat.deepseek.com','深度求索'],['ChatGPT','chatgpt.com'],
    ['Claude','claude.ai'],['Gemini','gemini.google.com']
  ]
};
const sites=Object.entries(categories).flatMap(([category,entries])=>
  entries.map(([name,path,alias=''])=>({category,name,path,alias})));
const siteLabels=new Map(sites.map(s=>[s.path,s.name]));
const featuredSites={
  entSites:['bilibili.com','tieba.baidu.com','zhihu.com','douyin.com','xiaohongshu.com','weibo.com','youtube.com','kuaishou.com'],
  studySites:['icourse163.org','xuetangx.com','smartedu.cn','chaoxing.com','leetcode.cn','github.com','cnki.net','scholar.google.com']
};
function displayName(item){
  return item.note||siteLabels.get(item.name)||item.name.split('\\').pop();
}

const listIndex=()=>Object.keys(types).indexOf(state.list);
const isApp=()=>state.list==='apps'||state.list==='allowedApps';
const normalized=value=>value.trim().replaceAll('/','\\').toLowerCase();
const matches=(term,...words)=>words.join(' ').toLowerCase().includes(term.trim().toLowerCase());
let catalog=null;

function listRows(){
  return state.lists[state.list].map((item,i)=>{
    const label=displayName(item);
    if(!matches(state.search,item.name,label,siteLabels.get(item.name),sites.find(s=>s.path===item.name)?.alias))return '';
    const path=label===item.name?'':item.name;
    const detail=isApp()?path:[path,item.sub?'包含子域名':'仅此域名'].filter(Boolean).join('    ');
    return `<div class="row"><b class="initial">${nodeText(Array.from(label)[0]?.toUpperCase())}</b>
      <div class="grow"><b>${nodeText(label)}</b><small>${nodeText(detail)}</small></div>${button('编辑','item','small',i)}</div>`;
  }).join('')||'<p class="minor">'+(state.search?'没有匹配项':'暂无条目')+'</p>';
}
function editItem(i){
  editing=i;
  const item=state.lists[state.list][i]||{name:'',note:'',sub:true};
  const field=(label,id)=>`<label>${label}<input name="${id}" value="${nodeText(item[id]||'')}" ${id==='name'?'required':'maxlength="100"'}></label>`;
  const sub='<label>包含子域名<input type="checkbox" name="sub" '+(item.sub?'checked':'')+'></label>';
  dialog((i<0?'添加':'编辑')+types[state.list],field(isApp()?'程序名或路径':'域名或网址','name')+field('备注','note')+
    (isApp()?'':sub)+(i<0?button('返回选择','library','quiet'):''),'item','保存');
}
function saveList(config){
  state.search='';
  const draft=state.page==='设置'?new FormData($('#config')):null;
  if(draft)draft.set('pauseMinutes',$('#pauseMinutes').value);
  save(config,()=>{
    closeLayer();
    render();
    if(draft){
      const form=$('#config');
      for(const [name,value] of draft)form.elements.namedItem(name).value=value;
      for(const input of $$('input[type=checkbox]',form))input.checked=draft.has(input.name);
      form.elements.pauseMinutes.disabled=form.elements.pauseUnlimited.checked;
      syncSettings();
    }
  });
}
function saveEditor(values){
  const config=structuredClone(state.config);
  if(modal==='slot'){
    const slots=config.slots;
    values.enabled=slots[editing]?.enabled??true;
    slots[editing<0?slots.length:editing]=values;
    slots.sort((a,b)=>a.start.localeCompare(b.start));
  }else if(modal==='item'){
    values.name=values.name.trim();
    if(!values.name){notify('请填写名称');return;}
    if(!isApp()){
      try{
        const url=new URL(values.name.includes('://')?values.name:'https://'+values.name);
        if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error();
        values.name=url.hostname;
      }catch{notify('请填写完整的网站域名');return;}
      values.sub=Boolean(values.sub);
    }
    const entries=config.lists[listIndex()];
    if(editing<0)entries.unshift(values);
    else entries[editing]=values;
  }else return;
  saveList(config);
}
function siteConflict(path){
  for(const item of state.lists[state.list]){
    if(item.name===path)return '已添加';
    if(item.sub&&path.endsWith('.'+item.name)||item.name.endsWith('.'+path))return '与 '+item.name+' 重叠';
  }
  return '';
}
function appConflict({path,alias}){
  const keys=[path,path.split('\\').pop(),alias].filter(Boolean).map(normalized);
  return state.lists[state.list].some(item=>keys.includes(normalized(item.name)))?'已添加':'';
}
function fillCatalog(){
  const container=$('#suggestions');
  if(!container)return;
  const {items,query,category,selected}=catalog;
  const rows=items.map((item,index)=>{
    const {path,name,alias}=item;
    if(category!=='全部'&&!query&&category!==item.category)return '';
    if(!matches(query,name,path,alias,item.category))return '';
    const checked=selected.has(normalized(path));
    const blocked=isApp()?appConflict(item):siteConflict(path);
    return `<button type="button" data-action="pick" data-i="${index}" class="suggestion"
      aria-pressed="${checked}" ${blocked?'disabled':''}>
      <span><b>${nodeText(name)}</b><small title="${nodeText(path)}">${nodeText(path)}</small></span>
      ${blocked?'<em>'+nodeText(blocked)+'</em>':'<i></i>'}
    </button>`;
  }).join('');
  container.innerHTML=rows||'<p class="minor">'+(catalog.status||'没有匹配项')+'</p>';
  updateSelection();
}
function updateSelection(){
  const {selected}=catalog;
  const submit=$('[data-action=addPicked]');
  submit.disabled=!selected.size;
  submit.textContent=selected.size?'添加所选 '+selected.size:'添加所选';
}
function fetchApps(source){
  const current=catalog;
  current.items=[];
  current.status='正在读取';
  current.source=source;
  $('#sources').innerHTML=tabs({desktop:'桌面快捷方式',apps:'运行中'},source,'source');
  fillCatalog();
  command(source,{},reply=>{
    if(current!==catalog||current.source!==source||modal!=='catalog')return;
    current.items=reply.items||[];
    current.status=reply.error||(!current.items.length?'未找到可添加的程序':'');
    fillCatalog();
  });
}
function openCatalog(){
  const study=['课程','编程','文献','工具'];
  const fun=['视频','社区','休闲'];
  const order=state.list==='studySites'?[...study,...fun]:[...fun,...study];
  const featured=featuredSites[state.list]||[];
  const ordered=order.flatMap(key=>sites.filter(s=>s.category===key));
  const priority=item=>{
    const index=featured.indexOf(item.path);
    return index===-1?featured.length:index;
  };
  catalog={
    category:'全部',selected:new Map(),query:'',
    items:isApp()?[]:ordered.sort((a,b)=>priority(a)-priority(b))
  };
  const filters=['全部',...order].map(c=>button(c,'category',c==='全部'?'selected':'',c)).join('');
  dialog('添加'+types[state.list],`
    <input id="findChoice" type="search" placeholder="${isApp()?'搜索软件或路径':'搜索网站或域名'}">
    <div id="sources">${isApp()?'':'<div class="categories">'+filters+'</div>'}</div>
    <div id="suggestions"></div>
    <div class="between">${button('手动输入','typeItem','quiet')}${button('添加所选','addPicked','solid')}</div>`,'catalog');
  if(isApp())fetchApps('desktop');
  else fillCatalog();
  redraw();
}
function addPicked(){
  const config=structuredClone(state.config);
  const items=Array.from(catalog.selected.values(),({name,path})=>{
    if(isApp())return {name:path,note:name.slice(0,100)};
    return {name:path,sub:true};
  });
  config.lists[listIndex()].unshift(...items);
  saveList(config);
}
function handleListAction(name,i,btn){
  switch(name){
    case 'kind':state.list=listForKind(i);state.search='';render();return;
    case 'list':state.list=i;state.search='';render();return;
    case 'item':if(Number(i)<0)openCatalog();else editItem(Number(i));return;
    case 'delete':{
      if(btn.textContent==='删除'){btn.textContent='确认删除';return;}
      const config=structuredClone(state.config);
      (modal==='slot'?config.slots:config.lists[listIndex()]).splice(editing,1);
      if(modal==='item'&&state.list==='allowedApps'&&!config.lists[3].length){
        confirmModes(config,()=>saveList(config));
      }else saveList(config);
      return;
    }
    case 'library':openCatalog();return;
    case 'typeItem':editItem(-1);return;
    case 'source':fetchApps(i);return;
    case 'category':
      catalog.category=i;catalog.query='';$('#findChoice').value='';
      $('.categories').classList.remove('searching');
      for(const tab of $$('.categories button'))tab.classList.toggle('selected',btn===tab);
      fillCatalog();$('#suggestions').scrollTop=0;return;
    case 'pick':{
      const item=catalog.items[Number(i)];
      const key=normalized(item.path);
      if(catalog.selected.has(key))catalog.selected.delete(key);
      else catalog.selected.set(key,item);
      btn.setAttribute('aria-pressed',catalog.selected.has(key));
      updateSelection();
      return;
    }
    case 'addPicked':addPicked();return;
  }
}
document.addEventListener('input',e=>{
  if(e.target.id!=='findChoice')return;
  catalog.query=e.target.value.trim();
  $('.categories')?.classList.toggle('searching',!!catalog.query);
  fillCatalog();
  $('#suggestions').scrollTop=0;
});
