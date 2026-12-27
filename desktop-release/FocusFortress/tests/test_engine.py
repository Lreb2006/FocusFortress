"""Exercise boundary cases against real SQLite; only the clocks are replaced."""

from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from datetime import datetime
import tempfile
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

from engine import Engine
from main import watch_tomato
from rules import AppTarget, MODE_FIELDS, classify, clean_config, defaults, hostname, load_config


def sample_lists():
    return [[{"name": "ankiweb.net", "sub": True}], [{"name": "bilibili.com", "sub": True}],
            [{"name": "Codex"}], []]


class EngineCases(unittest.TestCase):
    def setUp(self):
        self.now = int(datetime(2026, 12, 15, 13, 0).timestamp() * 1000)
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name) / "focus.db"
        self.engine = self.open()
        self.addCleanup(lambda: self.engine.shutdown())
        # Exercise existing grant and billing cases with restrictions enabled at rest.
        self.configure(restWeb="blacklist", restApps="blacklist", studyWeb="whitelist", lists=sample_lists())

    def open(self):
        return Engine(self.path, lambda: self.now, lambda: self.now)

    def configure(self, **delta):
        self.engine.configure(self.engine.revision, {**self.engine.config, **delta})

    def web(self, action="poll", ticket="", seconds=0, visible=True, host="www.bilibili.com"):
        return self.engine.request("web:first:one", host, visible, action, ticket, seconds)

    def app(self, action="poll", ticket="", seconds=0, visible=True, restore=None):
        return self.engine.request("app:test", "Codex", visible, action, ticket, seconds, restore)

    def step(self, count, fn=None):
        for _ in range(count):
            self.now += 1000
            (fn or self.engine.tick)()

    def approve(self, request, seconds):
        pending = request()
        self.assertEqual(pending["state"], "wait")
        self.step(pending["seconds"], request)
        self.assertEqual(request()["state"], "choose")
        result = request("approve", pending["ticket"], seconds)
        self.assertEqual(result["state"], "active")
        return result["ticket"]

    def test_switch_at_299_and_camouflage_subdomains(self):
        self.engine.set_manual(True)
        self.assertEqual(self.web(host="a.ankiweb.net")["state"], "allow")
        self.assertEqual(self.web(host="ankiweb.net.example.org")["state"], "wait")
        ticket = self.web()["ticket"]
        self.step(299, self.web)
        self.assertEqual(self.web()["seconds"], 1)
        self.web(visible=False)
        self.assertEqual(self.web("approve", ticket, 60)["seconds"], 300)
        self.step(300, self.web)
        self.assertEqual(self.web()["state"], "choose")
        self.web(visible=False)
        self.assertEqual(self.web()["seconds"], 300)
        self.web("cancel", ticket)
        self.assertEqual(self.engine.snapshot(True)["log"], [])

    def test_rest_non_listed_and_all_day(self):
        self.assertEqual(self.web(host="notes.test")["state"], "allow")
        self.configure(restWeb="whitelist")
        self.assertEqual(self.web(host="notes.test")["seconds"], 15)
        self.web(visible=False, host="notes.test")
        self.step(15)
        self.assertEqual(self.web(host="notes.test")["state"], "choose")
        self.assertIsNone(self.engine.grant)
        self.configure(restWeb="off")
        self.assertEqual(self.web(host="notes.test")["state"], "allow")

    def test_single_shared_budget_and_no_double_charge(self):
        ticket = self.approve(self.app, 600)
        self.step(200)
        self.assertEqual(self.web()["state"], "busy")
        self.web("cancel", ticket)
        self.assertEqual(self.engine.grant.ticket, ticket)
        self.assertEqual(self.web("switch", ticket)["state"], "wait")
        self.engine.stop_current(ticket)
        self.assertEqual(self.engine.snapshot()["remaining"], 3400)
        self.assertEqual(self.app(ticket=ticket)["state"], "close")
        self.assertNotEqual(self.app(ticket=ticket)["state"], "close")
        second = self.approve(self.web, 120)
        self.step(3, self.web)
        self.engine.stop_current(second)
        self.engine.stop_current(second)
        snapshot = self.engine.snapshot(True)
        self.assertEqual(snapshot["spent"], 203000)
        self.assertEqual(len(snapshot["log"]), 2)

    def test_concurrent_grants_and_duplicate_requests(self):
        ticket = self.web()["ticket"]
        other = self.app()["ticket"]
        self.step(15)
        with ThreadPoolExecutor(max_workers=8) as pool:
            futures = [
                pool.submit(fn, "approve", token, 60)
                for fn, token in [(self.web, ticket), (self.app, other)] * 12
            ]
            states = [f.result()["state"] for f in futures]
        self.assertEqual(states.count("active"), 12)
        self.assertEqual(states.count("busy"), 12)
        self.step(4)
        self.engine.stop_current(self.engine.grant.ticket)
        self.assertEqual(self.engine.snapshot(True)["spent"], 4000)
        self.assertEqual(len(self.engine.snapshot(True)["log"]), 1)

    def test_reject_stale_or_excessive_approval(self):
        ticket = self.web()["ticket"]
        self.step(15)
        for token, seconds in [("", 10), ("old", 60), (ticket, False), (ticket, 0), (ticket, 1201)]:
            self.assertEqual(self.web("approve", token, seconds)["state"], "choose")
        self.assertIsNone(self.engine.grant)
        self.assertEqual(self.engine.snapshot()["spent"], 0)

    def test_restore_failure_does_not_spend(self):
        ticket = self.app()["ticket"]
        self.step(15)
        self.assertEqual(self.app("approve", ticket, 60, restore=lambda: False)["state"], "failed")
        self.assertIsNone(self.engine.grant)

    def test_expired_target_must_not_close_a_different_page(self):
        ticket = self.approve(self.web, 3)
        self.assertEqual(self.web(ticket=ticket, host="live.bilibili.com")["state"], "active")
        self.step(3)
        self.assertEqual(self.web(ticket=ticket, host="ankiweb.net")["state"], "allow")
        self.assertEqual(self.engine.snapshot()["spent"], 3000)

    def test_web_reconnect_keeps_expiry_but_not_other_tabs_or_profiles(self):
        for minutes in (10, 5):
            ticket = self.approve(self.web, minutes * 60)
            end = self.engine.grant.end
            for second in range(1, minutes * 60):
                self.step(1)
                if second in (3, 27):
                    self.engine.disconnect("web:oldbridge:")
                if second in (4, 5, 28, 29):
                    continue
                result = self.web(ticket=ticket)
                self.assertEqual(result["state"], "active")
                self.assertEqual(result["seconds"], minutes * 60 - second)
                self.assertEqual(self.engine.grant.end, end)
            for other in ("web:first:two", "web:second:one"):
                result = self.engine.request(other, "www.bilibili.com", True, ticket=ticket)
                self.assertEqual(result["state"], "busy")
            self.step(1)
            self.assertEqual(self.web(ticket=ticket)["state"], "close")
            self.assertEqual(self.engine.snapshot(True)["log"][0]["ms"], minutes * 60000)
        self.assertEqual(self.engine.snapshot()["spent"], 900000)

    def test_abandoned_web_session_expires_and_does_not_charge_grace(self):
        ticket = self.approve(self.web, 600)
        self.step(3, self.web)
        self.step(9)
        self.assertIsNone(self.engine.grant)
        self.assertLessEqual(self.engine.snapshot()["spent"], 4000)
        self.assertEqual(self.web(ticket=ticket)["state"], "wait")

    def test_remove_rule_pause_and_disconnect_do_not_close(self):
        ticket = self.approve(self.web, 60)
        self.step(3)
        lists = deepcopy(self.engine.config["lists"])
        lists[1] = []
        self.configure(lists=lists)
        self.assertEqual(self.web(ticket=ticket)["state"], "allow")
        self.configure(lists=sample_lists())
        ticket = self.approve(self.web, 60)
        self.step(2)
        self.engine.disconnect("web:first:")
        self.assertEqual(self.web(ticket=ticket)["state"], "wait")
        self.engine.set_paused(True)
        self.assertEqual(self.app()["state"], "allow")
        self.assertEqual(self.engine.snapshot()["spent"], 5000)

    def test_pause_defaults_and_legacy_settings(self):
        self.assertEqual(defaults()["pauseMinutes"], 5)
        self.assertFalse(defaults()["pauseUnlimited"])
        legacy = dict(self.engine.config, skin="post", daily=90)
        legacy.pop("pauseUnlimited")
        self.assertEqual(load_config(legacy), dict(legacy, pauseUnlimited=False))
        legacy.pop("pauseMinutes")
        self.assertEqual(load_config(legacy), dict(legacy, pauseMinutes=5, pauseUnlimited=False))
        for invalid in (1, 0, "false", None):
            with self.subTest(unlimited=invalid), self.assertRaises(ValueError):
                self.configure(pauseUnlimited=invalid)
        for invalid in (0, -1, 1441, True, 1.5, "5"):
            with self.subTest(minutes=invalid), self.assertRaises(ValueError):
                self.configure(pauseMinutes=invalid)
        self.configure(pauseMinutes=1440)
        self.engine.set_paused(True)
        self.assertEqual(self.engine.snapshot()["pauseUntil"], self.now + 86400000)

    def test_pause_settles_usage_once_and_rechecks_at_five_minutes(self):
        ticket = self.approve(self.app, 600)
        self.step(4)
        self.engine.set_paused(True)
        deadline = self.now + 300000
        self.assertEqual(self.engine.snapshot()["pauseUntil"], deadline)
        self.assertEqual(self.app(ticket=ticket)["state"], "allow")
        self.now = deadline - 1
        self.assertEqual(self.web()["state"], "allow")
        self.assertEqual(self.engine.app_mode(), "off")
        self.now = deadline
        self.engine.tick()
        self.assertFalse(self.engine.paused)
        self.assertEqual(self.engine.app_mode(), "blacklist")
        self.assertEqual(self.web()["state"], "wait")
        self.assertEqual(self.app(ticket=ticket)["state"], "wait")
        state = self.engine.snapshot(True)
        self.assertIsNone(state["pauseUntil"])
        self.assertIsNone(state["pass"])
        self.assertEqual(state["spent"], 4000)
        self.assertEqual([row["ms"] for row in state["log"]], [4000])

    def test_repeated_pause_and_duration_edits_keep_original_start(self):
        started = self.now
        self.engine.set_paused(True)
        self.step(65)
        self.engine.set_paused(True)
        self.assertEqual(self.engine.snapshot()["pauseUntil"], started + 300000)
        self.configure(pauseMinutes=10)
        self.assertEqual(self.engine.snapshot()["pauseUntil"], started + 600000)
        self.configure(pauseMinutes=1)
        self.assertFalse(self.engine.snapshot()["paused"])
        self.assertEqual(self.app()["state"], "wait")

    def test_unlimited_pause_survives_restart_until_manual_resume(self):
        self.configure(pauseMinutes=8, pauseUnlimited=True)
        self.assertFalse(self.engine.paused)
        self.engine.set_paused(True)
        self.engine.shutdown()
        self.now += 2 * 86400000
        self.engine = self.open()
        state = self.engine.snapshot()
        self.assertTrue(state["paused"])
        self.assertIsNone(state["pauseUntil"])
        self.assertEqual(state["config"]["pauseMinutes"], 8)
        self.assertEqual(self.web()["state"], "allow")
        self.assertEqual(self.app()["state"], "allow")
        self.engine.set_paused(False)
        self.assertEqual(self.web()["state"], "wait")
        self.assertEqual(self.app()["state"], "wait")
        self.assertEqual(self.engine.snapshot()["spent"], 0)
        self.engine.shutdown()
        self.engine = self.open()
        self.assertFalse(self.engine.paused)
        self.assertTrue(self.engine.config["pauseUnlimited"])

    def test_switch_pause_modes_uses_original_start_and_never_revives_expired_pause(self):
        self.engine.set_paused(True)
        deadline = self.engine.pause_until
        self.step(20)
        self.configure(pauseUnlimited=True)
        legacy = dict(self.engine.config, skin="post")
        legacy.pop("pauseUnlimited")
        self.engine.configure(self.engine.revision, legacy)
        self.assertIsNone(self.engine.pause_until)
        self.configure(pauseUnlimited=False)
        self.assertEqual(self.engine.pause_until, deadline)
        self.configure(pauseUnlimited=True)
        self.now = deadline + 1
        self.assertTrue(self.engine.paused)
        self.configure(pauseUnlimited=False)
        self.assertFalse(self.engine.paused)
        self.engine.set_paused(True)
        self.now = self.engine.pause_until
        self.configure(pauseUnlimited=True)
        self.assertFalse(self.engine.paused)

    def test_pause_restart_early_resume_and_expiry_while_closed(self):
        self.configure(pauseMinutes=2)
        self.engine.set_paused(True)
        deadline = self.now + 120000
        self.engine.shutdown()
        self.now += 30000
        self.engine = self.open()
        self.assertEqual(self.engine.snapshot()["pauseUntil"], deadline)
        self.assertEqual(self.web()["state"], "allow")
        self.engine.set_paused(False)
        self.assertIsNone(self.engine.snapshot()["pauseUntil"])
        self.assertEqual(self.web()["state"], "wait")
        self.engine.shutdown()
        self.engine = self.open()
        self.assertFalse(self.engine.snapshot()["paused"])
        self.engine.set_paused(True)
        self.assertEqual(self.engine.snapshot()["pauseUntil"], self.now + 120000)
        self.engine.shutdown()
        self.now += 120001
        self.engine = self.open()
        self.assertIsNone(self.engine.snapshot()["pauseUntil"])
        self.assertEqual(self.web()["state"], "wait")

    def test_reset_at_four_does_not_spend_new_day(self):
        self.now = int(datetime(2026, 12, 16, 3, 59, 36).timestamp() * 1000)
        self.engine.tick()
        ticket = self.approve(self.app, 9)
        self.step(10)
        self.assertEqual(self.app(ticket=ticket)["state"], "close")
        self.assertEqual(self.engine.snapshot()["spent"], 0)
        self.assertEqual(self.engine.snapshot(True)["log"][0]["ms"], 9000)

    def test_fixed_schedule_truncates_and_tomato_sources_are_independent(self):
        self.now = int(datetime(2026, 12, 15, 8, 29, 40).timestamp() * 1000)
        self.engine.tick()
        self.configure(tomatoEnabled=True)
        ticket = self.approve(self.app, 5)
        self.step(5)
        self.assertEqual(self.app(ticket=ticket)["state"], "close")
        self.engine.set_tomato("running")
        self.engine.set_tomato("idle")
        self.assertTrue(self.engine.snapshot()["study"])
        self.configure(slots=[])
        self.assertFalse(self.engine.snapshot()["study"])
        self.engine.set_tomato("running")
        self.assertTrue(self.engine.snapshot()["viaTomato"])
        self.engine.set_tomato("unknown")
        self.assertFalse(self.engine.snapshot()["study"])

    def test_pausing_restrictions_keeps_tomato_status_live(self):
        self.configure(slots=[], tomatoEnabled=True, restApps="off", restWeb="off")
        self.engine.set_paused(True)

        def poll_once():
            stop = Mock()
            stop.is_set.return_value = False
            stop.wait.side_effect = lambda _: setattr(stop.is_set, "return_value", True)
            watch_tomato(self.engine, stop)

        with patch("main.TomatoWatcher") as watcher:
            for expected in ("running", "idle", "running"):
                watcher.return_value.poll.return_value = expected
                poll_once()
                state = self.engine.snapshot()
                self.assertEqual(state["tomato"], expected)
                self.assertEqual(state["viaTomato"], expected == "running")
                self.assertTrue(state["paused"])
                self.assertEqual(self.web()["state"], "allow")
                self.assertEqual(self.app()["state"], "allow")
                self.assertEqual(self.engine.snapshot()["spent"], 0)
            self.engine.set_paused(False)
            self.assertEqual(self.web()["state"], "wait")
            self.assertEqual(self.app()["state"], "wait")
            self.configure(tomatoEnabled=False)
            poll_once()
            self.assertEqual(watcher.return_value.poll.call_count, 3)
            self.engine.set_tomato("running")
            self.assertEqual(self.engine.snapshot()["tomato"], "unknown")

    def test_daily_exhaustion_settings_and_previous_day(self):
        self.configure(daily=1)
        self.approve(self.app, 60)
        self.step(60)
        self.assertEqual(self.web()["state"], "denied")
        self.assertEqual(self.engine.snapshot()["remaining"], 0)
        self.configure(daily=2)
        self.assertEqual(self.engine.snapshot()["remaining"], 60)
        self.now += 86400000
        self.assertEqual(self.engine.snapshot()["remaining"], 120)

    def test_sleep_and_crash_recovery_charge_only_checkpoint(self):
        self.web()
        self.now += 60000
        self.assertEqual(self.web()["seconds"], 15)
        self.approve(self.app, 300)
        self.step(6)
        self.engine.db.close()  # simulate abrupt termination before shutdown
        self.now += 60000
        self.engine = self.open()
        self.assertEqual(self.engine.snapshot()["spent"], 6000)
        self.assertIsNone(self.engine.grant)
        self.assertEqual(self.app()["state"], "wait")

    def test_lists_revisions_and_local_exclusions(self):
        for name in ["localhost", "127.0.0.1", "[::1]", "[::ffff:127.0.0.1]"]:
            self.assertIsNone(classify(defaults(), True, hostname(name), True))
        cfg = dict(defaults(), lists=sample_lists())
        cfg["lists"][0].append({"name": "x.ankiweb.net", "sub": False})
        with self.assertRaises(ValueError):
            clean_config(cfg)
        with self.assertRaises(ValueError):
            self.engine.configure(self.engine.revision - 1, defaults())
        self.assertEqual(self.engine.revision, 2)

    def test_default_and_legacy_modes(self):
        cfg = defaults()
        self.assertEqual(cfg["lists"], [[], [], [], []])
        for web, target in [(True, "www.bilibili.com"), (False, "Codex")]:
            self.assertIsNone(classify(cfg, web, target, True))
        cfg["lists"] = sample_lists()
        self.assertEqual([cfg[k] for k in MODE_FIELDS], ["blacklist", "blacklist", "off", "off"])
        legacy = {k: v for k, v in cfg.items() if k not in MODE_FIELDS}
        legacy.update(lists=cfg["lists"][:3], skin="sun", daily=99, webEnabled=True, appsEnabled=True)
        upgraded = load_config(legacy)
        self.assertEqual(upgraded["lists"], cfg["lists"])
        self.assertEqual(upgraded["skin"], "sun")
        self.assertEqual(upgraded["daily"], 99)
        self.assertEqual(upgraded["studyWeb"], "whitelist")
        self.assertEqual(upgraded["restWeb"], "off")
        self.assertEqual(load_config(dict(legacy, allDay=True))["restWeb"], "whitelist")
        disabled = load_config(dict(legacy, webEnabled=False, appsEnabled=False, allDay=True))
        self.assertTrue(all(disabled[key] == "off" for key in MODE_FIELDS))
        with self.assertRaises(ValueError):
            clean_config(dict(cfg, studyApps="unknown"))

    def test_only_selected_list_applies(self):
        cfg = dict(defaults(), lists=sample_lists())
        cfg["lists"][0].append({"name":"live.bilibili.com","sub":False})
        cfg["lists"][3].append({"name":"Codex"})
        app = AppTarget("Codex", frozenset(["codex", "codex.exe"]))
        cfg = clean_config(cfg)
        for web, listed, unknown in [(True, "live.bilibili.com", "unknown.test"), (False, app, "Unknown.exe")]:
            self.assertTrue(classify(cfg, web, listed, True))
            self.assertIsNone(classify(cfg, web, unknown, True))
            self.assertIsNone(classify(cfg, web, listed, False))
            cfg["studyWeb" if web else "studyApps"] = "whitelist"
            self.assertIsNone(classify(cfg, web, listed, True))
            self.assertTrue(classify(cfg, web, unknown, True))
        self.assertTrue(classify(cfg, True, "a.live.bilibili.com", True))

    def test_rest_releases_wait_and_active_without_close(self):
        self.configure(slots=[], restWeb="off", restApps="off", studyWait=1)
        for request in (self.app, self.web):
            self.engine.set_manual(True)
            ticket = request()["ticket"]
            self.engine.set_manual(False)
            self.assertEqual(request("approve", ticket, 60)["state"], "allow")
            self.engine.set_manual(True)
            ticket = self.approve(request, 60)
            self.step(2)
            self.engine.set_manual(False)
            self.assertEqual(request(ticket=ticket)["state"], "allow")
            self.step(5)
        self.assertEqual(self.engine.snapshot()["spent"], 4000)

    def test_schedule_rechecks_the_same_site_and_stops_charging_at_rest(self):
        self.configure(slots=[{"start":"13:01","end":"13:02","enabled":True}],
                       restWeb="off", studyWeb="blacklist", studyWait=1)
        self.assertEqual(self.web()["state"], "allow")
        self.step(60)
        ticket = self.approve(self.web, 90)
        self.step(59, self.web)
        self.assertEqual(self.web(ticket=ticket)["state"], "allow")
        self.assertIsNone(self.engine.grant)
        self.assertEqual(self.engine.snapshot()["spent"], 59000)
