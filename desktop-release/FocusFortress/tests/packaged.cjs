// Test the packaged app and native host. No registry writes, real
// profiles, monitor thread or menu items are needed. Run after build.py.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { once } = require("node:events");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const work = path.resolve(__dirname, "../..");
const install = path.join(work, "dist", "FocusFortress");
const origin = "chrome-extension://hbghanafeinaihidmnhfbpiogcihhlal/";

async function waitFor(check, timeout = 12000) {
  const until = Date.now() + timeout;
  do {
    if (await check()) return;
    await delay(100);
  } while (Date.now() < until);
  throw Error("Timed out: " + check.toString());
}

function exchange(proc, msg) {
  const body = Buffer.from(JSON.stringify(msg));
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length);
  return new Promise((resolve, reject) => {
    let data = Buffer.alloc(0);
    const timer = setTimeout(()=>reject(Error("Bridge timeout")),5000);
    function receive(chunk) {
      data = Buffer.concat([data,chunk]);
      if(data.length < 4 || data.length < data.readUInt32LE()+4)return;
      clearTimeout(timer);
      proc.stdout.off("data", receive);
      resolve(JSON.parse(data.subarray(4)));
    }
    proc.stdout.on("data", receive);
    proc.stdin.write(Buffer.concat([header,body]));
  });
}

test("Isolated app, packaged GUI resources, no web dashboard and binary bridge", {timeout:60000}, async t => {
  const scratch = fs.mkdtempSync(path.join(work,"isolated-"));
  const folder = path.join(scratch, "FocusFortress");
  const descriptor = path.join(folder, "run.json");
  const log = path.join(folder,"errors.log");
  const children = [];
  function start(name, args, env=process.env) {
    const proc = spawn(path.join(install,name),args,{windowsHide:true,env});
    children.push(proc);
    return proc;
  }
  let info, gui;
  async function call(op, fields={}, key="admin", expected=200){
    const response = await fetch(`http://127.0.0.1:${info.port}/api`,{
      method: "POST", signal: AbortSignal.timeout(3000),
      headers: {"Content-Type":"application/json", Authorization:"Bearer "+info[key]},
      body: JSON.stringify({op,...fields})
    });
    assert.equal(response.status,expected);
    return response.json();
  }
  async function boot(){
    gui=start("FocusFortress.exe", ["--headless","--check-gui","--data-dir",folder]);
    await waitFor(()=>fs.existsSync(descriptor) || gui.exitCode!==null);
    assert.equal(gui.exitCode,null);
    info=JSON.parse(fs.readFileSync(descriptor,"utf8"));
    await delay(550);
    assert.equal(gui.exitCode,null);
    return call("state",{history:true});
  }
  t.after(async () => {
    if (fs.existsSync(log) && fs.statSync(log).size)console.error(fs.readFileSync(log,"utf8").slice(-2000));
    if(info && gui?.exitCode===null)await call("quit").catch(()=>{});
    for(const proc of children){
      if(proc.exitCode===null){
        await waitFor(()=>proc.exitCode!==null,3000).catch(()=>proc.kill());
      }
    }
    if (path.dirname(scratch)===work && path.basename(scratch).startsWith("isolated-")) {
      fs.rmSync(scratch,{recursive:true,maxRetries:8,retryDelay:150});
    }
  });
  const initial = await boot();
  assert.deepEqual(initial.config.lists,[[],[],[],[]],"Release must never seed test rules");
  assert.equal(initial.remaining,3600);
  assert.equal(initial.config.restWeb,"off");
  assert.equal(initial.config.restApps,"off");
  await call("state",{},"absent",403);
  await call("quit",{},"bridge",400);
  await call("configure",{revision:initial.revision,config:{...initial.config,slots:[]}});
  await call("configure",{revision:initial.revision,config:initial.config},"admin",400);
  const hostEnv={...process.env, LOCALAPPDATA:scratch};
  const host=start("Bridge.exe",[origin],hostEnv);
  const hello=await exchange(host,{op:"ping",browser:"edge"});
  assert.equal(hello.online,true);
  assert.deepEqual((await call("state")).webBrowsers,["edge"]);
  const other=start("Bridge.exe",[origin],hostEnv);
  await exchange(other,{op:"ping",browser:"chrome"});
  assert.deepEqual((await call("state")).webBrowsers,["chrome","edge"]);
  other.stdin.end();
  await waitFor(()=>other.exitCode===0);
  assert.deepEqual((await call("state")).webBrowsers,["edge"]);
  let count=0;
  const send=(action, ticket="", seconds=0, tab=42)=>exchange(host,{
    id:++count, op:"web",tab,host:"www.bilibili.com",visible:true,action,ticket,seconds
  });
  const panel=await fetch("http://127.0.0.1:"+info.port+"/");
  assert.equal(panel.status,404);
  const state=await call("state");
  assert.equal((await send("poll")).state,"allow");
  await call("manual",{value:true});
  assert.equal((await send("poll")).state,"allow");
  await call("manual",{value:false});
  const lists=[[],[{name:"bilibili.com",sub:true}],[],[]];
  await call("configure",{revision:state.revision,config:{...state.config,lists,restWeb:"blacklist",restWait:1,daily:72}});
  const wait=await send("poll");
  assert.equal(wait.state,"wait");
  await delay(1150);
  assert.equal((await send("poll",wait.ticket)).state,"choose");
  assert.equal((await send("approve",wait.ticket,60)).state,"active");
  assert.equal((await send("poll","",0,43)).state,"busy");
  await delay(150);
  await call("end",{ticket:wait.ticket});
  assert.equal((await send("poll",wait.ticket)).state,"close");
  const before=await call("state",{history:true});
  assert.equal(before.log.length,1);
  assert.ok(before.spent>0 && before.spent<60000);
  assert.equal(before.log[0].ms,before.spent);
  await call("quit");
  await waitFor(()=>gui.exitCode===0 && host.exitCode===0);
  assert.ok(!fs.existsSync(descriptor));
  const offline=start("Bridge.exe",[origin],hostEnv);
  assert.equal((await once(offline,"exit"))[0],0);
  assert.ok(!fs.existsSync(descriptor));
  const reloaded=await boot();
  assert.equal(reloaded.spent,before.spent);
  assert.equal(reloaded.config.daily,72);
  assert.deepEqual(reloaded.config.lists,lists);
  assert.equal(reloaded.pass,null);
  await call("quit");
  await waitFor(()=>gui.exitCode===0);
  assert.equal(fs.statSync(log).size,0);
});
