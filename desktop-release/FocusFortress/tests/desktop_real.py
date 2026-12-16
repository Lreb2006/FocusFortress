"""Interactive desktop integration. Only disposable test EXEs are on the list.
Run separately from unittest, on an unlocked Windows desktop."""

import ctypes
import os
from ctypes import wintypes as wt
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import tkinter as tk
from unittest.mock import patch

BASE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BASE))
from bridge import endpoint, post  # noqa: E402
from desktop import Desktop  # noqa: E402
from engine import Engine  # noqa: E402
from rules import defaults  # noqa: E402
import windows_apps as windows  # noqa: E402

USER = ctypes.WinDLL("user32")
USER.SetForegroundWindow.argtypes = [wt.HWND]
USER.GetForegroundWindow.restype = wt.HWND
USER.IsIconic.argtypes = [wt.HWND]
USER.IsWindowVisible.argtypes = [wt.HWND]
USER.ShowWindowAsync.argtypes = [wt.HWND, ctypes.c_int]
USER.PostMessageW.argtypes = [wt.HWND, wt.UINT, wt.WPARAM, wt.LPARAM]
COMPILER = Path(r"C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe")


def build_sample(folder):
    sample = folder / "bilibili.exe"
    subprocess.run(
        [
            str(COMPILER),
            "/nologo",
            "/target:winexe",
            "/codepage:65001",
            "/reference:System.Windows.Forms.dll,System.Drawing.dll",
            "/out:" + str(sample),
            "/lib:" + str(COMPILER.parent / "WPF"),
            "/reference:UIAutomationClient.dll,UIAutomationTypes.dll,WindowsBase.dll",
            str(BASE / "tests/Sample.cs"),
        ],
        check=True,
    )
    return sample


def packaged(folder, source=False):
    # Real main loop and tray. Only an exact path inside our test folder matches.
    sample = build_sample(folder)
    selector = folder / "TestSelector.exe"
    shutil.copyfile(sample, selector)
    config = defaults()
    config.update(slots=[], webEnabled=False, tomatoEnabled=False, restWait=1, daily=2)
    config["lists"][2] = [{"name": str(sample)}]
    data = folder / "FocusFortress"
    data.mkdir()
    seed = Engine(data / "focus.db")
    seed.configure(seed.revision, config)
    # Leave enough time for two 1-minute choices. Lowering daily to 1 minute
    # during the second grant then gives a short, real expiry without faking time.
    initial = 44000
    with seed.db:
        seed.db.execute(
            "INSERT INTO sessions VALUES('seed', ?, 'seed', ?, ?)",
            (seed.day.isoformat(), seed.now() - initial, initial),
        )
    seed.shutdown()
    install = folder / "test-app"
    shutil.copytree(BASE if source else BASE.parent / "dist/FocusFortress", install)
    assert (install / "Panel.exe").is_file(), "Build Panel.exe first"
    command = [sys.executable, "-B", install / "main.py"] if source else [install / "FocusFortress.exe"]
    environment = dict(
        os.environ, LOCALAPPDATA=str(folder), WEBVIEW2_USER_DATA_FOLDER=str(folder / "WebView")
    )
    app = subprocess.Popen([*command, "--tray", "--start-paused"], env=environment)
    proc = None
    handle = None

    def wait(check, what, timeout=20):
        deadline = time.monotonic() + timeout
        while not (result := check()):
            if time.monotonic() > deadline:
                log = data / "errors.log"
                detail = log.read_text(errors="replace")[-700:] if log.exists() else ""
                raise AssertionError(
                    f"{what}, sample active={USER.GetForegroundWindow() == handle}, "
                    f"minimized={handle and USER.IsIconic(handle)}. {detail}"
                )
            time.sleep(0.04)
        return result

    def surface(kind="Gate"):
        found = []

        @windows._enum_proc
        def visit(hwnd, _):
            cls = ctypes.create_unicode_buffer(80)
            windows._class_name(hwnd, cls, len(cls))
            if cls.value != "FocusFortress" + kind or not USER.IsWindowVisible(hwnd):
                return True
            pid = wt.DWORD()
            windows._window_pid(hwnd, ctypes.byref(pid))
            process = windows._open(0x1000, False, pid.value)
            if not process:
                return True
            try:
                image = ctypes.create_unicode_buffer(32768)
                size = wt.DWORD(len(image))
                if windows._image(process, 0, image, ctypes.byref(size)):
                    if Path(image.value) == install / "Panel.exe":
                        found.append((hwnd, pid.value))
            finally:
                windows._close(process)
            return True

        windows._enumerate(visit, 0)
        return found[0] if found else None

    def launch(index):
        nonlocal proc, handle
        path = folder / f"sample{index}.hwnd"
        proc = subprocess.Popen([str(sample), str(path)])
        wait(lambda: path.exists() and path.stat().st_size, "Sample did not open", 25)
        handle = int(path.read_text())
        assert windows._identity(handle).pid == proc.pid
        if USER.GetForegroundWindow() != handle and not USER.IsIconic(handle):
            subprocess.run([str(sample), "focus", str(handle)], check=True, timeout=4)
        return path

    def invoke(target, label):
        hwnd, pid = target
        result = subprocess.run([sample, "invoke", str(hwnd), str(pid), label], timeout=20)
        if result.returncode == 7:
            names = (folder / "buttons.txt").read_text(encoding="utf-8")
            raise AssertionError(f"Button {label} not found; accessible buttons: {names}")
        result.check_returncode()

    def focus_gate(gate):
        hwnd, pid = gate
        if windows.has_foreground(pid) or USER.SetForegroundWindow(hwnd):
            return
        # A frameless WebView host isn't a UIA focusable control. Use the
        # foreground WinForms launcher, with the expected process ID checked.
        selector_path = folder / "selector.hwnd"
        signal = folder / "select-now"
        selector_path.unlink(missing_ok=True)
        signal.unlink(missing_ok=True)
        helper = subprocess.Popen([selector, "select", str(hwnd), str(pid)])
        try:
            wait(lambda: selector_path.exists() and selector_path.stat().st_size, "No selector")
            other = int(selector_path.read_text())
            if USER.GetForegroundWindow() != other:
                subprocess.run([selector, "focus", str(other)], check=True, timeout=20)
            signal.touch()
            assert helper.wait(12) == 0
            wait(lambda: windows.has_foreground(pid), "Gate did not receive focus")
        finally:
            if helper.poll() is None:
                helper.terminate()
                helper.wait(15)

    def approve():
        gate = wait(lambda: USER.IsIconic(handle) and surface(), "Gate not visible")
        focus_gate(gate)
        print("Gate received foreground", flush=True)
        invoke(gate, "1分钟")
        print("Invoked 1-minute choice", flush=True)
        strip = wait(lambda: not USER.IsIconic(handle) and surface("Strip"), "Strip not visible")
        grant = post(info, {"op": "state"}, "admin")["pass"]
        assert grant and grant["end"] - grant["start"] == 60000
        assert grant["name"] == sample.name and not surface()
        assert not windows.has_foreground(strip[1])
        return strip

    try:
        wait(lambda: (data / "run.json").is_file(), "App did not start")
        info = endpoint(data)
        state = post(info, {"op": "state"}, "admin")
        assert state["config"] == config and state["paused"]
        path = launch(1)
        wait(lambda: USER.GetForegroundWindow() == handle, "Paused sample is not the foreground")
        time.sleep(0.6)
        assert not USER.IsIconic(handle) and not surface(), "Paused sample was intercepted"
        print("Paused tray did not intervene", flush=True)
        if USER.GetForegroundWindow() != handle:
            subprocess.run([sample, "focus", str(handle)], check=True, timeout=5)
        post(info, {"op": "pause", "value": False}, "admin")
        wait(lambda: USER.IsIconic(handle) and surface(), "Gate not visible")
        state = post(info, {"op": "state"}, "admin")
        assert not state["paused"] and state["spent"] == initial and not state["pass"]
        print("Tray minimized exact target and showed a native gate", flush=True)
        strip = approve()
        invoke(strip, "提前结束")
        assert proc.wait(5) == 0 and path.with_suffix(".hwnd.closed").exists()
        state = post(info, {"op": "state"}, "admin")
        assert not state["pass"] and initial < state["spent"] < 60000
        print("1-minute choice restored target; strip stopped it after", state["spent"] - initial, "ms", flush=True)
        path = launch(2)
        approve()
        config["daily"] = 1
        post(info, {"op": "configure", "config": config, "revision": state["revision"]}, "admin")
        assert proc.wait(20) == 0 and path.with_suffix(".hwnd.closed").exists()
        state = post(info, {"op": "state"}, "admin")
        assert not state["pass"] and state["spent"] == 60000 and not state["remaining"]
        print("Natural expiry closed the sample and stopped exactly at the daily cap", flush=True)
        config.update(daily=2, restWait=15)
        post(info, {"op": "configure", "config": config, "revision": state["revision"]}, "admin")
        launch(3)
        wait(lambda: USER.IsIconic(handle) and surface(), "Reactivation not intercepted")
        post(info, {"op": "quit"}, "admin")
        assert app.wait(7) == 0
        wait(lambda: not USER.IsIconic(handle) and USER.IsWindowVisible(handle), "Exit did not restore")
        assert proc.poll() is None and not (data / "run.json").exists()
        assert (data / "errors.log").stat().st_size == 0
        print("Quitting tray while waiting restored original window; no background process", flush=True)
    finally:
        if app.poll() is None:
            try:
                post(endpoint(data), {"op": "quit"}, "admin")
                app.wait(6)
            except (OSError, subprocess.TimeoutExpired):
                app.terminate()
                app.wait(5)
        if proc and proc.poll() is None:
            identity = windows._identity(handle) if handle else None
            if identity and identity.pid == proc.pid:
                USER.PostMessageW(handle, 0x0010, 0, 0)
            else:
                proc.terminate()
            proc.wait(6)


def run(folder):
    sample = build_sample(folder)
    editor = folder / "Cursor.exe"
    shutil.copyfile(sample, editor)
    selector_app = folder / "TestSelector.exe"
    shutil.copyfile(sample, selector_app)
    cfg = defaults()
    cfg.update(slots=[], studyWait=2, restWait=1, webEnabled=False)
    cfg["lists"][2] = [{"name": str(name)} for name in (sample, editor)]
    root = tk.Tk()
    root.withdraw()
    root.update()
    db = Engine(folder / "focus.db")
    db.configure(db.revision, cfg)
    db.set_manual(True)
    desk = Desktop(root, db, lambda message: print("Windows notification delivered", flush=True))
    children = []

    def until(check, what, timeout=3):
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            root.update()
            desk.tick()
            root.update()
            if check():
                return
            time.sleep(0.06)
        raise AssertionError(what + " gate=" + str(desk.gate.layout if desk.gate else None))

    def pump(seconds):
        end = time.monotonic() + seconds
        until(lambda: time.monotonic() >= end, "pump", seconds + 1)

    def focus(handle):
        if USER.GetForegroundWindow() == handle or USER.SetForegroundWindow(handle):
            return True
        with subprocess.Popen([str(sample), "focus", str(handle)]) as helper:
            while helper.poll() is None:
                root.update()
                time.sleep(0.02)
        assert helper.returncode == 0
        return USER.GetForegroundWindow() == handle

    def launch(exe):
        path = exe.with_suffix(".hwnd")
        proc = subprocess.Popen([str(exe), str(path)])
        children.append((proc, path))
        deadline = time.monotonic() + 25
        while not path.exists() or not path.stat().st_size:
            assert proc.poll() is None and time.monotonic() < deadline
            time.sleep(0.04)
        handle = int(path.read_text())
        item = windows._identity(handle)
        assert item and item.pid == proc.pid and Path(item.path) == exe
        assert focus(handle), "Could not activate the test window"
        desk.tick()
        until(lambda: USER.IsIconic(handle) and desk.gate, "Window not intercepted")
        assert desk.gate.target.name == str(exe)
        print("Intercepted", exe.name, "real HWND minimized; gate", desk.gate.layout[0], flush=True)
        return proc, handle, path

    def activate_gate():
        gate = desk.gate
        pump(0.15)
        if not gate.focused():
            selector = folder / "selector.hwnd"
            signal = folder / "select-now"
            signal.unlink(missing_ok=True)
            selector.unlink(missing_ok=True)
            proc = subprocess.Popen(
                [str(selector_app), "select", str(int(gate.top.wm_frame(), 0)), str(os.getpid())]
            )
            children.append((proc, selector))
            until(lambda: selector.exists() and selector.stat().st_size, "Selector did not start")
            assert focus(int(selector.read_text()))
            signal.touch()
            until(lambda: proc.poll() is not None, "Selection did not finish")
            assert proc.returncode == 0
        until(gate.focused, "Gate is not the foreground window")

    def first_minute():
        activate_gate()
        until(lambda: desk.gate and desk.gate.layout[0] == "choose", "No duration choice", 5)
        row = desk.gate.center.winfo_children()[0]
        choice = row.winfo_children()[0]
        assert choice.cget("text") == "1 分钟"
        choice.invoke()
        until(lambda: db.grant and desk.strip and not desk.gate, "Approval did not start grant")

    def cleanup_window(proc, path):
        if proc.poll() is not None:
            return
        if not path.exists() or not path.stat().st_size:
            proc.terminate()
            proc.wait(timeout=5)
            return
        hwnd = int(path.read_text())
        item = windows._identity(hwnd)
        if item and item.pid == proc.pid:
            USER.PostMessageW(hwnd, 0x0010, 0, 0)
        proc.wait(timeout=5)

    try:
        proc, hwnd, handle_file = launch(sample)
        activate_gate()
        pump(1.1)
        assert desk.gate.timer.cget("text") == "00:01"
        desk.gate.top.iconify()
        pump(0.42)
        assert desk.gate.timer.cget("text") == "00:02"
        desk.gate.top.deiconify()
        activate_gate()
        desk.gate.top.event_generate("<Escape>")
        pump(0.45)
        assert not desk.gate and USER.IsIconic(hwnd) and db.snapshot()["spent"] == 0
        print("Minimizing gate reset the wait; Escape left window minimized and spent zero", flush=True)
        USER.ShowWindowAsync(hwnd, 9)
        focus(hwnd)
        until(lambda: desk.gate and USER.IsIconic(hwnd), "Reactivation did not request a fresh wait")
        first_minute()
        assert USER.IsWindowVisible(hwnd) and not USER.IsIconic(hwnd)
        print("Duration button restored the original HWND and started the strip", flush=True)
        pump(0.4)
        # Click the real strip control, not the engine method.
        desk.strip.top.winfo_children()[-1].invoke()
        until(lambda: proc.poll() is not None, "Entertainment sample did not exit")
        assert proc.returncode == 0 and handle_file.with_suffix(".hwnd.closed").exists()
        spent = db.snapshot()["spent"]
        assert 350 <= spent < 6000
        print("Normal close reached sample and only actual elapsed time was charged", spent, flush=True)
        db.set_manual(False)
        other, handle, path = launch(editor)
        first_minute()
        pump(0.35)
        desk.strip.top.winfo_children()[-1].invoke()
        pump(0.55)
        assert other.poll() is None and not USER.IsIconic(handle) and not desk.gate
        assert not db.grant and db.snapshot()["spent"] > spent
        print("Developer sample stayed open and did not prompt repeatedly", flush=True)
        USER.ShowWindowAsync(handle, 6)
        pump(0.35)
        USER.ShowWindowAsync(handle, 9)
        focus(handle)
        until(lambda: desk.gate and USER.IsIconic(handle), "Developer reactivation not intercepted")
        db.set_paused(True)
        desk.close()
        until(lambda: not USER.IsIconic(handle), "Original window not restored by pause")
        assert not desk.gate and other.poll() is None
        print("Reactivation intercepted, pause restored original editor", flush=True)
    finally:
        db.set_paused(True)
        desk.close()
        root.destroy()
        for proc, path in children:
            cleanup_window(proc, path)
        db.shutdown()


if __name__ == "__main__":
    temp = tempfile.TemporaryDirectory(dir=BASE.parent, prefix="ff-window-")
    try:
        if "--packaged" in sys.argv or "--source" in sys.argv:
            packaged(Path(temp.name), source="--source" in sys.argv)
        else:
            # Keep coverage of the real fallback even when Panel.exe is built.
            with patch("desktop.Panel", side_effect=FileNotFoundError):
                run(Path(temp.name))
    finally:
        # WebView2's network process can release its cache after Panel.exe exits.
        deadline = time.monotonic() + 10
        while True:
            try:
                temp.cleanup()
                break
            except PermissionError:
                if time.monotonic() >= deadline:
                    raise
                time.sleep(0.25)
