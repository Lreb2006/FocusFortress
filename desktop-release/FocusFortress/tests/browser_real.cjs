// Invoked by browser_real.py. No mocks for extension APIs, gate, native host or ledger.
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const {setTimeout:delay}=require("node:timers/promises");
const {chromium}=require("playwright-core");
const [root,channel,mode]=process.argv.slice(2);
const work=path.resolve(__dirname,"../..");
const ext=path.join(work,"dist","FocusFortress","extension");
const file=path.join(root,"FocusFortress","run.json");
const info=JSON.parse(fs.readFileSync(file,"utf8"));
const report=(...args)=>console.log(channel,...args);
async function call(op="state",fields={}){
  const r=await fetch(`http://127.0.0.1:${info.port}/api`,{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+info.admin},
    signal:AbortSignal.timeout(3500),body:JSON.stringify({op,history:true,...fields})
  });
  assert.equal(r.status,200);
  return r.json();
}
async function until(check,msg,ms=7000){
  const end=Date.now()+ms;
  do{
    const result=await check();
    if(result)return result;
    await delay(90);
  }while(Date.now()<end);
  throw Error(msg);
}
async function run(){
  assert.equal(path.dirname(root),work);
  const context=await chromium.launchPersistentContext(path.join(root,"profile"),{
    channel,headless:true,ignoreDefaultArgs:["--disable-extensions"],
    env:{...process.env,LOCALAPPDATA:root},
    args:["--enable-unsafe-extension-debugging","--no-first-run","--disable-sync"],
    viewport:{width:1280,height:720}
  });
  let worker, focusPage;
  const errors=[];
  try{
    const cdp=await context.browser().newBrowserCDPSession();
    const installed=await cdp.send("Extensions.loadUnpacked",{path:ext});
    assert.equal(installed.id,"hbghanafeinaihidmnhfbpiogcihhlal");
    worker=await until(()=>context.serviceWorkers().find(w=>w.url().includes(installed.id)),"No extension service worker");
    const browserName=channel==="msedge"?"edge":"chrome";
    await until(async()=>(await call()).webBrowsers.includes(browserName),"Missing browser installation confirmation");
    report("Connected before opening a website:",browserName);
    context.on("weberror",e=>{if(e.error().stack?.includes(installed.id))errors.push(e.error().message)});
    const html='<!doctype html><meta charset="utf-8"><title>Test</title><input value="保留的笔记"><div style="height:2400px">本地测试页</div>';
    // Only the fixtures are routed locally. In live mode Bilibili is loaded
    // over the network, not intercepted or replaced with the fixture.
    for(const pattern of ["https://*.test/**","https://ankiweb.net/**","https://**.ankiweb.net/**"]){
      await context.route(pattern,r=>r.fulfill({body:html,contentType:"text/html; charset=utf-8"}));
    }
    async function open(url){
      const p=await context.newPage();
      const access=await context.newCDPSession(p);
      await p.addInitScript(() => {
        const observer = new MutationObserver(events => {
          for (const ev of events) {
            for(const node of ev.addedNodes) {
              // The real gate attaches its closed shadow host directly below <html>.
              if (ev.target === document.documentElement && node.nodeName === "DIV" &&
                  !node.attributes.length && node.childNodes.length === 0) {
                window.firstCover = performance.now();
                observer.disconnect();
                return;
              }
            }
          }
        });
        observer.observe(document,{subtree:true,childList:true});
      });
      p.nodes=async()=> (await access.send("Accessibility.getFullAXTree")).nodes;
      p.gate=async()=> (await p.nodes()).find(n=>n.role?.value==="dialog" && n.name?.value===new URL(p.url()).hostname);
      p.hasText=async text=>(await p.nodes()).some(n=>n.name?.value===text);
      await p.bringToFront();
      focusPage=p;
      await p.goto(url,{waitUntil:"domcontentloaded",timeout:20000});
      return p;
    }
    async function capture(p,name){
      if(process.env.FF_EVIDENCE==="1")await p.screenshot({path:path.join(work,channel+"-"+name+".png"),timeout:4500});
    }
    if (process.env.FF_PAUSE_RESUME === "1") {
      assert.equal((await call()).config.pauseMinutes,5);
      await webModes({pauseMinutes:1,pauseUnlimited:true});
      const page=await open("https://fun.test/watch");
      await until(()=>page.gate(),"Expected a restricted tab before pausing");
      const unlimited=await call("pause",{value:true});
      assert.equal(unlimited.paused,true);
      assert.equal(unlimited.pauseUntil,null);
      await until(async()=>!await page.gate(),"Unlimited pause did not release the page");
      await page.locator("input").fill("手动恢复前输入");
      await call("pause",{value:false});
      await until(()=>page.gate(),"Manual resume did not restore the gate");
      assert.equal(await page.locator("input").inputValue(),"手动恢复前输入");
      report("Unlimited pause released the page; manual resume restored the gate");
      await webModes({pauseUnlimited:false});
      const started=Date.now();
      const pause=await call("pause",{value:true});
      assert.ok(pause.paused && pause.pauseUntil>=started+60000 && pause.pauseUntil<=Date.now()+60000);
      await until(async()=>!await page.gate(),"Pause did not release the page");
      await page.locator("input").fill("暂停期间输入");
      report("Stationary tab released, waiting for one-minute automatic resume");
      // Only the extension polls during the pause. No dashboard, reload or tab switch.
      await until(()=>page.gate(),"Automatic resume did not restore the gate",67000);
      assert.ok(Date.now()>=pause.pauseUntil,"Page blocked before the pause deadline");
      const resumed=await call();
      assert.equal(resumed.paused,false);
      assert.equal(resumed.pauseUntil,null);
      assert.equal(resumed.spent,0);
      assert.deepEqual(resumed.log,[]);
      assert.equal(await page.locator("input").inputValue(),"暂停期间输入");
      assert.deepEqual(errors,[]);
      report("Same page blocked after",Date.now()-started,"ms; no usage charged");
      await call("quit");
      return;
    }
    if (process.env.FF_RECOVER === "1") {
      await context.route("https://x.com/**",r=>r.fulfill({body:html,contentType:"text/html; charset=utf-8"}));
      await webModes({restWeb:"blacklist",restWait:15});
      await call("manual",{value:false});
      const feed=await open("https://x.com/home");
      for(const minutes of [10,5]){
        const digits=[];
        await until(async()=>{
          const nodes=await feed.nodes();
          const time=nodes.find(n=>n.role?.value==="timer")?.name?.value;
          if(time && digits.at(-1)!==time)digits.push(time);
          return nodes.some(n=>n.name?.value===minutes+" 分钟");
        },"Duration choices missing",22000);
        report("Wait digits",digits.join(" "));
        for(let i=1;i<digits.length;i++){
          assert.equal(Number(digits[i-1].slice(-2))-Number(digits[i].slice(-2)),1);
        }
        assert.ok(digits.length>=14);
        for(let i=0;i<(minutes===10?4:3);i++)await feed.keyboard.press("Tab");
        await feed.keyboard.press("Enter");
        const grant=await until(async()=>(await call()).pass,"Approval missing");
        assert.equal(grant.end-grant.start,minutes*60000);
        await until(async()=>!await feed.gate(),"Cover remained after grant");
        await feed.evaluate(()=>history.pushState({},"","/explore"));
        for(const seconds of [3,27]){
          await delay(Math.max(0,grant.start+seconds*1000-Date.now()));
          await worker.evaluate(()=>{globalThis.oldHost=native;native.disconnect()});
          await until(()=>worker.evaluate(()=>!!native && native!==oldHost && connected),"No reconnect",9000);
          await delay(1100);
          assert.deepEqual((await call()).pass,grant);
          assert.ok(!await feed.gate());
          report(minutes+" minute grant unchanged after reconnect at",seconds,"seconds");
        }
        await webModes({restWeb:"off"});
        assert.equal((await call()).pass,null);
        assert.equal((await call()).log.length,minutes===10?1:2);
        await webModes({restWeb:"blacklist"});
      }
      assert.deepEqual(errors,[]);
      await call("quit");
      return;
    }
    const study=await open("https://ankiweb.net/notes");
    await until(async()=>(await call()).webSeen,"Native connection missing");
    assert.ok(!await study.gate());
    assert.equal(await study.locator("input").inputValue(),"保留的笔记");
    report("Whitelisted host passes; extension connected to packaged host");
    const site=mode==="live"?"https://www.bilibili.com/":"https://fun.test/watch";
    const before=Date.now();
    const fun=await open(site);
    await until(()=>fun.gate(),"Study gate missing",18000);
    report("Visible gate on",new URL(fun.url()).hostname,"after",Date.now()-before,"ms from navigation");
    report("Browser timings in ms",await fun.evaluate(()=>({
      firstCover:Math.round(window.firstCover || 0),
      firstPaint:Math.round(performance.getEntriesByType("paint")[0]?.startTime||0),
      load:Math.round(performance.getEntriesByType("navigation")[0].loadEventEnd)
    })));
    await capture(fun,"wait");
    const full=process.env.FF_FULLWAIT==="1";
    if(full){
      const started=Date.now();
      for(let i=1;i<=4;i++){
        await delay(58000);
        const state=await call();
        assert.ok(!state.pass && !state.spent && await fun.gate());
        report("Continuous gate active, no usage after",Math.round((Date.now()-started)/1000),"s");
      }
      await delay(50000);
      await until(()=>fun.hasText("00:01"),"No last second for default wait",22000);
    }else await delay(1250);
    await study.bringToFront();
    await delay(2350);
    await fun.bringToFront();
    await until(()=>fun.hasText(full?"05:00":"00:03"),"Wait did not reset after switching tabs",2200);
    if(full){
      report("Default wait 00:01 reset to 05:00");
      if(process.env.FF_EVIDENCE==="1")await fun.screenshot({path:path.join(work,channel+"-reset.png"),timeout:4000});
    }
    await fun.keyboard.press("Escape");
    await until(()=>context.pages().length>=4 && context.pages().at(-1).url()==="about:blank","Esc did not cancel");
    assert.equal((await call()).spent,0);
    assert.ok(!fun.isClosed());
    report("Tab switch reset and Escape cancelled without charging");
    // A live page can keep loading media well beyond its grant. In that case
    // the extension must cover the document instead of closing a navigation.
    if(full){
      const current=await call();
      await call("configure",{revision:current.revision,config:{...current.config,studyWait:3}});
    }
    const fiveMinutes = process.env.FF_FIVE === "1";
    if (fiveMinutes) {
      assert.equal(mode, "local");
      await webModes({restWeb:"blacklist", restWait:15});
      await call("manual",{value:false});
    }
    await fun.bringToFront();
    await until(()=>fun.hasText(fiveMinutes ? "5 分钟" : "1 分钟"),"No duration choices",fiveMinutes ? 19000 : 6700);
    await capture(fun,"choose");
    assert.equal((await call()).pass,null);
    for (let i=0; i<(fiveMinutes ? 3 : 1); i++) await fun.keyboard.press("Tab");
    await fun.keyboard.press("Enter");
    const active=await until(async()=>(await call()).pass,"Web confirmation did not create a grant");
    assert.equal(active.name,mode==="live"?"bilibili.com":"fun.test");
    await until(async()=>!(await fun.gate()),"Grant recorded but the overlay was not removed",2200);
    if (fiveMinutes) {
      // Match an already open, single-page site during a restricted break.
      assert.equal(active.end-active.start,300000);
      await fun.evaluate(()=>history.pushState({}, "", "/feed"));
      report("5 minute grant on foreground tab, no reload or focus change");
      for (let minute=1; minute<=5; minute++) {
        await delay(Math.max(0,active.start+minute*60000-1500-Date.now()));
        assert.equal((await call()).pass?.ticket,active.ticket);
        assert.ok(!fun.isClosed() && !await fun.gate());
        report("Grant still valid at",Date.now()-active.start,"ms");
      }
      await until(()=>fun.isClosed(),"Foreground tab unrestricted after expiry");
      const result = await call();
      assert.equal(result.pass,null);
      assert.equal(result.spent,300000);
      assert.equal(result.log[0].ms,300000);
      assert.ok(!study.isClosed());
      report("Foreground expiry enforced after",Date.now()-active.start,"ms; billed 300000 ms");
      await call("quit");
      return;
    }
    const loading = mode === "live" && await fun.evaluate(()=>document.readyState !== "complete");
    if (!loading) await study.bringToFront();
    await delay(400);
    const natural=process.env.FF_NATURAL==="1";
    if(!natural)await call("end",{ticket:active.ticket});
    await until(async()=>fun.isClosed() || (loading && await fun.gate().catch(()=>false)),
      "Granted tab stayed open and unrestricted",natural?66000:7000);
    assert.ok(!study.isClosed() && !await study.gate());
    const used=await call();
    if(natural)assert.equal(used.spent,60000);
    else assert.ok(used.spent>=350 && used.spent<60000);
    report(natural?"Natural expiry":"Early end",fun.isClosed()?"closed only the permitted tab":"covered loading page","Charged ms:",used.spent);
    const other=await open("https://notes.test/hello");
    async function webModes(settings){
      const state=await call();
      await call("configure",{revision:state.revision,config:{...state.config,...settings}});
    }
    await delay(1200);
    assert.ok(!await other.gate(),"Blacklist affected an unlisted website");
    await webModes({studyWeb:"whitelist"});
    await until(()=>other.gate(),"Unknown site in study not blocked");
    await call("manual",{value:false});
    await until(async()=>!(await other.gate()),"Rest should release the notes page");
    assert.equal(await other.locator("input").inputValue(),"保留的笔记");
    report("Non-listed page rechecked, same form preserved on release");
    const last=await open("https://fun.test/finish");
    await delay(1200);
    assert.ok(!await last.gate(),"Default rest should be unrestricted");
    await call("manual",{value:true});
    await until(()=>last.gate(),"Already open site was not rechecked");
    await study.bringToFront();
    await delay(1200);
    assert.ok(!await study.gate(),"Whitelisted study site blocked");
    await last.bringToFront();
    await until(()=>last.gate(),"Missing whitelist gate");
    await call("manual",{value:false});
    await until(async()=>!(await last.gate()),"Waiting overlay survived the start of rest");
    await webModes({restWeb:"blacklist"});
    report("Blacklist, whitelist, default rest and already-open tab transitions passed");
    await until(()=>last.gate(),"Rest entertainment gate missing");
    const mediaStopped=await last.evaluate(async()=>{
      const video=document.createElement("video");
      video.muted=true;
      video.srcObject=document.createElement("canvas").captureStream(1);
      document.body.append(video);
      video.play().catch(()=>{});
      await new Promise(resolve=>setTimeout(resolve,250));
      return video.paused;
    });
    assert.ok(mediaStopped,"Video playback was not paused underneath gate");
    report("Video paused behind gate");
    await until(()=>last.hasText("1 分钟"),"Rest choices missing");
    await last.keyboard.press("Tab");
    await last.keyboard.press("Enter");
    const second = await until(async()=> (await call()).pass,"Missing second grant");
    await until(async()=>!await last.gate(),"Second grant still gated");
    // Drop only the test profile's native port. Do not reload or move focus.
    await worker.evaluate(()=>{globalThis.oldHost=native;native.disconnect()});
    await until(()=>worker.evaluate(()=>native && native!==oldHost && connected),
      "Native host did not recover",9000);
    assert.deepEqual((await call()).pass,second);
    assert.ok(!await last.gate(),"Reconnect restarted waiting");
    report("Native reconnect retained the original deadline and grant");
    await worker.evaluate(()=>[...pages.values()].find(p=>p.visible).port.disconnect());
    await delay(1500);
    assert.deepEqual((await call()).pass,second);
    assert.ok(!await last.gate());
    await webModes({restWeb:"whitelist"});
    await until(()=>last.hasText("1 分钟"),"Content port did not reconnect",8000);
    assert.equal((await call()).pass,null);
    report("Content port recovered and rule change revoked the grant");
    await call("quit");
    await until(async()=>!(await last.gate()) && !fs.existsSync(file),"Gate survived shutdown");
    await last.reload();
    await delay(1200);
    assert.ok(!await last.gate() && !fs.existsSync(file));
    assert.equal(await last.locator("input").inputValue(),"保留的笔记");
    assert.deepEqual(errors,[]);
    report("Rest gate and offline release passed; reload did not restart app");
  }catch(error){
    if(worker)report("Worker",await worker.evaluate(async()=>({
      windows:(await chrome.windows.getAll()).map(w=>[w.id,w.focused]),
      active:(await chrome.tabs.query({active:true})).map(t=>[t.id,t.status,new URL(t.url||"about:blank").hostname]),
      connection:typeof native==="object" && !!native,
      tracked:typeof pages==="object"?[...pages.values()].map(p=>[p.tab,p.state,p.visible,!!p.port]):[]
    })).catch(()=>null));
    if(focusPage && !focusPage.isClosed()){
      report("Document",await focusPage.evaluate(()=>[document.hidden,document.hasFocus(),document.readyState,location.hostname]));
      report("Dialogs",(await focusPage.nodes()).filter(n=>n.role?.value==="dialog").map(n=>n.name?.value));
      await focusPage.screenshot({path:path.join(work,channel+"-diagnostic.png"),timeout:3000}).catch(()=>{});
    }
    report("Extension errors",errors);
    throw error;
  }finally {await context.close()}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
