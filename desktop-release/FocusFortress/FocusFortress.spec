from pathlib import Path

base = Path(SPECPATH)
icon = str(base / "icon.ico")
gui = Analysis([str(base / "main.py")],
               hiddenimports=["pystray._win32"],
               excludes=["pystray._darwin", "pystray._gtk", "pystray._appindicator",
                         "pystray._xorg"])
bridge = Analysis([str(base / "bridge.py")])
app = EXE(PYZ(gui.pure), gui.scripts, [], exclude_binaries=True, name="FocusFortress",
          console=False, icon=icon, upx=False)
host = EXE(PYZ(bridge.pure), bridge.scripts, [], exclude_binaries=True, name="Bridge",
           console=True, icon=icon, upx=False)
bundle = COLLECT(app, host, gui.binaries, gui.datas, bridge.binaries, bridge.datas,
                 strip=False, upx=False, name="FocusFortress")
