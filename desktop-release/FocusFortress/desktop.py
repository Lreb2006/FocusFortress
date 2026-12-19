"""Desktop interception, WebView2 surfaces and their Tk fallback."""

import ctypes as ct
import math
import tkinter as tk
from ctypes import wintypes as wt

import windows_apps
from live_panel import Panel
from rules import display


_user = ct.WinDLL("user32")
_user.GetForegroundWindow.restype = wt.HWND
_user.GetWindowLongW.argtypes = (wt.HWND, ct.c_int)
_user.SetWindowLongW.argtypes = (wt.HWND, ct.c_int, wt.LONG)


def _clock(seconds):
    return f"{seconds // 60:02d}:{seconds % 60:02d}"


def _span(seconds):
    minutes, rest = divmod(seconds, 60)
    return (f"{minutes} 分" if minutes else "") + (f"{rest} 秒" if rest or not minutes else "")


def _short(text, size):
    return text if len(text) <= size else text[: size - 1] + "…"


def _label(window):
    return display(("app", window.name))


class _Surface:
    def __init__(self, root, config):
        top = self.top = tk.Toplevel(root)
        top.withdraw()
        self.scale = min(
            top.winfo_fpixels("1i") / 96,
            (top.winfo_screenwidth() - 24) / 460,
            (top.winfo_screenheight() - 90) / 338,
        )
        night = config["theme"] == "night"
        self.paper, self.ink = ("#121314", "#f4f5ef") if night else ("#ffffff", "#121314")
        self.muted = "#aeafb6" if night else "#62636b"
        self.rule = "#353638" if night else "#dadbe0"
        self.accent = "#cdf844" if night else "#244bfd"
        if config["tone"] == "orange":
            self.accent = "#ff774a" if night else "#df390f"
        elif config["tone"] == "mono":
            self.accent = self.ink
        top.configure(bg=self.paper)

    def px(self, value):
        return max(1, round(value * self.scale))

    def font(self, size, weight="normal"):
        return ("Microsoft YaHei UI", -self.px(size), weight)

    def label(self, parent, text, size, color, weight="normal"):
        return tk.Label(
            parent,
            text=text,
            font=self.font(size, weight),
            bg=self.paper,
            fg=color,
            bd=0,
            padx=0,
            pady=0,
        )

    def button(self, parent, text, action, color=None):
        return tk.Button(
            parent,
            text=text,
            command=action,
            font=self.font(14),
            cursor="hand2",
            bg=color or self.paper,
            fg=self.paper if color else self.ink,
            relief="flat",
            bd=0,
            highlightthickness=0,
            padx=self.px(13),
            pady=self.px(8),
            activebackground=self.accent,
            activeforeground=self.paper,
        )

    def destroy(self):
        self.top.destroy()


class _Gate(_Surface):
    def __init__(self, root, config, target, submit):
        super().__init__(root, config)
        self.target = target
        self.submit = submit
        self.ticket = ""
        self.rest_wait = config["restWait"]
        self.layout = None
        self.limit = 0
        top = self.top
        top.title("FocusFortress")
        top.resizable(False, False)
        width, height = self.px(460), self.px(338)
        left = (top.winfo_screenwidth() - width) // 2
        upper = (top.winfo_screenheight() - height) // 2 - self.px(22)
        top.geometry(f"{width}x{height}+{left}+{max(0, upper)}")
        top.protocol("WM_DELETE_WINDOW", self.cancel)
        top.bind("<Escape>", lambda event: self.cancel())
        top.bind("<FocusOut>", self._blur)
        top.bind("<Unmap>", self._blur)
        self.mode = self.label(top, "", 14, self.muted)
        self.mode.pack(pady=(self.px(25), self.px(8)))
        self.label(top, _short(_label(target), 18), 24, self.ink, "bold").pack()
        self.center = tk.Frame(top, bg=self.paper)
        self.center.pack(expand=True)
        self.detail = self.label(top, "", 14, self.muted)
        self.detail.pack(pady=(0, self.px(18)))
        self.button(top, "算了，返回", self.cancel, self.ink).pack(
            ipadx=self.px(33), pady=(0, self.px(24))
        )

    def cancel(self):
        self.submit(self, "cancel")

    def focused(self):
        return self.top.winfo_viewable() and _user.GetForegroundWindow() == int(self.top.wm_frame(), 0)

    def _blur(self, event):
        # Moving from one control to another within this same top level is not
        # a focus loss. Unmapping a child on a layout change isn't one either.
        if event.widget is self.top and not self.focused():
            self.submit(self, "poll", lost=True)

    def show(self):
        self.top.deiconify()
        # Windows often gives focus to the previous app after minimization.
        # Make the prompt easy to find without repeatedly taking focus.
        self.top.attributes("-topmost", True)
        self.top.lift()
        self.top.focus_set()
        self.top.after(2200, lambda: self.top.attributes("-topmost", False))

    def render(self, data):
        state = data["state"]
        self.ticket = data["ticket"]
        self.limit = data["limit"]
        mode = "学习时段" if data["study"] else "休息时段"
        if (
            state == "wait"
            and not self.focused()
            and (data["study"] or data["seconds"] == self.rest_wait)
        ):
            mode = "点击此窗口开始等待"
        self.mode.configure(text=mode)
        detail = f"本次最多 {_span(self.limit)}     今日剩余 {_span(data['remaining'])}"
        if state == "busy":
            detail = "取消后继续使用原先的目标"
        if state == "denied":
            detail = "04:00 重置" if not data["remaining"] else "当前时段即将结束"
        self.detail.configure(text=detail)
        # Retain keyboard focus and input contents while the available time ticks down.
        choices = tuple(m for m in (1, 3, 5, 10) if m * 60 <= self.limit)
        layout = (state, self.ticket, choices if state == "choose" else ())
        if layout != self.layout:
            self.layout = layout
            for widget in self.center.winfo_children():
                widget.destroy()
            if state == "wait":
                self.timer = self.label(self.center, "", 77, self.accent, "bold")
                self.timer.pack()
            elif state == "choose":
                self._choices(choices)
            elif state == "busy":
                current = _short(data["current"], 16)
                self.label(self.center, f"正在使用 {current}", 17, self.ink).pack(pady=self.px(10))
                self.button(
                    self.center, "结束当前使用并继续", lambda: self.submit(self, "switch"), self.accent
                ).pack()
            elif state == "denied":
                message = "今日额度已用完" if not data["remaining"] else "暂无可用时间"
                self.label(self.center, message, 23, self.accent, "bold").pack()
        if state == "wait":
            self.timer.configure(text=_clock(data["seconds"]))
        elif state == "choose" and not choices:
            self.last_seconds.configure(text=f"使用剩余 {self.limit} 秒")

    def _choices(self, choices):
        if not choices:
            self.last_seconds = self.button(
                self.center, "", lambda: self.submit(self, "approve", self.limit), self.accent
            )
            self.last_seconds.pack()
            return
        presets = tk.Frame(self.center, bg=self.paper)
        presets.pack(pady=(0, self.px(10)))
        for minutes in choices:
            self.button(
                presets,
                f"{minutes} 分钟",
                lambda n=minutes: self.submit(self, "approve", n * 60),
                self.accent,
            ).pack(side="left", padx=self.px(3))
        row = tk.Frame(self.center, bg=self.paper)
        row.pack()
        entry = tk.Entry(
            row,
            font=self.font(15),
            fg=self.ink,
            bg=self.paper,
            insertbackground=self.ink,
            highlightthickness=1,
            highlightbackground=self.rule,
            highlightcolor=self.accent,
            width=6,
            justify="center",
            bd=0,
        )
        entry.pack(side="left", ipady=self.px(6))
        self.label(row, "分钟", 14, self.muted).pack(side="left", padx=self.px(9))

        def confirm():
            value = entry.get().strip()
            if value.isdecimal() and len(value) <= 3 and 0 < int(value) * 60 <= self.limit:
                self.submit(self, "approve", int(value) * 60)
            else:
                entry.configure(highlightcolor="#df390f", highlightbackground="#df390f")
                entry.focus_set()
                entry.selection_range(0, "end")

        # Return has no default action on the gate or the preset buttons.
        entry.bind("<Return>", lambda event: confirm())
        self.button(row, "确认使用", confirm).pack(side="left")


class _Strip(_Surface):
    def __init__(self, root, config, grant, stop):
        super().__init__(root, config)
        self.ticket = grant.ticket
        self.warned = False
        self.name = display(grant.rule)
        self.top.overrideredirect(True)
        self.top.attributes("-topmost", True)
        self.top.configure(highlightthickness=1, highlightbackground=self.rule)
        self.label(self.top, _short(self.name, 14), 14, self.ink).pack(side="left", padx=self.px(12))
        self.clock = self.label(self.top, "00:00", 16, self.accent, "bold")
        self.clock.pack(side="left", padx=(0, self.px(12)))
        self.button(self.top, "提前结束", lambda: stop(self.ticket), self.ink).pack(side="left")

    def show(self):
        # Do not steal focus from the target or reset another foreground wait.
        self.top.update_idletasks()
        frame = int(self.top.wm_frame(), 0)
        style = _user.GetWindowLongW(frame, -20)
        _user.SetWindowLongW(frame, -20, style | 0x08000000 | 0x80)  # NOACTIVATE, TOOLWINDOW
        self.top.geometry(f"-{self.px(16)}+{self.px(56)}")
        self.top.deiconify()

    def render(self, seconds):
        self.clock.configure(text=_clock(seconds))
        if self.warned:
            self.clock.configure(fg="#df390f" if self.paper == "#ffffff" else "#ff774a")


class _Hosted:
    """One child per surface. Keep the newest state while WebView2 starts."""

    def __init__(self, desktop, kind):
        self.desktop = desktop
        self.kind = kind
        self.ready = False
        self.data = None
        self.panel = Panel(desktop.root, kind, self.receive, lambda: desktop._fallback(self))

    def receive(self, message):
        if message.get("op") == "init":
            self.ready = True
            if self.data is not None:
                self.panel.send({"event": self.kind, "data": self.data})
        elif self.ready and message.get("ticket") == self.ticket:
            self.handle(message)

    def publish(self, data):
        data["skin"] = self.desktop.engine.config.get("skin", "obsidian")
        if data != self.data:
            self.data = data
            if self.ready:
                self.panel.send({"event": self.kind, "data": data})

    def show(self):
        # The host shows itself once the initial state has been painted.
        # Only a later, explicit reactivation should bring the gate forward.
        if self.ready:
            self.panel.show()

    def destroy(self):
        self.panel.close()


class _HostedGate(_Hosted):
    def __init__(self, desktop, target):
        self.target = target
        self.ticket = ""
        super().__init__(desktop, "gate")

    def focused(self):
        return self.ready and self.panel.alive and windows_apps.has_foreground(self.panel.pid)

    def handle(self, message):
        if message.get("op") != "gate":
            return
        action = message.get("action")
        if action == "lost":
            # Keep short focus losses between two Windows foreground samples.
            self.desktop._submit(self, lost=True)
        elif action in ("cancel", "approve", "switch"):
            self.desktop._submit(self, action, message.get("seconds", 0))

    def render(self, data):
        self.ticket = data["ticket"]
        delay = self.desktop.engine.config["studyWait" if data["study"] else "restWait"]
        self.publish(dict(data, name=_label(self.target), focused=self.focused(), total=delay))


class _HostedStrip(_Hosted):
    def __init__(self, desktop, grant):
        self.name = display(grant.rule)
        self.grant = grant
        self.total = max(1, math.ceil((grant.end - grant.start) / 1000))
        self.ticket = grant.ticket
        self.warned = False
        super().__init__(desktop, "strip")

    def handle(self, message):
        if message.get("op") == "end" and self.desktop.strip is self:
            self.desktop.engine.stop_current(self.ticket)

    def render(self, seconds):
        self.publish(
            {"name": self.name, "ticket": self.ticket, "seconds": seconds,
             "total": self.total, "end": self.grant.end, "warning": self.warned}
        )


class Desktop:
    def __init__(self, root, engine, notify):
        self.root = root
        self.engine = engine
        self.notify = notify
        self.gate = None
        self.strip = None
        self.active = None
        self.last_key = None

    def _request(self, window, ticket, action="poll", **kwargs):
        return self.engine.request(
            owner="app:" + window.key, target=window.identity, action=action, ticket=ticket, **kwargs
        )

    def _dismiss(self, restore=False):
        gate, self.gate = self.gate, None
        gate.destroy()
        if restore:
            gate.target.restore()

    def _fallback(self, surface):
        """Losing the child must neither approve an app nor lose an active grant."""
        if surface is self.gate:
            self.gate = _Gate(self.root, self.engine.config, surface.target, self._submit)
            self.gate.ticket = surface.ticket
            self._submit(self.gate, lost=True)
            if self.gate:
                self.gate.show()
        elif surface is self.strip:
            self.strip = None
            grant = self.engine.tick()
            if grant and grant.ticket == surface.ticket:
                self.strip = _Strip(self.root, self.engine.config, grant, self.engine.stop_current)
                self.strip.warned = surface.warned
                self.strip.show()
                self._sync_strip(grant)

    def _submit(self, gate, action="poll", seconds=0, lost=False):
        if gate is not self.gate:
            return
        target = gate.target
        if not target.alive():
            action = "cancel"
        reply = self._request(
            target,
            gate.ticket,
            action,
            visible=not lost and gate.focused(),
            seconds=seconds,
            restore=target.restore_visible,
        )
        state = reply["state"]
        if action == "cancel":
            self._dismiss()
        elif state == "active":
            self.active = (target, reply["ticket"])
            self._dismiss()
        elif state in {"wait", "choose", "busy", "denied"}:
            gate.render(reply)
        else:
            self._dismiss(restore=state in {"allow", "offline"})
            if state == "failed":
                self.notify(f"未能确认打开 {_label(target)}，本次未计时")

    def _poll_active(self):
        target, ticket = self.active
        alive = target.alive()
        result = self._request(target, ticket, "poll" if alive else "leave", visible=False)
        if result["state"] == "active":
            return
        self.active = None
        if not alive or result["state"] != "close" or result["ticket"] != ticket:
            return
        name = _label(target)
        if target.kind in {"entertainment", "platform"}:
            if target.request_close():
                self.notify(f"已向 {name} 发送关闭请求")
            else:
                self.notify(f"{name} 计时结束，请自行关闭")
        elif target.kind in {"developer", "game"}:
            self.notify(f"{name} 计时结束，请{'存档' if target.kind == 'game' else '保存工作'}")
        else:
            self.notify(f"{name} 本次使用已结束")

    def _activate(self, window):
        if not window.minimize():
            self.notify(f"无法收起 {_label(window)}，请手动切回学习窗口")
            return
        if self.gate and self.gate.target.key != window.key:
            self._submit(self.gate, "cancel")
        if not self.gate:
            try:
                self.gate = _HostedGate(self, window)
            except OSError:
                self.gate = _Gate(self.root, self.engine.config, window, self._submit)
            self._submit(self.gate, lost=True)
        if self.gate:
            self.gate.show()

    def _sync_strip(self, grant):
        if self.strip and (not grant or self.strip.ticket != grant.ticket):
            self.strip.destroy()
            self.strip = None
        if grant:
            if not self.strip:
                try:
                    self.strip = _HostedStrip(self, grant)
                except OSError:
                    self.strip = _Strip(self.root, self.engine.config, grant, self.engine.stop_current)
                self.strip.show()
            seconds = max(0, math.ceil((grant.end - self.engine.now()) / 1000))
            warning = 10 if grant.end - grant.start <= 60000 else 60
            if not self.strip.warned and 0 < seconds <= warning:
                self.strip.warned = True
                self.notify(f"{self.strip.name} 还剩 {seconds} 秒")
            self.strip.render(seconds)

    def tick(self):
        if self.engine.paused:
            self.close()
            return
        current = windows_apps.foreground() if self.engine.app_mode() != "off" else None
        if current and not self.engine.restricts_app(current.identity):
            current = None
        key = current.key if current else None
        # Capture this before settlement: a developer can keep working in the
        # same window after expiry. Only a subsequent reactivation asks again.
        activation = (
            current and key != self.last_key and not (self.active and key == self.active[0].key)
        )
        self.last_key = key
        if self.active:
            self._poll_active()
        if self.gate:
            # Windows automatically focuses the next window after a minimize.
            # Don't chain-minimize the desktop while the gate is starting.
            if isinstance(self.gate, _HostedGate) and not self.gate.ready:
                activation = False
            self._submit(self.gate)
        if activation:
            self._activate(current)
        self._sync_strip(self.engine.tick())

    def close(self):
        if self.gate:
            gate = self.gate
            self._request(gate.target, gate.ticket, "cancel", visible=False)
            self._dismiss(restore=True)
        if self.active:
            window, ticket = self.active
            self._request(window, ticket, "leave", visible=False)
            self.active = None
        self._sync_strip(None)
        self.last_key = None
