// Exercise production HTML and its real Python handler. Only the host transport is substituted.
const {chromium}=require('playwright-core');
const {spawn}=require('node:child_process');
const {createInterface}=require('node:readline');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const work=path.resolve(__dirname,'../../..');
async function run(){
  const browser=await chromium.launch({channel:'msedge',headless:true});
  const proc=spawn(process.argv[2]||'python',['-B',path.join(__dirname,'renderer_backend.py')],{stdio:['pipe','pipe','inherit']});
  const page=await browser.newPage({viewport:{width:990,height:660},reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>{errors.push(e);console.error(e);});
  page.setDefaultTimeout(8000);
  const click=label=>page.getByRole('button',{name:label,exact:true}).first().click();
  const nav=async label=>{await click('导航');await click(label)};
  const read=()=>page.evaluate(()=>({config:state.config,revision:state.revision,manual:state.manual,paused:state.paused}));
  const settle=()=>page.waitForFunction(()=>!saving);
  const transport=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
  try{
    await page.exposeFunction('sendToEngine',async message=>{
      proc.stdin.write(JSON.stringify(message)+'\n');
      const reply=await transport.next();
      if(reply.done)throw Error('Backend exited');
      const result=JSON.parse(reply.value);
      if(result.error)console.log(message.op,result.error);
      return result;
    });
    await page.addInitScript(()=>{
      let receive;
      window.chrome.webview={
        addEventListener(_,fn){receive=fn;},
        async postMessage(message){
          if(typeof message==='object'&&message.op!=='shown')receive({data:await window.sendToEngine(message)});
        }
      };
    });
    await page.goto(pathToFileURL(path.join(work,'ff-live.html')).href+'?native=1');
    await page.locator('.quota').waitFor();
    assert.deepEqual((await read()).config.lists,[[],[],[],[]]);
    assert.equal(await page.locator('.balance strong').textContent(),'60');
    await click('暂停限制');
    await page.waitForFunction(()=>state.paused);
    const pause = page.locator('.pauseLine .digits');
    const initialSeconds=Number(await pause.getAttribute('data-time'));
    assert.ok(initialSeconds>=298 && initialSeconds<=300);
    await page.waitForFunction(initial=>Number(document.querySelector('.pauseLine .digits').dataset.time)===initial-1,initialSeconds);
    await click('恢复限制');
    await page.waitForFunction(()=>!state.paused);
    assert.equal(await pause.count(),0);
    await nav('名单');
    await page.locator('[data-i=entSites]').click();
    await click('添加条目');
    await page.locator('#findChoice').fill('B站');
    assert.equal(await page.locator('.suggestion:disabled').count(),0);
    await page.locator('.suggestion').filter({hasText:'哔哩哔哩'}).click();
    await page.locator('#findChoice').fill('');
    await page.locator('.suggestion').filter({hasText:'百度贴吧'}).click();
    await page.locator('.suggestion').filter({hasText:'知乎'}).click();
    await click('添加所选 3');
    await page.locator('#layer').waitFor({state:'hidden'});
    let data=await read();
    assert.deepEqual(data.config.lists[1].map(r=>r.name),['bilibili.com','tieba.baidu.com','zhihu.com']);
    await page.locator('[data-i=studySites]').click();
    await click('添加条目');
    await page.locator('.suggestion').filter({hasText:'知乎'}).waitFor({state:'attached'});
    assert.equal(await page.locator('.suggestion').filter({hasText:'知乎'}).isDisabled(),false);
    await page.locator('.suggestion').filter({hasText:'中国大学 MOOC'}).click();
    await click('添加所选 1');
    await page.locator('#layer').waitFor({state:'hidden'});
    assert.equal((await read()).config.lists[0][0].name,'icourse163.org');
    await click('软件');
    await page.locator('[data-action=list][data-i=apps]').click();
    await click('添加条目');
    await page.waitForFunction(()=>catalog.status!=='正在读取');
    const available=page.locator('.suggestion:enabled');
    const n=await available.count();
    if(n){
      const expected=await available.first().locator('small').textContent();
      await available.first().click();
      await click('添加所选 1');
      await page.locator('#layer').waitFor({state:'hidden'});
      assert.equal((await read()).config.lists[2][0].name,expected);
      assert.match(expected,/\.exe$/i);
    }else await click('取消');
    console.log('Website rules and desktop selection OK, selectable:',n);
    await nav('作息');
    await page.getByRole('switch',{name:'手动开启学习'}).click();
    await page.waitForFunction(()=>state.manual);
    await click('添加时段');
    await page.locator('[name=start]').fill('09:00');
    await page.locator('[name=end]').fill('09:30');
    await click('保存');
    await page.getByText('学习时段不能重叠').waitFor();
    await page.locator('[name=start]').fill('07:00');
    await page.locator('[name=end]').fill('08:00');
    await click('保存');
    await page.locator('#layer').waitFor({state:'hidden'});
    await nav('设置');
    assert.equal(await page.locator('#connection').textContent(),'扩展未连接');
    assert.equal(await page.locator('#pauseMinutes').inputValue(),'5');
    await page.locator('#pauseMinutes').fill('8');
    assert.deepEqual(await page.locator('#pages button').allTextContents(),['今日','作息','名单','记录','设置']);
    await page.locator('[name=daily]').fill('88');
    await page.locator('[name=studyApps][value=whitelist]+span').click();
    await click('保存设置');
    await page.getByText('软件白名单为空').waitFor();
    await click('添加软件');
    await click('手动输入');
    await page.locator('#editor input[name=name]').fill('Notes.exe');
    await click('保存');
    await page.locator('#layer').waitFor({state:'hidden'});
    assert.equal(await page.locator('[name=studyApps]:checked').inputValue(),'whitelist');
    assert.equal(await page.locator('[name=daily]').inputValue(),'88');
    await page.locator('[name=studyWeb][value=off]+span').click();
    await page.locator('[name=restWeb][value=blacklist]+span').click();
    await page.locator('[name=restApps][value=whitelist]+span').click();
    await click('添加扩展');
    assert.equal(await page.locator('#guideStatus').textContent(),'Edge 等待连接');
    await click('复制地址');
    await page.getByText('已复制',{exact:true}).waitFor();
    await click('Chrome');
    assert.equal(await page.locator('#guideStatus').textContent(),'Chrome 等待连接');
    await click('复制路径');
    await page.getByText('已复制',{exact:true}).waitFor();
    await click('完成');
    await page.evaluate(()=>bridge.postMessage({op:'poll'}));
    assert.equal(await page.locator('[name=daily]').inputValue(),'88');
    await click('保存设置');
    await settle();
    await click('返回首页');
    assert.equal(await page.locator('.specs').innerText().then(t=>t.includes('软件白名单')),true);
    for(const key of await page.evaluate(()=>themeNames)){
      await click('切换主题');
      await page.locator('[data-theme-id='+key+']').click();
      await settle();
      assert.equal((await read()).config.skin,key);
    }
    await page.evaluate(()=>bridge.postMessage({op:'reload',id:-1}));
    data=await read();
    assert.equal(data.config.pauseMinutes,8);
    assert.equal(data.config.daily,88);
    assert.deepEqual(['studyWeb','studyApps','restWeb','restApps'].map(k=>data.config[k]),
      ['off','whitelist','blacklist','whitelist']);
    assert.equal(data.config.lists[3][0].name,'Notes.exe');
    assert.equal(data.config.slots.length,4);
    assert.equal(data.config.skin,'sun');
    assert.equal(data.config.lists[1][0].name,'bilibili.com');
    assert.equal(data.manual,false);
    await nav('记录');
    await nav('今日');
    assert.deepEqual(errors,[]);
    console.log('All themes, schedule, state, validation and SQLite reopen OK');
  }catch(error){
    console.error(await page.evaluate(()=>({modal,selected:catalog?.selected.size,revision:state.revision,saving,queued:requests.size,page:state.page,list:state.list})));
    throw error;
  }finally{
    proc.stdin.end();
    await browser.close();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1});
