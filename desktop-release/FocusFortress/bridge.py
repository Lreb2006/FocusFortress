"""Chrome and Edge Native Messaging adapter. It cannot start the desktop program."""

import http.client
import json
import os
import secrets
import struct
import sys
import threading
from pathlib import Path

EXTENSION_ID = "hbghanafeinaihidmnhfbpiogcihhlal"
ORIGIN = "chrome-extension://" + EXTENSION_ID + "/"


def data_dir():
    return Path(os.environ["LOCALAPPDATA"]) / "FocusFortress"


def endpoint(folder):
    info = json.loads((folder / "run.json").read_text(encoding="utf-8"))
    if type(info["port"]) is not int or not (1024 <= info["port"] <= 65535):
        raise ValueError("Invalid port")
    return info


def post(info, data, role="bridge", timeout=1.4):
    connection = http.client.HTTPConnection("127.0.0.1", info["port"], timeout=timeout)
    try:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        headers = {"Content-Type": "application/json", "Authorization": "Bearer " + info[role]}
        connection.request("POST", "/api", body, headers)
        response = connection.getresponse()
        if response.status != 200:
            raise ConnectionError("Application unavailable")
        return json.loads(response.read(524288))
    finally:
        connection.close()


def listen(info, stream, output, profile):
    try:
        while True:
            header = stream.read(4)
            if len(header) != 4:
                break
            (size,) = struct.unpack("<I", header)
            if not 0 < size <= 8192:
                break
            raw = stream.read(size)
            if len(raw) != size:
                break
            data = json.loads(raw)
            if not isinstance(data, dict) or data.get("op") not in ("web", "ping"):
                break
            data["profile"] = profile
            answer = post(info, data)
            answer["id"] = data.get("id")
            result = json.dumps(answer, ensure_ascii=False).encode("utf-8")
            output.write(struct.pack("<I", len(result)) + result)
            output.flush()
    finally:
        try:
            post(info, {"op": "disconnect", "profile": profile}, timeout=0.3)
        except (OSError, ValueError, http.client.HTTPException):
            pass


def main():
    if len(sys.argv) < 2 or sys.argv[1] != ORIGIN:
        return
    import msvcrt

    msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
    msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    try:
        folder = data_dir()
        info = endpoint(folder)
        profile = secrets.token_hex(16)

        # Chrome may hold stdin open while a different application is in front.
        # Release the bridge promptly on desktop shutdown or instance change.
        def check_owner():
            failures = 0
            while True:
                threading.Event().wait(0.75)
                try:
                    if endpoint(folder).get("bridge") == info["bridge"]:
                        post(info, {"op": "ping", "profile": profile}, timeout=1.5)
                        failures = 0
                        continue
                except TimeoutError:
                    failures += 1
                    if failures < 2:
                        continue
                except (OSError, KeyError, ValueError, http.client.HTTPException):
                    pass
                os._exit(0)

        threading.Thread(target=check_owner, daemon=True).start()
        listen(info, sys.stdin.buffer, sys.stdout.buffer, profile)
    except (OSError, KeyError, ValueError, http.client.HTTPException):
        return


if __name__ == "__main__":
    main()
