"""Windows current-user app. No elevated tasks, permanent filters or automatic startup."""

import argparse
import ctypes
import http.client
import logging
from logging.handlers import RotatingFileHandler
import msvcrt
from pathlib import Path
import queue
import threading
import time

from bridge import data_dir, endpoint, post
from engine import Engine
from server import LocalServer, INSTALL_DIR
from tomato import TomatoWatcher


def watch_tomato(engine, stop):
    watcher = TomatoWatcher()
    while not stop.is_set():
        # Pause suspends enforcement, not the live status shown in Settings.
        if engine.config["tomatoEnabled"]:
            try:
                state = watcher.poll()
            except Exception:
                state = "unknown"
            if not stop.is_set():
                engine.set_tomato(state)
        stop.wait(1.5)


def run_desktop(server, tray_only):
    import tkinter as tk
    from PIL import Image
    import pystray
    from desktop import Desktop
    from live_panel import LiveDashboard

    engine = server.engine
    stop = server.exit_event
    commands = queue.SimpleQueue()
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("FocusFortress.Desktop")
    ctypes.windll.user32.SetProcessDPIAware()
    root = tk.Tk()
    root.withdraw()
    root.title("FocusFortress")
    icon_path = INSTALL_DIR / "icon.ico"
    root.iconbitmap(default=str(icon_path))

    def pause_label(item):
        return "恢复限制" if engine.paused else "暂停限制"

    tray = pystray.Icon(
        "FocusFortress",
        Image.open(icon_path),
        "FocusFortress",
        menu=pystray.Menu(
            pystray.MenuItem("打开面板", lambda: commands.put("show"), default=True),
            pystray.MenuItem(pause_label, lambda: commands.put("pause")),
            pystray.MenuItem("退出 FocusFortress", stop.set),
        ),
    )

    def notify(message):
        try:
            tray.notify(message, "FocusFortress")
        except Exception:
            logging.exception("Tray notification failed")

    desktop = Desktop(root, engine, notify)
    panel = LiveDashboard(root, server, notify)
    if server.headless:
        # Validate the frozen tray, icon, Windows adapter and Tcl/Tk imports without
        # showing a tray icon, monitoring the desktop or opening the dashboard.
        tray.icon.load()
        root.update_idletasks()
        root.destroy()
        return

    def handle_error(exc, value, tb):
        logging.error("Desktop error", exc_info=(exc, value, tb))
        engine.set_paused(True)
        desktop.close()
        notify("已暂停限制，请从托盘重新打开面板")

    root.report_callback_exception = handle_error
    last_pause = False
    previous = time.monotonic()

    def tick():
        nonlocal last_pause, previous
        if stop.is_set():
            root.quit()
            return
        root.after(250, tick)
        while not commands.empty():
            command = commands.get_nowait()
            if command == "show":
                server.open_dashboard()
            elif command == "pause":
                engine.set_paused(not engine.paused)
        if server.show_requested.is_set():
            server.show_requested.clear()
            panel.show()
        if engine.paused != last_pause:
            desktop.close()
            tray.title = "FocusFortress 已暂停" if engine.paused else "FocusFortress"
            tray.update_menu()
            last_pause = engine.paused
        now = time.monotonic()
        if now - previous > 4 or not ctypes.windll.user32.GetForegroundWindow():
            engine.interrupt_wait()
        previous = now
        if not engine.paused:
            desktop.tick()

    def finish(event):
        stop.set()
        root.quit()
        event.widget.quit()

    root.bind("<<EndSession>>", finish)
    worker = threading.Thread(target=watch_tomato, args=(engine, stop), daemon=True)
    tray.run_detached()
    try:
        worker.start()
        if not tray_only:
            root.after(100, panel.show)
        root.after(250, tick)
        root.mainloop()
    finally:
        stop.set()
        engine.set_paused(True)
        desktop.close()
        panel.close()
        worker.join(timeout=2)
        tray.stop()
        root.destroy()


def run(args):
    folder = Path(args.data_dir).resolve() if args.headless else data_dir()
    folder.mkdir(parents=True, exist_ok=True)
    with (folder / "instance.lock").open("a+b") as lock:
        lock.seek(0)
        try:
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        except OSError:
            if args.headless:
                raise RuntimeError("测试实例已在运行")
            for _ in range(15):
                try:
                    post(endpoint(folder), {"op": "show"}, role="admin")
                    return
                except (OSError, KeyError, ValueError, http.client.HTTPException):
                    time.sleep(0.15)
            raise RuntimeError("已有实例，请从右下角托盘打开面板")
        logging.basicConfig(
            level=logging.WARNING,
            handlers=[
                RotatingFileHandler(
                    folder / "errors.log", maxBytes=262144, backupCount=1, encoding="utf-8"
                )
            ],
        )
        stop = threading.Event()
        engine = Engine(folder / "focus.db")
        if args.start_manual:
            engine.set_manual(True)
        if args.start_paused:
            engine.set_paused(True)
        server = LocalServer(engine, folder, stop, args.headless)
        server.start()
        try:
            if args.clear_update and not args.headless:
                from updater import clear_cached_setup
                threading.Thread(target=clear_cached_setup, args=(folder,), daemon=True).start()
            if args.headless:
                if args.check_gui:
                    run_desktop(server, True)
                while not stop.wait(0.25):
                    engine.tick()
            else:
                run_desktop(server, args.tray)
        finally:
            stop.set()
            server.close()
            engine.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--tray", action="store_true")
    parser.add_argument("--start-paused", action="store_true")
    parser.add_argument("--start-manual", action="store_true")
    parser.add_argument("--clear-update", action="store_true")
    parser.add_argument(
        "--headless",
        action="store_true",
        help="Test with an isolated database and no desktop integration",
    )
    parser.add_argument("--check-gui", action="store_true")
    parser.add_argument("--data-dir")
    args = parser.parse_args()
    if args.check_gui and not args.headless:
        parser.error("--check-gui requires --headless")
    if args.headless and (not args.data_dir or Path(args.data_dir).resolve() == data_dir().resolve()):
        parser.error("测试需要独立数据目录")
    try:
        run(args)
    except Exception as exc:
        logging.exception("Startup failed")
        if args.headless:
            raise
        ctypes.windll.user32.MessageBoxW(
            None, str(exc) + "\n" + str(data_dir() / "errors.log"), "FocusFortress", 16
        )
