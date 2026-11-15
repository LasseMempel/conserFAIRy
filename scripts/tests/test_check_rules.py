"""scripts/check_rules.py: one passing and one failing sample per rule, each in a temporary git repository (WP-084 D5)."""
import json
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from check_rules import RuleCheck  # noqa: E402


class Repo:
    def __init__(self, root: Path):
        self.root = root
        self.git("init", "-q")

    def git(self, *args: str) -> str:
        command = ["git", "-c", "user.name=test", "-c", "user.email=test@example.org", *args]
        return subprocess.run(command, cwd=self.root, capture_output=True, text=True, check=True).stdout

    def write(self, path: str, text: str) -> None:
        (self.root / path).parent.mkdir(parents=True, exist_ok=True)
        (self.root / path).write_text(text, "utf-8")

    def commit(self, message: str = "add") -> str:
        self.git("add", "-A")
        self.git("commit", "-q", "-m", message)
        return self.git("rev-parse", "--short", "HEAD").strip()

    def allow(self, **sections) -> None:
        self.write("scripts/check_rules_allow.json", json.dumps(sections))

    def violations(self) -> list[str]:
        check = RuleCheck(self.root)
        check.run()
        return check.violations


@pytest.fixture
def repo(tmp_path):
    return Repo(tmp_path)


def lines(count: int) -> str:
    return "".join(f"x{i} = {i}\n" for i in range(count))


def python_function(body_lines: int) -> str:
    return "def f():\n" + "".join(f"    a{i} = {i}\n" for i in range(body_lines - 1))


def ts_function(total_lines: int, arrow: bool = False) -> str:
    head = "export const Long = ({ a }: Props) => {\n" if arrow else "export function Long({ a }: Props) {\n"
    body = "".join(f'  const v{i} = {{ k: "}}" }}\n' for i in range(total_lines - 2))  # braces in strings do not count
    return head + body + "}\n"


def test_file_size(repo):
    repo.write("backend/core/services/ok.py", lines(300))
    assert repo.violations() == []
    repo.write("backend/core/services/long.py", lines(301))
    assert repo.violations() == ["backend/core/services/long.py:1 size: 301 lines (limit 300)"]


def test_test_files_may_have_600_lines(repo):
    repo.write("backend/core/tests_ok.py", lines(600))
    repo.write("frontend/src/ok.test.tsx", lines(600))
    assert repo.violations() == []
    repo.write("backend/core/tests_long.py", lines(601))
    assert repo.violations() == ["backend/core/tests_long.py:1 size: 601 lines (limit 600)"]


def test_exempt_paths(repo):
    for path in ("backend/core/migrations/0001_x.py", "frontend/src/components/ui/a.tsx", "frontend/src/api/app/sdk.gen.ts"):
        repo.write(path, lines(400))
    assert repo.violations() == []


def test_python_function_length(repo):
    repo.write("backend/core/ok.py", python_function(50))
    assert repo.violations() == []
    repo.write("backend/core/ok.py", python_function(51))
    assert repo.violations() == ["backend/core/ok.py:1 size: function f has 51 lines (limit 50)"]


@pytest.mark.parametrize("arrow", [False, True])
def test_script_function_length(repo, arrow):
    repo.write("frontend/src/a.tsx", ts_function(50, arrow))
    assert repo.violations() == []
    repo.write("frontend/src/a.tsx", ts_function(51, arrow))
    assert repo.violations() == ["frontend/src/a.tsx:1 size: function Long has 51 lines (limit 50)"]


def test_function_allow_list_only_shrinks(repo):
    repo.write("frontend/src/a.tsx", ts_function(51))
    repo.allow(functions={"frontend/src/a.tsx::Long": "WP-999"})
    assert repo.violations() == []
    repo.write("frontend/src/a.tsx", ts_function(20))
    assert repo.violations() == ["scripts/check_rules_allow.json:1 size: frontend/src/a.tsx::Long is no longer over the "
                                 "limit, remove its allow-list entry"]


def test_raw_sql(repo):
    sql = "from django.db import connection\nwith connection.cursor() as c:\n    pass\n"
    repo.write("backend/core/services/graph.py", sql)
    repo.write("backend/core/tests_graph.py", sql)
    assert repo.violations() == []
    repo.write("backend/core/services/other.py", "rows = Resource.objects.raw('SELECT 1')\n")
    assert [v.split(" raw-sql")[0] for v in repo.violations()] == ["backend/core/services/other.py:1"]


def test_seeds_untouched(repo):
    repo.write("fixtures/seeds/a.ttl", "a\n")
    repo.write("fixtures/seeds/b.ttl", "b\n")
    first = repo.commit()
    repo.write("fixtures/seeds/new.ttl", "new\n")
    repo.commit()
    assert repo.violations() == []
    repo.write("fixtures/seeds/a.ttl", "changed\n")
    (repo.root / "fixtures/seeds/b.ttl").unlink()
    assert repo.violations() == [f"fixtures/seeds/a.ttl:1 seeds: modified since {first} (fixtures/seeds/ is never edited)",
                                 "fixtures/seeds/b.ttl:1 seeds: deleted (fixtures/seeds/ is never edited)"]


def test_seed_changed_by_the_human_is_compared_with_that_commit(repo):
    repo.write("fixtures/seeds/a.ttl", "a\n")
    repo.commit()
    repo.write("fixtures/seeds/a.ttl", "approved\n")
    approved = repo.commit("human")
    repo.allow(seeds={"fixtures/seeds/a.ttl": {"commit": approved, "reason": "test"}})
    assert repo.violations() == []
    repo.write("fixtures/seeds/a.ttl", "later\n")
    assert len(repo.violations()) == 1


def test_python_dependencies(repo):
    repo.write("backend/pyproject.toml", '[project]\ndependencies = ["rdflib>=7", "django-ninja>=1", "gunicorn", '
                                         '"psycopg[binary]>=3"]\n')
    repo.write("backend/core/a.py", "import rdflib\nfrom ninja import Router\n")
    repo.allow(dependencies={"gunicorn": "CLI", "psycopg": "driver"})
    assert repo.violations() == []
    repo.write("backend/pyproject.toml", '[project]\ndependencies = ["rdflib", "pyoxigraph>=0.5"]\n')
    assert repo.violations() == ["backend/pyproject.toml:1 dependency: pyoxigraph is never imported (remove it or "
                                 "allow-list it with a reason)"]


def test_python_dependency_named_in_settings_counts(repo):
    repo.write("backend/pyproject.toml", '[project]\ndependencies = ["whitenoise"]\n')
    repo.write("backend/djangoproject/settings.py", 'MIDDLEWARE = ["whitenoise.middleware.WhiteNoiseMiddleware"]\n')
    assert repo.violations() == []


def test_frontend_dependencies(repo):
    deps = {"react": "^19", "@tanstack/react-query": "^5", "tailwindcss": "^4"}
    repo.write("frontend/package.json", json.dumps({"dependencies": deps, "devDependencies": {"vitest": "^5"}}))
    repo.write("frontend/src/a.tsx", 'import { useState } from "react"\nimport { useQuery } from "@tanstack/react-query"\n')
    repo.write("frontend/src/index.css", '@import "tailwindcss";\n')
    assert repo.violations() == []
    repo.write("frontend/package.json", json.dumps({"dependencies": deps | {"left-pad": "^1"}}))
    assert repo.violations() == ["frontend/package.json:1 dependency: left-pad is never imported (remove it or "
                                 "allow-list it with a reason)"]
