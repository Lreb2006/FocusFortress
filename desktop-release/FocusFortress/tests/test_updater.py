import hashlib
import io
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import Mock, patch

from updater import SETUP, Updater, clear_cached_setup, release_info
from version import VERSION


class UpdateCases(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.payload = b"setup"
        self.info = {"version": "99.1.0", "size": len(self.payload), "changes": ["test"],
                     "sha256": hashlib.sha256(self.payload).hexdigest()}
        self.job = Updater(self.root)

    def test_current_older_and_invalid_release(self):
        for version in (VERSION, "0.0.1"):
            self.assertIsNone(release_info(json.dumps(dict(self.info, version=version))))
        for change in ({"version": "../bad"}, {"sha256": ""}, {"size": -1}):
            with self.assertRaises(ValueError):
                release_info(json.dumps({**self.info, **change}))

    @patch("updater.fetch")
    @patch("updater.subprocess.Popen")
    def test_verification_retry_busy_restart_and_cleanup(self, launch, fetch):
        fetch.side_effect = [io.BytesIO(json.dumps(self.info).encode()), io.BytesIO(b"wrong"),
                             io.BytesIO(self.payload)]
        self.job._check()
        self.assertEqual(self.job.status["phase"], "available")
        with self.assertLogs(level="WARNING"):
            self.job._download()
        self.assertEqual(self.job.status["phase"], "failed")
        self.assertEqual(list(self.job.folder.iterdir()), [])
        self.job._download()
        self.assertEqual(self.job.status["phase"], "ready")
        engine = Mock(lock=threading.RLock())
        stop = threading.Event()
        engine.snapshot.return_value = {"updateBusy": True}
        with self.assertRaises(ValueError):
            self.job.install(engine, stop)
        launch.assert_not_called()
        self.assertFalse(stop.is_set())
        engine.snapshot.return_value = {"updateBusy": False, "manual": True, "paused": True}
        self.job.install(engine, stop)
        self.assertTrue(stop.is_set())
        self.assertEqual(launch.call_args.args[0],
                         [str(self.job.folder / SETUP), "--update", "--start-paused", "--start-manual"])
        # A persisted indefinite pause has a null deadline, not a missing field.
        for deadline in (None, 123456789):
            self.job.status["phase"] = "ready"
            engine.snapshot.return_value["pauseUntil"] = deadline
            self.job.install(engine, stop)
            self.assertEqual(launch.call_args.args[0],
                             [str(self.job.folder / SETUP), "--update", "--start-manual"])
        personal = self.root / SETUP
        personal.write_bytes(b"user download")
        clear_cached_setup(self.root)
        self.assertFalse(self.job.folder.exists())
        self.assertEqual(personal.read_bytes(), b"user download")
