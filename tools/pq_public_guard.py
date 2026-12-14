#!/usr/bin/env python3
"""Keeps the public PrepQuest quests inside their own saved data.

PrepQuest and the family apps share one web address (sina2jp.github.io), so they share one store of saved data: a name
like "familyApps.wallet.v1" or "mathArena.v3.data.v1" means the same slot to both. pq-prelude.js is what keeps them
apart: it puts the learner's own prefix ("pq:<learner>:") in front of every name the quest saves or reads, and it does
the same for IndexedDB, BroadcastChannel and Web Locks. The family editions use their own prefix ("pqf:<learner>:").

That only holds while a few things stay true of every built public quest, and those things are easy to lose in a
rebuild. This script states them, checks them, and repairs the ones it safely can. Run it as the last step of any
public build:

    python3 tools/pq_public_guard.py math-arena language-quest code-quest grammar-quest music-quest security-quest
    python3 tools/pq_public_guard.py --check <same folders>     # verify only, non-zero exit on any failure
    python3 tools/pq_public_guard.py --app=math ma/out/public   # a build folder that is not named after its quest

This script runs last, after whatever built the folder, and its cache version wins over the builder's.

What it enforces, per quest folder:

  G1  pq-prelude.js carries the fail-closed namespace guard (PQ_GUARD_V1). Without it, a browser that refuses to let
      the page put its own storage in front of the browser's would leave the quest writing the plain names the family
      apps use. With it, the quest stops instead.
  G2  pq-prelude.js is the first script with a src, and no script before it touches storage. Anything that ran earlier
      would reach the plain names.
  G3  The service worker's cache name and its clean-up filter both carry "-public-". Cache names are shared across the
      whole site: a public worker whose filter is "pq-grammar-" deletes the family edition's "pq-grammar-family-..."
      cache every time it activates.
  G4  pq-prelude.js, pq-sync.js and pq-nosync.js are network-first, so a later fix to any of them reaches browsers
      without waiting for a new cache name.
  G5  Where a file reaches past the prefix to the browser's real storage (window.__PQ_REAL), the names it uses there
      are PrepQuest's own device-wide ones ("pq.something") or the sign-in's ("firebase:...", "__sak") -- never a
      "familyApps." name or one of the family apps' per-app names. Reaching past the prefix is legitimate for the few
      things that belong to the device rather than to one learner: pq-prelude.js installs the prefix, pq-sync.js keeps
      its own bookkeeping outside it, and an app may remember a device-wide choice the same way. Using a family name
      there is what must not happen.
  G6  The cache name's version matches what the precached files and the service worker's own code contain, so a
      changed file or a changed worker is picked up.
  G7  The page may only connect to PrepQuest's own services: every quest page's CSP connect-src is a subset of
      'self', securetoken.googleapis.com, firestore.googleapis.com and the AI helper worker (the Account page may also
      use identitytoolkit.googleapis.com). Anything else, above all api.anthropic.com, fails: the public edition has no
      "bring your own key" AI, and this policy is what blocks it.
  G8  No Nintendo / Zelda terms anywhere in the published site (names, keys, copy, README). Long base64 runs (encoded
      audio and pictures) are skipped, so chance letter sequences inside them do not count. A short, exact exceptions
      list (G8_EXCEPTIONS) covers dormant internal identifiers in bundles built elsewhere; anything beyond it fails.
  G9  No family names: names listed one per line in tools/family_names.local.txt (git-ignored, never committed; or pass
      --names=<file>) must not appear in any published file. Without that file the check is skipped, with a note.

G1, G3, G4 and G6 are repaired in place. G2, G5, G7, G8 and G9 are reported: they mean something in the build changed
shape and wants a person to look. G8 and G9 scan the whole site when the quest folders sit in a site root (a folder with
index.html and account/), otherwise only the given folders; tools/ and the guard's own word lists are not scanned.
"""
import hashlib
import json
import pathlib
import re
import sys

# folder name -> the short app id used in cache names
APPS = {
    "math-arena": "math",
    "language-quest": "language",
    "code-quest": "code",
    "grammar-quest": "grammar",
    "music-quest": "music",
    "security-quest": "security",
}

# pq-prelude.js builds the prefix and pq-sync.js carries named slots to and from the learner's account, so both work
# with whole prefixed names and are read whole rather than name by name.
RAW_STORAGE_ALLOWED = {"pq-prelude.js", "pq-sync.js"}

# G7: where a public page may connect (CSP connect-src)
CONNECT_ALLOWED = {"'self'", "https://securetoken.googleapis.com", "https://firestore.googleapis.com",
                   "https://prepquest-ai.sina2jp.workers.dev"}
CONNECT_ALLOWED_ACCOUNT = CONNECT_ALLOWED | {"https://identitytoolkit.googleapis.com"}
CSP_META = re.compile(r"""<meta\s+http-equiv=["']Content-Security-Policy["']\s+content=(?:"([^"]*)"|'([^']*)')""", re.I)

# G8: Nintendo / Zelda words (a letter may not come right before; a suffix may follow: "hyruleSkin", "rupees")
NINTENDO = re.compile(r"(?<![A-Za-z])(nintendo|zelda|hyrule|triforce|ocarina of time|keee?se|heart containers?|master sword"
                      r"|deku|goron|korok|bokoblin|moblin|kokiri|ganon|epona|sheikah|rupee|navi(?![a-z]))", re.I)
B64_CHAR = re.compile(r"[A-Za-z0-9+/=]")
# G8 exceptions: dormant internal identifiers (data keys, skin ids, counters, CSS class and variable names, a widget's
# global name) in bundles that are built outside this repo. None of them is shown to a learner (checked Dec 14 2026: the
# only visible one, a Spanish practice line, was reworded). Counts are exact per file and term: one more occurrence, a new
# term or a new file fails. When a count drops, lower it here. Remove an entry once that bundle is rebuilt from source
# without the names (Proposal: "rebuild the language-quest bundle from source").
G8_EXCEPTIONS = {
    "language-quest/app.js": {"deku": 31, "ganon": 36, "goron": 16, "hyrule": 127, "kokiri": 29, "navi": 64,
                              "rupee": 173, "triforce": 54, "zelda": 13},
    "language-quest/app.css": {"navi": 18},     # .navi / --navi: the guide bubble's class and colour
    "math-arena/kit/kit.js": {"navi": 4},       # --hk-navi-* colour variables in the shared kit
}
TEXT_SUFFIXES = {".js", ".mjs", ".html", ".css", ".json", ".md", ".txt", ".webmanifest", ".svg", ".xml", ".toml", ".sql", ".sh"}
NAMES_FILE = pathlib.Path(__file__).resolve().parent / "family_names.local.txt"

# Names that may be used past the prefix, because they belong to this device rather than to one learner.
DEVICE_WIDE_NAME = re.compile(r"^(pq\.|firebase|__sak$|__PQ)")

# A name that must never be used past the prefix: these mean the same slot to the family apps.
FAMILY_NAME = re.compile(
    r"^(familyApps\.|mathArena[.\[]|codeQuest[.\[]|langQuest[.\[]|languageQuest[.\[]"
    r"|grammarQuest[.\[]|musicQuest[.\[]|securityQuest[.\[]|questKit\.|groveKit\.|game\.)"
)

# How far either side of a __PQ_REAL use to look for the names it reads and writes.
RAW_WINDOW = 400
STORAGE_CALL = re.compile(r"""(?:getItem|setItem|removeItem)\(\s*["']([^"']+)["']""")

NETWORK_FIRST_WANTED = ["pq-prelude.js", "pq-sync.js", "pq-nosync.js"]

STORAGE_WORDS = re.compile(r"localStorage|sessionStorage|indexedDB|__PQ_REAL")
SCRIPT_TAG = re.compile(r"<script\b([^>]*)>(.*?)</script>", re.S | re.I)
SRC_ATTR = re.compile(r"""\bsrc\s*=\s*["']([^"']+)["']""", re.I)


def precache_version(folder: pathlib.Path, files: list[str], sw_text: str = "") -> str:
    """A 12-hex digest of what the service worker precaches and of the worker's own code (without its CACHE line), so the
    name changes when any of it changes and a new release always replaces the old caches."""
    h = hashlib.sha256()
    h.update(re.sub(r"^const CACHE = '[^']*';$", "", sw_text, flags=re.M).encode())
    for name in sorted(files):
        target = "index.html" if name == "./" else name
        h.update(target.encode())
        p = folder / target
        h.update(p.read_bytes() if p.is_file() else b"\0missing")
    return h.hexdigest()[:12]


def check_connect(page: pathlib.Path, label: str, allowed: set[str]) -> list[str]:
    """G7: the page's CSP must exist and its connect-src (or default-src) may name only allowed sources."""
    m = CSP_META.search(page.read_text(encoding="utf-8"))
    if not m:
        return [f"{label}: G7 no Content-Security-Policy meta"]
    directives = {d.split()[0].lower(): d.split()[1:] for d in (m.group(1) or m.group(2) or "").split(";") if d.split()}
    sources = directives.get("connect-src", directives.get("default-src", []))
    extra = [s for s in sources if s not in allowed]
    return [f"{label}: G7 connect-src allows {', '.join(extra)} (allowed: {', '.join(sorted(allowed))})"] if extra else []


def scan_files(root: pathlib.Path):
    """Published text files under root: not .git, node_modules or tools/ (the checkers hold the word lists)."""
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root).parts
        if not p.is_file() or p.suffix.lower() not in TEXT_SUFFIXES:
            continue
        if any(x in (".git", "node_modules") for x in rel) or (rel and rel[0] == "tools"):
            continue
        yield p


def outside_base64(text: str, start: int, end: int) -> bool:
    """False when the match sits inside a long base64 run (encoded audio or pictures)."""
    a, b = start, end
    while a > 0 and B64_CHAR.match(text[a - 1]):
        a -= 1
    while b < len(text) and B64_CHAR.match(text[b]):
        b += 1
    return b - a < 64


def check_words(roots: list[pathlib.Path], names_file: pathlib.Path, site: bool) -> tuple[list[str], list[str]]:
    """G8 Nintendo terms and G9 family names in published text files. Returns (failures, notes)."""
    bad: list[str] = []
    notes: list[str] = []
    names: list[str] = []
    if names_file.is_file():
        names = [n.strip() for n in names_file.read_text(encoding="utf-8").splitlines() if n.strip() and not n.startswith("#")]
    else:
        notes.append(f"G9 family-name check skipped: no {names_file} (one name per line, git-ignored)")
    family = re.compile(r"(?<![\w])(" + "|".join(re.escape(n) for n in names) + r")(?![\w])", re.I) if names else None
    seen: set[pathlib.Path] = set()
    for root in roots:
        for p in scan_files(root):
            if p in seen:
                continue
            seen.add(p)
            try:
                text = p.read_text(encoding="utf-8")
            except (UnicodeDecodeError, OSError):
                continue
            label = str(p.relative_to(root if site else root.parent))
            hits: dict[str, int] = {}
            for m in NINTENDO.finditer(text):
                if outside_base64(text, m.start(), m.end()):
                    k = m.group(1).lower()
                    hits[k] = hits.get(k, 0) + 1
            allowed = G8_EXCEPTIONS.get(str(p.relative_to(root if site else root.parent)).replace("\\", "/"), {})
            for k, n in sorted(hits.items()):
                if k in allowed and n <= allowed[k]:
                    if n < allowed[k]:
                        notes.append(f"{label}: G8 exception for '{k}' can drop from {allowed[k]} to {n}")
                    continue
                bad.append(f"{label}: G8 Nintendo term '{k}' x{n}" + (f" (exception allows {allowed[k]})" if k in allowed else ""))
            if family:
                count = sum(1 for m in family.finditer(text) if outside_base64(text, m.start(), m.end()))
                if count:
                    # never print the name itself
                    bad.append(f"{label}: G9 {count} occurrence(s) of a name from the family-names list")
    return bad, notes


def check_quest(folder: pathlib.Path, app: str, fix: bool) -> tuple[list[str], list[str]]:
    """Returns (failures, repairs)."""
    bad: list[str] = []
    fixed: list[str] = []

    # ---- G1: the prelude's fail-closed guard ----------------------------------------------------
    prelude = folder / "pq-prelude.js"
    if not prelude.is_file():
        return ([f"{folder.name}: no pq-prelude.js"], fixed)
    if "PQ_GUARD_V1" not in prelude.read_text(encoding="utf-8"):
        bad.append(f"{folder.name}: G1 pq-prelude.js has no fail-closed namespace guard (PQ_GUARD_V1)")

    # ---- G2: nothing touches storage before the prelude -------------------------------------------
    index = folder / "index.html"
    if not index.is_file():
        bad.append(f"{folder.name}: G2 no index.html")
    else:
        html = index.read_text(encoding="utf-8")
        seen_prelude = False
        for attrs, body in SCRIPT_TAG.findall(html):
            src = SRC_ATTR.search(attrs)
            name = src.group(1).rsplit("/", 1)[-1] if src else ""
            if name == "pq-prelude.js":
                seen_prelude = True
                break
            if src:
                bad.append(f"{folder.name}: G2 {name} is loaded before pq-prelude.js")
            elif STORAGE_WORDS.search(body):
                bad.append(f"{folder.name}: G2 an inline script before pq-prelude.js touches storage")
        if not seen_prelude:
            bad.append(f"{folder.name}: G2 index.html never loads pq-prelude.js")

    # ---- G7: where the page may connect -------------------------------------------------------------
    if index.is_file():
        bad += check_connect(index, f"{folder.name}/index.html", CONNECT_ALLOWED)

    # ---- G5: who reaches the real store -----------------------------------------------------------
    for p in sorted(folder.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in (".js", ".html"):
            continue
        if p.name in RAW_STORAGE_ALLOWED:
            continue
        try:
            text = p.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        for hit in re.finditer(r"__PQ_REAL", text):
            window = text[max(0, hit.start() - RAW_WINDOW): hit.start() + RAW_WINDOW]
            for name in STORAGE_CALL.findall(window):
                if FAMILY_NAME.match(name):
                    bad.append(
                        f"{folder.name}: G5 {p.relative_to(folder)} uses the family name "
                        f"'{name}' past the learner's prefix (__PQ_REAL)"
                    )
                elif not DEVICE_WIDE_NAME.match(name):
                    bad.append(
                        f"{folder.name}: G5 {p.relative_to(folder)} uses '{name}' past the learner's prefix "
                        f"(__PQ_REAL); only 'pq.' names belong there"
                    )

    # ---- G3, G4, G6: the service worker -----------------------------------------------------------
    sw_path = folder / "sw.js"
    if not sw_path.is_file():
        bad.append(f"{folder.name}: G3 no sw.js")
        return (bad, fixed)

    sw = original_sw = sw_path.read_text(encoding="utf-8")
    files_match = re.search(r"const FILES = (\[.*?\]);", sw, re.S)
    if not files_match:
        bad.append(f"{folder.name}: G6 sw.js has no FILES list")
        return (bad, fixed)
    files = json.loads(files_match.group(1))

    want_prefix = f"pq-{app}-public-"
    ver = precache_version(folder, files, sw)
    cache_match = re.search(r"const CACHE = '([^']+)';", sw)
    if not cache_match:
        bad.append(f"{folder.name}: G3 sw.js has no CACHE name")
        return (bad, fixed)
    cache_now = cache_match.group(1)

    if cache_now != want_prefix + ver:
        why = "G3 cache name carries no -public- marker" if not cache_now.startswith(want_prefix) else "G6 cache version is stale"
        if fix:
            sw = sw.replace(f"const CACHE = '{cache_now}';", f"const CACHE = '{want_prefix}{ver}';", 1)
            fixed.append(f"{folder.name}: {why} -> {want_prefix}{ver}")
        else:
            bad.append(f"{folder.name}: {why} (is {cache_now}, want {want_prefix}{ver})")

    # the clean-up filter (and the install step's "is this an update?" test) must only ever match this edition's caches
    filters = re.findall(r"startsWith\('([^']+)'\)", sw)
    if not filters:
        bad.append(f"{folder.name}: G3 sw.js has no cache clean-up filter")
    for wrong in sorted(set(f for f in filters if f != want_prefix)):
        if fix:
            sw = sw.replace(f"startsWith('{wrong}')", f"startsWith('{want_prefix}')")
            fixed.append(f"{folder.name}: G3 cache filter '{wrong}' -> '{want_prefix}' (it could touch the family edition's caches)")
        else:
            bad.append(f"{folder.name}: G3 cache filter is '{wrong}', want '{want_prefix}'")

    # ---- G4: the namespace and sign-in scripts are network-first ------------------------------------
    nf = re.search(r"const NETWORK_FIRST = (\[[^\]]*\]);", sw)
    if not nf:
        bad.append(f"{folder.name}: G4 sw.js has no NETWORK_FIRST list")
    else:
        current = [x.strip().strip("'\"") for x in nf.group(1).strip("[]").split(",") if x.strip()]
        missing = [w for w in NETWORK_FIRST_WANTED if w in files and w not in current]
        if missing:
            if fix:
                merged = current + missing
                sw = sw.replace(nf.group(1), "[" + ", ".join(f"'{x}'" for x in merged) + "]", 1)
                fixed.append(f"{folder.name}: G4 added {', '.join(missing)} to NETWORK_FIRST")
            else:
                bad.append(f"{folder.name}: G4 NETWORK_FIRST is missing {', '.join(missing)}")

    if sw != original_sw:
        sw_path.write_text(sw, encoding="utf-8")

    return (bad, fixed)


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    fix = "--check" not in sys.argv
    forced = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--app=")), None)
    if not args:
        print(__doc__)
        return 2
    if forced and forced not in APPS.values():
        print(f"  FAILED:   --app={forced} is not one of: {', '.join(sorted(set(APPS.values())))}")
        return 2

    all_bad: list[str] = []
    all_fixed: list[str] = []
    for arg in args:
        folder = pathlib.Path(arg).resolve()
        app = forced or APPS.get(folder.name)
        if app is None:
            all_bad.append(f"{folder.name}: not a known public quest folder (pass --app=<id> for a build folder)")
            continue
        bad, fixed = check_quest(folder, app, fix)
        all_bad += bad
        all_fixed += fixed

    # G7 for the Account page, G8/G9 for the whole site when the quests sit in a site root, else for the given folders
    folders = [pathlib.Path(a).resolve() for a in args]
    parents = {f.parent for f in folders}
    site = parents.pop() if len(parents) == 1 else None
    if site and not ((site / "index.html").is_file() and (site / "account").is_dir()):
        site = None
    if site and (site / "account" / "index.html").is_file():
        all_bad += check_connect(site / "account" / "index.html", "account/index.html", CONNECT_ALLOWED_ACCOUNT)
    names_arg = next((a.split("=", 1)[1] for a in sys.argv[1:] if a.startswith("--names=")), None)
    word_bad, notes = check_words([site] if site else folders, pathlib.Path(names_arg) if names_arg else NAMES_FILE, bool(site))
    all_bad += word_bad

    for line in all_fixed:
        print("  repaired:", line)
    for line in notes:
        print("  note:    ", line)
    for line in all_bad:
        print("  FAILED:  ", line)

    if all_bad:
        print(f"\n{len(all_bad)} problem(s) need a person to look.")
        return 1
    print(f"\nAll {len(args)} public quest(s) pass" + (f", {len(all_fixed)} repair(s) made." if all_fixed else "."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
