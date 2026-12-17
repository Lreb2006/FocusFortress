"""Daily schedule and explicit site/application rules. All public time values are milliseconds."""

import ipaddress
import ntpath
from dataclasses import dataclass
import re
from datetime import datetime, timedelta
from pathlib import PureWindowsPath

LIMITS = {
    "daily": (1, 720),
    "studyMax": (1, 240),
    "restMax": (1, 240),
    "studyWait": (1, 1800),
    "restWait": (1, 1800),
}
MODE_FIELDS = ("studyWeb", "studyApps", "restWeb", "restApps")
MODES = ("off", "blacklist", "whitelist")
SKINS = (
    "obsidian", "sand", "sakura", "cd", "court", "film", "print",
    "fish", "post", "book", "space", "clay", "sun",
)
DOMAIN_PART = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")
TIME = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")


def defaults():
    def sites(names):
        return [{"name": name, "sub": True} for name in names.split()]

    applications = (
        "哔哩哔哩",
        "抖音",
        "Codex",
        "Claude",
        "Cursor",
        "Trae",
        "Cherry Studio",
        "VS Code",
        "Visual Studio",
        "JetBrains",
        "Discord",
        "Telegram",
        "Steam",
        "Epic",
        "EA",
        "omofun",
        "RavenforTwitter",
        "ComfyUI",
        "Unity",
        "Blender",
    )
    return {
        "skin": "obsidian",
        "theme": "day",
        "tone": "blue",
        "daily": 60,
        "studyMax": 10,
        "restMax": 20,
        "studyWait": 300,
        "restWait": 15,
        "tomatoEnabled": False,
        "studyWeb": "blacklist",
        "studyApps": "blacklist",
        "restWeb": "off",
        "restApps": "off",
        "slots": [
            {"start": start, "end": end, "enabled": True}
            for start, end in [("08:30", "12:00"), ("14:00", "17:30"), ("19:00", "22:30")]
        ],
        "lists": [
            sites("notion.so yuque.com mubu.com dida365.com ankiweb.net"),
            sites("bilibili.com x.com twitter.com douyin.com"),
            [{"name": app} for app in applications],
            [],
        ],
    }


def hostname(value):
    if not isinstance(value, str) or len(value) > 254:
        return ""
    value = value.strip().rstrip(".").lower()
    try:
        ip = ipaddress.ip_address(value.strip("[]"))
        if (
            ip.is_loopback
            or ip.is_unspecified
            or getattr(ip, "ipv4_mapped", None)
            and ip.ipv4_mapped.is_loopback
        ):
            return ""
        return str(ip)
    except ValueError:
        pass
    try:
        value = value.encode("idna").decode("ascii")
    except UnicodeError:
        return ""
    if value == "localhost" or value.endswith(".localhost"):
        return ""
    return value if value and all(DOMAIN_PART.fullmatch(x) for x in value.split(".")) else ""


def load_config(stored):
    """Translate the saved 2.2 schema before applying defaults. Never reset the ledger."""
    raw = stored.copy()
    if not any(key in raw for key in MODE_FIELDS):
        web = raw.pop("webEnabled", True)
        apps = raw.pop("appsEnabled", True)
        all_day = raw.pop("allDay", False)
        raw.update(
            studyWeb="whitelist" if web else "off",
            studyApps="blacklist" if apps else "off",
            restWeb="whitelist" if web and all_day else "off",
            restApps="off",
        )
        if len(raw.get("lists", [])) == 3:
            raw["lists"] = [*raw["lists"], []]
    return clean_config({**defaults(), **raw})


def clean_config(raw):
    if isinstance(raw, dict) and "skin" not in raw:
        raw = {**raw, "skin": "obsidian"}
    if not isinstance(raw, dict) or set(raw) != set(defaults()):
        raise ValueError("设置项不完整，请重新打开面板")
    if raw["skin"] not in SKINS:
        raise ValueError("主题无效")
    for field, (lo, hi) in LIMITS.items():
        if type(raw[field]) is not int or not lo <= raw[field] <= hi:
            raise ValueError("额度或等待时长超出范围")
    if any(raw[k] not in MODES for k in MODE_FIELDS):
        raise ValueError("限制模式无效")
    if type(raw["tomatoEnabled"]) is not bool:
        raise ValueError("开关值无效")
    if raw["theme"] not in ("day", "night") or raw["tone"] not in ("blue", "orange", "mono"):
        raise ValueError("配色无效")
    entries = raw["slots"]
    if not isinstance(entries, list) or len(entries) > 144:
        raise ValueError("作息无效")
    result = raw.copy()
    result["slots"] = []
    busy = set()
    for s in entries:
        if (
            not isinstance(s, dict)
            or type(s.get("enabled")) is not bool
            or not all(isinstance(s.get(k), str) and TIME.fullmatch(s[k]) for k in ("start", "end"))
        ):
            raise ValueError("请填写正确的开始和结束时间")
        start, end = minutes(s["start"]), minutes(s["end"])
        if start == end:
            raise ValueError("开始和结束时间不能相同")
        for minute in range(start, end if end > start else end + 1440):
            if minute % 1440 in busy:
                raise ValueError("学习时段不能重叠")
            busy.add(minute % 1440)
        result["slots"].append({k: s[k] for k in ("start", "end", "enabled")})
    lists = raw["lists"]
    if not isinstance(lists, list) or len(lists) != 4:
        raise ValueError("名单格式无效")
    result["lists"] = [[], [], [], []]
    for idx, items in enumerate(lists):
        seen_sites = {}
        seen_apps = set()
        if not isinstance(items, list) or len(items) > 500:
            raise ValueError("每份名单最多 500 项")
        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get("name"), str):
                raise ValueError("名称无效")
            name = item["name"].strip()
            note = item.get("note", "")
            if not isinstance(note, str) or len(note) > 100 or not note.isprintable():
                raise ValueError("备注最多 100 个字符")
            if idx >= 2:
                if (
                    not name
                    or len(name) > 1024
                    or not name.isprintable()
                    or name.casefold() in seen_apps
                ):
                    raise ValueError("软件名无效或已存在")
                seen_apps.add(name.casefold())
                result["lists"][idx].append({"name": name})
            else:
                name = hostname(name)
                sub = item.get("sub")
                if not name or "." not in name or type(sub) is not bool:
                    raise ValueError("请填写完整的网站域名")
                if name in seen_sites:
                    raise ValueError("此域名已在名单中")
                seen_sites[name] = sub
                result["lists"][idx].append({"name": name, "sub": sub})
            if note.strip():
                result["lists"][idx][-1]["note"] = note.strip()
        for name in seen_sites:
            parts = name.split(".")
            if any(seen_sites.get(".".join(parts[i:])) for i in range(1, len(parts))):
                raise ValueError("网站和子域规则重复")
    return result


def minutes(text):
    return int(text[:2]) * 60 + int(text[3:])


def local_day(ms):
    return (datetime.fromtimestamp(ms / 1000) - timedelta(hours=4)).date()


def reset_at(ms):
    date = local_day(ms) + timedelta(days=1)
    return int(datetime(date.year, date.month, date.day, 4).timestamp() * 1000)


def schedule(slots, ms):
    """Return (inside study hours, next start); handle crossing midnight."""
    now = datetime.fromtimestamp(ms / 1000)
    minute = now.hour * 60 + now.minute
    next_start = None
    for s in slots:
        if not s["enabled"]:
            continue
        a, b = minutes(s["start"]), minutes(s["end"])
        if (minute - a) % 1440 < (b - a) % 1440:
            return True, None
        start = now.replace(hour=a // 60, minute=a % 60, second=0, microsecond=0)
        if start <= now:
            start += timedelta(days=1)
        if next_start is None or start < next_start:
            next_start = start
    return False, int(next_start.timestamp() * 1000) if next_start else None


@dataclass(frozen=True)
class AppTarget:
    name: str
    keys: frozenset[str]

    def match(self, names):
        return next((name for name in names if ntpath.normcase(name.strip()) in self.keys), None)


def mode_for(config, web, studying):
    return config[("study" if studying else "rest") + ("Web" if web else "Apps")]


def classify(config, web, target, studying):
    """The rule name is the authorization scope. Never persist a full URL."""
    mode = mode_for(config, web, studying)
    if mode == "off" or not target:
        return None
    whitelist = mode == "whitelist"
    lists = config["lists"]
    if web:
        items = lists[0 if whitelist else 1]
        match = next((x["name"] for x in items if target == x["name"] or
                      (x["sub"] and target.endswith("." + x["name"]))), None)
        if whitelist:
            return None if match else ("other", target)
        return ("fun", match) if match else None
    if isinstance(target, str):
        target = AppTarget(target, frozenset([ntpath.normcase(target)]))
    match = target.match(x["name"] for x in lists[3 if whitelist else 2])
    if whitelist:
        return None if match else ("app", target.name)
    return ("app", match) if match else None


def display(rule):
    return PureWindowsPath(rule[1]).name if rule else ""
