# WP-233: `make dev` stops the backend on Ctrl-C and on a closed terminal

Status: done

Tier: cheap   ·   Depends on: –   ·   Size: S (one commit series)

Impromptu package (human, 2026-11-27, found while setting up a new device): written after the work, documents what was built.
Touches no path of AGENTS.md § Security-sensitive areas.

## Goal
Ctrl-C in `make dev`, or closing its terminal, stops the Django dev server too, so the next `make dev` does not fail with
"That port is already in use" on 8000.

## Read first
- `dev.sh`, `backend/scripts/dev.sh`

## Seams
- `make dev` (Makefile) runs `./dev.sh`; README § Dev names it. Both unchanged.
- Django's autoreloader serves port 8000 from a child of the process `dev.sh` started; the old single `kill <pid>` left both running.
  No automated test (shell script, no harness); checked by hand, see Acceptance criteria.

## Tasks
1. `dev.sh`: start `backend/scripts/dev.sh` with `setsid` (own process group) and stop the whole group (`kill -TERM -- -<pgid>`)
   in one `stop_backend` trap on EXIT, INT, TERM and HUP; the trap clears itself, so "Stopping backend..." prints once.

## Acceptance criteria
- With stand-in processes (a backend that runs a parent and a child like the autoreloader): after SIGINT and after SIGHUP to
  `dev.sh`, no process of the backend group is left; the message prints once. The same check on the old `dev.sh` leaves one running.
- `make dev`, Ctrl-C, `make dev` again starts the backend (human, 2026-11-27).

## Tests required
None automated (see Seams).

## Out of scope
The per-side `backend/scripts/dev.sh` and `frontend/scripts/dev.sh`.

## Decisions
None.

## Human steps
None.

## Result
Written after the fix; as tasked.
