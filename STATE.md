# Project state — 2026-12-12

*Research Harness: RESEARCH / AGENTS / STATE.*
*harness: v1 (2026-11-26) — `/research-harness`*

> Current snapshot, not a diary. Replace stale state instead of appending to it.

## Current status

- Repository initialized and first commit pushed to `origin/main`.
- Product brief is available in the repository at [docs/wiki/project-brief.md](docs/wiki/project-brief.md), copied from the home wiki note.
- Product policies and MVP scope are documented. The Next.js app foundation and invite-only auth/RLS implementation are in place; the user has verified invitation email acceptance and `student/active` profile creation.
- The project is intended to be tried in the small tutoring service and improved iteratively from feedback; there is no global numeric success gate or project stop date.

## Milestones

| Milestone | Status | Evidence |
|---|---|---|
| M0 — policy and scope definition | Complete | `docs/wiki/project-brief.md` |
| M1 — app foundation, invitation/auth, slot browsing | Complete | Invitation/auth and active-student slot browsing verified; slots RLS enabled and forced. See `docs/task/20261207-m1-slot-browsing.md`. |
| M2 — booking/cancellation and tutor management | Core flow verified | Migration applied; student booking/cancellation/rebooking, approval, tutor cancellation, slot closing, and overlap rejection verified in the browser. See `docs/task/20261212-m2-booking-management.md`. |
| M3 — PWA and push notifications | Not started | See M3 in the project brief |

## Next

M2 test slots and bookings are cleaned up. Await the user's direction. Optional M2 follow-up checks: capacity under two simultaneous student accounts, invite/suspension flows, and handling profiles with no display name.

## Open decisions

- Choose an SMTP provider for non-team recipients; confirm cost/terms before setup.
- Any measurable feature-level criteria that are useful for the real trial; do not turn the old PRD-wide success metrics into gates by default.
