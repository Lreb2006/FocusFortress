// Optional DOM integration test: requires playwright-core + locally installed
// Chrome. Uses a fresh headless profile, an offline context and a mock port.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright-core");

test("Gate keeps forms and scroll, releases on disconnect, confirms and cancels explicitly", async () => {
  const browser = await chromium.launch({channel: process.env.FFCHANNEL || "chrome", headless: true});
  try {
    const context = await browser.newContext({offline: true, serviceWorkers: "block"});
    await context.route("**/*", route => route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: '<!doctype html><input value="笔记待保存"><div style="height:3000px"></div>'
    }));
    const page = await context.newPage();
    await page.goto("https://study.invalid/note");
    await page.evaluate(() => {
      scrollTo(0, 450);
      window.calls = [];
      window.chrome.runtime = {
        id: "mock",
        connect() {
          return {
            postMessage(value) { window.calls.push(value); },
            onMessage: {addListener(fn) {window.respond = fn;}},
            onDisconnect: {addListener(fn) {window.disconnect = fn;}}
          };
        }
      };
      // Capture our own shadow root in this isolated test only.
      const attach = Element.prototype.attachShadow;
      Element.prototype.attachShadow = function(init) {
        window.gate = attach.call(this, init);
        return window.gate;
      };
    });
    await page.addScriptTag({path: path.resolve(__dirname, "../extension/wait-art.js")});
    await page.evaluate(() => {
      const createEdge = window.ffCreateEdge;
      window.ffCreateEdge = (ctx, w, h, parent, skin, palette, waiting) => {
        const draw = createEdge(ctx, w, h, parent, skin, palette, waiting);
        window.trail = {skin, waiting, frames: 0};
        return (time, progress) => {
          draw(time, progress);
          window.trail.frames++;
        };
      };
    });
    await page.addScriptTag({path: path.resolve(__dirname, "../extension/gate.js")});
    assert.deepEqual(await page.evaluate(() => calls.at(-1)), {action: "focus", visible: true, hidden:false});
    const show = (state, extra = {}) => page.evaluate(message => window.respond(message), {
      state, host: "study.invalid", limit: 600, seconds: 300, remaining: 3600,
      study: true, ticket: "test", ...extra
    });
    const visible = () => page.evaluate(() => window.gate.host.isConnected);
    const last = () => page.evaluate(() => window.calls.at(-1));

    await show("wait");
    assert.equal(await page.evaluate(() => gate.querySelector(".clock").textContent), "05:00");
    assert.equal(await page.evaluate(() => gate.querySelector("main").dataset.skin), "obsidian");
    // Change skins without replacing the timer. Check the actual outer strip, not the ring or scene.
    for (const skin of ["obsidian", "sand", "sakura", "post", "fish", "court", "film",
                        "cd", "sun", "clay", "print", "book", "space"]) {
      await show("wait", {skin});
      await page.waitForFunction(name => window.trail?.skin === name && trail.waiting && trail.frames >= 2,
                                 skin, {timeout: 2500});
      assert.ok(await page.evaluate(() => {
        const canvas = gate.querySelector("canvas");
        const ctx = canvas.getContext("2d");
        const {width: w, height: h} = canvas;
        const strips = [[0, 0, w, 21], [0, h - 21, w, 21], [0, 0, 21, h], [w - 21, 0, 21, h]];
        return strips.some(rect => ctx.getImageData(...rect).data.some((value, i) => i % 4 === 3 && value > 30));
      }), skin);
    }
    await show("wait",{seconds:299,total:300,skin:"sun"});
    assert.deepEqual(await page.evaluate(()=>[
      getComputedStyle(gate.querySelector("section")).backgroundColor,
      getComputedStyle(gate.querySelector(".clock")).color,
      getComputedStyle(gate.querySelector(".scene")).display
    ]),["rgb(245, 248, 253)","rgb(23, 61, 144)","block"]);
    await show("wait", {seconds: 299, total: 300, skin: "sakura"});
    assert.deepEqual(await page.evaluate(() => {
      const clock = gate.querySelector(".clock");
      const canvas = gate.querySelector("canvas").getBoundingClientRect();
      const panel = gate.querySelector("section").getBoundingClientRect();
      return {
        skin: gate.querySelector("main").dataset.skin,
        clock: clock.textContent,
        label: clock.getAttribute("aria-label"),
        clipped: canvas.width > 0 && canvas.left >= panel.left && canvas.top >= panel.top &&
          canvas.right <= panel.right && canvas.bottom <= panel.bottom,
        buttons: [...gate.querySelectorAll("button")].map(button => button.textContent)
      };
    }), {skin: "sakura", clock: "04:59", label: "04:59", clipped: true, buttons: ["取消访问"]});
    // Delay a heartbeat for three seconds: all intervening digits must paint.
    await page.evaluate(()=>{
      const clock=gate.querySelector(".clock");
      window.ticks=[];
      new MutationObserver(()=>ticks.push(clock.getAttribute("aria-label")))
        .observe(clock,{attributes:true,attributeFilter:["aria-label"]});
      respond({state:"wait",host:location.hostname,seconds:12,total:15,
               deadline:Date.now()+12000,ticket:"test",study:true});
    });
    await page.waitForFunction(()=>ticks.includes("00:09"),null,{timeout:3450});
    assert.deepEqual(await page.evaluate(()=>ticks),["00:12","00:11","00:10","00:09"]);
    for (const [width, height] of [[1280, 720], [360, 640], [320, 480]]) {
      await page.setViewportSize({width, height});
      await show("choose");
      assert.equal(await page.evaluate(() => {
        const panel = gate.querySelector("main");
        return panel.scrollWidth <= panel.clientWidth && panel.clientWidth === innerWidth;
      }), true);
    }
    await page.keyboard.press("Enter");
    assert.equal((await last()).action, "focus");
    await page.evaluate(() => {
      const input = gate.querySelector("input");
      input.focus();
      input.value = "4";
    });
    // Changing theme and crossing a minute boundary must not lose the typed value.
    await show("choose", {limit: 599, skin: "sand"});
    assert.equal(await page.evaluate(() => gate.activeElement.value), "4");
    assert.equal(await page.evaluate(() => gate.activeElement.max), "9");
    await page.keyboard.press("Enter");
    assert.deepEqual(await last(), {action: "approve", seconds: 240});
    await show("allow");
    assert.equal(await visible(), false);
    assert.equal(await page.locator("input").inputValue(), "笔记待保存");
    assert.equal(await page.evaluate(() => scrollY), 450);

    await show("choose", {limit: 37, remaining: 37});
    await page.evaluate(() => gate.querySelector(".line button").click());
    assert.deepEqual(await last(), {action: "approve", seconds: 37});
    await show("busy", {current: "other.invalid"});
    await page.evaluate(() => gate.querySelector(".primary").click());
    assert.equal((await last()).action, "switch");
    await show("denied",{limit:0, remaining:60});
    assert.match(await page.evaluate(()=>gate.querySelector("p").textContent),/时段即将结束/);
    await show("denied",{limit:0, remaining:0});
    assert.match(await page.evaluate(() => gate.querySelector("p").textContent), /04:00/);
    await page.evaluate(() => window.disconnect());
    assert.equal(await visible(), false);

    await page.evaluate(() => window.focusFortressConnect());
    await show("wait");
    await page.keyboard.press("Escape");
    assert.equal((await last()).action, "cancel");
    await show("allow");
    assert.equal(page.url(), "https://study.invalid/note");
    assert.equal(await page.locator("input").inputValue(), "笔记待保存");
    assert.equal(await page.evaluate(() => scrollY), 450);
  } finally {
    await browser.close();
  }
});
