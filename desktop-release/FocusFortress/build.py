"""Build the Windows desktop program, extension bridge and installer."""

from pathlib import Path
import shutil
import subprocess
import sys

BASE = Path(__file__).resolve().parent
WORK = BASE.parent
UI = WORK.parent
HOST = UI / "window-preview"


def build():
    subprocess.run(["node", str(UI / "ff-build.cjs"), "--live"], check=True)
    subprocess.run([str(HOST / "build-live.cmd")], cwd=HOST, check=True)
    subprocess.run(
        [
            sys.executable,
            "-m",
            "PyInstaller",
            "--distpath",
            str(WORK / "dist"),
            "--workpath",
            str(WORK / "compile"),
            "--log-level",
            "WARN",
            "--noconfirm",
            str(BASE / "FocusFortress.spec"),
        ],
        check=True,
    )
    target = WORK / "dist/FocusFortress"
    shutil.copytree(
        BASE / "extension", target / "extension", ignore=shutil.ignore_patterns("_metadata")
    )
    shutil.copy2(BASE / "icon.ico", target)
    shutil.copy2(HOST / "build/Panel.exe", target)
    shutil.copy2(HOST / "LICENSE.txt", target / "WebView2-LICENSE.txt")
    for font in ("dm-sans", "bodoni-moda"):
        license_path = UI / "vendor/fonts" / font / "LICENSE"
        shutil.copy2(license_path, target / f"{font}-LICENSE.txt")
    subprocess.run([sys.executable, str(BASE / "setup/build.py")], check=True)


if __name__ == "__main__":
    build()
