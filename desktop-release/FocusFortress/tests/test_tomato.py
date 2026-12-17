import json
import os
import struct
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

from tomato import TomatoWatcher


KEY = b"_file://\x00\x01timer_state"
NOW = 1_800_000_000


def field(value):
    length = len(value)
    encoded = bytearray()
    while length > 127:
        encoded.append((length & 127) | 128)
        length >>= 7
    encoded.append(length)
    return bytes(encoded) + value


def put(key, value):
    return b"\x01" + field(key) + field(value)


def timer(latin=False, **changes):
    state = dict(
        isRunning=True,
        isPauseTimer=False,
        isCountUp=True,
        isCountdown=False,
        exportTime=NOW * 1000,
        label="café" if latin else "模拟计时",
    )
    state.update(changes)
    raw = json.dumps(state, ensure_ascii=False).encode("latin-1" if latin else "utf-16-le")
    return put(KEY, bytes([int(latin)]) + raw)


def batch(*ops):
    return struct.pack("<QI", 1, len(ops)) + b"".join(ops)


def frame(payload, kind=1):
    # Independent bitwise reference, not the production CRC table.
    crc = 0xFFFFFFFF
    for b in bytes([kind]) + payload:
        crc ^= b
        for _ in range(8):
            crc = (crc >> 1) ^ (0x82F63B78 if crc & 1 else 0)
    crc ^= 0xFFFFFFFF
    masked = ((crc >> 15 | crc << 17) + 0xA282EAD8) & 0xFFFFFFFF
    return struct.pack("<IHB", masked, len(payload), kind) + payload


class TimerWatcherTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        self.log = self.folder / "000009.log"
        self.now = NOW
        self.alive = True
        self.watcher = TomatoWatcher(self.folder, lambda: self.alive, lambda: self.now)

    def append(self, *ops):
        with self.log.open("ab") as out:
            out.write(frame(batch(*ops)))

    def test_count_up_pause_resume_countdown_stop_and_delete(self):
        for op, expected in [
            (timer(), "running"),
            (timer(isPauseTimer=True), "idle"),
            (timer(latin=True, isCountUp=False, isCountdown=True), "running"),
            (timer(isRunning=False), "idle"),
            (timer(), "running"),
            (b"\0" + field(KEY), "idle"),
        ]:
            self.append(op)
            self.assertEqual(self.watcher.poll(), expected)
            self.assertEqual(self.watcher.poll(), expected)

    def test_missing_and_process_not_observable(self):
        self.assertEqual(self.watcher.poll(), "unknown")
        self.alive = False
        self.assertEqual(self.watcher.poll(), "idle")
        self.alive = None
        self.assertEqual(self.watcher.poll(), "unknown")
        self.watcher = TomatoWatcher(self.folder, self.denied)
        self.assertEqual(self.watcher.poll(), "unknown")

    @staticmethod
    def denied():
        raise PermissionError()

    def test_restart_does_not_reuse_recent_run(self):
        self.append(timer())
        self.assertEqual(self.watcher.poll(), "running")
        self.now += 2
        self.alive = False
        self.assertEqual(self.watcher.poll(), "idle")
        self.alive = True
        self.assertEqual(self.watcher.poll(), "unknown")
        self.append(timer(exportTime=self.now * 1000))
        self.assertEqual(self.watcher.poll(), "running")

    def test_heartbeat_and_invalid_timestamps(self):
        self.append(timer())
        self.now += 35
        self.assertEqual(self.watcher.poll(), "running")
        self.now += 1
        self.assertEqual(self.watcher.poll(), "unknown")
        for stamp in (None, str(NOW), (self.now + 60) * 1000):
            self.append(timer(exportTime=stamp))
            self.assertEqual(self.watcher.poll(), "unknown")
        self.append(timer(exportTime=self.now * 1000))
        self.assertEqual(self.watcher.poll(), "running")

    @patch("tomato._minimized")
    def test_minimized_countdown_uses_only_its_reported_remaining_time(self, minimized):
        self.append(timer(isCountdown=True, isCountUp=False, remainingSeconds=1049, totalSeconds=3000))
        self.now += 120
        minimized.return_value = False
        self.assertEqual(self.watcher.poll(), "unknown")
        minimized.return_value = True
        self.assertEqual(self.watcher.poll(), "running")
        minimized.assert_called_with(NOW)
        self.now = NOW + 1049
        self.assertEqual(self.watcher.poll(), "idle")
        self.append(timer(isCountdown=True, remainingSeconds=4000, totalSeconds=3000))
        self.assertEqual(self.watcher.poll(), "unknown")
        self.append(timer())
        self.assertEqual(self.watcher.poll(), "unknown")

    @patch("tomato._minimized", return_value=True)
    def test_minimized_countdown_respects_pause_exit_and_restart(self, minimized):
        running = timer(isCountdown=True, isCountUp=False, remainingSeconds=600, totalSeconds=1500)
        self.append(running)
        self.now += 90
        self.assertEqual(self.watcher.poll(), "running")
        self.append(timer(isPauseTimer=True))
        self.assertEqual(self.watcher.poll(), "idle")
        self.append(running)
        self.alive = False
        self.assertEqual(self.watcher.poll(), "idle")
        self.alive = True
        self.assertEqual(self.watcher.poll(), "unknown")

    def test_non_timer_key_and_last_operation(self):
        self.append(put(KEY + b"-other", KEY))
        self.assertEqual(self.watcher.poll(), "unknown")
        self.append(timer(isRunning=False), timer(), put(b"other", b"junk"))
        self.assertEqual(self.watcher.poll(), "running")
        self.append(put(b"other", KEY))
        self.assertEqual(self.watcher.poll(), "running")
        self.append(timer(), b"\0" + field(KEY))
        self.assertEqual(self.watcher.poll(), "idle")

    def test_partial_header_and_body_are_retried(self):
        self.append(timer())
        data = frame(batch(timer(isPauseTimer=True)))
        for part, expected in [(data[:3], "running"), (data[3:-1], "running"), (data[-1:], "idle")]:
            with self.log.open("ab") as out:
                out.write(part)
            self.assertEqual(self.watcher.poll(), expected)

    def test_fragmentation_with_short_block_trailer(self):
        unrelated = frame(batch(put(b"x", b"0" * 32740)))
        self.assertLess(32768 - len(unrelated), 7)
        payload = batch(put(b"other", b"1" * 65700), timer())
        piece = 32768 - 7
        head = frame(payload[:piece], 2) + frame(payload[piece : piece * 2], 3)
        tail = frame(payload[piece * 2 :], 4)
        self.log.write_bytes(unrelated.ljust(32768, b"\0") + head + tail[:-2])
        self.assertEqual(self.watcher.poll(), "unknown")
        with self.log.open("ab") as out:
            out.write(tail[-2:])
        self.assertEqual(self.watcher.poll(), "running")

    def test_corrupt_record_and_later_recovery(self):
        self.append(timer())
        self.assertEqual(self.watcher.poll(), "running")
        broken = bytearray(frame(batch(timer(isRunning=False))))
        broken[0] ^= 1
        with self.log.open("ab") as out:
            out.write(broken)
        self.assertEqual(self.watcher.poll(), "unknown")
        self.append(timer())
        self.assertEqual(self.watcher.poll(), "running")

    def test_bad_batch_or_bad_state_does_not_commit_partial_event(self):
        for invalid in [
            b"\x01\xff",
            b"\x01\x81\x81\x81\x81\x81",
            put(KEY, b"\x01{"),
            timer(isCountUp=False),
            put(KEY, b"\x02bad"),
        ]:
            self.append(timer(), invalid)
            self.assertEqual(self.watcher.poll(), "unknown")

    def test_same_size_rewrite_is_reread(self):
        self.append(timer(label="aa"))
        size = self.log.stat().st_size
        self.assertEqual(self.watcher.poll(), "running")
        self.log.write_bytes(frame(batch(timer(label="a", isRunning=False))))
        self.assertEqual(self.log.stat().st_size, size)
        os.utime(self.log, (NOW, NOW))
        self.assertEqual(self.watcher.poll(), "idle")

    def test_numeric_rotation_empty_new_log_and_truncation(self):
        self.append(timer())
        self.assertEqual(self.watcher.poll(), "running")
        (self.folder / "status.log").write_bytes(frame(batch(timer(isRunning=False))))
        self.assertEqual(self.watcher.poll(), "running")
        self.log = self.folder / "10.log"
        self.log.touch()
        self.assertEqual(self.watcher.poll(), "unknown")
        self.append(timer(isPauseTimer=True))
        self.assertEqual(self.watcher.poll(), "idle")
        self.log.write_bytes(b"")
        self.assertEqual(self.watcher.poll(), "unknown")
        self.append(timer())
        self.assertEqual(self.watcher.poll(), "running")


if __name__ == "__main__":
    unittest.main()
