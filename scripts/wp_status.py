#!/usr/bin/env python3
"""List work packages, show which ones an agent may start, and check roadmap consistency.

A package is delegable when its file has `Status: ready` and every dependency is `review` or `done`
(reviews are done in batches, see docs/review-checklist.md). Roadmap rows without a file are outlines.
Finished package files live in docs/archive/work-packages/ (moved there in the Approve step of the next batch).
Exits 1 if the roadmap and the package files disagree (unknown ids, different dependencies, cycles, bad status), if the batch
queue (roadmap § Order of the next batches) names an unknown package or keeps a line whose packages are all done, if an open question waits only for finished
packages, or if docs/STATUS.md is far longer than a page. Over the soft limit it only warns: the batch end compacts STATUS once
(AGENTS.md § Batch cycle), so single packages never trim it.
"""

import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
STATUSES = {"draft", "ready", "review", "done"}
SATISFIED = {"review", "done"}
TIER = re.compile(r"^Tier:\s*(cheap|strong)(\s*\+\s*review)?\b", re.M)
# AGENTS.md § Security-sensitive areas, as paths: commits of a package that touch them need `review` in its tier.
SENSITIVE = (
    "backend/users/",
    "backend/core/permissions.py",
    "backend/core/api/",
    "backend/core/services/importers/",
    "backend/core/services/links.py",
    "backend/djangoproject/settings.py",
    "frontend/src/lib/urls.ts",
    "frontend/src/lib/api-client.ts",
    "frontend/nginx.conf",
)
STATUS_WORDS = 1000  # one page: above it `make next` warns, the batch end compacts the file
STATUS_HARD_WORDS = 1200  # a forgotten compaction: fails
QUEUE = re.compile(r"^## Order of the next batches.*?\n(.*?)(?=^## )", re.M | re.S)
QUESTION = re.compile(r"^\| (Q\d+) \|.*\| open \| ([^|]*) \|$", re.M)
ROW = re.compile(r"^\| (\d{3}) \|[^|]*\|[^|]*\| ([^|]*) \|", re.M)


class Roadmap:
    def __init__(self, docs: Path):
        folders = (docs / "work-packages", docs / "archive" / "work-packages")
        self.files = {p.name[:6]: p for folder in folders for p in sorted(folder.glob("WP-*.md"))}
        self.docs = docs
        sources = [docs / "roadmap.md", *sorted((docs / "archive").glob("roadmap-*.md"))]
        text = "\n".join(p.read_text("utf-8") for p in sources)
        queue = QUEUE.search((docs / "roadmap.md").read_text("utf-8"))
        self.queue = [line for line in (queue.group(1) if queue else "").splitlines() if re.match(r"\d+\. ", line)]
        self.rows = {f"WP-{wid}": self._ids(deps) for wid, deps in ROW.findall(text)}
        self.packages = {wid: self._parse(path) for wid, path in self.files.items()}
        self.texts = {wid: path.read_text("utf-8") for wid, path in self.files.items()}
        self.errors: list[str] = []
        self.warnings: list[str] = []

    @staticmethod
    def _ids(text: str) -> list[str]:
        return sorted({f"WP-{n}" for n in re.findall(r"\b(\d{3})\b", text)})

    def _parse(self, path: Path) -> tuple[str, list[str]]:
        text = path.read_text("utf-8")
        status = re.search(r"^Status:\s*(\w+)", text, re.M)
        deps = re.search(r"Depends on:\s*([^·\n]+)", text)
        return (status.group(1) if status else "missing"), sorted(
            re.findall(r"WP-\d{3}", deps.group(1) if deps else "")
        )

    def check(self) -> None:
        for wid, deps in self.rows.items():
            self.errors += [f"{wid}: roadmap depends on unknown {d}" for d in deps if d not in self.rows]
        for wid, (status, deps) in self.packages.items():
            if status not in STATUSES:
                self.errors.append(f"{wid}: invalid status '{status}'")
            if wid not in self.rows:
                self.errors.append(f"{wid}: file exists but no roadmap row")
            elif deps != self.rows[wid]:
                self.errors.append(f"{wid}: file depends on {deps or '-'}, roadmap on {self.rows[wid] or '-'}")
        self._check_cycles()
        self._check_open_packages()
        self._check_tiers()
        self._check_queue()
        self._check_questions()
        self._check_status_length()

    def _check_queue(self) -> None:
        """The batch queue names known packages; a line whose packages are all done is a finished batch and must go (its line is
        removed at batch end, docs/review-checklist.md § Result). Done packages on a line still in progress are normal."""
        for line in self.queue:
            wids = self._ids(line.split(":", 1)[-1])
            self.errors += [f"batch queue names unknown {wid}" for wid in wids if wid not in self.rows]
            if wids and all(self.packages.get(wid, ("outline",))[0] == "done" for wid in wids):
                self.errors.append(f"batch queue line '{line[:40]}…' is finished (all packages done): remove it")

    def _check_questions(self) -> None:
        """An open question whose packages are all done is either decided or needs a new target (AGENTS.md § Batch cycle)."""
        for qid, needed in QUESTION.findall((self.docs / "open-questions.md").read_text("utf-8")):
            wids = re.findall(r"WP-\d{3}", needed)
            if wids and all(self.packages.get(w, ("outline",))[0] == "done" for w in wids):
                self.errors.append(
                    f"{qid} is open but waits only for finished {', '.join(wids)}: decide it or retarget it"
                )

    def _check_status_length(self) -> None:
        words = len((self.docs / "STATUS.md").read_text("utf-8").split())
        if words > STATUS_HARD_WORDS:
            self.errors.append(
                f"docs/STATUS.md has {words} words (hard limit {STATUS_HARD_WORDS}): compact it (AGENTS.md § Batch cycle)"
            )
        elif words > STATUS_WORDS:
            self.warnings.append(
                f"docs/STATUS.md has {words} words (page {STATUS_WORDS}): compact it once at batch end, not per package"
            )

    def _check_open_packages(self) -> None:
        """Packages still to be built: a valid tier and no size L (AGENTS.md § Batch cycle). Finished ones: a CHANGELOG entry."""
        changelog = (ROOT / "CHANGELOG.md").read_text("utf-8") if (ROOT / "CHANGELOG.md").exists() else ""
        for wid, (status, _) in self.packages.items():
            text = self.texts[wid]
            if status in ("draft", "ready"):
                if not TIER.search(text):
                    self.errors.append(f"{wid}: tier must be cheap, strong or strong+review")
                if re.search(r"Size:\s*L\b", text):
                    self.errors.append(f"{wid}: size L, split it before approval")
            elif wid not in changelog:
                self.errors.append(f"{wid}: {status} but no CHANGELOG.md entry")

    def _check_tiers(self) -> None:
        """Commits since the tag `reviewed` whose subject starts with a package id and that touch a sensitive path need a
        `review` tier. Skipped without git history (shallow CI checkout): the pre-push hook has it."""
        log = subprocess.run(
            ["git", "log", "--name-only", "--format=@%s", "reviewed..HEAD"], cwd=ROOT, capture_output=True, text=True
        )
        if log.returncode != 0:
            return
        wid = None
        for line in log.stdout.splitlines():
            if line.startswith("@"):
                match = re.match(r"@(WP-\d{3})\b", line)
                wid = match.group(1) if match else None
            elif (
                wid in self.texts
                and line.startswith(SENSITIVE)
                and "review" not in (TIER.search(self.texts[wid]) or [""])[0]
            ):
                self.errors.append(
                    f"{wid}: touches {line} but its tier has no review (AGENTS.md § Security-sensitive areas)"
                )
                wid = None  # one error per commit

    def _check_cycles(self) -> None:
        state: dict[str, int] = {}

        def visit(node: str, trail: list[str]) -> None:
            if state.get(node) == 2:
                return
            if state.get(node) == 1:
                self.errors.append("dependency cycle: " + " -> ".join(trail + [node]))
                return
            state[node] = 1
            for dep in self.rows.get(node, []):
                visit(dep, trail + [node])
            state[node] = 2

        for wid in self.rows:
            visit(wid, [])

    def report(self) -> None:
        def status(wid: str) -> str:
            return self.packages.get(wid, ("outline",))[0]

        delegable, in_review = [], []
        for wid, (st, deps) in self.packages.items():
            if st == "done":
                continue
            waiting = [d for d in deps if status(d) not in SATISFIED]
            if st == "ready" and not waiting:
                delegable.append(wid)
            if st == "review":
                in_review.append(wid)
            print(f"{wid}  {st:6}  waits for: {', '.join(waiting) or '-'}")
        done = [wid for wid, (st, _) in self.packages.items() if st == "done"]
        print(f"\nDone: {len(done)} packages (files in docs/archive/work-packages/ once archived)")
        if self.queue:
            missing = [w for w in self._ids(self.queue[0].split(":", 1)[-1]) if status(w) in ("outline", "draft")]
            print(f"Next batch: {self.queue[0][3:]}")
            print(f"  to prepare (no file or draft): {', '.join(missing) or '-'}")
        outlines = sorted(set(self.rows) - set(self.packages))
        print(f"\nOutline only (no file, NOT delegable): {', '.join(outlines) or '-'}")
        print(f"Awaiting batch review (docs/review-checklist.md): {', '.join(in_review) or '-'}")
        print(f"\nDelegable now: {', '.join(delegable) or 'none - a work package must be written/approved first'}")


def main() -> int:
    roadmap = Roadmap(DOCS)
    roadmap.check()
    roadmap.report()
    if roadmap.warnings:
        print("\nWarnings:", *roadmap.warnings, sep="\n  ")
    if roadmap.errors:
        print("\nRoadmap errors:", *roadmap.errors, sep="\n  ")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
