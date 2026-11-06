# ADR-0005: Project memberships instead of django-guardian

Status: accepted (2026-11-04)

## Decision
- Authorization is project-level: `Membership(project, user, role)` with roles `owner`, `editor`, `contributor`, `viewer`
  (matrix in `docs/domain-model.md`) plus project visibility `private`/`public`.
- No `django-guardian` and no per-object permissions. All checks go through one module (`core/permissions.py`).
- Any ORCID-authenticated user may create projects and becomes an owner. Several owners per project are allowed.
- Reviewers are temporary `contributor` members. No separate reviewer or moderator role (editors cover moderation).

## Why
Per-object permissions are not needed; project-level roles are simpler for users and for agents to implement and test.

## Consequences
- Every endpoint must have allowed/denied tests per role. Auth and permission code is reviewed by a stronger model or by a human.
