"""Candidates of the test suite audit (WP-190) from the raw data `scripts/audit-tests.sh` writes; run by `make test-audit`.

Usage: backend/.venv/bin/python scripts/audit_tests.py <raw dir>   (needs `coverage`, a backend dev dependency)
Writes <raw dir>/summary.md. Every list is a candidate list for reading, not a verdict (docs/audit/README.md § Test pass):
- backend tests (parametrized cases merged into their function) that cover no production line no other test covers, and those
  whose lines are a subset of another test of the same module;
- frontend test files (vitest has no per-test coverage) whose covered statements are a subset of another file's;
- code only tests reach: vulture findings without the test modules minus those with them; knip production mode minus full mode;
- the slowest tests of both sides.
"""

import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import coverage

TEST_MODULE = re.compile(r"(^|/)(tests?_[^/]*\.py|tests\.py|conftest\.py)$|/testing/|/migrations/")
PARAMS = re.compile(r"\[.*\]$")


class CoverageSets:
    """Covered production lines per test (backend) or per test file (frontend), and what follows from them."""

    def __init__(self, sets: dict[str, set]):
        self.sets = {name: lines for name, lines in sets.items() if lines}
        owners = Counter(line for lines in self.sets.values() for line in lines)
        self.unique = {name: sum(1 for line in lines if owners[line] == 1) for name, lines in self.sets.items()}

    def zero_unique(self) -> list[str]:
        return sorted(name for name, count in self.unique.items() if count == 0)

    def subsets(self, group=lambda name: "") -> list[tuple[str, str]]:
        """(a, b) where a's lines are contained in b's, b in the same group; equal sets are listed once."""
        groups = defaultdict(list)
        for name in self.sets:
            groups[group(name)].append(name)
        found = []
        for names in groups.values():
            for a in names:
                bigger = [b for b in names if b != a and self.sets[a] <= self.sets[b]]
                bigger = [b for b in bigger if self.sets[a] < self.sets[b] or a > b]
                if bigger:
                    found.append((a, max(bigger, key=lambda b: len(self.sets[b]))))
        return sorted(found)

    @classmethod
    def backend(cls, path: Path) -> "CoverageSets":
        data = coverage.CoverageData(str(path))
        data.read()
        sets = defaultdict(set)
        for file in data.measured_files():
            rel = file.split("/backend/", 1)[-1]
            if TEST_MODULE.search(rel):
                continue
            for line, contexts in data.contexts_by_lineno(file).items():
                for context in contexts:
                    if "::" in context:
                        sets[PARAMS.sub("", context.split("|")[0])].add((rel, line))
        return cls(sets)

    @classmethod
    def frontend(cls, raw: Path) -> "CoverageSets":
        sets = {}
        for row in (raw / "vitest-files.txt").read_text().splitlines():
            number, test_file = row.split(" ", 1)
            report = raw / "vitest-cov" / number / "coverage-final.json"
            if not report.is_file():
                continue
            covered = set()
            for file, entry in json.loads(report.read_text()).items():
                rel = file.split("/frontend/", 1)[-1]
                covered |= {(rel, key) for key, hits in entry["s"].items() if hits}
            sets[test_file] = covered
        return cls(sets)


class Summary:
    """The markdown summary: numbers, candidate lists, code only tests reach, slowest tests."""

    def __init__(self, raw: Path):
        self.raw = raw
        self.out: list[str] = [f"# Test audit candidates ({raw})", ""]

    def section(self, title: str, rows: list[str], empty: str = "none") -> None:
        self.out += [f"## {title}", "", *(rows or [empty]), ""]

    def backend(self) -> None:
        if not (self.raw / "backend.coverage").is_file():
            return self.section("Backend", [], "no backend.coverage")
        sets = CoverageSets.backend(self.raw / "backend.coverage")
        zero = sets.zero_unique()
        per_module = Counter(name.split("::")[0] for name in sets.sets)
        zero_module = Counter(name.split("::")[0] for name in zero)
        self.section(
            f"Backend: {len(sets.sets)} test functions, {len(zero)} without a line of their own (per module)",
            [f"- {module}: {zero_module[module]}/{count}" for module, count in sorted(per_module.items())],
        )
        pairs = sets.subsets(group=lambda name: name.split("::")[0])
        self.section(
            f"Backend: {len(pairs)} tests whose lines are a subset of another test of the same module",
            [f"- `{a}` ⊆ `{b.split('::', 1)[1]}`" for a, b in pairs],
        )

    def frontend(self) -> None:
        if not (self.raw / "vitest-files.txt").is_file():
            return self.section("Frontend", [], "no per-file coverage")
        sets = CoverageSets.frontend(self.raw)
        self.section(
            f"Frontend: {len(sets.sets)} test files, statements no other file covers",
            [f"- {name}: {count}" for name, count in sorted(sets.unique.items(), key=lambda item: item[1])],
        )
        self.section(
            "Frontend: test files whose statements are a subset of another file's",
            [f"- {a} ⊆ {b}" for a, b in sets.subsets()],
        )

    def only_tests(self) -> None:
        self.section(
            "Backend: names only test modules use (vulture without tests minus with tests)", self._diff("vulture")
        )
        self.section("Frontend: exports only tests import (knip --production minus knip)", self._diff("knip"))

    def _diff(self, tool: str) -> list[str]:
        prod, full = self.raw / f"{tool}-prod.txt", self.raw / f"{tool}-all.txt"
        if not (prod.is_file() and full.is_file()):
            return [f"no {tool} output"]
        if tool == "knip":
            return [f"- {line}" for line in KnipReport(prod).minus(KnipReport(full))]
        known = set(full.read_text().splitlines())
        return [f"- {line}" for line in prod.read_text().splitlines() if line not in known]

    def slowest(self) -> None:
        pytest = (self.raw / "pytest.txt").read_text() if (self.raw / "pytest.txt").is_file() else ""
        block = pytest.split("slowest 30 durations", 1)[-1].splitlines()[1:31] if "slowest" in pytest else []
        totals = [line for line in pytest.splitlines() if re.search(r"\d+ passed", line)]
        self.section("Backend: total and 30 slowest", [*totals, "", *(f"    {line}" for line in block)])
        report = self.raw / "vitest.json"
        if not report.is_file():
            return self.section("Frontend: slowest", [], "no vitest.json")
        result = json.loads(report.read_text())
        tests = [
            (case.get("duration") or 0, file["name"].split("/frontend/")[-1], case["fullName"])
            for file in result["testResults"]
            for case in file["assertionResults"]
        ]
        rows = [f"{result['numTotalTests']} tests in {len(result['testResults'])} files", ""]
        rows += [
            f"    {ms / 1000:5.2f}s {name} › {title[:100]}" for ms, name, title in sorted(tests, reverse=True)[:30]
        ]
        self.section("Frontend: total and 30 slowest tests", rows)

    def write(self) -> Path:
        self.backend()
        self.frontend()
        self.only_tests()
        self.slowest()
        target = self.raw / "summary.md"
        target.write_text("\n".join(self.out) + "\n", "utf-8")
        return target


class KnipReport:
    """`knip --reporter compact` output as (section, file, name) triples, so two runs can be compared name by name."""

    def __init__(self, path: Path):
        self.items: set[tuple[str, str, str]] = set()
        section = ""
        for line in path.read_text().splitlines():
            if re.match(r"^[A-Z].* \(\d+\)$", line):
                section = line.rsplit(" (", 1)[0]
            elif ": " in line and section:
                file, names = line.split(": ", 1)
                self.items |= {(section, file, name.strip()) for name in names.split(",")}

    def minus(self, other: "KnipReport") -> list[str]:
        return [f"{section}: {file} › {name}" for section, file, name in sorted(self.items - other.items)]


if __name__ == "__main__":
    print(f"==> {Summary(Path(sys.argv[1])).write()}")
