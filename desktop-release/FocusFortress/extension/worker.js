// One native connection per browser profile. Only tab IDs and hostnames cross it.
const NATIVE_HOST = "com.focusfortress.bridge";
// Private to this worker. Replacing Bridge.exe must not replace a tab's identity.
const session = crypto.randomUUID().replaceAll("-", "");
const browser = /Edg\//.test(globalThis.navigator?.userAgent || "") ? "edge" : "chrome";
const pages = new Map();
const pending = new Map();
const prompts = new Set(["wait", "choose", "busy", "denied"]);
let native = null;
let connected = false;
let retry = 0;
let retryTimer;
const retryDelays = [500, 1500, 4000, 10000];
let sequence = 0;
let foreground = null;
let selection = 0;

function hostname(url) {
  if (!URL.canParse(url)) return "";
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/\.$/, "");
  if (!["https:", "http:"].includes(parsed.protocol)) return "";
  if (/^(?:127\.|localhost$|.*\.localhost$|\[::1\]$|\[::ffff:7f[0-9a-f]{2}:)/.test(host)) return "";
  return host;
}

function display(page, reply = {state: "allow"}) {
  if (!page.port) return;
  try {
    page.port.postMessage(reply);
  } catch {
    page.port = null; // Navigation raced the reply.
  }
}

function offline(port) {
  if (native !== port) return;
  native = null;
  const recover = connected || retry > 0;
  connected = false;
  for (const request of pending.values()) clearTimeout(request.timer);
  pending.clear();
  for (const page of pages.values()) {
    if (page.state !== "active") reset(page);
  }
  port?.disconnect();
  // Only recover a previously working foreground connection. A closed
  // desktop app must not cause an unbounded loop launching native hosts.
  if (!recover || retry >= retryDelays.length) return;
  const page = pages.get(foreground);
  const active = [...pages.values()].find(p => p.state === "active");
  if (!active && (!page?.visible || !page.port)) return;
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    if (native) return;
    if (active && pages.get(active.tab) === active && active.state === "active") {
      connect();
      for (const current of pages.values()) {
        if (current === active || current.visible) send(current);
      }
    } else if (page?.visible && page === pages.get(foreground) && page.port) {
      display(page, {state: "check"});
    }
  }, retryDelays[retry++]);
}

function reset(page) {
  page.ticket = "";
  page.state = "allow";
  page.covered = false;
  page.entertainment = false;
  display(page);
  if (!page.port) pages.delete(page.tab);
}

function connect() {
  if (native) return;
  clearTimeout(retryTimer);
  try {
    const port = chrome.runtime.connectNative(NATIVE_HOST);
    native = port;
    port.onMessage.addListener(reply => {
      if (native === port) receive(reply);
    });
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      offline(port);
    });
  } catch {
    offline(native);
  }
}

function send(page, action = "poll", seconds) {
  // Polling and cleanup never start a native host.
  const port = native;
  if (!port) return;
  const {tab, host, visible, ticket} = page;
  const id = ++sequence;
  const message = {id, op: "web", browser, session, tab, host, visible, action, ticket};
  if (action === "approve") message.seconds = seconds;
  const timer = setTimeout(() => offline(port), 2500);
  pending.set(id, {page, host, ticket, action, timer});
  try {
    port.postMessage(message);
  } catch {
    offline(port);
  }
}

function receive(reply) {
  const request = pending.get(reply?.id);
  if (!request) return;
  clearTimeout(request.timer);
  pending.delete(reply.id);
  if (reply.online === false || reply.state === "offline") return offline(native);
  const {page, action, host, ticket} = request;
  if (action === "leave" || pages.get(page.tab) !== page || page.host !== host) return;
  if (reply.id <= page.applied) return;
  page.applied = reply.id;
  if (reply.online !== true) return reset(page);
  connected = true;
  retry = 0;

  if (reply.state === "close") {
    // Never turn a stale grant, generic timeout or lost connection into a tab close.
    if (ticket && page.state === "active" && page.entertainment === true &&
        reply.entertainment === true && reply.ticket === ticket && page.ticket === ticket) {
      closeGranted(page, host, ticket);
    }
    return;
  }
  if (!prompts.has(reply.state) && reply.state !== "active") return reset(page);
  page.state = reply.state;
  page.ticket = typeof reply.ticket === "string" ? reply.ticket : "";
  page.entertainment = reply.entertainment === true;
  display(page, (page.visible || page.covered) && prompts.has(page.state) ? {...reply, host} : undefined);
}

async function closeGranted(page, host, ticket) {
  const current = await chrome.tabs.get(page.tab).catch(() => null);
  if (!current || current.pendingUrl || current.status === "loading") return;
  if (pages.get(page.tab) !== page || !native || page.host !== host ||
      hostname(current.url) !== host || page.ticket !== ticket ||
      !page.entertainment || page.state !== "active") return;
  await chrome.tabs.remove(page.tab).catch(() => {});
}

function forget(id) {
  const page = pages.get(id);
  if (!page) return;
  pages.delete(id);
  display(page);
  page.visible = false;
  send(page, "leave");
  page.port?.disconnect();
}

function setVisible(page, visible, covered = false) {
  if (visible === page.visible && covered === !!page.covered && (!visible || native)) return;
  page.visible = visible;
  page.covered = covered;
  if (visible) connect();
  else if (!covered) display(page);
  send(page);
}

async function cancel(page) {
  const {port, host} = page;
  page.visible = false;
  page.covered = false;
  send(page, "cancel");
  display(page);
  // No history inspection or destructive navigation. Keep unsaved work in
  // place and leave the user on a neutral blank tab, next to the original.
  const current = await chrome.tabs.get(page.tab).catch(() => null);
  if (!current?.active || current.pendingUrl || foreground !== page.tab ||
      page.port !== port || pages.get(page.tab) !== page || hostname(current.url) !== host) return;
  await chrome.tabs.create({
    windowId: current.windowId, index: current.index + 1, active: true, url: "about:blank"
  }).catch(() => {});
}

function changeHost(page, host) {
  if (host === page.host) return;
  if (!host || page.state !== "active") return forget(page.tab);
  // Backend checks whether both hosts match the same site rule. Keep the
  // previous ticket until that check so same-site links don't restart usage.
  page.port?.disconnect();
  page.port = null;
  page.visible = false;
  page.host = host;
  send(page);
}

chrome.runtime.onConnect.addListener(port => {
  const {tab, frameId, url, id} = port.sender;
  const host = hostname(url);
  if (id !== chrome.runtime.id || frameId !== 0 || !host || !tab?.active ||
      (tab.url && hostname(tab.url) !== host) || port.name !== "gate") {
    port.disconnect();
    return;
  }
  const old = pages.get(tab.id);
  if (old) changeHost(old, host);
  const page = pages.get(tab.id) || {
    tab: tab.id, state: "allow", ticket: "", visible: false, applied: 0, host
  };
  pages.set(tab.id, page);
  page.port?.disconnect();
  page.port = port;
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    if (page.port !== port || pages.get(page.tab) !== page) return;
    page.port = null;
    setVisible(page, false);
    if (page.state === "allow") pages.delete(page.tab);
  });
  port.onMessage.addListener(({action, visible, hidden, seconds}) => {
    if (page.port !== port || pages.get(page.tab) !== page) return;
    if (action === "focus") {
      // document_start may precede tabs.onUpdated. A top-level document
      // reporting focus can establish the new foreground tab immediately.
      if (visible === true) select(page.tab);
      setVisible(page, visible === true, visible !== true && hidden === false && prompts.has(page.state));
      return;
    }
    if (!page.visible || !prompts.has(page.state)) return;
    if (action === "approve" && page.state === "choose" && Number.isSafeInteger(seconds) && seconds > 0) {
      send(page, action, seconds);
    } else if (action === "switch" && page.state === "busy") {
      send(page, action);
    } else if (action === "cancel") {
      return cancel(page);
    }
  });
});

function select(id) {
  if (id === foreground) return;
  const old = pages.get(foreground);
  foreground = id;
  if (old) setVisible(old, false, old.covered);
}

async function inspectForeground() {
  const token = ++selection;
  const window = await chrome.windows.getLastFocused().catch(() => null);
  if (token !== selection) return;
  if (!window?.focused) return select(null);
  const [tab] = await chrome.tabs.query({active: true, windowId: window.id});
  if (token !== selection) return;
  if (!tab || !hostname(tab.url)) return select(null);
  select(tab.id);
  const page = pages.get(tab.id);
  // A document_start port can already be live while images and media are loading.
  // Recheck it on activation even if the browser skipped the document focus event.
  if (page?.port && page.host === hostname(tab.url)) {
    display(page, {state: "check"});
    return;
  }
  if (tab.status === "loading") return;
  // Top frame only. Internal browser pages, PDF viewers and restricted store
  // pages may refuse injection. Do not gate a page without a working UI.
  await chrome.scripting.executeScript({
    target: {tabId: tab.id}, files: ["wait-art.js", "gate.js"], injectImmediately: true
  }).catch(() => forget(tab.id));
}

chrome.windows.onFocusChanged.addListener(windowId => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    ++selection;
    select(null);
  } else {
    return inspectForeground();
  }
});
chrome.tabs.onActivated.addListener(inspectForeground);
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  const page = pages.get(id);
  if (page && ("url" in change || change.status === "complete")) {
    changeHost(page, hostname(tab.url));
  }
  if (tab.active && change.status === "complete") inspectForeground();
});
chrome.tabs.onRemoved.addListener(forget);
chrome.tabs.onReplaced.addListener((added, removed) => {
  forget(removed);
  inspectForeground();
});
chrome.runtime.onInstalled.addListener(() => {
  // The extensions page cannot run a content script. Confirm the installation
  // without opening a website or creating a tab authorization.
  connect();
  if (native) {
    try {
      native.postMessage({op: "ping", browser});
    } catch {
      offline(native);
    }
  }
  return inspectForeground();
});
chrome.runtime.onStartup.addListener(inspectForeground);

setInterval(() => {
  if (!native) return;
  for (const page of pages.values()) {
    if (page.visible || page.covered || page.state === "active") send(page);
  }
}, 1000);
