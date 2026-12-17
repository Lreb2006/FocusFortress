"""Read-only, optional TomaToDo timer signal. No task content is retained or logged."""

import ctypes
import json
import os
import struct
import time
from ctypes import wintypes
from pathlib import Path


_KEY = b"_file://\x00\x01timer_state"
_BLOCK = 32768
_HEADER = struct.Struct("<IHB")
_FULL, _FIRST, _MIDDLE, _LAST = 1, 2, 3, 4
_MAX_BATCH = 32 * 1024 * 1024
_UNKNOWN = ("unknown", None, None)
_IDLE = ("idle", None, None)


class _ProcessEntry(ctypes.Structure):
    _fields_ = [
        ("dwSize", wintypes.DWORD),
        ("cntUsage", wintypes.DWORD),
        ("th32ProcessID", wintypes.DWORD),
        ("th32DefaultHeapID", ctypes.c_size_t),
        ("th32ModuleID", wintypes.DWORD),
        ("cntThreads", wintypes.DWORD),
        ("th32ParentProcessID", wintypes.DWORD),
        ("pcPriClassBase", wintypes.LONG),
        ("dwFlags", wintypes.DWORD),
        ("szExeFile", wintypes.WCHAR * 260),
    ]


def _process_alive():
    """Look at executable names only; an enumeration failure is not a stop."""
    if os.name != "nt":
        return None
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    snapshot = kernel.CreateToolhelp32Snapshot
    snapshot.argtypes = (wintypes.DWORD, wintypes.DWORD)
    snapshot.restype = wintypes.HANDLE
    for enumerate_process in (kernel.Process32FirstW, kernel.Process32NextW):
        enumerate_process.argtypes = (wintypes.HANDLE, ctypes.POINTER(_ProcessEntry))
        enumerate_process.restype = wintypes.BOOL
    kernel.CloseHandle.argtypes = (wintypes.HANDLE,)
    handle = snapshot(0x02, 0)  # TH32CS_SNAPPROCESS
    if handle == wintypes.HANDLE(-1).value:
        return None
    try:
        entry = _ProcessEntry()
        entry.dwSize = ctypes.sizeof(entry)
        found = kernel.Process32FirstW(handle, ctypes.byref(entry))
        while found:
            if entry.szExeFile.casefold() == "tomatodo.exe":
                return True
            found = kernel.Process32NextW(handle, ctypes.byref(entry))
        return False if ctypes.get_last_error() == 18 else None  # ERROR_NO_MORE_FILES
    finally:
        kernel.CloseHandle(handle)


def _crc_entry(value):
    for _ in range(8):
        value = (value >> 1) ^ (0x82F63B78 if value & 1 else 0)
    return value


_CRC32C = tuple(_crc_entry(n) for n in range(256))


def _checksum(kind, payload):
    # LevelDB masks the Castagnoli CRC of the type byte followed by the payload.
    crc = _CRC32C[0xFF ^ kind] ^ 0xFFFFFF
    for byte in payload:
        crc = _CRC32C[(crc ^ byte) & 0xFF] ^ (crc >> 8)
    crc ^= 0xFFFFFFFF
    return ((crc >> 15 | crc << 17) + 0xA282EAD8) & 0xFFFFFFFF


def _records(stream):
    """Yield only complete logical records. Retry a partial suffix at the next poll."""
    parts = None
    while True:
        remaining = _BLOCK - stream.tell() % _BLOCK
        if remaining < _HEADER.size:
            stream.seek(remaining, os.SEEK_CUR)
            continue
        header = stream.read(_HEADER.size)
        if len(header) < _HEADER.size:
            return
        crc, size, kind = _HEADER.unpack(header)
        if size > remaining - _HEADER.size or (kind == 0 and size == 0):
            stream.read(remaining - _HEADER.size)
            parts = None
            yield None
            continue
        data = stream.read(size)
        if len(data) < size:
            return
        if kind not in (_FULL, _FIRST, _MIDDLE, _LAST) or crc != _checksum(kind, data):
            parts = None
            yield None
            continue
        if kind == _FULL:
            parts = None
            yield data
        elif kind == _FIRST:
            parts = bytearray(data)
        elif parts is None or len(parts) + size > _MAX_BATCH:
            parts = None
            yield None
        else:
            parts.extend(data)
            if kind == _LAST:
                yield parts
                parts = None


def _field(data, pos):
    """Bounds of a LevelDB length-prefixed slice without copying its contents."""
    length = 0
    for shift in range(0, 35, 7):
        if pos >= len(data):
            break
        byte = data[pos]
        pos += 1
        length |= (byte & 127) << shift
        if byte < 128:
            if length > 0xFFFFFFFF or pos + length > len(data):
                break
            return pos, pos + length
    raise ValueError("Invalid slice")


def _timer(value):
    if not value or value[0] not in (0, 1):
        return _UNKNOWN
    encoding = "utf-16-le" if value[0] == 0 else "latin-1"
    state = json.loads(value[1:].decode(encoding))
    if not isinstance(state, dict):
        return _UNKNOWN
    if state.get("isPauseTimer") is True or state.get("isRunning") is False:
        return _IDLE
    if state.get("isRunning") is not True or state.get("isPauseTimer") is not False:
        return _UNKNOWN
    if state.get("isCountUp") is not True and state.get("isCountdown") is not True:
        return _UNKNOWN
    stamp = state.get("exportTime")
    if type(stamp) is not int or not 0 < stamp < 10**14:
        return _UNKNOWN
    remaining = None
    if state.get("isCountdown") is True:
        seconds = state.get("remainingSeconds")
        total = state.get("totalSeconds")
        if type(seconds) is int and type(total) is int and 0 <= seconds <= total <= 86400:
            remaining = seconds
    return "running", stamp / 1000, remaining


def _minimized(stamp):
    if os.name != "nt":
        return False
    from windows_apps import minimized_at_poll

    return minimized_at_poll("tomatodo.exe", stamp)


def _batch_event(data):
    if data is None:
        return _UNKNOWN
    if _KEY not in data:
        return None
    if len(data) < 12:
        return _UNKNOWN
    count = struct.unpack_from("<I", data, 8)[0]
    pos = 12
    event = None
    for _ in range(count):
        if pos >= len(data):
            return _UNKNOWN
        op = data[pos]
        start, pos = _field(data, pos + 1)
        matches = pos - start == len(_KEY) and data.startswith(_KEY, start)
        if op == 1:
            start, pos = _field(data, pos)
            if matches:
                event = _timer(data[start:pos])
        elif op == 0:
            if matches:
                event = _IDLE
        else:
            return _UNKNOWN
    return event if pos == len(data) else _UNKNOWN


class TomatoWatcher:
    """Poll every 1–2 s. now() and stale_after use seconds, exportTime uses ms."""

    def __init__(self, folder=None, process_alive=None, now=time.time, stale_after=35):
        if folder is None and os.environ.get("APPDATA"):
            folder = Path(os.environ["APPDATA"]) / "tomatodo" / "Local Storage" / "leveldb"
        self.folder = Path(folder) if folder is not None else None
        self._alive = process_alive or _process_alive
        self._now = now
        self._stale_after = stale_after
        self._last_absent = 0
        self._identity = None
        self._revision = (-1, -1)
        self._offset = 0
        self._event = _UNKNOWN

    def _scan(self, path):
        # Never open LevelDB itself: doing so could acquire its lock or run recovery.
        with path.open("rb") as stream:
            stat = os.fstat(stream.fileno())
            identity = (path.name, stat.st_dev, stat.st_ino)
            revision = (stat.st_size, stat.st_mtime_ns)
            if identity == self._identity and revision == self._revision:
                return
            # A file rewritten in place can have the same length but different data.
            if identity != self._identity or stat.st_size <= self._revision[0]:
                self._identity = identity
                self._offset = 0
                self._event = _UNKNOWN
            stream.seek(self._offset)
            for record in _records(stream):
                try:
                    event = _batch_event(record)
                except (ValueError, RecursionError):
                    event = _UNKNOWN
                if event is not None:
                    self._event = event
                self._offset = stream.tell()
            self._revision = revision

    def poll(self):
        try:
            alive = self._alive()
            if alive is False:
                self._last_absent = self._now()
                return "idle"
            if alive is not True or self.folder is None:
                return "unknown"
            logs = (p for p in self.folder.glob("*.log") if p.stem.isdecimal())
            latest = max(logs, key=lambda p: int(p.stem), default=None)
            if latest is None:
                return "unknown"
            self._scan(latest)
        except OSError:
            self._identity = None
            return "unknown"
        status, stamp, remaining = self._event
        if stamp is not None:
            age = self._now() - stamp
            if stamp < self._last_absent or age < -2:
                return "unknown"
            if remaining is not None and age >= remaining:
                return "idle"
            # Electron can suspend exports while minimized. Never extrapolate
            # a count-up or a countdown past the end reported by the client.
            if age > self._stale_after and (remaining is None or not _minimized(stamp)):
                return "unknown"
        return status
