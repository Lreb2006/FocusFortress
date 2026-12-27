// Render the production panel with isolated snapshots. No desktop configuration is read.
const assert = require('node:assert/strict');
const {chromium} = require('playwright-core');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const root = path.resolve(__dirname, '../../..');

async function run(){
  const browser = await chromium.launch({channel:'msedge',headless:true});
  const errors = [];
  try {
    const page = await browser.newPage({viewport:{width:990,height:660},reducedMotion:'reduce'});
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => {errors.push(error.message); console.log(error.message)});
    await page.addInitScript(()=>{
      window.chrome.webview={
        addEventListener(_,listener){ window.pushSnapshot=data=>listener({data:{event:'state',data}}); },
        postMessage(message){ window.lastOp=message.op; }
      };
    });
    await page.goto(pathToFileURL(path.join(root,'ff-live.html')).href+'?native=1');
    const sample = async (skin,study=true)=>page.evaluate(({skin,study})=>{
      const sites=names=>names.map(name=>({name,sub:true}));
      const config={
        skin,lists:[sites(['notion.so','ankiweb.net']),sites(['bilibili.com','douyin.com','tieba.baidu.com','zhihu.com']),
                    sites(['Steam','哔哩哔哩','Discord']),[]],
        daily:60,studyMax:10,studyWait:300,restMax:20,restWait:15,pauseMinutes:5,pauseUnlimited:false,
        studyWeb:'blacklist',studyApps:'blacklist',restWeb:'off',restApps:'off',
        slots:[['08:30','12:00'],['14:00','17:30'],['19:00','22:30']].map(([start,end])=>({start,end,enabled:true}))
      };
      pushSnapshot({config,study,revision:(state.revision||0)+1,remaining:2520,spent:1080000,
                    limit:600,paused:false,manual:false,webSeen:true,webBrowsers:['edge'],log:[]});
    },{skin,study});
    const nav=async label=>{
      await page.locator('#menuButton').click();
      await page.locator('#pages button').getByText(label,{exact:true}).click();
    };
    async function screenshot(name){
      if(process.env.FF_EVIDENCE==='1'){
        await page.screenshot({path:path.resolve(root,'desktop-release',name+'.png')});
      }
    }
    await sample('sun',false);
    assert.equal(await page.locator('[data-action=apply]').count(),0);
    await sample('sun');
    await page.locator('[data-action=apply]').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const checkResult = phase=>page.evaluate(phase=>{
      pushSnapshot({revision:state.revision,update:{current:'2.4.1',phase}});
    },phase);
    await checkResult('current');
    await nav('设置');
    const check=page.getByRole('button',{name:'检查更新',exact:true});
    await check.click();
    assert.equal(await page.evaluate(()=>lastOp),'checkUpdate');
    await page.getByText('正在检查更新',{exact:true}).waitFor();
    await checkResult('error');
    await page.getByRole('button',{name:'重试'}).click();
    await page.getByText('正在检查更新',{exact:true}).waitFor();
    await checkResult('current');
    await page.getByText('已是最新版本',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await check.click();
    await page.keyboard.press('Escape');
    await checkResult('current');
    assert.ok(await page.locator('#layer').isHidden());
    await page.locator('#homeMark').click();
    const update = (phase, busy=false)=>page.evaluate(({phase,busy})=>{
      pushSnapshot({revision:state.revision,updateBusy:busy,update:{
        current:'2.3.1',version:'2.4.0',size:22558208,phase,percent:37,
        changes:['首次使用时，网站和软件的四份名单均为空。','支持在程序内下载并安装新版本。']
      }});
    },{phase,busy});
    await update('available',true);
    assert.ok(await page.locator('#layer.update').isHidden());
    await update('available');
    await page.getByText('发现新版本 2.4.0').waitFor();
    await screenshot('update');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>lastOp),'dismissUpdate');
    await update('available');
    assert.ok(await page.locator('#layer.update').isHidden());
    await nav('设置');
    await page.getByText('查看更新',{exact:true}).click();
    await page.getByText('下载更新',{exact:true}).click();
    assert.equal(await page.evaluate(()=>lastOp),'downloadUpdate');
    await update('downloading');
    assert.equal(await page.locator('#updateProgress').evaluate(el=>el.value),37);
    await update('ready',true);
    const install=page.getByText('安装并重启',{exact:true});
    assert.ok(await install.isDisabled());
    await update('ready');
    await install.click();
    assert.equal(await page.evaluate(()=>lastOp),'installUpdate');
    await page.keyboard.press('Escape');
    await page.locator('#homeMark').click();
    await page.evaluate(()=>{state.update=null;});
    await sample('sun');
    await screenshot('dashboard');
    await page.evaluate(()=>pushSnapshot({revision:state.revision,paused:true,pauseUntil:Date.now()+300000}));
    await page.getByRole('button',{name:'恢复限制'}).waitFor();
    await screenshot('paused');
    await sample('sun');
    for(const label of ['作息','名单','记录','设置']){
      await nav(label);
      if(label==='名单')await screenshot('lists');
      if(label==='设置')await screenshot('modes');
      await page.locator('#homeMark').click();
      assert.equal(await page.evaluate(()=>state.page),'今日');
    }
    await nav('设置');
    const help=page.locator('.help').first();
    await help.hover();
    await page.locator('#hint').waitFor();
    await screenshot('hint');
    await page.mouse.move(1,1);
    await page.locator('#hint').waitFor({state:'hidden'});
    await help.focus();
    await page.locator('#hint').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>state.page),'设置');
    await help.click();
    await page.locator('#hint').waitFor();
    for(const [width,height] of [[740,520],[990,660],[1440,900]]){
      await page.setViewportSize({width,height});
      for(const skin of await page.evaluate(()=>themeNames)){
        await sample(skin);
        const result=await page.evaluate(()=>{
          const fits=el=>{
            const r=el.getBoundingClientRect();
            return r.left>=0 && r.right<=innerWidth && r.top>=0 && r.bottom<=innerHeight;
          };
          const last=$$('.help').at(-1);
          last.blur();
          last.focus();
          return {
            groups:$$('.segments input:checked').length,
            pauseSwitch:$('#pauseUnlimited').clientWidth>0 && fits($('#pauseUnlimited')),
            logo:$('#homeMark').clientWidth>0 && fits($('#homeMark')),
            hint:!$('#hint').hidden && fits($('#hint')),
            rows:$$('.settingRow').every(el=>el.scrollWidth<=el.clientWidth+1),
            form:$('#main').scrollWidth<=$('#main').clientWidth+1,
            skin:document.documentElement.dataset.theme
          };
        });
        assert.deepEqual(result,{groups:4,pauseSwitch:true,logo:true,hint:true,rows:true,form:true,skin},skin+' '+width);
        if(skin==='obsidian' && width===740)await screenshot('small');
      }
      console.log('All themes:',width,height);
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
