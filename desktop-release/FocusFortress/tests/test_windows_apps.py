"""Only synthetic HWNDs. Screen-changing APIs are replaced with mocks."""

import unittest
from dataclasses import replace
from unittest.mock import Mock, patch

import windows_apps as apps


def window(path=r"C:\Apps\Telegram.exe", family=""):
    return apps._Identity(1001, 2002, 3003, 4004, "AppClass", path, family)


class MatchingTests(unittest.TestCase):
    def test_exact_names_keep_user_spelling(self):
        app = window()
        self.assertEqual(app.match(["Tele", "TELEGRAM", "Telegram.exe"]), "TELEGRAM")
        self.assertIsNone(app.match(["Tele", "gram.exe", "telegram.*", r"D:\Apps\Telegram.exe"]))
        self.assertEqual(app.match(["c:/apps/telegram.exe"]), "c:/apps/telegram.exe")
        self.assertIsNone(window(r"C:\Telegram\Updater.exe").match(["Telegram"]))
        self.assertIsNone(window(r"C:\Douyin\douyin_guard.exe").match(["抖音"]))

    def test_packaged_app_requires_main_executable_and_exact_identity(self):
        app = window(r"C:\Example\app\ChatGPT.exe", "OpenAI.Codex_2p2nqsd0c76g0")
        self.assertEqual(app.match(["Codex"]), "Codex")
        self.assertEqual(app.match(["OpenAI.Codex"]), "OpenAI.Codex")
        self.assertEqual(app.match([app.family]), app.family)
        self.assertEqual(app.kind(), "developer")
        for family in ("OpenAI.CodexPrimaryRuntime.v26_3k8sg7r9htsxt", "OpenAI.ChatGPT_abc", ""):
            self.assertIsNone(replace(app, family=family).match(["Codex", "OpenAI.Codex"]))
        helper = replace(app, path=r"C:\app\resources\extension-host.exe")
        self.assertIsNone(helper.match(["Codex", "OpenAI.Codex", app.family]))
        raven = window(r"C:\RavenForNetwork.exe", "45740OneNow.RavenforTwitter_sc4pvm0b3aw5a")
        self.assertEqual(raven.match(["RavenforTwitter"]), "RavenforTwitter")
        self.assertEqual(raven.kind(), "entertainment")

    def test_custom_apps_are_exact_and_games_are_not_platforms(self):
        app = window(r"D:\Steam\steamapps\common\Demo\Game.exe")
        self.assertEqual(app.kind(), "game")
        self.assertEqual(app.match(["Steam", "game.exe"]), "game.exe")
        self.assertIsNone(app.match(["Steam", "game", "Game.exe.bak"]))
        self.assertEqual(window(r"D:\Games\Steam.exe").kind(), "platform")
        self.assertEqual(window(r"D:\Apps\steamwebhelper.exe").kind(), "other")
        self.assertEqual(window(r"D:\Steam\bin\cef\cef.win64\steamwebhelper.exe").kind(), "platform")
        self.assertEqual(window(r"C:\Apps\tool.exe").kind(), "other")

    def test_class_filter_skips_owned_tool_disabled_and_cloaked_windows(self):
        with patch.multiple(
            apps,
            _shown=Mock(return_value=True),
            _enabled=Mock(return_value=True),
            _related=Mock(return_value=0),
            _style=Mock(return_value=0),
            _attribute=Mock(return_value=0),
        ):
            self.assertTrue(apps._main(1234))
            for name, result in (
                ("_shown", False),
                ("_enabled", False),
                ("_related", 27),
                ("_style", 0x80),
                ("_style", 0x40000000),
                ("_attribute", -1),
            ):
                with self.subTest(name=name), patch.object(apps, name, return_value=result):
                    self.assertFalse(apps._main(1234))
            apps._shown.return_value = False
            self.assertTrue(apps._main(1234, allow_hidden=True))

    def test_ignore_other_sessions_self_and_save_dialog_before_querying_apps(self):
        def pid(_hwnd, out):
            out._obj.value = 2002
            return 3003

        def dialog(_hwnd, out, _capacity):
            out.value = "#32770"
            return len(out.value)

        with patch.multiple(
            apps,
            _window_pid=pid,
            _ME=99,
            _SESSION=1,
            _OWNER=b"user",
            _session_id=Mock(return_value=2),
            _class_name=dialog,
            _open=Mock(),
        ):
            self.assertIsNone(apps._identity(1001))
            apps._session_id.return_value = 1
            self.assertIsNone(apps._identity(1001))
            for cls in ("FocusFortressPanel", "FocusFortressGate", "FocusFortressStrip"):
                def host(_hwnd, out, _capacity):
                    out.value = cls
                    return len(out.value)

                with patch.object(apps, "_class_name", host):
                    self.assertIsNone(apps._identity(1001))
            with patch.object(apps, "_ME", 2002):
                self.assertIsNone(apps._identity(1001))
            apps._open.assert_not_called()


class WindowTests(unittest.TestCase):
    def setUp(self):
        self.app = window()
        self.target = apps.Window("Telegram", self.app)
        self.enterContext(
            patch.multiple(
                apps,
                _main=Mock(return_value=True),
                _shown=Mock(return_value=True),
                _iconic=Mock(return_value=False),
                _identity=Mock(return_value=self.app),
                _foreground=Mock(return_value=self.app.hwnd),
                _show=Mock(return_value=1),
                _post=Mock(return_value=1),
            )
        )

    def test_switching_away_before_action_cancels_minimize(self):
        self.assertEqual(apps.foreground(["Telegram"]).key, self.target.key)
        apps._foreground.side_effect = [1001, 1002, 1002]
        self.assertIsNone(apps.foreground(["Telegram"]))
        self.assertFalse(self.target.minimize())
        apps._show.assert_not_called()

    def test_only_visible_foreground_host_counts_for_wait(self):
        def pid(_hwnd, out):
            out._obj.value = self.app.pid
            return self.app.thread

        with patch.object(apps, "_window_pid", pid):
            self.assertTrue(apps.has_foreground(self.app.pid))
            self.assertFalse(apps.has_foreground(9))
            apps._iconic.return_value = True
            self.assertFalse(apps.has_foreground(self.app.pid))
            apps._iconic.return_value = False
            apps._foreground.side_effect = [1001, 123]
            self.assertFalse(apps.has_foreground(self.app.pid))

    def test_activate_only_existing_exact_target_and_confirm_focus(self):
        def visit_one(visit, data):
            visit(self.app.hwnd, data)

        with patch.object(apps, "_enumerate", visit_one), patch.object(apps, "_activate") as activate:
            self.assertFalse(apps.activate_running("Tele"))
            apps._identity.side_effect = [self.app, replace(self.app, pid=1)]
            self.assertFalse(apps.activate_running("Telegram"))
            activate.assert_not_called()
            apps._identity.side_effect = None
            apps._foreground.return_value = 2
            self.assertFalse(apps.activate_running("Telegram"))
            apps._foreground.side_effect = [2, self.app.hwnd]
            self.assertTrue(apps.activate_running(self.app.path))
            activate.assert_called_with(self.app.hwnd)

    def test_minimize_and_restore_only_original_window(self):
        self.assertTrue(self.target.visible())
        self.assertTrue(self.target.minimize())
        apps._show.assert_called_once_with(1001, 6)
        apps._iconic.return_value = True
        self.assertTrue(self.target.alive())
        self.assertFalse(self.target.visible())
        self.assertTrue(self.target.restore())
        apps._show.assert_called_with(1001, 9)
        self.assertIsNone(apps.foreground(["Telegram"]))

    def test_recycled_handle_or_pid_cannot_be_used(self):
        for change in ({"pid": 23}, {"thread": 42}, {"created": 987}, {"path": r"C:\other.exe"}):
            apps._identity.return_value = replace(self.app, **change)
            self.assertFalse(self.target.alive())
            self.assertFalse(self.target.minimize())
            self.assertFalse(self.target.restore())
            self.assertFalse(self.target.request_close())
        apps._post.assert_not_called()
        apps._show.assert_not_called()

    def test_minimized_to_tray_can_be_restored_once(self):
        self.assertTrue(self.target.minimize())
        apps._shown.return_value = False
        apps._main.side_effect = lambda hwnd, allow_hidden=False: allow_hidden
        self.assertTrue(self.target.restore())
        apps._show.assert_called_with(1001, 9)
        self.assertFalse(self.target.restore())

    def test_only_one_normal_close(self):
        self.assertTrue(self.target.request_close())
        self.assertFalse(self.target.request_close())
        apps._post.assert_called_once_with(1001, 0x10, 0, 0)

    def test_unsafe_or_unknown_targets_never_closed(self):
        for path in (r"C:\Cursor.exe", r"C:\Editor.exe", r"D:\steamapps\common\Demo\Demo.exe"):
            apps._identity.return_value = window(path)
            self.assertFalse(apps.Window("Steam", window(path)).request_close())
        apps._main.return_value = False
        apps._identity.return_value = self.app
        self.assertFalse(self.target.request_close())
        apps._post.assert_not_called()

    def test_picker_deduplicates_by_path_and_omits_window_details(self):
        def enumerate_fake(visit, data):
            for hwnd in [1001, 1002, 1003, 1004]:
                visit(hwnd, data)

        apps._identity.side_effect = [
            self.app,
            replace(self.app, hwnd=1002),
            None,
            window(r"D:\Apps\Custom.exe"),
        ]
        with patch.object(apps, "_enumerate", enumerate_fake):
            self.assertEqual(
                apps.visible_apps(),
                [
                    {"name": "Custom", "path": r"D:\Apps\Custom.exe"},
                    {"name": "Telegram", "path": self.app.path},
                ],
            )
