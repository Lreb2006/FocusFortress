"""Read local executable targets from the two Windows desktop folders."""

from __future__ import annotations

import ctypes as ct
import os
from ctypes import wintypes as wt
from pathlib import Path
from uuid import UUID

from windows_apps import _EXCLUDED, _EXES


_HOSTS = {
    "panel.exe", "cmd.exe", "powershell.exe", "pwsh.exe", "conhost.exe",
    "windowsterminal.exe", "wt.exe", "wscript.exe", "cscript.exe", "mshta.exe",
    "msiexec.exe", "control.exe", "regedit.exe", "regsvr32.exe", "taskhost.exe",
    "python.exe", "pythonw.exe", "py.exe", "node.exe", "java.exe", "javaw.exe",
    "dotnet.exe", "wsl.exe", "update.exe", "setup.exe", "installer.exe",
}

_ole = ct.OleDLL("ole32")
_shell = ct.WinDLL("shell32")
_drive_type = ct.WinDLL("kernel32").GetDriveTypeW
_drive_type.argtypes = [wt.LPCWSTR]
_drive_type.restype = wt.UINT
_shell.SHGetFolderPathW.argtypes = [wt.HWND, ct.c_int, wt.HANDLE, wt.DWORD, wt.LPWSTR]
_shell.SHGetFolderPathW.restype = ct.HRESULT
_ole.CoUninitialize.restype = None

_SHELL_LINK = UUID("00021401-0000-0000-c000-000000000046").bytes_le
_ISHELL_LINK_W = UUID("000214f9-0000-0000-c000-000000000046").bytes_le
_IPERSIST_FILE = UUID("0000010b-0000-0000-c000-000000000046").bytes_le


def _method(interface, index, result, *arguments):
    table = ct.cast(interface, ct.POINTER(ct.POINTER(ct.c_void_p))).contents
    return ct.WINFUNCTYPE(result, ct.c_void_p, *arguments)(table[index])


def _shortcut_target(file: Path) -> Path:
    # Load read-only. Never call Resolve, launch a shortcut, or use its arguments.
    link = ct.c_void_p()
    _ole.CoCreateInstance(_SHELL_LINK, None, 1, _ISHELL_LINK_W, ct.byref(link))
    try:
        persist = ct.c_void_p()
        query = _method(link, 0, ct.HRESULT, ct.c_void_p, ct.POINTER(ct.c_void_p))
        query(link, _IPERSIST_FILE, ct.byref(persist))
        try:
            load = _method(persist, 5, ct.HRESULT, wt.LPCWSTR, wt.DWORD)
            load(persist, str(file), 0)  # IPersistFile::Load, STGM_READ
        finally:
            _method(persist, 2, wt.ULONG)(persist)
        buffer = ct.create_unicode_buffer(32768)
        get_path = _method(link, 3, ct.HRESULT, wt.LPWSTR, ct.c_int, wt.LPVOID, wt.DWORD)
        get_path(link, buffer, len(buffer), None, 4)  # IShellLinkW::GetPath, SLGP_RAWPATH
        return Path(os.path.expandvars(buffer.value))
    finally:
        _method(link, 2, wt.ULONG)(link)


def _local(path: Path) -> bool:
    return (
        path.is_absolute()
        and len(path.drive) == 2
        and _drive_type(path.anchor) in (2, 3, 6)  # removable, fixed, RAM disk
    )


def _desktop_folders():
    # Shell paths include desktops redirected to OneDrive or another local drive.
    for folder_id in (0x10, 0x19):  # CSIDL_DESKTOPDIRECTORY, CSIDL_COMMON_DESKTOPDIRECTORY
        folder = ct.create_unicode_buffer(260)
        try:
            _shell.SHGetFolderPathW(None, folder_id | 0x4000, None, 0, folder)
        except OSError:
            continue
        path = Path(folder.value)
        if _local(path):
            yield path


def _desktop_entry(file: Path) -> dict[str, str] | None:
    extension = file.suffix.casefold()
    if extension not in (".exe", ".lnk") or not file.is_file():
        return None
    target = _shortcut_target(file) if extension == ".lnk" else file
    if not _local(target) or target.suffix.casefold() != ".exe":
        return None
    target = target.resolve(strict=True)
    exe = target.name.casefold()
    name = file.stem.strip()
    if not name or not _local(target) or not exe.endswith(".exe") or not target.is_file():
        return None
    if exe in _EXCLUDED or exe in _HOSTS or exe.startswith(("unins", "uninst")):
        return None
    if "卸载" in name or "uninstall" in name.casefold():
        return None
    entry = {"name": name, "path": str(target)}
    if exe in _EXES:
        entry["alias"] = _EXES[exe]
    return entry


def desktop_apps() -> list[dict[str, str]]:
    """Return one entry per local target, preferring the personal desktop name."""
    initialized = False
    try:
        _ole.CoInitializeEx(None, 2)  # COINIT_APARTMENTTHREADED on this worker
        initialized = True
    except OSError as exc:
        if exc.winerror != -2147417850:  # RPC_E_CHANGED_MODE: already initialized as MTA
            raise
    try:
        apps = {}
        for desktop in _desktop_folders():
            try:
                files = sorted(desktop.iterdir())
            except OSError:
                continue
            for file in files:
                try:
                    entry = _desktop_entry(file)
                except (OSError, ValueError, RuntimeError):
                    continue  # Broken shortcut, missing target, or inaccessible folder.
                if entry:
                    apps.setdefault(os.path.normcase(entry["path"]), entry)
        return sorted(apps.values(), key=lambda entry: entry["name"].casefold())
    finally:
        if initialized:
            _ole.CoUninitialize()
