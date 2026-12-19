// Runs in the extension's isolated world. No page text, fields or history are read.
(() => {
  if (window !== window.top || !/^https?:$/.test(location.protocol) ||
      /^(?:127\.|localhost$|.*\.localhost$|\[::1\]$|\[::ffff:7f[0-9a-f]{2}:)/.test(location.hostname)) return;
  if (globalThis.focusFortressConnect) return globalThis.focusFortressConnect();

  // Same order as the 13 desktop scenes rendered into scenes.webp (336 × 196 each).
  // page, surface, text, accent, particles, secondary
  const themes = {
    obsidian: ["#050507", "#0e0f14", "#f4f4f8", "#2dd4bf", "#10b981", "#a78bfa"],
    sand:     ["#ede0c4", "#f9f0db", "#43311e", "#93601e", "#bd8939", "#efd091"],
    sakura:   ["#f6e7e6", "#fffaf6", "#482237", "#bc365d", "#df728c", "#f7b9c7"],
    cd:       ["#dae0e5", "#f0f1f3", "#182036", "#4253b8", "#586cd8", "#9c77bb"],
    court:    ["#dbdfbc", "#fff2d7", "#173d39", "#bd3917", "#eb6c31", "#207565"],
    film:     ["#100f0d", "#211e1b", "#fff6da", "#ffab36", "#ed751e", "#ffcb76"],
    print:    ["#edeadf", "#fcf9ed", "#222222", "#0064a7", "#017bba", "#ee472d"],
    fish:     ["#040f18", "#0b1c29", "#effcfb", "#70dfeb", "#21c5e3", "#b9a9ec"],
    post:     ["#e6dcc7", "#fff8e8", "#223b62", "#b43a2a", "#b43a2a", "#41648e"],
    book:     ["#e4eaf2", "#fffbf1", "#202e69", "#314eb7", "#354cba", "#ef8a54"],
    space:    ["#050610", "#0c1020", "#f6f4ee", "#f9c961", "#ecb647", "#98bbfb"],
    clay:     ["#f3d7bc", "#fff5e4", "#452d29", "#bd4325", "#db6940", "#f6b536"],
    sun:      ["#dae5f9", "#f5f8fd", "#173d90", "#bd5010", "#ef7520", "#3166dd"]
  };
  const skins = Object.keys(themes);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  const css = new CSSStyleSheet();
  css.replaceSync(`
    :host { all:initial !important; position:fixed !important; inset:0 !important;
      z-index:2147483647 !important; pointer-events:none !important; }
    * { box-sizing:border-box }
    main {
      --rule:color-mix(in srgb,var(--ink) 18%,transparent);
      --muted:color-mix(in srgb,var(--ink) 75%,var(--surface));
      --spring:cubic-bezier(.2,1.45,.4,1); --radius:24px; --onAccent:#fff;
      position:fixed; inset:0; background:var(--page); color:var(--ink); color-scheme:light;
      font:400 16px/1.5 "DM Sans", "Segoe UI", "Microsoft Yahei", sans-serif; direction:ltr;
      pointer-events:auto; display:flex; flex-direction:column; outline:none;
      padding:12px; overflow:auto; overscroll-behavior:contain;
      animation:release 4s steps(1,end) forwards;
    }
    /* If the extension is disabled mid-prompt Chromium may destroy the script
       context before it can run cleanup. CSS still releases the page. */
    @keyframes release { to {visibility:hidden;pointer-events:none} }
    @keyframes pop { from {opacity:0; transform:translateY(8px) scale(.94)} }
    section {
      --pad:clamp(17px,5vw,27px); position:relative; overflow:hidden; flex:none;
      width:min(100%,490px); margin:auto; padding:var(--pad); background:var(--surface);
      border:1px solid var(--rule); border-radius:min(20px,var(--radius));
      display:grid; grid-template-columns:minmax(0,1fr); gap:18px;
    }
    header,.readout,.line,form,p { display:flex; align-items:center; gap:10px }
    header { font-size:15px; color:var(--accent); font-weight:650; min-height:24px }
    .readout { justify-content:space-between; min-height:74px }
    h1 { margin:0; font-size:clamp(22px,4vw,27px); font-weight:700; line-height:1.2; overflow-wrap:anywhere }
    .scene { flex:none; width:39%; aspect-ratio:336/196; overflow:hidden }
    img { display:block; width:100%; transform:translateY(var(--offset)) }
    .line,form,p { flex-wrap:wrap }
    .line button { flex:1 0 auto; animation:pop .4s var(--spring) var(--delay) backwards }
    form { margin-top:20px }
    p { margin:0; justify-content:space-between; color:var(--muted); font-size:14px; overflow-wrap:anywhere }
    button,input {
      appearance:none; color:inherit; font:inherit; min-height:44px; padding:0 15px;
      border:1px solid var(--rule); border-radius:var(--radius); background:transparent;
    }
    input { width:100px; border-radius:min(9px,var(--radius)); font-variant-numeric:tabular-nums; text-align:center }
    input::placeholder { color:var(--muted) }
    button { cursor:pointer; font-size:15px; font-weight:600; transition:transform .25s var(--spring),background .16s,color .16s }
    button:hover { transform:translateY(-2px) }
    button:active { transform:scale(.95) }
    .line button,.primary { color:var(--onAccent); background:var(--accent); border-color:transparent }
    form button { margin-left:auto }
    .back { position:absolute; top:calc(var(--pad) - 10px); right:calc(var(--pad) - 10px); padding:0 10px; border:0; color:var(--muted) }
    .back:hover { color:var(--accent) }
    button:focus-visible,input:focus-visible { outline:2px solid var(--accent); outline-offset:3px }
    [data-skin=obsidian],[data-skin=fish],[data-skin=space],[data-skin=film] { --onAccent:#10181b; color-scheme:dark }
    [data-skin=sand] { --radius:8px }
    [data-skin=sakura] section { border-radius:6px 34px }
    [data-skin=cd] section { border:3px double #a7b0c8; border-radius:8px }
    [data-skin=court],[data-skin=film],[data-skin=print],[data-skin=post],[data-skin=book] { --radius:4px }
    [data-skin=court] section { border:3px solid var(--ink) }
    [data-skin=film] section { border-block:3px dashed var(--accent) }
    [data-skin=print] section { box-shadow:-3px -2px #eb4530,3px 2px #058cc9 }
    [data-skin=book] section { box-shadow:4px 4px #fffbf1,5px 5px #5269a9,9px 9px #fffbf1,10px 10px #5269a9 }
    [data-skin=post] section:before,[data-skin=post] section:after {
      content:""; position:absolute; left:0; width:100%; height:6px;
      background:repeating-linear-gradient(-45deg,#234b7b 0 17px,transparent 17px 26px,#b6422d 26px 43px,transparent 43px 52px)
    }
    [data-skin=post] section:after { bottom:0 }
    [data-skin=clay] .line button { border-radius:30px 27px 20px 24px; box-shadow:inset 1px 3px 4px #ff9b73,inset -1px -5px 4px #9c2f16 }
    main.wait section {
      width:min(100%,456px,max(242px,calc(100dvh - 104px)));
      background:var(--surface); color:var(--ink); border:1px solid var(--rule);
      padding:0 0 26px; gap:0; justify-items:center; text-align:center;
    }
    .wait header,.wait .controls,.wait p { display:none }
    .wait .readout {
      width:100%; aspect-ratio:1; flex-direction:column; justify-content:center; gap:5px; container-type:inline-size;
    }
    .wait .scene { order:-1; width:30% }
    .wait h1 { color:var(--muted); font-size:clamp(13px,4cqi,17px); font-weight:550; max-width:44%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
    .clock { display:flex; font:700 min(13cqi,60px)/1.08 "DM Sans","Segoe UI",sans-serif; font-variant-numeric:tabular-nums }
    .clock span { overflow:hidden }
    .clock i { display:block; position:relative; font-style:normal }
    .clock i:before { content:attr(data-prev); position:absolute; top:100%; left:0 }
    .wait .back { position:relative; inset:auto; padding:0 30px; color:var(--surface); border:0; border-radius:var(--radius); background:var(--ink) }
    .wait .back:hover { background:var(--accent); color:var(--onAccent) }
    canvas { position:absolute; inset:0; width:100%; height:100%; pointer-events:none }
    [hidden] { display:none }
    @media (max-width:380px) {
      form { gap:6px }
      input { width:84px; padding:0 5px }
      button { padding:0 12px }
    }
    @media (max-height:480px) { section {gap:10px} form {margin-top:10px} }
    @media (prefers-reduced-motion:reduce) { button {transition:none} .line button {animation:none} }
  `);

  let port = null;
  let overlay = null;
  let timer = 0;
  let digitTimer = 0;
  let reconnectTimer = 0;
  let reconnectDelay = 500;
  let sending = false;
  const visible = () => !document.hidden && document.hasFocus() && !document.prerendering;
  const duration = seconds => [Math.floor(seconds / 60), seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");

  function span(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return [minutes ? minutes + " 分钟" : "", rest || !minutes ? rest + " 秒" : ""]
      .filter(Boolean).join(" ");
  }

  function clear() {
    clearTimeout(timer);
    clearTimeout(digitTimer);
    if (overlay) {
      cancelAnimationFrame(overlay.frame);
      overlay.host.remove();
    }
    overlay = null;
    sending = false;
  }

  function post(message) {
    try {
      port?.postMessage(message);
    } catch {
      lostPort();
    }
  }

  function focus() {
    const active = visible();
    if (document.hidden) clear();
    if (active && !port) return connect();
    post({action: "focus", visible: active, hidden: document.hidden});
  }

  function submit(action, seconds) {
    if (!overlay || !visible() || !port || sending) return;
    sending = true;
    post({action, seconds});
  }

  function add(parent, tag, text = "", className = "") {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    parent.append(node);
    return node;
  }

  function button(parent, label, run, style = "") {
    const node = add(parent, "button", label, style);
    node.type = "button";
    node.addEventListener("click", run);
    return node;
  }

  function pauseMedia(media) {
    if (media instanceof HTMLMediaElement && !media.paused) media.pause();
  }

  function applyTheme(requested) {
    const {main, scene} = overlay;
    const skin = skins.includes(requested) ? requested : "obsidian";
    if (skin === main.dataset.skin) return;
    main.dataset.skin = skin;
    ["page", "surface", "ink", "accent"].forEach((key, i) => {
      main.style.setProperty("--" + key, themes[skin][i]);
    });
    scene.style.setProperty("--offset", -100 * skins.indexOf(skin) / skins.length + "%");
  }

  function roll(seconds) {
    const {clock} = overlay;
    const text = duration(seconds);
    const before = clock.getAttribute("aria-label") || "";
    if (text === before) return;
    clock.setAttribute("aria-label", text);
    if (before.length !== text.length) {
      clock.replaceChildren();
      for (const value of text) {
        const digit = add(clock, "span");
        digit.setAttribute("aria-hidden", "true");
        add(digit, "i", value);
      }
      return;
    }
    [...clock.children].forEach((box, i) => {
      if (before[i] === text[i]) return;
      const digit = box.firstChild;
      digit.dataset.prev = before[i];
      digit.textContent = text[i];
      if (!reduced.matches) {
        digit.animate([{transform:"translateY(-100%)"}, {transform:"none"}],
          {duration:320, easing:"cubic-bezier(.2,.75,.2,1)"});
      }
    });
  }

  // Network polls validate access. Paint each digit at its own second boundary,
  // even when two replies arrive together or a poll runs late.
  function tickDigits() {
    clearTimeout(digitTimer);
    const ms = Math.max(0, overlay.deadline - Date.now());
    const seconds = Math.ceil(ms / 1000);
    roll(seconds);
    overlay.progress = 1 - ms / (1000 * overlay.total);
    if (ms > 0) digitTimer = setTimeout(tickDigits, ms - (seconds - 1) * 1000);
  }

  function animateWait(panel) {
    const {canvas} = panel;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const start = performance.now();
    let last = -Infinity;
    let drawEdge, edgeSkin, palette;
    function frame(now) {
      if (panel !== overlay || canvas.hidden || !canvas.isConnected) return;
      panel.frame = reduced.matches ? 0 : requestAnimationFrame(frame);
      if (now - last < 33) return;
      last = now;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const scale = Math.min(devicePixelRatio, 1.6);
      const w = Math.ceil(width * scale), h = Math.ceil(height * scale);
      const skin = panel.main.dataset.skin;
      const resized = canvas.width !== w || canvas.height !== h;
      if (resized) {
        canvas.width = w;
        canvas.height = h;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
      }
      const t = reduced.matches ? 0 : (now - start) / 1000;
      if (resized || skin !== edgeSkin) {
        edgeSkin = skin;
        palette = themes[skin].slice(1);
        drawEdge = ffCreateEdge(ctx, width, height, panel.section, skin, palette, true);
      }
      ctx.clearRect(0, 0, width, height);
      ffDrawBreath(ctx, width, skin, palette, t, panel.progress);
      drawEdge(t, panel.progress);
    }
    frame(start);
  }

  function makeOverlay() {
    for (const media of document.querySelectorAll("audio,video")) pauseMedia(media);
    const host = document.createElement("div");
    const shadow = host.attachShadow({mode: "closed"});
    shadow.adoptedStyleSheets = [css];
    const main = add(shadow, "main");
    main.tabIndex = -1;
    main.setAttribute("role", "dialog");
    main.setAttribute("aria-modal", "true");
    main.setAttribute("aria-labelledby", "target");
    const section = add(main, "section");
    const canvas = add(section, "canvas");
    canvas.setAttribute("aria-hidden", "true");
    const mode = add(section, "header");
    const readout = add(section, "div", "", "readout");
    const clock = add(readout, "div", "", "clock");
    clock.setAttribute("role", "timer");
    const title = add(readout, "h1");
    title.id = "target";
    const scene = add(readout, "span", "", "scene");
    const image = add(scene, "img");
    image.alt = "";
    image.onerror = () => { scene.hidden = true; };
    if (chrome.runtime.getURL) image.src = chrome.runtime.getURL("scenes.webp");
    const controls = add(section, "div", "", "controls");
    const note = add(section, "p");
    button(section, "取消访问", () => submit("cancel"), "back");
    document.documentElement.append(host);
    return {host, shadow, main, section, mode, canvas, title, scene, clock, note, controls};
  }

  function choices(parent) {
    const row = add(parent, "div", "", "line");
    const presets = [60, 180, 300, 600, 1200];
    const buttons = presets.map(value => {
      const preset = button(row, span(value), () => submit("approve", value));
      preset.value = String(value);
      preset.style.setProperty("--delay", row.childElementCount * 45 + "ms");
      return preset;
    });
    const exact = button(row, "", () => submit("approve", overlay.limit));
    exact.style.setProperty("--delay", row.childElementCount * 45 + "ms");
    const form = add(parent, "form");
    const input = add(form, "input");
    Object.assign(input, {
      type: "number", min: "1", step: "1", inputMode: "numeric", placeholder: "自定义", required: true
    });
    input.setAttribute("aria-label", "自定义分钟数");
    add(form, "span", "分钟");
    add(form, "button", "确认使用").type = "submit";
    form.onsubmit = event => {
      event.preventDefault();
      if (input.checkValidity()) submit("approve", input.valueAsNumber * 60);
    };
    // Near a schedule boundary the limit changes every second. Keep the form,
    // entered value, keyboard focus and entrance animations intact on each poll.
    return max => {
      for (const preset of buttons) {
        if (Number(preset.value) > max) preset.remove();
        else if (!preset.isConnected) row.insertBefore(preset, exact);
      }
      exact.hidden = presets.includes(max);
      exact.textContent = "用满 " + span(max);
      input.max = String(Math.floor(max / 60));
      form.hidden = max < 60;
    };
  }

  function show(reply) {
    reconnectDelay = 500;
    if (reply.state === "check") return focus();
    if (reply.state === "allow" || document.hidden) return clear();
    if (!visible() && !overlay) return;
    if (reply.host !== location.hostname.replace(/\.$/, "")) return clear();
    if (!overlay?.host.isConnected) overlay = makeOverlay();
    const {main, section, mode, title, clock, controls, note, canvas} = overlay;
    for (const animation of main.getAnimations()) animation.currentTime = 0;
    clearTimeout(timer);
    timer = setTimeout(clear, 3500);
    sending = false;
    const {state, study, seconds, remaining, current, ticket} = reply;
    const limit = Math.min(reply.limit, remaining);
    const key = [state, ticket, current, study].join(":");
    const changed = key !== overlay.key;
    applyTheme(reply.skin);
    if (changed) {
      clearTimeout(digitTimer);
      cancelAnimationFrame(overlay.frame);
      overlay.frame = 0;
      overlay.total = 0;
      overlay.key = key;
      main.className = state;
      clock.hidden = canvas.hidden = state !== "wait";
      title.textContent = reply.host;
      mode.textContent = study ? "学习时段" : "休息时段";
      controls.replaceChildren();
      controls.hidden = state !== "busy" && state !== "choose";
      note.replaceChildren();
      // Focus the dialog, never a choice: carried-over Enter must not grant access.
      main.focus({preventScroll:true});
      if (!reduced.matches) {
        section.animate([{opacity:0, transform:"translateY(8px) scale(.94)"}, {opacity:1, transform:"none"}],
          {duration:380, easing:"cubic-bezier(.2,1.45,.4,1)"});
      }
    }
    if (state === "wait") {
      overlay.total = Math.max(1, seconds, reply.total || overlay.total);
      if (reply.deadline) {
        overlay.deadline = reply.deadline;
        tickDigits();
      } else {
        clearTimeout(digitTimer);
        overlay.progress = 1 - seconds / overlay.total;
        roll(seconds);
      }
      if (!overlay.frame) animateWait(overlay);
    }
    if (state === "busy" && changed) {
      note.textContent = "正在使用 " + current;
      button(controls, "结束当前使用并继续", () => submit("switch"), "primary");
    }
    if (state === "denied") note.textContent = remaining ? "当前时段即将结束" : "今日额度已用完，04:00 重置";
    if (state === "choose") {
      if (changed) {
        overlay.updateLimit = choices(controls);
        add(note, "span");
        add(note, "span");
      }
      if (changed || overlay.limit !== limit) overlay.updateLimit(limit);
      note.children[0].textContent = "本次最多 " + span(limit);
      note.children[1].textContent = "今日剩余 " + span(remaining);
    }
    overlay.limit = limit;
  }

  function lostPort() {
    port = null;
    clear();
    clearTimeout(reconnectTimer);
    if (!visible() || !chrome.runtime?.id || reconnectDelay > 8000) return;
    reconnectTimer = setTimeout(() => {
      if (!port && visible()) connect();
    }, reconnectDelay);
    reconnectDelay *= 2;
  }

  function connect() {
    if (port) return focus();
    if (!chrome.runtime?.id) return;
    clearTimeout(reconnectTimer);
    let next;
    try {
      next = chrome.runtime.connect({name: "gate"});
    } catch {
      return lostPort();
    }
    port = next;
    next.onMessage.addListener(show);
    next.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      if (port !== next) return;
      lostPort();
    });
    focus();
  }

  function keydown(event) {
    if (!overlay) return;
    event.stopPropagation();
    if (event.key === "Escape") {
      event.preventDefault();
      submit("cancel");
    } else if (event.key === "Tab") {
      event.preventDefault();
      const buttons = Array.from(overlay.main.querySelectorAll("input,button"))
        .filter(control => !control.closest("[hidden]"));
      let at = buttons.indexOf(overlay.shadow.activeElement);
      if (at < 0 && event.shiftKey) at = 0;
      const offset = event.shiftKey ? -1 : 1;
      buttons[(at + offset + buttons.length) % buttons.length].focus();
    } else if (event.key === "Enter" && event.repeat) {
      event.preventDefault();
    }
  }

  globalThis.focusFortressConnect = connect;
  document.addEventListener("play", event => {
    if (overlay?.host.isConnected && overlay.main.checkVisibility({visibilityProperty:true})) pauseMedia(event.target);
  }, true);
  window.addEventListener("keydown", keydown, true);
  window.addEventListener("focus", focus);
  window.addEventListener("blur", focus);
  document.addEventListener("visibilitychange", focus);
  window.addEventListener("pagehide", () => {
    clearTimeout(reconnectTimer);
    clear();
    port?.disconnect();
    port = null;
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted && visible()) connect();
  });
  if (!document.hidden) connect();
})();
