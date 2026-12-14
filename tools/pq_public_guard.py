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
  G6  The cache name's version matches what the precached files actually contain, so a changed file is picked up.

G1, G3, G4 and G6 are repaired in place. G2 and G5 are reported: they mean something in the build changed shape and
wants a person to look.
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


def precache_version(folder: pathlib.Path, files: list[str]) -> str:
    """A 12-hex digest of what the service worker precaches, so the name changes when any of it changes."""
    h = hashlib.sha256()
    for name in sorted(files):
        target = "index.html" if name == "./" else name
        h.update(target.encode())
        p = folder / target
        h.update(p.read_bytes() if p.is_file() else b"\0missing")
    return h.hexdigest()[:12]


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
    ver = precache_version(folder, files)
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

    # the clean-up filter must only ever match this edition's own caches
    filt = re.search(r"startsWith\('([^']+)'\)", sw)
    if not filt:
        bad.append(f"{folder.name}: G3 sw.js has no cache clean-up filter")
    elif filt.group(1) != want_prefix:
        if fix:
            sw = sw.replace(f"startsWith('{filt.group(1)}')", f"startsWith('{want_prefix}')", 1)
            fixed.append(f"{folder.name}: G3 clean-up filter '{filt.group(1)}' -> '{want_prefix}' (it was deleting the family edition's caches)")
        else:
            bad.append(f"{folder.name}: G3 clean-up filter is '{filt.group(1)}', want '{want_prefix}'")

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

    for line in all_fixed:
        print("  repaired:", line)
    for line in all_bad:
        print("  FAILED:  ", line)

    if all_bad:
        print(f"\n{len(all_bad)} problem(s) need a person to look.")
        return 1
    print(f"\nAll {len(args)} public quest(s) pass" + (f", {len(all_fixed)} repair(s) made." if all_fixed else "."))
    return 0


if __name__ == "__main__":
    sys.exit(main())
