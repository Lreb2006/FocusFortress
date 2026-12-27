"""Run only on Windows after packaging. Uses temporary browser profiles, host
registration and an isolated copy of the ledger. Does not touch existing keys."""

import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import winreg
from contextlib import contextmanager

BASE = Path(__file__).resolve().parents[1]
WORK = BASE.parent
BUNDLE = WORK / "dist/FocusFortress"
sys.path.insert(0, str(BASE))

from bridge import endpoint, ORIGIN, post  # noqa: E402
from engine import Engine  # noqa: E402
from rules import defaults  # noqa: E402


@contextmanager
def native_host(root, channel):
    browser = r"Google\Chrome" if channel == "chrome" else r"Microsoft\Edge"
    name = "com.focusfortress.bridge"
    parent = "Software\\" + browser + r"\NativeMessagingHosts"
    key = parent + "\\" + name
    registry = winreg.HKEY_CURRENT_USER
    # Do not replace or remove an existing host. Simulate the installer's
    # single default value and remove it even on a browser assertion failure.
    if "--installed-host" in sys.argv:
        installed = Path(os.environ["LOCALAPPDATA"]) / "Programs/FocusFortress"
        with winreg.OpenKey(registry, key) as handle:
            manifest = Path(winreg.QueryValueEx(handle, "")[0])
        assert manifest == installed / "host.json"
        spec = json.loads(manifest.read_text(encoding="utf-8-sig"))
        assert Path(spec["path"]) == installed / "Bridge.exe"
        assert spec["allowed_origins"] == [ORIGIN]
        yield
        return
    try:
        with winreg.OpenKey(registry, key):
            raise RuntimeError("An installed host is present. Skipping temporary registration.")
    except FileNotFoundError:
        pass
    manifest = root / "host.json"
    manifest.write_text(
        json.dumps(
            dict(
                name=name,
                description="FocusFortress Test",
                path=str(BUNDLE / "Bridge.exe"),
                type="stdio",
                allowed_origins=[ORIGIN],
            )
        ),
        encoding="utf-8",
    )
    try:
        with winreg.OpenKey(registry, parent):
            existed = True
    except FileNotFoundError:
        existed = False
    try:
        with winreg.CreateKey(registry, key) as handle:
            if winreg.QueryInfoKey(handle)[:2] != (0, 0):
                raise RuntimeError("The test key is occupied.")
            winreg.SetValueEx(handle, "", 0, winreg.REG_SZ, str(manifest))
        yield
    finally:
        with winreg.OpenKey(registry, key, 0, winreg.KEY_READ | winreg.KEY_WRITE) as handle:
            if winreg.QueryValueEx(handle, "")[0] == str(manifest):
                winreg.DeleteValue(handle, "")
            empty = winreg.QueryInfoKey(handle)[:2] == (0, 0)
        if empty:
            winreg.DeleteKey(registry, key)
        if not existed:
            with winreg.OpenKey(registry, parent) as handle:
                empty = winreg.QueryInfoKey(handle)[:2] == (0, 0)
            if empty:
                winreg.DeleteKey(registry, parent)


def exercise(channel, real_site):
    with tempfile.TemporaryDirectory(
        dir=WORK, prefix="ff-browser-", ignore_cleanup_errors=True
    ) as scratch:
        root = Path(scratch)
        data = root / "FocusFortress"
        data.mkdir()
        engine = Engine(data / "focus.db")
        cfg = defaults()
        cfg.update(slots=[], restWait=1, studyApps="off", skin="fish")
        if "--fullwait" not in sys.argv:
            cfg["studyWait"] = 3
        cfg["lists"][0] = [{"name": "ankiweb.net", "sub": True}]
        cfg["lists"][1] = [{"name": name, "sub": True} for name in ("fun.test", "bilibili.com", "x.com")]
        engine.configure(engine.revision, cfg)
        engine.shutdown()
        gui = subprocess.Popen(
            [str(BUNDLE / "FocusFortress.exe"), "--headless", "--data-dir", str(data)],
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        try:
            for _ in range(100):
                if (data / "run.json").exists():
                    break
                time.sleep(0.1)
            info = endpoint(data)
            post(info, {"op": "manual", "value": True}, "admin")
            with native_host(root, channel):
                subprocess.run(
                    [
                        "node",
                        str(BASE / "tests/browser_real.cjs"),
                        str(root),
                        channel,
                        "live" if real_site else "local",
                    ],
                    check=True,
                    timeout=500,
                    env={
                        **os.environ,
                        "FF_FULLWAIT": "1" if "--fullwait" in sys.argv else "0",
                        "FF_NATURAL": "1" if "--natural" in sys.argv else "0",
                        "FF_FIVE": "1" if "--five-minutes" in sys.argv else "0",
                        "FF_RECOVER": "1" if "--reconnect" in sys.argv else "0",
                        "FF_PAUSE_RESUME": "1" if "--pause-resume" in sys.argv else "0",
                        "FF_EVIDENCE": "1" if "--capture" in sys.argv else "0",
                    },
                )
            assert gui.wait(6) == 0
            assert not (data / "run.json").exists()
            assert not (data / "errors.log").stat().st_size
        finally:
            if gui.poll() is None:
                try:
                    post(endpoint(data), {"op": "quit"}, "admin")
                    gui.wait(5)
                except (OSError, subprocess.TimeoutExpired):
                    gui.terminate()
                    gui.wait(5)


if __name__ == "__main__":
    for browser in ["chrome", "msedge"]:
        if "--only" not in sys.argv or browser in sys.argv:
            exercise(browser, "--live" in sys.argv)
