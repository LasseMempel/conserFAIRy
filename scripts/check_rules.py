#!/usr/bin/env python3
"""Check the AGENTS.md engineering rules that reviewers used to check by hand (WP-084). Standard library only.

- size: hand-written files ≤ 300 lines (tests ≤ 600), functions ≤ 50 lines (`ast` for Python, a brace count of top-level
  functions for TS/TSX); the exempt paths of AGENTS.md § Engineering rules;
- raw-sql: `connection.cursor`, `.raw(`, `RawSQL`, `.extra(` only in the files of AGENTS.md § Backend conventions;
- seeds: no committed file under `fixtures/seeds/` modified or deleted (compared with the commit that added it);
- dependency: every runtime dependency of `backend/pyproject.toml` and `frontend/package.json` is imported somewhere.
Prints one line per violation (`path:line rule`) and exits 1 if there is any. Run by `make test` before the suites.
"""
import ast
import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILE_LINES, TEST_FILE_LINES, FUNCTION_LINES = 300, 600, 50
CODE = (".py", ".ts", ".tsx", ".js", ".mjs")
EXEMPT = ("frontend/src/components/ui/", "frontend/src/api/", "/migrations/", "fixtures/")
TEST = re.compile(r"(^|/)(tests?_[^/]*\.py|tests\.py|conftest\.py|[^/]*\.(test|spec)\.tsx?)$|(^|/)(tests?|e2e)/")
RAW_SQL = re.compile(r"connection\.cursor|\.raw\(|\bRawSQL\b|\.extra\(")
RAW_SQL_ALLOWED = ("backend/core/services/graph.py", "backend/core/services/records.py")  # GraphService CTEs, pg_trgm helpers
SEEDS = "fixtures/seeds/"
# Exceptions with a reason or the package that removes them: functions over the limit, seed files the human changed on purpose
# (compared with that commit instead), dependencies never imported by name (plugins, drivers, CLIs). WP-084 D2.
ALLOW = "scripts/check_rules_allow.json"
IMPORT_NAMES = {"django-allauth": "allauth", "django-cors-headers": "corsheaders", "django-environ": "environ",
                "django-ninja": "ninja"}
TOP_FUNCTION = re.compile(r"^(export\s+)?(default\s+)?(async\s+)?function\b|"
                          r"^(export\s+)?const\s+\w+\s*(:[^=]+)?=\s*(async\s+)?(\([^)]*\)?|\w+)\s*(:[^=]+)?=>")
NAME = re.compile(r"function\s+(\w+)|const\s+(\w+)")


class RuleCheck:
    def __init__(self, root: Path):
        self.root = root
        allow = json.loads((root / ALLOW).read_text("utf-8")) if (root / ALLOW).is_file() else {}
        self.allowed_functions: dict[str, str] = allow.get("functions", {})
        self.seed_commits = {path: entry["commit"] for path, entry in allow.get("seeds", {}).items()}
        self.allowed_dependencies: dict[str, str] = allow.get("dependencies", {})
        self.long_functions: set[str] = set()
        self.violations: list[str] = []
        self.warnings: list[str] = []
        self.files = sorted(p for p in self._git("ls-files", "--cached", "--others", "--exclude-standard").splitlines()
                            if (root / p).is_file())

    def _git(self, *args: str, check: bool = True) -> str:
        return subprocess.run(["git", *args], cwd=self.root, capture_output=True, text=True, check=check).stdout

    def _read(self, path: str) -> str:
        return (self.root / path).read_text("utf-8", errors="replace")

    def run(self) -> None:
        for path in self.files:
            if path.endswith(CODE) and not any(part in "/" + path for part in EXEMPT):
                self._check_size(path)
            if path.startswith("backend/") and path.endswith(".py") and not TEST.search(path):
                self._check_raw_sql(path)
        self._check_seeds()
        self._check_dependencies()
        for entry in sorted(set(self.allowed_functions) - self.long_functions):
            self.violations.append(f"{ALLOW}:1 size: {entry} is no longer over the limit, remove its allow-list entry")

    def _check_size(self, path: str) -> None:
        text = self._read(path)
        test = bool(TEST.search(path))
        limit = TEST_FILE_LINES if test else FILE_LINES
        if (count := len(text.splitlines())) > limit:
            self.violations.append(f"{path}:1 size: {count} lines (limit {limit})")
        if test:
            return
        functions = self._python_functions(text) if path.endswith(".py") else self._script_functions(text)
        for name, line, length in functions:
            if length <= FUNCTION_LINES:
                continue
            self.long_functions.add(f"{path}::{name}")
            if f"{path}::{name}" not in self.allowed_functions:
                self.violations.append(f"{path}:{line} size: function {name} has {length} lines (limit {FUNCTION_LINES})")

    @staticmethod
    def _python_functions(text: str) -> list[tuple[str, int, int]]:
        nodes = ast.walk(ast.parse(text))
        return [(n.name, n.lineno, n.end_lineno - n.lineno + 1) for n in nodes
                if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]

    @staticmethod
    def _script_functions(text: str) -> list[tuple[str, int, int]]:
        """Top-level `function`s and arrow functions of a TS/TSX/JS file, measured by bracket depth line by line (WP-084 D4:
        approximate, no parser dependency; a false positive goes on the allow-list)."""
        found, depth, start = [], 0, None
        for number, line in enumerate(text.splitlines(), 1):
            code = BracketCounter.strip(line)
            if depth == 0 and start is None and TOP_FUNCTION.match(code):
                match = NAME.search(code)
                start = ((match.group(1) or match.group(2)) if match else "default", number)
            depth = max(depth + BracketCounter.delta(code), 0)
            if start and depth == 0:
                found.append((start[0], start[1], number - start[1] + 1))
                start = None
        return found

    def _check_raw_sql(self, path: str) -> None:
        if path in RAW_SQL_ALLOWED:
            return
        for number, line in enumerate(self._read(path).splitlines(), 1):
            if RAW_SQL.search(line):
                self.violations.append(f"{path}:{number} raw-sql: only in {', '.join(RAW_SQL_ALLOWED)} (AGENTS.md)")

    def _check_seeds(self) -> None:
        """Compare every seed file ever added with its blob in the commit that added it (WP-084 D3)."""
        if self._git("rev-parse", "--is-shallow-repository").strip() == "true":
            self.warnings.append("seeds: shallow clone, check skipped (the pre-push hook has the full history)")
            return
        added: dict[str, str] = {}
        commit = ""
        if not self._git("rev-parse", "--verify", "-q", "HEAD", check=False):
            return  # no commit yet: nothing was added
        for line in self._git("log", "--diff-filter=A", "--format=@%H", "--name-only", "--", SEEDS).splitlines():
            if line.startswith("@"):
                commit = line[1:]
            elif line:
                added[line] = commit  # log runs newest first: the last assignment is the first time the file was added
        for path, commit in sorted((added | self.seed_commits).items()):
            if not (self.root / path).is_file():
                self.violations.append(f"{path}:1 seeds: deleted (fixtures/seeds/ is never edited)")
            elif self._git("hash-object", path).strip() != self._git("rev-parse", f"{commit}:{path}").strip():
                self.violations.append(f"{path}:1 seeds: modified since {commit[:7]} (fixtures/seeds/ is never edited)")

    def _check_dependencies(self) -> None:
        backend, frontend = self.root / "backend/pyproject.toml", self.root / "frontend/package.json"
        if backend.is_file():
            names = [re.split(r"[\[<>=~!; ]", d, maxsplit=1)[0] for d in tomllib.loads(backend.read_text("utf-8"))
                     ["project"].get("dependencies", [])]
            sources = self._sources("backend/", (".py",))
            for name in names:
                module = IMPORT_NAMES.get(name, name.replace("-", "_"))
                pattern = rf"^\s*(import|from)\s+{module}\b|[\"']{module}[\".']"
                self._require_import("backend/pyproject.toml", name, pattern, sources)
        if frontend.is_file():
            sources = self._sources("frontend/", (".ts", ".tsx", ".js", ".mjs", ".css"))
            for name in json.loads(frontend.read_text("utf-8")).get("dependencies", {}):
                pattern = rf"(from|import|@import)\s*\(?\s*[\"']{re.escape(name)}[\"'/]"
                self._require_import("frontend/package.json", name, pattern, sources)

    def _sources(self, prefix: str, suffixes: tuple[str, ...]) -> str:
        return "\n".join(self._read(p) for p in self.files if p.startswith(prefix) and p.endswith(suffixes))

    def _require_import(self, manifest: str, name: str, pattern: str, sources: str) -> None:
        if name not in self.allowed_dependencies and not re.search(pattern, sources, re.M):
            self.violations.append(f"{manifest}:1 dependency: {name} is never imported (remove it or allow-list it with a reason)")


class BracketCounter:
    """Removes strings and comments from one line of TS/JS and counts the brackets that are left (approximate)."""
    TOKENS = re.compile(r"//.*$|/\*.*?\*/|\"(\\.|[^\"\\])*\"|'(\\.|[^'\\])*'|`(\\.|[^`\\])*`")

    @classmethod
    def strip(cls, line: str) -> str:
        return cls.TOKENS.sub('""', line)

    @staticmethod
    def delta(code: str) -> int:
        return sum(code.count(c) for c in "{([") - sum(code.count(c) for c in "})]")


def main() -> int:
    check = RuleCheck(ROOT)
    check.run()
    for warning in check.warnings:
        print(f"warning: {warning}")
    for violation in check.violations:
        print(violation)
    if check.violations:
        print(f"\n{len(check.violations)} rule violation(s) (AGENTS.md § Engineering rules, scripts/check_rules.py)")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
