#!/usr/bin/env python3
"""List work packages and show which ones an agent may start.

A package is delegable when its file has `Status: ready` and every package it depends on has `Status: done`.
Roadmap entries without a file are outlines and are never delegable.
"""
import re
import sys
from pathlib import Path

DOCS = Path(__file__).resolve().parent.parent / "docs"
FILES = sorted((DOCS / "work-packages").glob("WP-*.md"))


def parse(path):
    text = path.read_text(encoding="utf-8")
    status = re.search(r"^Status:\s*(\w+)", text, re.M)
    deps = re.search(r"Depends on:\s*([^·\n]+)", text)
    dep_ids = re.findall(r"WP-\d+", deps.group(1)) if deps else []
    return path.name[:6], (status.group(1) if status else "draft"), dep_ids


def outlines():
    ids = set(re.findall(r"^\| (\d{3}) \|", (DOCS / "roadmap.md").read_text(encoding="utf-8"), re.M))
    return {f"WP-{i}" for i in ids}


def main():
    pkgs = {wid: (st, deps) for wid, st, deps in map(parse, FILES)}
    delegable = []
    for wid, (st, deps) in pkgs.items():
        open_deps = [d for d in deps if pkgs.get(d, ("outline",))[0] != "done"]
        if st == "ready" and not open_deps:
            delegable.append(wid)
        print(f"{wid}  {st:6}  waits for: {', '.join(open_deps) or '-'}")
    outline_only = sorted(outlines() - set(pkgs))
    print(f"\nOutline only (no work package file, NOT delegable): {', '.join(outline_only) or '-'}")
    print(f"\nDelegable now: {', '.join(delegable) or 'none - a work package must be written/approved first'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
