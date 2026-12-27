"""Dashboard-only updates from the public stable release. No URLs or paths come from the UI."""

import hashlib
import http.client
import json
import logging
import re
import subprocess
import tempfile
import threading
import time
import urllib.parse
import urllib.request
from pathlib import Path

from version import VERSION


RELEASES = "https://github.com/Lreb2006/FocusFortress/releases"
SETUP = "FocusFortress-Setup.exe"


def clear_cached_setup(data):
    folder = data / "updates"
    if folder.is_symlink() or folder.is_junction():
        return
    # Windows holds a lock on the installer until its process has exited.
    for _ in range(40):
        try:
            (folder / SETUP).unlink(missing_ok=True)
        except PermissionError:
            time.sleep(.25)
            continue
        except OSError:
            return
        try:
            folder.rmdir()
        except OSError:
            pass
        return


def version_number(value):
    if not isinstance(value, str) or not re.fullmatch(r"[0-9]{1,5}(\.[0-9]{1,5}){2}", value):
        raise ValueError("版本号无效")
    return tuple(map(int, value.split(".")))


def release_info(raw):
    data = json.loads(raw)
    if not isinstance(data, dict):
        raise ValueError("更新信息无效")
    if version_number(data.get("version")) <= version_number(VERSION):
        return None
    size = data.get("size")
    changes = data.get("changes")
    if (type(size) is not int or not 0 < size <= 250 * 1024 * 1024
            or not isinstance(data.get("sha256"), str)
            or not re.fullmatch("[0-9a-f]{64}", data["sha256"])
            or not isinstance(changes, list)
            or not all(isinstance(line, str) for line in changes)):
        raise ValueError("更新信息不完整")
    return {key: data[key] for key in ("version", "sha256", "size", "changes")}


class GitHubRedirects(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urllib.parse.urlsplit(newurl)
        if target.scheme != "https" or target.netloc not in (
            "github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"
        ):
            raise ValueError("更新地址异常")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(path):
    request = urllib.request.Request(RELEASES + path, headers={
        "User-Agent": "FocusFortress/" + VERSION, "Cache-Control": "no-cache"
    })
    return urllib.request.build_opener(GitHubRedirects()).open(request, timeout=15)


def download(info, folder, progress):
    if folder.is_symlink() or folder.is_junction():
        raise ValueError("更新缓存目录异常")
    folder.mkdir(exist_ok=True)
    digest = hashlib.sha256()
    count = 0
    path = folder / SETUP
    with tempfile.NamedTemporaryFile(dir=folder, prefix="FocusFortress-", suffix=".part", delete=False) as output:
        temp = Path(output.name)
    try:
        with fetch("/download/v" + info["version"] + "/" + SETUP) as source, temp.open("wb") as output:
            while block := source.read(128 * 1024):
                count += len(block)
                if count > info["size"]:
                    raise ValueError("安装包大小不符")
                digest.update(block)
                output.write(block)
                progress(count * 100 // info["size"])
        if count != info["size"] or digest.hexdigest() != info["sha256"]:
            raise ValueError("安装包校验失败")
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


class Updater:
    def __init__(self, folder):
        self.folder = folder / "updates"
        self.status = {"current": VERSION, "phase": "idle"}
        self.next_check = 0
        self.release = None

    def check_if_due(self):
        if time.monotonic() >= self.next_check and self.status["phase"] in ("idle", "current", "error"):
            self.start("checkUpdate")

    def start(self, action):
        # Commands come from the single Tk thread. Workers publish complete snapshots.
        if self.status["phase"] in ("checking", "downloading", "installing"):
            return
        if action == "downloadUpdate":
            if not self.release or self.status["phase"] not in ("available", "failed"):
                raise ValueError("请先检查更新")
            self.status = {**self.status, "phase": "downloading", "percent": 0}
            target = self._download
        else:
            if self.status["phase"] == "ready":
                return
            self.next_check = time.monotonic() + 6 * 3600
            self.status = {"current": VERSION, "phase": "checking"}
            target = self._check
        threading.Thread(target=target, daemon=True).start()

    def _check(self):
        self.release = None
        try:
            with fetch("/latest/download/update.json") as response:
                self.release = release_info(response.read(32768))
        except (OSError, http.client.HTTPException, ValueError):
            self.status = {"current": VERSION, "phase": "error"}
            return
        if self.release:
            self.status = {"current": VERSION, "phase": "available", "version": self.release["version"],
                           "changes": self.release["changes"], "size": self.release["size"]}
        else:
            self.status = {"current": VERSION, "phase": "current"}

    def _download(self):
        def progress(percent):
            self.status = {**self.status, "percent": percent}

        try:
            download(self.release, self.folder, progress)
        except (OSError, http.client.HTTPException, ValueError):
            logging.warning("Update download or verification failed")
            self.status = {**self.status, "phase": "failed"}
            return
        self.status = {**self.status, "phase": "ready"}

    def install(self, engine, stop):
        if self.status["phase"] != "ready":
            raise ValueError("请先下载更新")
        path = self.folder / SETUP
        try:
            with path.open("rb") as file:
                if hashlib.file_digest(file, "sha256").hexdigest() != self.release["sha256"]:
                    raise ValueError("安装包已改变，请重新下载")
            with engine.lock:
                state = engine.snapshot()
                if state["updateBusy"]:
                    raise RuntimeError("请先结束当前等待或娱乐")
                args = [str(path), "--update"]
                # Timed pauses survive upgrades in SQLite, including expiry during setup.
                if state["paused"] and state.get("pauseUntil") is None:
                    args.append("--start-paused")
                if state["manual"]:
                    args.append("--start-manual")
                subprocess.Popen(args, cwd=self.folder, creationflags=subprocess.CREATE_NO_WINDOW)
                self.status = {**self.status, "phase": "installing"}
                stop.set()
        except RuntimeError as exc:
            raise ValueError(str(exc)) from exc
        except (ValueError, OSError) as exc:
            self.status = {**self.status, "phase": "failed"}
            raise ValueError("安装包不可用，请重新下载") from exc
