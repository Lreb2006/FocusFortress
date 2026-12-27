"""One foreground grant at a time, shared between desktop and browser adapters."""

import json
import math
import secrets
import sqlite3
import threading
import time
from dataclasses import dataclass
from functools import wraps

from rules import (
    AppTarget, MODE_FIELDS, clean_config, classify, defaults, display, load_config,
    local_day, mode_for, reset_at, schedule,
)


def synchronized(function):
    @wraps(function)
    def call(self, *args, **kwargs):
        with self.lock:
            return function(self, *args, **kwargs)

    return call


@dataclass
class Wait:
    rule: tuple
    study: bool
    ticket: str
    started: int | None
    last: int


@dataclass
class Grant:
    owner: str
    target: str | AppTarget
    rule: tuple
    ticket: str
    study: bool
    start: int
    end: int
    last: int
    checkpoint: int


class Engine:
    def __init__(self, path, now=None, monotonic=None):
        self.lock = threading.RLock()
        self.now = now or (lambda: time.time_ns() // 1_000_000)
        self.monotonic = monotonic or (lambda: time.monotonic_ns() // 1_000_000)
        self.db = sqlite3.connect(path, timeout=5, check_same_thread=False)
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, value TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS pause (
                id INTEGER PRIMARY KEY CHECK(id=1), started INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS sessions (
                ticket TEXT PRIMARY KEY, day TEXT NOT NULL, name TEXT NOT NULL,
                started INTEGER NOT NULL, elapsed INTEGER NOT NULL CHECK(elapsed>=0));
            CREATE INDEX IF NOT EXISTS by_day ON sessions(day);
            CREATE INDEX IF NOT EXISTS recent ON sessions(started DESC);
        """)
        with self.db:
            self.db.execute("INSERT OR IGNORE INTO settings VALUES(1,1,?)", (json.dumps(defaults()),))
        self.revision, config = self.db.execute("SELECT revision,value FROM settings").fetchone()
        self.config = load_config(json.loads(config))
        self.day = None
        self.spent = 0
        self.tomato = "unknown"
        self.grant = None
        self.waiting = {}
        self.ended = {}
        pause = self.db.execute("SELECT started FROM pause WHERE id=1").fetchone()
        self.pause_started = pause[0] if pause else None
        self.suspended = False
        self.manual = False
        self.stopped = False
        self.web_clients = {}
        self.last_tick = self.now()
        self._tick()

    def _study(self, now):
        scheduled, next_start = schedule(self.config["slots"], now)
        tomato = self.config["tomatoEnabled"] and self.tomato == "running"
        return self.manual or scheduled or tomato, next_start, tomato

    def _limit(self, now, study, next_start):
        remaining = self.config["daily"] * 60000 - self.spent
        if self.grant:
            remaining -= max(0, min(self.grant.end, now) - self.grant.start)
        max_ms = self.config["studyMax" if study else "restMax"] * 60000
        allowed = min(remaining, max_ms, reset_at(now) - now)
        if not study and next_start:
            allowed = min(allowed, next_start - now)
        return max(0, math.ceil(remaining / 1000)), max(0, allowed // 1000)

    def _checkpoint(self, now):
        g = self.grant
        stop = max(g.checkpoint, min(g.end, now))
        with self.db:
            self.db.execute("UPDATE sessions SET elapsed=? WHERE ticket=?", (stop - g.start, g.ticket))
        g.checkpoint = stop

    def _end(self, now, finish=False):
        """A rule removal, exit or lost connection must never close a window."""
        g = self.grant
        if g is None:
            return
        self._checkpoint(now)
        self.spent += g.checkpoint - g.start
        if finish and g.rule[0] in ("fun", "app"):
            self.ended[g.owner] = (g, self.monotonic() + 8000)
        self.grant = None

    @property
    def pause_until(self):
        if self.pause_started is None or self.config["pauseUnlimited"]:
            return None
        return self.pause_started + self.config["pauseMinutes"] * 60000

    def _expire_pause(self, now):
        deadline = self.pause_until
        if deadline is not None and not self.pause_started <= now < deadline:
            with self.db:
                self.db.execute("DELETE FROM pause WHERE id=1")
            self.pause_started = None

    @property
    @synchronized
    def paused(self):
        # The tray checks this even when the panel and browser are closed.
        if self.suspended:
            return True
        self._expire_pause(self.now())
        return self.pause_started is not None

    def _tick(self):
        now, mono = self.now(), self.monotonic()
        self._expire_pause(now)
        gap = now - self.last_tick
        self.last_tick = now
        if gap > 4500 or gap < -1000:
            self.waiting.clear()
        self.waiting = {k: w for k, w in self.waiting.items() if mono - w.last < 86400000}
        self.ended = {k: m for k, m in self.ended.items() if m[1] >= mono}
        study, upcoming, tomato = self._study(now)
        g = self.grant
        if g:
            rule = classify(self.config, g.rule[0] != "app", g.target, study)
            cap = g.start + max(0, self.config["daily"] * 60000 - self.spent)
            g.end = min(g.end, cap)
            if self.paused or rule != g.rule:
                self._end(now)
            elif now < g.checkpoint - 1000:
                self._end(g.checkpoint)
            elif now >= g.end or (study and not g.study) or local_day(now) != self.day:
                self._end(now, True)
            elif g.rule[0] != "app" and mono - g.last > 8000:
                self._end(g.checkpoint)
            else:
                if upcoming and not study:
                    g.end = min(g.end, upcoming)
                # A lost native connection has eight seconds to reattach.
                # Do not charge the whole grace period if it never returns.
                if now - g.checkpoint >= 1000 and (g.rule[0] == "app" or mono - g.last <= 1000):
                    self._checkpoint(now)
        if local_day(now) != self.day:
            self.day = local_day(now)
            self.spent = self.db.execute(
                "SELECT coalesce(sum(elapsed),0) FROM sessions WHERE day=?", (self.day.isoformat(),)
            ).fetchone()[0]
        return now, mono, study, upcoming, tomato

    @synchronized
    def tick(self):
        self._tick()
        return self.grant

    @synchronized
    def app_mode(self):
        return "off" if self.paused else mode_for(self.config, False, self._study(self.now())[0])

    @synchronized
    def restricts_app(self, target):
        return not self.paused and classify(self.config, False, target, self._study(self.now())[0]) is not None

    @synchronized
    def web_heartbeat(self, prefix, browser=None):
        if browser not in ("edge", "chrome"):
            browser = self.web_clients.get(prefix, (None, 0))[0]
        self.web_clients[prefix] = (browser, self.monotonic())

    @synchronized
    def interrupt_wait(self):
        self.waiting.clear()

    @synchronized
    def set_tomato(self, value):
        # The user may have disabled the integration while a poll was in flight.
        if not self.config["tomatoEnabled"]:
            return
        self.tomato = value
        self._tick()

    @synchronized
    def set_manual(self, value):
        self.manual = value
        self._tick()

    @synchronized
    def set_paused(self, value):
        if value == self.paused:
            return
        started = self.now() if value else None
        with self.db:
            if value:
                self.db.execute("INSERT OR REPLACE INTO pause VALUES(1, ?)", (started,))
            else:
                self.db.execute("DELETE FROM pause WHERE id=1")
        self.pause_started = started
        self.suspended = False
        self.waiting.clear()
        self.ended.clear()
        self._tick()

    @synchronized
    def suspend(self):
        """Release restrictions on shutdown or UI failure without starting a user pause."""
        self.suspended = True
        self.waiting.clear()
        self.ended.clear()
        self._tick()

    @synchronized
    def configure(self, revision, raw):
        if self.stopped:
            raise ValueError("程序已退出")
        if type(revision) is not int or revision != self.revision:
            raise ValueError("其他窗口已修改设置，已重新读取")
        if isinstance(raw, dict):
            raw = {
                "skin": self.config["skin"],
                "pauseMinutes": self.config["pauseMinutes"],
                "pauseUnlimited": self.config["pauseUnlimited"],
                **raw,
            }
        config = clean_config(raw)
        # Never extend a pause which expired just before the settings were saved.
        self._expire_pause(self.now())
        if self.grant:
            self._checkpoint(self.now())
        with self.db:
            changed = self.db.execute(
                "UPDATE settings SET value=?,revision=revision+1 WHERE revision=?",
                (json.dumps(config), revision),
            ).rowcount
            if changed != 1:
                raise ValueError("其他窗口已修改设置，已重新读取")
        if any(
            self.config[k] != config[k]
            for k in (
                "studyWait",
                "restWait",
                *MODE_FIELDS,
                "slots",
                "lists",
                "tomatoEnabled",
            )
        ):
            self.waiting.clear()
        if self.config["tomatoEnabled"] != config["tomatoEnabled"]:
            self.tomato = "unknown"
        self.config = config
        self.revision += 1
        self._tick()

    @synchronized
    def stop_current(self, ticket):
        if self.grant and self.grant.ticket == ticket:
            self._end(self.now(), True)

    @synchronized
    def disconnect(self, prefix):
        self.web_clients.pop(prefix, None)
        if self.grant and self.grant.owner.startswith(prefix):
            self._end(self.now())
        for group in (self.waiting, self.ended):
            for key in list(group):
                if key.startswith(prefix):
                    del group[key]

    @synchronized
    def shutdown(self):
        if not self.stopped:
            self.suspend()
            self.stopped = True
            self.db.close()

    @synchronized
    def snapshot(self, history=False):
        now, mono, study, upcoming, tomato = self._tick()
        self.web_clients = {
            key: current for key, current in self.web_clients.items() if mono - current[1] < 15000
        }
        remaining, limit = self._limit(now, study, upcoming)
        g = self.grant
        data = {
            "config": self.config,
            "revision": self.revision,
            "remaining": remaining,
            "limit": limit,
            "pass": {"name": display(g.rule), "ticket": g.ticket, "start": g.start, "end": g.end}
            if g
            else None,
            "paused": self.paused,
            "pauseUntil": self.pause_until,
            "manual": self.manual,
            "updateBusy": bool(g) or any(mono - wait.last < 4000 for wait in self.waiting.values()),
            "study": study,
            "tomato": self.tomato,
            "viaTomato": tomato,
            "spent": self.spent,
            "webSeen": bool(self.web_clients),
            "webBrowsers": sorted({name for name, _ in self.web_clients.values() if name}),
        }
        if history:
            rows = self.db.execute(
                """SELECT name,started,elapsed FROM sessions WHERE elapsed>0 AND ticket!=?
                                  ORDER BY started DESC LIMIT 250""",
                (g.ticket if g else "",),
            )
            data["log"] = [
                {"name": name, "at": at, "ms": elapsed, "kind": "pass"} for name, at, elapsed in rows
            ]
        return data

    @synchronized
    def request(self, owner, target, visible, action="poll", ticket="", seconds=0, restore=None):
        """owner is assigned by the adapter, not supplied by a web page."""
        if self.stopped:
            return {"online": False, "state": "offline"}
        web = owner.startswith("web:")
        now, mono, study, next_start, _ = self._tick()
        rule = classify(self.config, web, target, study)
        base = {
            "online": True,
            "skin": self.config["skin"],
            "total": self.config["studyWait" if study else "restWait"],
            "study": study,
            "ticket": "",
            "seconds": 0,
            "current": "",
            "entertainment": bool(rule and rule[0] == "fun"),
        }

        def reply(state, **values):
            remaining, limit = self._limit(now, study, next_start)
            return {**base, "state": state, "remaining": remaining, "limit": limit, **values}

        old = self.ended.get(owner)
        if old and old[0].ticket == ticket:
            del self.ended[owner]
            if old[0].rule == rule and not self.paused:
                return reply("close", ticket=old[0].ticket)
        g = self.grant
        if action in ("leave", "cancel", "end"):
            w = self.waiting.get(owner)
            if w and (ticket == w.ticket or not ticket):
                del self.waiting[owner]
            if g and owner == g.owner and (g.ticket == ticket or (not ticket and action == "leave")):
                self._end(now, action == "end")
                if action == "end" and owner in self.ended:
                    del self.ended[owner]
                    return reply("close", ticket=g.ticket)
            return reply("allow")
        if g and g.owner == owner:
            if g.rule == rule:
                g.last = mono
                g.target = target
                return reply("active", ticket=g.ticket, seconds=math.ceil((g.end - now) / 1000))
            self._end(now)
            g = None
        if not rule or self.paused:
            self.waiting.pop(owner, None)
            return reply("allow")
        if g:
            if action == "switch" and visible and ticket == g.ticket:
                self._end(now, True)
                self.waiting.pop(owner, None)
            else:
                return reply("busy", current=display(g.rule), ticket=g.ticket)
        _, limit = self._limit(now, study, next_start)
        if not limit:
            self.waiting.pop(owner, None)
            return reply("denied")
        wait = self.waiting.get(owner)
        if not wait or wait.rule != rule or wait.study != study:
            wait = Wait(rule, study, secrets.token_hex(12), None, mono)
            self.waiting[owner] = wait
        if study and (not visible or mono - wait.last > 4000):
            wait.started = None
        wait.last = mono
        if visible and wait.started is None:
            wait.started = mono
        delay = base["total"]
        elapsed = (mono - wait.started) / 1000 if wait.started is not None else 0
        if elapsed < delay:
            deadline = now + delay * 1000 - (mono - wait.started) if wait.started is not None else None
            return reply("wait", ticket=wait.ticket, seconds=math.ceil(delay - elapsed), deadline=deadline)
        if (
            action != "approve"
            or not visible
            or ticket != wait.ticket
            or type(seconds) is not int
            or not 0 < seconds <= limit
        ):
            return reply("choose", ticket=wait.ticket)
        if restore and not restore():
            self.waiting.pop(owner, None)
            return reply("failed")
        now = self.now()
        if self._study(now)[0] != study or self.day != local_day(now):
            self.waiting.pop(owner, None)
            return reply("failed")
        duration = min(seconds, self._limit(now, study, next_start)[1])
        if not duration:
            return reply("denied")
        with self.db:
            self.db.execute(
                "INSERT INTO sessions VALUES(?,?,?,?,0)",
                (wait.ticket, self.day.isoformat(), display(rule), now),
            )
        self.grant = Grant(
            owner, target, rule, wait.ticket, study, now, now + duration * 1000, mono, now
        )
        self.waiting.clear()
        self.ended.pop(owner, None)
        return reply("active", ticket=wait.ticket, seconds=duration)
