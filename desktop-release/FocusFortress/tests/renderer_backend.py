"""Use the real dashboard handler and an isolated SQLite database for renderer tests."""

import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import threading
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine import Engine
from live_panel import LiveDashboard
from server import LocalServer


class Fixture:
    def clipboard_clear(self):
        self.copied = None

    def clipboard_append(self, value):
        self.copied = value

    def winfo_fpixels(self, unit):
        return 96

    def after(self, *args):
        return None

    def send(self, message):
        self.last = message


def run(folder):
    fixture = Fixture()
    engine = Engine(folder / "focus.db")
    server = LocalServer(engine, folder, threading.Event())
    dashboard = LiveDashboard(fixture, server)
    dashboard.panel = fixture
    try:
        for line in sys.stdin.buffer:
            message = json.loads(line)
            op = message.get("op")
            if op == "reload":
                engine.shutdown()
                engine = server.engine = Engine(folder / "focus.db")
                dashboard._publish({"id": message["id"]})
            elif op == "desktop":
                dashboard._scan(fixture, message["id"])
                fixture.send(dashboard.scan_results.get()[1])
            elif op == "poll":
                dashboard._publish()
            elif op in ("init", "configure", "manual", "pause", "end", "apps", "copyExtension"):
                dashboard._message(message)
                if op == "copyExtension":
                    assert fixture.copied == ("edge://extensions/" if message["target"] == "edge"
                                               else str(Path(__file__).resolve().parents[1] / "extension"))
            else:
                raise ValueError(op)
            print(json.dumps(fixture.last), flush=True)
    finally:
        engine.shutdown()
        server.server_close()


if __name__ == "__main__":
    with TemporaryDirectory() as scratch, patch("live_panel.set_startup"), patch(
        "live_panel.startup_value", return_value=None
    ):
        run(Path(scratch))
