# Project state — 2026-12-15

*Research Harness: RESEARCH / AGENTS / STATE.*
*harness: v1 (2026-11-26) — `/research-harness`*

> Current snapshot, not a diary. Replace stale state instead of appending to it.

## Current status

- Repository initialized and first commit pushed to `origin/main`.
- Product brief is available in the repository at [docs/wiki/project-brief.md](docs/wiki/project-brief.md), copied from the home wiki note.
- Product policies and MVP scope are documented. The Next.js app foundation and invite-only auth/RLS implementation are in place; the user has verified invitation email acceptance and `student/active` profile creation.
- PWA installation, student push settings, protected subscription storage, notification queue, Edge Function, VAPID secrets, Vault secret, and one-minute Cron are configured. Edge dispatch and Cron returned HTTP 200; production build, lint, typecheck, and seven Playwright PWA/login smoke tests pass. Both provided accounts were read-only verified as active admin/student. Netlify Free production deploy is published from GitHub `main`; Supabase redirects are configured, production is public, and previews are private. An iOS-friendly email-code login with resumable code entry and resend is implemented locally but not yet deployed. Supabase Free with its default email provider blocks OTP template edits; the template must be configured after a custom SMTP/provider decision. Actual student/device delivery remains unverified.
- The project is intended to be tried in the small tutoring service and improved iteratively from feedback; there is no global numeric success gate or project stop date.

## Milestones

| Milestone | Status | Evidence |
|---|---|---|
| M0 — policy and scope definition | Complete | `docs/wiki/project-brief.md` |
| M1 — app foundation, invitation/auth, slot browsing | Complete | Invitation/auth and active-student slot browsing verified; slots RLS enabled and forced. See `docs/task/20261207-m1-slot-browsing.md`. |
| M2 — booking/cancellation and tutor management | Core flow verified | Migration applied; student booking/cancellation/rebooking, approval, tutor cancellation, slot closing, and overlap rejection verified in the browser. See `docs/task/20261212-m2-booking-management.md`. |
| M3 — PWA and push notifications | Implementation/backend setup and smoke tests complete; authenticated push verification pending | `docs/task/20261214-m3-pwa-push.md`; real student/device delivery remains |

## Next

Continue `docs/task/20261214-mobile-hosting.md`: set the Supabase Magic Link/OTP email template to show `{{ .Token }}` (leave Invite User unchanged), verify the GitHub main deployment, then test iPhone PWA login and real push. Only after all verification, rotate the exposed legacy `service_role` credential and update the host. Never ask for passwords/OTPs or put secrets in the repo.

## Open decisions

- Choose an SMTP provider for non-team recipients; confirm cost/terms before setup.
- Confirm supported student browser/device combinations through real-device testing; iOS Web Push requires a home-screen-installed app.
- Any measurable feature-level criteria that are useful for the real trial; do not turn the old PRD-wide success metrics into gates by default.
