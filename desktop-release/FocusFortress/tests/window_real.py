"""Check the packaged tray, its frameless Panel.exe child and the shell icon."""

import ctypes as ct
from ctypes import wintypes as wt
from pathlib import Path
import shutil
import tempfile
import subprocess
import os
import sys
import time

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE))
from bridge import endpoint, post  # noqa: E402
import windows_apps as win  # noqa: E402

user = ct.WinDLL("user32")
gdi = ct.WinDLL("gdi32")
user.SendMessageW.restype = wt.HANDLE
user.SendMessageW.argtypes = (wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM)
user.GetClassLongPtrW.restype = wt.HANDLE
user.GetClassLongPtrW.argtypes = (wt.HWND, ct.c_int)
user.GetDC.restype = gdi.CreateCompatibleDC.restype = gdi.CreateCompatibleBitmap.restype = (
    gdi.SelectObject.restype
) = wt.HANDLE


def windows(tray_pid, panel_path):
    panel = []
    tray = []

    @win._enum_proc
    def visit(hwnd, _):
        cls = ct.create_unicode_buffer(128)
        win._class_name(hwnd, cls, len(cls))
        if not cls.value.startswith("FocusFortress"):
            return True
        number = wt.DWORD()
        win._window_pid(hwnd, ct.byref(number))
        if number.value == tray_pid and cls.value.endswith("SystemTrayIcon"):
            tray.append(hwnd)
        if cls.value != "FocusFortressPanel" or not win._shown(hwnd):
            return True
        # The tray and panel no longer share a PID. Match only this test's
        # isolated copy, never a user's open panel or a preview.
        process = win._open(0x1000, False, number.value)
        if not process:
            return True
        try:
            image = ct.create_unicode_buffer(32768)
            size = wt.DWORD(len(image))
            if win._image(process, 0, image, ct.byref(size)) and Path(image.value) == panel_path:
                panel.append(hwnd)
        finally:
            win._close(process)
        return True

    win._enumerate(visit, 0)
    return panel, tray


def check_panel(hwnd):
    assert not (win._style(hwnd, -16) & 0x00C00000), "Native title bar is present"
    assert win._style(hwnd, -20) & 0x00040000, "Missing taskbar window style"
    # Panel.exe sets WNDCLASS.hIcon. Windows falls back to the class icon
    # when a window has no per-instance WM_SETICON override.
    large = user.SendMessageW(hwnd, 0x007F, 1, 0) or user.GetClassLongPtrW(hwnd, -14)
    small = user.SendMessageW(hwnd, 0x007F, 0, 0) or user.GetClassLongPtrW(hwnd, -34)
    check_icon(large)
    check_icon(small or large)


def check_icon(handle):
    assert handle, "Missing window icon"
    size = 32
    screen = wt.HDC(user.GetDC(None))
    dc = wt.HDC(gdi.CreateCompatibleDC(screen))
    bitmap = wt.HANDLE(gdi.CreateCompatibleBitmap(screen, size, size))
    old = wt.HANDLE(gdi.SelectObject(dc, bitmap))
    try:
        gdi.PatBlt(dc, 0, 0, size, size, 0xFF0062)
        assert user.DrawIconEx(dc, 0, 0, wt.HANDLE(handle), size, size, 0, None, 3)
        memory = ct.create_string_buffer(size * size * 4)
        assert gdi.GetBitmapBits(bitmap, len(memory), memory)
        pixels = memory.raw

        def blue(i):
            b, g, r = pixels[4 * i : 4 * i + 3]
            return b > 180 and b - r > 90 and b - g > 75

        count = sum(blue(i) for i in range(size * size))
        row = [blue(16 * size + i) for i in range(size)]
        bars = sum(v and (not i or not row[i - 1]) for i, v in enumerate(row))
        print("Icon: blue pixels", count, "center bars", bars)
        assert 230 < count < 540 and bars == 3
    finally:
        gdi.SelectObject(dc, old)
        gdi.DeleteObject(bitmap)
        gdi.DeleteDC(dc)
        user.ReleaseDC(None, screen)


def wait(check):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        value = check()
        if value:
            return value
        time.sleep(0.1)
    raise AssertionError("Desktop window state timed out")


def test(folder):
    install = folder / "test-app"
    shutil.copytree(BASE.parent / "dist/FocusFortress", install)
    path = install / "FocusFortress.exe"
    panel_path = install / "Panel.exe"
    assert panel_path.is_file(), "Build the packaged Panel.exe first"
    env = dict(os.environ, LOCALAPPDATA=str(folder), WEBVIEW2_USER_DATA_FOLDER=str(folder / "WebView"))
    data = folder / "FocusFortress"
    proc = subprocess.Popen([str(path), "--start-paused"], env=env)
    try:
        wait(lambda: (data / "run.json").exists())
        info = endpoint(data)
        assert post(info, {"op": "state"}, "admin")["paused"]
        hwnd, = wait(lambda: windows(proc.pid, panel_path)[0])
        assert (folder / "WebView").is_dir(), "WebView2 did not use the isolated profile"
        check_panel(hwnd)
        win._show(hwnd, 6)  # SW_MINIMIZE
        wait(lambda: win._iconic(hwnd))
        subprocess.run([str(path)], env=env, check=True, timeout=8)
        wait(lambda: not win._iconic(hwnd))
        assert windows(proc.pid, panel_path)[0] == [hwnd]
        print("Second launch restored the original frameless Panel.exe window")
        user.SendMessageW(hwnd, 0x0010, 0, 0)
        wait(lambda: not windows(proc.pid, panel_path)[0])
        assert proc.poll() is None
        tray = wait(lambda: windows(proc.pid, panel_path)[1])
        # pystray's icon and menu share a class; only the icon handles this message.
        for handle in tray:
            user.SendMessageW(handle, 0x040B, 0, 0x0202)
        reopened, = wait(lambda: windows(proc.pid, panel_path)[0])
        check_panel(reopened)
        print("Close left tray running, tray reopened one native panel")
        post(info, {"op": "quit"}, "admin")
        assert proc.wait(timeout=7) == 0
        wait(lambda: not windows(proc.pid, panel_path)[0])
        assert not (data / "errors.log").stat().st_size
    except Exception:
        log = data / "errors.log"
        if log.exists():
            print(log.read_text(errors="replace")[-1400:])
        raise
    finally:
        if proc.poll() is None:
            try:
                post(endpoint(data), {"op": "quit"}, "admin")
                proc.wait(6)
            except (OSError, subprocess.TimeoutExpired):
                proc.terminate()
                proc.wait(5)


if __name__ == "__main__":
    temp = tempfile.TemporaryDirectory(dir=BASE.parent, prefix="ff-native-")
    try:
        test(Path(temp.name))
    finally:
        # WebView2 can release cache files shortly after the panel exits.
        deadline = time.monotonic() + 10
        while True:
            try:
                temp.cleanup()
                break
            except PermissionError:
                if time.monotonic() >= deadline:
                    raise
                time.sleep(0.25)
