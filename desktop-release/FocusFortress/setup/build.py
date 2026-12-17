"""Build a per-user Windows installer with the system .NET Framework compiler."""

import argparse
import base64
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import zipfile


HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from version import CHANGES, VERSION

WORK = HERE.parents[1]
COMPILER = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"


def compile_exe(out, manifest, payload=None, icon=None, simulation=False):
    version_file = out.parent / "Release.cs"
    version_file.write_text('static class Release { public const string Version = "' + VERSION + '"; }')
    flags = [
        str(COMPILER),
        "/nologo",
        "/optimize+",
        "/codepage:65001",
        "/target:exe" if simulation else "/target:winexe",
        "/reference:System.IO.Compression.dll,System.Web.Extensions.dll",
        "/reference:Microsoft.CSharp.dll,System.Windows.Forms.dll,System.Drawing.dll",
        f"/out:{out}",
        f"/resource:{manifest},files.json",
        str(HERE / "Deployment.cs"),
        str(version_file),
        str(HERE / ("Simulation.cs" if simulation else "Windows.cs")),
    ]
    if payload:
        flags.append(f"/resource:{payload},payload.zip")
    else:
        flags.append("/define:UNINSTALL")
    if icon:
        flags.append(f"/win32icon:{icon}")
    subprocess.run(flags, check=True)


def check_payload(source):
    for name in ("FocusFortress.exe", "Panel.exe", "Bridge.exe", "icon.ico", "extension/manifest.json"):
        if not (source / name).is_file():
            raise SystemExit(f"Missing required application file: {source / name}")
    manifest = json.loads((source / "extension/manifest.json").read_text(encoding="utf-8-sig"))
    if manifest["version"] != VERSION:
        raise SystemExit("Extension and application versions differ")
    digest = hashlib.sha256(base64.b64decode(manifest["key"])).digest()
    extension = "".join(chr(97 + int(hex_digit, 16)) for hex_digit in digest.hex()[:32])
    if extension != "hbghanafeinaihidmnhfbpiogcihhlal":
        raise SystemExit(f"Unexpected extension ID: {extension}")
    for item in source.rglob("*"):
        if item.is_symlink() or item.is_junction():
            raise SystemExit(f"Refusing link: {item}")
        if item.parent == source and item.name.casefold() in ("host.json", "uninstall.exe"):
            raise SystemExit(f"Reserved output name: {item}")


def build(source, temp, simulation):
    files = {p.relative_to(source).as_posix(): p for p in sorted(source.rglob("*")) if p.is_file()}
    checksums = {name: hashlib.sha256(path.read_bytes()).hexdigest() for name, path in files.items()}
    manifest = temp / "files.json"
    manifest.write_text(json.dumps(checksums, separators=(",", ":")), encoding="utf-8")
    uninstall = temp / "Uninstall.exe"
    icon = None if simulation else source / "icon.ico"
    old_manifest = manifest
    if simulation:
        old_manifest = temp / "previous.json"
        digest = hashlib.sha256(b"old").hexdigest()
        old_manifest.write_text(json.dumps({**checksums, "obsolete/old.dll": digest, "modified.dll": digest}))
    compile_exe(uninstall, old_manifest, icon=icon)
    archive = temp / "payload.zip"
    with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as z:
        z.write(uninstall, "Uninstall.exe")
        for name, path in files.items():
            z.write(path, name)
    setup = temp / "FocusFortress-Setup.exe"
    compile_exe(setup, manifest, archive, icon, simulation)
    if simulation:
        subprocess.run([str(setup), str(temp / "isolated")], check=True)
    else:
        target = WORK / setup.name
        setup.replace(target)
        update = {
            "version": VERSION,
            "changes": CHANGES,
            "size": target.stat().st_size,
            "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        }
        (WORK / "update.json").write_text(json.dumps(update, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"{target}: {len(files)} files, {target.stat().st_size} bytes")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--test", action="store_true", help="Run only with fake registry, links and processes"
    )
    parser.add_argument(
        "--test-bundle", action="store_true", help="Test extraction and rollback on the real bundle"
    )
    parser.add_argument("--source", type=Path, default=WORK / "dist" / "FocusFortress")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="setup-", dir=WORK) as scratch:
        temp = Path(scratch)
        source = args.source
        if args.test:
            source = temp / "fixture"
            for name in (
                "FocusFortress.exe",
                "Panel.exe",
                "Bridge.exe",
                "icon.ico",
                "_internal/模拟/example.dll",
                "extension/manifest.json",
            ):
                file = source / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text("Test fixture " + name, encoding="utf-8")
        else:
            check_payload(source)
        build(source, temp, args.test or args.test_bundle)


if __name__ == "__main__":
    main()
