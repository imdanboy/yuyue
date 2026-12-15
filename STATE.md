# Project state — 2026-12-15

*Research Harness: RESEARCH / AGENTS / STATE.*
*harness: v1 (2026-11-26) — `/research-harness`*

> Current snapshot, not a diary. Replace stale state instead of appending to it.

## Current status

- Repository initialized and first commit pushed to `origin/main`.
- Product brief is available in the repository at [docs/wiki/project-brief.md](docs/wiki/project-brief.md), copied from the home wiki note.
- Product policies and MVP scope are documented. The Next.js app foundation and invite-only auth/RLS implementation are in place; the user has verified invitation email acceptance and `student/active` profile creation.
- PWA installation, student push settings, protected subscription storage, notification queue, Edge Function, VAPID secrets, Vault secret, and one-minute Cron are configured. Edge dispatch and Cron returned HTTP 200; latest local lint, typecheck, build, and eight Playwright PWA/login/navigation tests pass. Both provided accounts were read-only verified as active admin/student. Netlify Free production is live; latest app commit `e78b3bb` was deployed directly via Netlify CLI after GitHub push was denied for the current account. Supabase redirects are configured, production is public, and previews are private. Dedicated Gmail SMTP and OTP template are configured; user confirmed successful mobile login. Fixed a PostgreSQL regex validation error in the production push-subscription function; mobile subscription is now stored. Navigation/action pending feedback is implemented locally but not deployed. Actual push delivery remains unverified.
- The project is intended to be tried in the small tutoring service and improved iteratively from feedback; there is no global numeric success gate or project stop date.

## Milestones

| Milestone | Status | Evidence |
|---|---|---|
| M0 — policy and scope definition | Complete | `docs/wiki/project-brief.md` |
| M1 — app foundation, invitation/auth, slot browsing | Complete | Invitation/auth and active-student slot browsing verified; slots RLS enabled and forced. See `docs/task/20261207-m1-slot-browsing.md`. |
| M2 — booking/cancellation and tutor management | Core flow verified | Migration applied; student booking/cancellation/rebooking, approval, tutor cancellation, slot closing, and overlap rejection verified in the browser. See `docs/task/20261212-m2-booking-management.md`. |
| M3 — PWA and push notifications | Implementation/backend setup and smoke tests complete; authenticated push verification pending | `docs/task/20261214-m3-pwa-push.md`; real student/device delivery remains |

## Next

Deploy the local navigation/action pending-feedback improvement after user approval, then trigger a test booking to verify iPhone PWA push delivery. Resolve GitHub write permission only if a `main` push is needed. Only after all verification, rotate the exposed legacy `service_role` credential and update the host. Never ask for passwords/OTPs or put secrets in the repo.

## Open decisions

- Initial SMTP decision: dedicated Gmail SMTP for the small free trial; review a domain-based transactional provider if volume or delivery reliability outgrows it.
- Confirm supported student browser/device combinations through real-device testing; iOS Web Push requires a home-screen-installed app.
- Any measurable feature-level criteria that are useful for the real trial; do not turn the old PRD-wide success metrics into gates by default.
