// node --test tests/extension.cjs
// No native host, registry entry, browser or external network is used.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");
const folder = path.resolve(__dirname, "../extension");
const source = fs.readFileSync(path.join(folder, "worker.js"), "utf8");
const manifest = require(path.join(folder, "manifest.json"));
const id = "hbghanafeinaihidmnhfbpiogcihhlal";
const url = "https://www.bilibili.com/video/BVexample?private=1#token";

function channel() {
  const handlers = [];
  return {
    addListener(fn) { handlers.push(fn); },
    async emit(...args) { await Promise.all(handlers.map(fn => fn(...args))); }
  };
}

function port(sender) {
  return {
    name: "gate", sender, onMessage: channel(), onDisconnect: channel(),
    messages: [], disconnected: false,
    postMessage(value) {
      if (this.disconnected) throw Error("disconnected");
      this.messages.push(value);
    },
    disconnect() { this.disconnected = true; }
  };
}

function simulation(userAgent = "Chrome/131") {
  const tab = {id: 42, windowId: 3, index: 1, active: true, status: "complete", url};
  const bridge = port();
  const removed = [];
  const created = [];
  const installed = [];
  const timers = new Map();
  let tick;
  let connections = 0;
  const runtime = {
    id, onStartup: channel(), onInstalled: channel(), onConnect: channel(),
    connectNative(name) {
      assert.equal(name, "com.focusfortress.bridge");
      bridge.disconnected = false;
      connections++;
      return bridge;
    }
  };
  const windows = {
    getLastFocused: async () => ({id: 3, focused: true}),
    WINDOW_ID_NONE: -1, onFocusChanged: channel()
  };
  const tabs = {
    query: async () => [tab], get: async () => ({...tab}),
    create: async options => {created.push(options);},
    remove: async target => { removed.push(target); },
    onActivated: channel(), onUpdated: channel(), onRemoved: channel(), onReplaced: channel()
  };
  const scripting = {executeScript: async request => installed.push(request)};
  vm.runInNewContext(source, {
    chrome: {tabs, runtime, scripting, windows}, URL, crypto, navigator:{userAgent},
    setInterval(fn, ms) { assert.equal(ms, 1000); tick = fn; },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(fn) { timers.delete(fn); }
  });

  async function activate() {
    await tabs.onActivated.emit();
    const gate = port({tab: {...tab}, frameId: 0, url: tab.url, id});
    await runtime.onConnect.emit(gate);
    await gate.onMessage.emit({action: "focus", visible: true});
    return gate;
  }

  async function reply(state, extra = {}, request = bridge.messages.at(-1)) {
    await bridge.onMessage.emit({
      id: request.id, state, online: true, ticket: "t1", entertainment: true,
      seconds: 60, limit: 600, remaining: 3000, study: true, ...extra
    });
  }

  return {activate, reply, tick, tabs, windows, bridge, runtime, installed, tab, created,
    removed, timers, requests: bridge.messages, count: () => connections};
}

test("Edge can confirm installation from its extensions page without requesting access", async () => {
  const env=simulation("Chrome/132 Safari/537.36 Edg/132.0.0.0");
  env.tab.url="edge://extensions/";
  await env.runtime.onInstalled.emit();
  assert.equal(env.requests.length,1);
  assert.equal(env.requests[0].op,"ping");
  assert.equal(env.requests[0].browser,"edge");
  assert.equal(env.requests[0].host,undefined);
  assert.equal(env.installed.length,0);
});

test("Fixed extension identity; skip loopback, local PDFs and privileged pages", async () => {
  const hex = crypto.createHash("sha256").update(Buffer.from(manifest.key, "base64")).digest("hex");
  assert.equal(hex.slice(0, 32).replace(/./g, c => String.fromCharCode(97 + parseInt(c, 16))), id);
  const env = simulation();
  for (const address of ["about:blank", "chrome://version/", "file:///D:/study.pdf",
    "https://localhost/", "http://127.1:5000", "http://[::1]/", "http://[::ffff:127.0.0.1]"]) {
    env.tab.url = address;
    await env.tabs.onActivated.emit();
  }
  assert.equal(env.installed.length, 0);
  assert.equal(env.requests.length, 0);
});

test("Only foreground requests include hostname; subframes excluded; switching resets waiting", async () => {
  const env = simulation();
  const child = port({tab: env.tab, frameId: 1, url, id});
  await env.runtime.onConnect.emit(child);
  assert.equal(child.disconnected, true);
  const gate = await env.activate();
  assert.equal(env.requests.length, 1);
  assert.equal(env.requests[0].host, "www.bilibili.com");
  assert.doesNotMatch(JSON.stringify(env.requests), /BVexample|private|token/);
  await env.reply("wait");
  assert.equal(gate.messages.at(-1).state, "wait");
  await env.windows.onFocusChanged.emit(-1);
  assert.equal(env.requests.at(-1).visible, false);
  env.tick();
  assert.equal(env.requests.length, 2);
  await env.windows.onFocusChanged.emit(3);
  await gate.onMessage.emit({action: "focus", visible: true});
  assert.equal(env.requests.at(-1).visible, true);
  assert.equal(env.count(), 1);
  await env.reply("choose");
  await gate.onMessage.emit({action: "approve", seconds: 180});
  assert.equal(env.requests.at(-1).ticket, "t1");
  assert.equal(env.requests.at(-1).seconds, 180);
  await env.reply("active");
  assert.equal(gate.messages.at(-1).state, "allow");
  await env.windows.onFocusChanged.emit(-1);
  env.tick();
  assert.equal(env.requests.at(-1).visible, false);
  await env.reply("close");
  assert.deepEqual(env.removed, [42]);
});

test("A tab still loading media rechecks its existing gate when reactivated", async () => {
  const env = simulation();
  const gate = await env.activate();
  await env.reply("wait");
  await gate.onMessage.emit({action:"focus",visible:false,hidden:true});
  env.tab.status = "loading";
  await env.tabs.onActivated.emit();
  assert.equal(gate.messages.at(-1).state, "check");
});

test("Only the granted entertainment tab can be closed; never close a new navigation", async () => {
  for (const scenario of ["bad ticket", "study page", "reclassified", "navigating", "pending", "not granted"]) {
    const env = simulation();
    await env.activate();
    await env.reply(scenario === "not granted" ? "wait" : "active", {entertainment: scenario !== "study page"});
    env.tick();
    if (scenario === "navigating") env.tab.url = "https://ankiweb.net/";
    if (scenario === "pending") env.tab.pendingUrl = "https://ankiweb.net/";
    await env.reply("close", {ticket: scenario === "bad ticket" ? "other" : "t1",
      entertainment: scenario !== "reclassified"});
    assert.deepEqual(env.removed, [], scenario);
  }
});

test("An active grant survives reload and host change; local navigation releases the ticket", async () => {
  const env = simulation();
  const first = await env.activate();
  await env.reply("active");
  await first.onDisconnect.emit();
  await env.activate();
  assert.equal(env.requests.at(-1).ticket, "t1");
  await env.reply("active");
  env.tab.url = "https://live.bilibili.com/";
  await env.tabs.onUpdated.emit(42, {url: env.tab.url}, env.tab);
  assert.equal(env.requests.at(-1).ticket, "t1");
  assert.equal(env.requests.at(-1).host, "live.bilibili.com");
  assert.equal(env.requests.at(-1).action, "poll");
  await env.reply("active");
  env.tab.url = "file:///D:/notes.pdf";
  await env.tabs.onUpdated.emit(42, {status: "complete"}, env.tab);
  assert.equal(env.requests.at(-1).action, "leave");
  assert.equal(env.requests.at(-1).ticket, "t1");
  assert.equal(env.count(), 1);
});

test("A bridge restart revalidates the same session and ignores stale replies", async () => {
  const env = simulation();
  const gate = await env.activate();
  await env.reply("active");
  env.tick();
  const stale = env.requests.at(-1);
  await env.bridge.onDisconnect.emit();
  assert.equal(gate.messages.at(-1).state, "allow");
  const [[retry, delay]] = env.timers;
  assert.equal(delay, 500);
  retry();
  assert.equal(env.count(), 2);
  assert.match(stale.session, /^[0-9a-f]{32}$/);
  assert.equal(env.requests.at(-1).session, stale.session);
  assert.equal(env.requests.at(-1).ticket, "t1");
  assert.equal(env.requests.at(-1).action, "poll");
  await env.reply("wait", {ticket:"new"});
  await env.reply("close", {}, stale);
  assert.equal(gate.messages.at(-1).state, "wait");
  assert.deepEqual(env.removed, []);
});

test("Recovery stops on backgrounding or repeated native host failure", async () => {
  for (const hidden of [true, false]) {
    const env = simulation();
    const gate = await env.activate();
    await env.reply("wait");
    await env.bridge.onDisconnect.emit();
    if (hidden) await env.windows.onFocusChanged.emit(-1);
    for (let i=0; i<6 && env.timers.size; i++) {
      const [retry] = env.timers.keys();
      env.timers.delete(retry);
      retry();
      if (gate.messages.at(-1).state !== "check") break;
      await gate.onMessage.emit({action:"focus", visible:true});
      await env.bridge.onDisconnect.emit();
    }
    assert.equal(env.count(), hidden ? 1 : 5);
    assert.equal(env.timers.size, 0);
  }
});

test("Native error, timeout or late reply fails open; cancel belongs only to the document", async () => {
  for (const action of ["disconnect", "timeout", "offline", "cancel"]) {
    const env = simulation();
    const gate = await env.activate();
    await env.reply("wait");
    env.tick();
    if (action === "disconnect") await env.bridge.onDisconnect.emit();
    if (action === "timeout") [...env.timers.keys()][0]();
    if (action === "offline") await env.reply("offline", {online: false});
    if (action === "cancel") {
      await gate.onMessage.emit({action: "cancel"});
      assert.equal(env.requests.at(-1).action, "cancel");
      assert.equal(gate.messages.at(-1).state, "allow");
      assert.equal(env.created[0].url, "about:blank");
      assert.equal(env.created[0].index, 2);
      assert.equal(env.tab.url, url);
    } else {
      await env.reply("choose");
      assert.equal(gate.messages.at(-1).state, "allow");
      for (let elapsed = 0; elapsed < 120; elapsed++) env.tick();
      assert.equal(env.count(), 1);
      assert.equal(env.requests.length, 2);
      await env.windows.onFocusChanged.emit(-1);
      await env.windows.onFocusChanged.emit(3);
      await gate.onMessage.emit({action: "focus", visible: true});
      assert.equal(env.count(), 2);
    }
    assert.deepEqual(env.removed, []);
  }
});
