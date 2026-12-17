"""Connect the local Windows surfaces to the tray's engine, without a browser dashboard."""

import ctypes
import json
import logging
import os
import queue
import subprocess
import threading
import time

from server import FROZEN, INSTALL_DIR, set_startup, startup_command, startup_value
from updater import Updater
from shortcuts import desktop_apps
from windows_apps import activate_running
from rules import mode_for, classify


class Panel:
    """One child window. Pipe threads do no Tk or engine work."""

    def __init__(self, root, kind, on_message, on_exit):
        self.root = root
        self.on_message = on_message
        self.on_exit = on_exit
        self.closed = False
        self.deadline = time.monotonic() + 24
        self.inbox = queue.SimpleQueue()
        self.outbox = queue.Queue(maxsize=48)
        args = [str(INSTALL_DIR / "Panel.exe")]
        if kind != "dashboard":
            args.append("--" + kind)
        self.process = subprocess.Popen(
            args,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        self.pid = self.process.pid
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=self._write, daemon=True).start()
        self.poll_id = root.after(25, self._poll)

    @property
    def alive(self):
        return not self.closed and self.process.poll() is None

    def _read(self):
        try:
            with self.process.stdout as stream:
                while line := stream.readline(4 * 1024 * 1024 + 1):
                    if not line.endswith(b"\n"):
                        break
                    data = json.loads(line)
                    if isinstance(data, dict):
                        self.inbox.put(data)
        except (OSError, ValueError):
            logging.exception("Cannot read window messages")
        finally:
            self.inbox.put(None)

    def _write(self):
        try:
            with self.process.stdin as stream:
                while True:
                    line = self.outbox.get()
                    if line is None:
                        break
                    stream.write(line + b"\n")
                    stream.flush()
        except OSError:
            self.inbox.put(None)

    def _poll(self):
        self.poll_id = None
        while not self.closed and not self.inbox.empty():
            message = self.inbox.get()
            if message is None:
                self.close()
                self.on_exit()
                return
            if message.get("op") == "shown":
                self.deadline = None
                continue
            self.on_message(message)
        if self.closed:
            return
        if self.deadline and time.monotonic() > self.deadline:
            logging.warning("Window initialization timed out")
            self.close()
            self.on_exit()
            return
        self.poll_id = self.root.after(25, self._poll)

    def _queue(self, line):
        if self.closed:
            return
        try:
            self.outbox.put_nowait(line)
        except queue.Full:
            self.inbox.put(None)

    def send(self, message):
        self._queue(json.dumps(message, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))

    def show(self):
        ctypes.windll.user32.AllowSetForegroundWindow(self.pid)
        self._queue(b"@show")

    def close(self):
        if self.closed:
            return
        if self.poll_id:
            self.root.after_cancel(self.poll_id)
        self._queue(b"@close")
        self._queue(None)
        self.closed = True
        threading.Thread(target=self._reap, daemon=True).start()

    def _reap(self):
        try:
            self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()


class LiveDashboard:
    def __init__(self, root, server, notify=None):
        self.root = root
        self.server = server
        self.notify = notify or logging.warning
        self.retry_id = None
        self.panel = None
        self.initialized = False
        self.refresh_id = None
        self.unload_id = None
        self.previous = None
        self.scan_results = queue.SimpleQueue()
        self.scanning = False
        self.updater = Updater(server.folder) if FROZEN and not server.headless and (INSTALL_DIR / "host.json").is_file() else None
        self.dismissed_version = None

    def show(self):
        if self.panel and self.panel.alive:
            self.panel.show()
            return
        self.close()
        self._start(retry=False)

    def _start(self, retry):
        self.retry_id = None
        if self.server.exit_event.is_set():
            return
        try:
            self.panel = Panel(self.root, "dashboard", self._message, lambda: self._exited(retry))
        except OSError:
            logging.exception("Cannot start Panel.exe")
            self._exited(retry)

    def close(self):
        if self.retry_id:
            self.root.after_cancel(self.retry_id)
            self.retry_id = None
        if self.unload_id:
            self.root.after_cancel(self.unload_id)
            self.unload_id = None
        if self.refresh_id:
            self.root.after_cancel(self.refresh_id)
            self.refresh_id = None
        if self.panel:
            self.panel.close()
            self.panel = None
        self.initialized = False
        self.previous = None

    def _exited(self, retry):
        hidden = self.unload_id is not None
        self.close()
        if hidden or self.server.exit_event.is_set():
            return
        if retry:
            self.notify("打开面板失败，请检查 WebView2 运行时后从托盘重试")
        else:
            # Allow the previous WebView2 process to release its profile.
            self.retry_id = self.root.after(1200, self._start, True)

    def _publish(self, response=None):
        data = self.server.admin_call({"op": "state"})
        current = data["pass"]
        key = (data["revision"], current and current["ticket"], data["spent"], data.get("study"))
        if key != self.previous or response:
            data = self.server.admin_call({"op": "state", "history": True})
            current = data["pass"]
            self.previous = (data["revision"], current and current["ticket"], data["spent"], data.get("study"))
            data["extensionPath"] = str(INSTALL_DIR / "extension")
            # Blacklist entries serve as shortcuts, never as access rules in whitelist mode.
            config = data["config"]
            data["direct"] = {}
            for web, group, index in ((True, "entSites", 1), (False, "apps", 2)):
                if config and mode_for(config, web, data["study"]) == "whitelist":
                    data["direct"][group] = [
                        i for i, item in enumerate(config["lists"][index])
                        if not classify(config, web, item["name"], data["study"])
                    ]
        else:
            del data["config"]
        if self.updater:
            self.updater.check_if_due()
            update = self.updater.status
            data["update"] = {**update, "dismissed": self.dismissed_version == update.get("version")}
        self.panel.send({"event": "state", "data": data, **(response or {})})

    def _refresh(self):
        self.refresh_id = None
        if not self.panel:
            return
        while not self.scan_results.empty():
            owner, result = self.scan_results.get()
            self.scanning = False
            if self.panel is owner:
                self.panel.send(result)
        self._publish()
        self.refresh_id = self.root.after(400, self._refresh)

    def _scan(self, owner, request_id):
        result = {"event": "desktop", "id": request_id}
        try:
            result["items"] = desktop_apps()
        except Exception:
            logging.exception("Cannot read desktop shortcuts")
            result["error"] = "无法读取桌面快捷方式"
        self.scan_results.put((owner, result))

    def _save(self, message):
        old = startup_value() == startup_command()
        changed = type(message.get("autostart")) is bool and old != message["autostart"]
        if changed:
            set_startup(not old)
        try:
            self.server.engine.configure(message.get("revision"), message.get("config"))
        except Exception:
            if changed:
                set_startup(old)
            raise

    def _open_target(self, message):
        data = self.server.engine.snapshot()
        if data["revision"] != message.get("revision"):
            raise ValueError("名单已更新，请重新选择")
        if data["paused"] or data["pass"] or not data["remaining"]:
            raise ValueError("使用状态已变化，请重新申请")
        config = data["config"]
        web = message.get("op") == "visit"
        if mode_for(config, web, data["study"]) == "off":
            raise ValueError("当前限制未开启")
        items = config["lists"][1 if web else 2]
        index = message.get("index")
        if type(index) is not int or not 0 <= index < len(items):
            raise ValueError("请选择名单中的条目")
        name = items[index]["name"]
        if not classify(config, web, name, data["study"]):
            raise ValueError("当前目标可直接使用")
        if web:
            if not data["webSeen"]:
                raise ValueError("请先连接浏览器扩展")
            os.startfile("https://" + name + "/")
        elif not activate_running(name):
            raise ValueError("请打开该软件或切换到它的窗口")

    def _message(self, message):
        op = message.get("op")
        response = {"id": message.get("id")}
        try:
            if op == "init":
                if not self.initialized:
                    self.initialized = True
                    self._refresh()
                else:
                    self._publish(response)
                return
            if not self.initialized:
                return
            if op == "hidden":
                if self.refresh_id:
                    self.root.after_cancel(self.refresh_id)
                    self.refresh_id = None
                if not self.unload_id:
                    self.unload_id = self.root.after(30000, self.close)
                return
            if op == "visible":
                if self.unload_id:
                    self.root.after_cancel(self.unload_id)
                    self.unload_id = None
                    self.previous = None
                    self._refresh()
                return
            if op == "desktop":
                if self.scanning:
                    raise ValueError("正在读取桌面，请稍后再试")
                self.scanning = True
                threading.Thread(
                    target=self._scan, args=(self.panel, response["id"]), daemon=True
                ).start()
                return
            if op in ("checkUpdate", "downloadUpdate", "installUpdate", "dismissUpdate"):
                if not self.updater:
                    raise ValueError("仅安装版支持更新")
                if op == "dismissUpdate":
                    self.dismissed_version = self.updater.status.get("version")
                elif op == "installUpdate":
                    self.updater.install(self.server.engine, self.server.exit_event)
                else:
                    self.updater.start(op)
            elif op == "apps":
                items = self.server.admin_call({"op": "apps"})["items"]
                self.panel.send({"event": "apps", "items": items, **response})
                return
            elif op == "copyExtension":
                values = {
                    "edge": "edge://extensions/",
                    "chrome": "chrome://extensions/",
                    "folder": str(INSTALL_DIR / "extension"),
                }
                target = message.get("target")
                if target not in values:
                    raise ValueError("请选择扩展地址或目录")
                if target == "folder" and not (INSTALL_DIR / "extension/manifest.json").is_file():
                    raise ValueError("找不到扩展文件，请重新安装程序")
                self.root.clipboard_clear()
                self.root.clipboard_append(values[target])
            elif op == "configure":
                self._save(message)
            elif op in ("visit", "activate"):
                self._open_target(message)
            elif op in ("pause", "manual", "extension", "end", "quit"):
                self.server.admin_call(message)
            else:
                raise ValueError("不支持此操作")
        except ValueError as exc:
            response["error"] = str(exc)
        except Exception:
            logging.exception("Dashboard command failed")
            response["error"] = "操作失败，请重试"
        self._publish(response)
