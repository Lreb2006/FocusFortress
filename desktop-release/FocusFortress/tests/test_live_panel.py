"""Lifecycle regressions: never launch a legacy window during startup or tests."""
import threading
import unittest
from unittest.mock import Mock, patch

from live_panel import LiveDashboard


class PanelLifecycleTests(unittest.TestCase):
    def setUp(self):
        self.root = Mock()
        self.server = Mock(exit_event=threading.Event())
        self.server.admin_call.side_effect = lambda _: {"pass": None, "revision": 1, "spent": 0, "config": {}}
        self.notice = Mock()
        self.dashboard = LiveDashboard(self.root, self.server, self.notice)
        patcher = patch("live_panel.Panel")
        self.host = patcher.start()
        self.addCleanup(patcher.stop)

    def test_show_reuses_host_and_hidden_timeout_releases_it(self):
        self.dashboard.show()
        self.dashboard.show()
        self.host.assert_called_once()
        self.host.return_value.show.assert_called_once()
        self.dashboard._message({"op": "init"})
        self.dashboard._message({"op": "hidden"})
        self.root.after.assert_called_with(30000, self.dashboard.close)
        self.dashboard._message({"op": "visible"})
        self.assertIsNone(self.dashboard.unload_id)
        self.dashboard.close()
        self.host.return_value.close.assert_called_once()

    def test_failed_host_retries_once_then_uses_tray_notice(self):
        self.host.side_effect = FileNotFoundError("Panel.exe")
        with self.assertLogs(level="ERROR"):
            self.dashboard.show()
            delay, callback, argument = self.root.after.call_args.args
            self.assertGreater(delay, 0)
            callback(argument)
        self.assertIsNone(self.dashboard.panel)
        self.assertEqual(self.host.call_count, 2)
        self.notice.assert_called_once()
        self.root.after.assert_called_once()

    def test_exit_cancels_retry(self):
        self.dashboard.show()
        on_exit = self.host.call_args.args[-1]
        on_exit()
        _, callback, argument = self.root.after.call_args.args
        self.server.exit_event.set()
        self.dashboard.close()
        self.root.after_cancel.assert_called_once()
        callback(argument)
        self.host.assert_called_once()
        self.notice.assert_not_called()
