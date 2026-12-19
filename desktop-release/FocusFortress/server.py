"""Same-user loopback API; separate credentials for the dashboard and browser bridge."""

import hmac
import json
import logging
import os
from pathlib import Path
import re
import secrets
import sys
import threading
import winreg
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from rules import hostname

RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
APP_NAME = "FocusFortress"
BASE = Path(__file__).resolve().parent
FROZEN = bool(getattr(sys, "frozen", False))
INSTALL_DIR = Path(sys.executable).parent if FROZEN else BASE


def startup_command():
    if FROZEN:
        return f'"{sys.executable}" --tray'
    pythonw = Path(sys.executable).with_name("pythonw.exe")
    return f'"{pythonw}" "{BASE / "main.py"}" --tray'


def startup_value():
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
            return winreg.QueryValueEx(key, APP_NAME)[0]
    except FileNotFoundError:
        return None


def set_startup(enabled):
    old = startup_value()
    if old is not None and old != startup_command():
        raise ValueError("自启动项已被其他安装占用")
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
        if enabled:
            winreg.SetValueEx(key, APP_NAME, 0, winreg.REG_SZ, startup_command())
        elif old is not None:
            winreg.DeleteValue(key, APP_NAME)


class LocalServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False

    def __init__(self, engine, folder, exit_event, headless=False):
        super().__init__(("127.0.0.1", 0), Handler)
        self.engine = engine
        self.folder = folder
        self.exit_event = exit_event
        self.headless = headless
        self.info = {
            "port": self.server_port,
            "admin": secrets.token_hex(32),
            "bridge": secrets.token_hex(32),
        }
        self.origin = f"http://127.0.0.1:{self.server_port}"
        self.show_requested = threading.Event()
        self.thread = threading.Thread(
            target=self.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True
        )

    def start(self):
        temp = self.folder / "run.tmp"
        temp.write_text(json.dumps(self.info), encoding="utf-8")
        temp.replace(self.folder / "run.json")
        self.thread.start()

    def close(self):
        (self.folder / "run.json").unlink(missing_ok=True)
        self.shutdown()
        self.server_close()

    def open_dashboard(self):
        if not self.headless:
            self.show_requested.set()

    def bridge_call(self, data):
        op = data.get("op")
        if op == "ping" and "profile" not in data:
            self.engine.web_heartbeat("legacy")
            return {"online": True}
        profile = data.get("profile")
        if not isinstance(profile, str) or not re.fullmatch("[a-f0-9]{32}", profile):
            raise ValueError("连接标识无效")
        prefix = "web:" + profile + ":"
        if op == "ping":
            self.engine.web_heartbeat(prefix, data.get("browser"))
            return {"online": True}
        if op == "disconnect":
            self.engine.disconnect(prefix)
            return {"online": False}
        tab = data.get("tab")
        action = data.get("action")
        if op != "web" or type(tab) is not int or tab < 0 or type(data.get("visible")) is not bool:
            raise ValueError("标签页无效")
        if action not in ("poll", "approve", "cancel", "leave", "end", "switch"):
            raise ValueError("网页操作无效")
        ticket = data.get("ticket", "")
        if not isinstance(ticket, str) or len(ticket) > 64:
            raise ValueError("许可无效")
        self.engine.web_heartbeat(prefix, data.get("browser"))
        # Bridge profiles change on each reconnect. Only the extension worker
        # knows its session; content scripts cannot supply it or the tab id.
        session = data.get("session")
        if session is not None:
            if not isinstance(session, str) or not re.fullmatch("[a-f0-9]{32}", session):
                raise ValueError("浏览器会话无效")
            prefix = "web:session:" + session + ":"
        return self.engine.request(
            prefix + str(tab),
            hostname(data.get("host")),
            data["visible"],
            action,
            ticket,
            data.get("seconds", 0),
        )

    def admin_call(self, data):
        op = data.get("op")
        engine = self.engine
        if op == "quit":
            self.exit_event.set()
            return {"ok": True}
        if op == "show":
            self.open_dashboard()
            return {"ok": True}
        if op == "configure":
            engine.configure(data.get("revision"), data.get("config"))
        elif op == "end":
            engine.stop_current(data.get("ticket"))
        elif op == "manual" and type(data.get("value")) is bool:
            engine.set_manual(data["value"])
        elif op == "pause" and type(data.get("value")) is bool:
            engine.set_paused(data["value"])
        elif op == "apps" and not self.headless:
            from windows_apps import visible_apps

            return {"items": visible_apps()}
        elif op == "autostart" and not self.headless and type(data.get("value")) is bool:
            set_startup(data["value"])
        elif op == "extension" and not self.headless:
            os.startfile(INSTALL_DIR / "extension")
            return {"ok": True}
        elif op != "state":
            raise ValueError("不支持此操作")
        result = engine.snapshot(data.get("history") is True)
        result["autostart"] = False if self.headless else startup_value() == startup_command()
        result["portable"] = not (INSTALL_DIR / "host.json").is_file()
        return result


class Handler(BaseHTTPRequestHandler):
    server: LocalServer
    server_version = "FocusFortress"
    sys_version = ""

    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(3)

    def respond(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def valid_host(self):
        return self.headers.get("Host") == self.server.origin[7:] and self.headers.get("Origin") in (
            None,
            self.server.origin,
        )

    def do_GET(self):
        self.respond(404, {})

    def do_POST(self):
        auth = self.headers.get("Authorization", "")
        if (
            not self.valid_host()
            or self.path != "/api"
            or self.headers.get_content_type() != "application/json"
        ):
            return self.respond(403, {})
        role = next(
            (
                key
                for key in ("bridge", "admin")
                if hmac.compare_digest(
                    auth.encode("latin1"), ("Bearer " + self.server.info[key]).encode("ascii")
                )
            ),
            None,
        )
        if not role:
            return self.respond(403, {})
        if self.server.exit_event.is_set():
            return self.respond(503, {"online": False})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > (8192 if role == "bridge" else 512 * 1024):
                raise ValueError("请求大小不正确")
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError("请求格式不正确")
            result = self.server.bridge_call(data) if role == "bridge" else self.server.admin_call(data)
        except (ValueError, TypeError, KeyError) as exc:
            return self.respond(
                400, {"error": str(exc) if isinstance(exc, ValueError) else "请求参数不正确"}
            )
        except Exception:
            logging.exception("Local operation failed")
            return self.respond(500, {"error": "操作未完成，请重试"})
        self.respond(200, result)
