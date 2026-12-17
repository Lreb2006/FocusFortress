"""Current-session app windows. No title collection, launch hooks or process control."""

from __future__ import annotations

import ctypes as ct
import ntpath
import os
import time
from ctypes import wintypes as wt
from dataclasses import dataclass, field
from rules import AppTarget


# Match main binaries, not substring matches on an installation directory.
_APPS = {
    "哔哩哔哩": ("entertainment", ("哔哩哔哩.exe", "bilibili.exe")),
    "抖音": ("entertainment", ("douyin.exe",)),
    "omofun": ("entertainment", ("omofun.exe",)),
    "RavenforTwitter": ("entertainment", ("ravenfortwitter.exe",)),
    "Discord": ("entertainment", ("discord.exe",)),
    "Telegram": ("entertainment", ("telegram.exe",)),
    "Steam": ("platform", ("steam.exe",)),
    "Epic": ("platform", ("epicgameslauncher.exe",)),
    "EA": ("platform", ("eadesktop.exe",)),
    "Codex": ("developer", ("codex.exe",)),
    "Claude": ("developer", ("claude.exe",)),
    "Cursor": ("developer", ("cursor.exe",)),
    "Trae": ("developer", ("trae.exe", "trae cn.exe")),
    "Cherry Studio": ("developer", ("cherry studio.exe",)),
    "VS Code": ("developer", ("code.exe", "code - insiders.exe")),
    "Visual Studio": ("developer", ("devenv.exe",)),
    "JetBrains": (
        "developer",
        (
            "idea64.exe",
            "pycharm64.exe",
            "datagrip64.exe",
            "webstorm64.exe",
            "clion64.exe",
            "goland64.exe",
            "rider64.exe",
            "phpstorm64.exe",
            "rubymine64.exe",
            "rustrover64.exe",
            "dataspell64.exe",
        ),
    ),
    "ComfyUI": ("developer", ("comfyui.exe",)),
    "Unity": ("developer", ("unity.exe", "unity hub.exe")),
    "Blender": ("developer", ("blender.exe",)),
}
_EXES = {exe: name for name, (_, exes) in _APPS.items() for exe in exes}

# The installed Codex UI uses ChatGPT.exe; its worker runtimes are separate
# packages. Family (name + publisher) stays constant across package upgrades.
_PACKAGES = {
    "openai.codex_2p2nqsd0c76g0": ("Codex", ("chatgpt.exe", "codex.exe")),
    "claude_pzs8sxrjxfjjc": ("Claude", ("claude.exe",)),
    "45740onenow.ravenfortwitter_sc4pvm0b3aw5a": (
        "RavenforTwitter",
        ("ravenfornetwork.exe", "ravenfortwitter.exe"),
    ),
}
_EXCLUDED = {
    "focusfortress.exe",
    "explorer.exe",
    "applicationframehost.exe",
    "dwm.exe",
    "shellexperiencehost.exe",
    "startmenuexperiencehost.exe",
    "searchhost.exe",
    "textinputhost.exe",
    "systemsettings.exe",
    "taskmgr.exe",
    "mmc.exe",
    "rundll32.exe",
    "dllhost.exe",
    "sihost.exe",
    "lockapp.exe",
    "logonui.exe",
    "conhost.exe",
    "consent.exe",
    "runtimebroker.exe",
    "taskhostw.exe",
    "chrome.exe",
    "msedge.exe",
    "msedgewebview2.exe",
    "firefox.exe",
    "brave.exe",
    "opera.exe",
    "vivaldi.exe",
    "arc.exe",
    "iexplore.exe",
    "douyin_guard.exe",
    "douyin_tray.exe",
    "douyin_widget.exe",
    "epicwebhelper.exe",
}
_EXCLUDED_CLASSES = {
    "FocusFortressPanel",
    "FocusFortressGate",
    "FocusFortressStrip",
    "#32770",
    "Progman",
    "WorkerW",
    "Shell_TrayWnd",
    "Shell_SecondaryTrayWnd",
    "Windows.UI.Core.CoreWindow",
    "Xaml_WindowedPopupClass",
    "ApplicationFrameWindow",
}


def _api(dll, name, returns, *args):
    fn = getattr(dll, name)
    fn.restype = returns
    fn.argtypes = args
    return fn


_user = ct.WinDLL("user32")
_kernel = ct.WinDLL("kernel32")
_adv = ct.WinDLL("advapi32")
_dwm = ct.WinDLL("dwmapi")
_enum_proc = ct.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)
_enumerate = _api(_user, "EnumWindows", wt.BOOL, _enum_proc, wt.LPARAM)
_foreground = _api(_user, "GetForegroundWindow", wt.HWND)
_activate = _api(_user, "SetForegroundWindow", wt.BOOL, wt.HWND)
_window_pid = _api(_user, "GetWindowThreadProcessId", wt.DWORD, wt.HWND, wt.LPDWORD)
_class_name = _api(_user, "GetClassNameW", ct.c_int, wt.HWND, wt.LPWSTR, ct.c_int)
_shown = _api(_user, "IsWindowVisible", wt.BOOL, wt.HWND)
_enabled = _api(_user, "IsWindowEnabled", wt.BOOL, wt.HWND)
_iconic = _api(_user, "IsIconic", wt.BOOL, wt.HWND)
_related = _api(_user, "GetWindow", wt.HWND, wt.HWND, wt.UINT)
_style = _api(_user, "GetWindowLongW", wt.LONG, wt.HWND, ct.c_int)
_attribute = _api(_dwm, "DwmGetWindowAttribute", wt.LONG, wt.HWND, wt.DWORD, wt.LPVOID, wt.DWORD)
_show = _api(_user, "ShowWindowAsync", wt.BOOL, wt.HWND, ct.c_int)
_post = _api(_user, "PostMessageW", wt.BOOL, wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM)
_open = _api(_kernel, "OpenProcess", wt.HANDLE, wt.DWORD, wt.BOOL, wt.DWORD)
_close = _api(_kernel, "CloseHandle", wt.BOOL, wt.HANDLE)
_session = _api(_kernel, "ProcessIdToSessionId", wt.BOOL, wt.DWORD, wt.LPDWORD)
_image = _api(
    _kernel, "QueryFullProcessImageNameW", wt.BOOL, wt.HANDLE, wt.DWORD, wt.LPWSTR, wt.LPDWORD
)
_package = _api(_kernel, "GetPackageFamilyName", wt.LONG, wt.HANDLE, wt.LPDWORD, wt.LPWSTR)
_times = _api(_kernel, "GetProcessTimes", wt.BOOL, wt.HANDLE, *([wt.LPFILETIME] * 4))
_current = _api(_kernel, "GetCurrentProcess", wt.HANDLE)
_token = _api(_adv, "OpenProcessToken", wt.BOOL, wt.HANDLE, wt.DWORD, wt.PHANDLE)
_info = _api(_adv, "GetTokenInformation", wt.BOOL, wt.HANDLE, ct.c_int, wt.LPVOID, wt.DWORD, wt.LPDWORD)
_sid_size = _api(_adv, "GetLengthSid", wt.DWORD, wt.LPVOID)


def _owner(process) -> bytes | None:
    token = wt.HANDLE()
    if not _token(process, 0x0008, ct.byref(token)):  # TOKEN_QUERY
        return None
    try:
        # TOKEN_USER begins with a SID pointer. Copy before the buffer expires.
        data = ct.create_string_buffer(256)
        size = wt.DWORD()
        if not _info(token, 1, data, len(data), ct.byref(size)):
            return None
        sid = ct.c_void_p.from_buffer(data).value
        return ct.string_at(sid, _sid_size(sid))
    finally:
        _close(token)


def _session_id(pid) -> int | None:
    value = wt.DWORD()
    return value.value if _session(pid, ct.byref(value)) else None


_ME = os.getpid()
_SESSION = _session_id(_ME)
_OWNER = _owner(_current())


@dataclass(frozen=True)
class _Identity:
    hwnd: int
    pid: int
    thread: int
    created: int
    window_class: str
    path: str
    family: str

    @property
    def exe(self) -> str:
        return ntpath.basename(self.path).lower()

    def known(self) -> str | None:
        if self.family:
            name, exes = _PACKAGES.get(self.family.lower(), (None, ()))
            return name if self.exe in exes else None
        if self.exe == "steamwebhelper.exe":
            # Only Steam's own visible client, not arbitrary web helpers.
            if "\\steam\\bin\\cef\\" in ntpath.normpath(self.path).lower():
                return "Steam"
            return None
        return _EXES.get(self.exe)

    def kind(self) -> str:
        known = self.known()
        if known:
            return _APPS[known][0]
        path = ntpath.normpath(self.path).lower()
        if "\\steamapps\\common\\" in path or (
            "\\epic games\\" in path and "\\epic games\\launcher\\" not in path
        ):
            return "game"
        return "other"

    def identity(self) -> AppTarget:
        known = self.known()
        keys = {self.exe, ntpath.normcase(self.path)}
        if known:
            keys.add(known.lower())
        if self.family and (known or self.family.lower() not in _PACKAGES):
            keys.add(self.family.lower())
            keys.add(self.family.rsplit("_", 1)[0].lower())
        return AppTarget(known or self.path, frozenset(keys))

    def match(self, names: list[str]) -> str | None:
        return self.identity().match(names)


def _identity(hwnd: int) -> _Identity | None:
    pid = wt.DWORD()
    thread = _window_pid(hwnd, ct.byref(pid))
    if not thread or pid.value == _ME or _SESSION is None or _OWNER is None:
        return None
    if _session_id(pid.value) != _SESSION:
        return None
    cls = ct.create_unicode_buffer(256)
    if not _class_name(hwnd, cls, len(cls)) or cls.value in _EXCLUDED_CLASSES:
        return None
    process = _open(0x1000, False, pid.value)  # PROCESS_QUERY_LIMITED_INFORMATION
    if not process:
        return None
    try:
        path = ct.create_unicode_buffer(32768)
        size = wt.DWORD(len(path))
        if not _image(process, 0, path, ct.byref(size)):
            return None
        if ntpath.basename(path.value).lower() in _EXCLUDED or _owner(process) != _OWNER:
            return None
        times = [wt.FILETIME() for _ in range(4)]
        if not _times(process, *(ct.byref(t) for t in times)):
            return None
        created = times[0].dwHighDateTime << 32 | times[0].dwLowDateTime
        family = ct.create_unicode_buffer(256)
        size.value = len(family)
        result = _package(process, ct.byref(size), family)
        if result not in (0, 15700):  # success or APPMODEL_ERROR_NO_PACKAGE
            return None
        return _Identity(hwnd, pid.value, thread, created, cls.value, path.value, family.value)
    finally:
        _close(process)


def _main(hwnd: int, *, allow_hidden: bool = False) -> bool:
    """Ignore owned dialogs, tool windows, disabled parents and other desktops."""
    if not hwnd or not _enabled(hwnd) or _related(hwnd, 4):  # GW_OWNER
        return False
    if not allow_hidden and not _shown(hwnd):
        return False
    if _style(hwnd, -16) & 0x40000000:  # WS_CHILD
        return False
    if _style(hwnd, -20) & (0x80 | 0x08000000):  # WS_EX_TOOLWINDOW / WS_EX_NOACTIVATE
        return False
    cloaked = wt.DWORD()
    return _attribute(hwnd, 14, ct.byref(cloaked), ct.sizeof(cloaked)) == 0 and not cloaked.value


@dataclass
class Window:
    name: str
    _app: _Identity
    _minimized: bool = field(default=False, init=False)
    _close_requested: bool = field(default=False, init=False)

    @property
    def key(self) -> str:
        return f"{self._app.hwnd}:{self._app.pid}:{self._app.created}:{self._app.thread}"

    @property
    def kind(self) -> str:
        return self._app.kind()

    @property
    def identity(self) -> AppTarget:
        return self._app.identity()

    def alive(self) -> bool:
        return _identity(self._app.hwnd) == self._app

    def visible(self) -> bool:
        hwnd = self._app.hwnd
        return bool(_shown(hwnd) and not _iconic(hwnd) and self.alive())

    def minimize(self) -> bool:
        hwnd = self._app.hwnd
        if not _main(hwnd) or not self.visible() or _foreground() != hwnd:
            return False
        self._minimized = bool(_show(hwnd, 6))  # SW_MINIMIZE
        return self._minimized

    def restore(self) -> bool:
        hwnd = self._app.hwnd
        # Some clients convert a minimize into hide-to-tray. Only undo a hide
        # if we requested the minimize on this same, still-live main window.
        if not _main(hwnd, allow_hidden=self._minimized) or not self.alive():
            return False
        if (_iconic(hwnd) or not _shown(hwnd)) and not _show(hwnd, 9):  # SW_RESTORE
            return False
        self._minimized = False
        return True

    def restore_visible(self) -> bool:
        # SW_RESTORE runs on the target's thread. Never grant time or move
        # focus before confirming the original window actually reappeared.
        if not self.restore():
            return False
        deadline = time.monotonic() + 0.35
        while not self.visible():
            if time.monotonic() >= deadline:
                return False
            time.sleep(0.012)
        return True

    def request_close(self) -> bool:
        """True means one WM_CLOSE posted; the app can decline it or hide to tray."""
        if self._close_requested or self.kind not in {"entertainment", "platform"}:
            return False
        hwnd = self._app.hwnd
        if not _main(hwnd) or not self.alive():
            return False
        self._close_requested = True
        return bool(_post(hwnd, 0x0010, 0, 0))  # WM_CLOSE


def minimized_at_poll(exe: str, signal_time: float) -> bool:
    """Only trust a minimized main window whose process predates the signal."""
    found = False

    @_enum_proc
    def visit(hwnd, _):
        nonlocal found
        if _iconic(hwnd) and _main(hwnd):
            app = _identity(hwnd)
            if app and app.exe == exe:
                # FILETIME is in 100 ns intervals since 1601, signal_time is Unix seconds.
                found = app.created / 10_000_000 - 11_644_473_600 <= signal_time
        return not found

    _enumerate(visit, 0)
    return found


def has_foreground(pid: int) -> bool:
    """Only a visible, unminimized host counts towards foreground waiting."""
    hwnd = _foreground()
    if not hwnd or not _shown(hwnd) or _iconic(hwnd):
        return False
    owner = wt.DWORD()
    return bool(_window_pid(hwnd, ct.byref(owner)) and owner.value == pid and hwnd == _foreground())


def activate_running(name: str) -> bool:
    """Bring an existing matching main window forward. Never launch a path."""
    if not isinstance(name, str) or not name.strip():
        return False
    target = None

    @_enum_proc
    def visit(hwnd, _):
        nonlocal target
        if _main(hwnd):
            app = _identity(hwnd)
            if app and app.match([name]):
                target = Window(name, app)
                return False
        return True

    _enumerate(visit, 0)
    if not target or not target.restore_visible():
        return False
    hwnd = target._app.hwnd
    if _foreground() != hwnd and not _activate(hwnd):
        return False
    return _foreground() == hwnd and target.visible()


def foreground(names: list[str] | None = None) -> Window | None:
    hwnd = _foreground()
    if not _main(hwnd) or _iconic(hwnd):
        return None
    app = _identity(hwnd)
    if not app:
        return None
    name = app.match(names) if names is not None else app.known() or app.path
    return Window(name, app) if name and _foreground() == hwnd else None


def visible_apps() -> list[dict[str, str]]:
    apps = {}

    @_enum_proc
    def visit(hwnd, _):
        if _main(hwnd) and not _iconic(hwnd):
            app = _identity(hwnd)
            if app:
                name = app.known() or ntpath.splitext(ntpath.basename(app.path))[0]
                apps[ntpath.normcase(app.path)] = {"name": name, "path": app.path}
        return True

    _enumerate(visit, 0)
    return sorted(apps.values(), key=lambda item: item["name"].casefold())
