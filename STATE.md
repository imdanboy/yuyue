# Project state — 2026-12-27

*Research Harness: RESEARCH / AGENTS / STATE.*
*harness: v1 (2026-11-26) — `/research-harness`*

> Current snapshot, not a diary. Replace stale state instead of appending to it.

## Current status

- Repository initialized and first commit pushed to `origin/main`.
- Product brief is available in the repository at [docs/wiki/project-brief.md](docs/wiki/project-brief.md), copied from the home wiki note.
- Product policies and MVP scope are documented. The Next.js app foundation and invite-only auth/RLS implementation are in place; the user has verified invitation email acceptance and `student/active` profile creation.
- PWA installation, student push settings, protected subscription storage, notification queue, Edge Function, VAPID secrets, Vault secret, and one-minute Cron are configured. Edge dispatch and Cron returned HTTP 200. Both provided accounts were read-only verified as active admin/student. Netlify Free production is public, previews are private, and Supabase redirects are configured. Dedicated Gmail SMTP and OTP template are configured; user confirmed successful mobile login. Fixed a PostgreSQL regex validation error in the production push-subscription function; mobile subscription is stored. User confirmed receiving the booking-confirmed push on the iPhone PWA. Cancellation/approval/reminder push delivery and unsubscribe remain unverified and are deferred.
- Legacy Supabase API keys were disabled after migrating the push dispatcher to the existing secret API key; Netlify already uses the publishable key. Server-side source and `.env.example` now use the secret-key variable names instead of `service_role`. The updated dispatcher is deployed; the new secret-key read probe passed. No secret values are stored in the repository.
- A first mobile UI/UX pass is deployed to Netlify production (latest deploy `6b2127204610b52d907e0c0e`). Student/tutor tab navigation, horizontal no-wrap date selection that scrolls to the selected date, week-preserving booking redirects, clearer empty/unknown states, larger mobile actions/inputs, confirmation for cancellations and student suspension, and cleaner tutor booking/slot lists. User reported a stuck loading label and the bottom menu being covered by Netlify's injected Free-plan badge; links now use actual pending state and navigation is sticky at the top. Lint, typecheck, build, and 9 Playwright tests pass. Authenticated mobile/device review remains pending. Ten successful `yuyue` production deploys in the 2026-12-14—2027-01-13 cycle account for 150/300 Free credits; other team-level meters remain to be checked. GitHub `main` is synced locally at `bcb980d`; additional local edits are uncommitted and have not been pushed.
- The project is intended to be tried in the small tutoring service and improved iteratively from feedback; there is no global numeric success gate or project stop date.
- Current test roles: `imdanboy@gmail.com` is a teacher (`admin`); `wanting2019@gmail.com` is a student (`student`) and is planned to become a second teacher before service launch. See [decision log](docs/wiki/decision-log.md).

## Milestones

| Milestone | Status | Evidence |
|---|---|---|
| M0 — policy and scope definition | Complete | `docs/wiki/project-brief.md` |
| M1 — app foundation, invitation/auth, slot browsing | Complete | Invitation/auth and active-student slot browsing verified; slots RLS enabled and forced. See `docs/task/20261207-m1-slot-browsing.md`. |
| M2 — booking/cancellation and tutor management | Core flow verified | Migration applied; student booking/cancellation/rebooking, approval, tutor cancellation, slot closing, and overlap rejection verified in the browser. See `docs/task/20261212-m2-booking-management.md`. |
| M3 — PWA and push notifications | Implementation/backend setup and booking-confirmation push verified; remaining real-device push checks deferred | `docs/task/20261214-m3-pwa-push.md`; `docs/task/20261214-mobile-hosting.md` |

## Next

Have the user review the updated deployment on authenticated mobile screens and iterate from feedback. The Netlify environment has no `SUPABASE_SECRET_KEY`; the in-app new-student invite email action needs it and remains unconfigured. Cancellation/approval/reminder push checks and unsubscribe verification remain deferred and can be run later with controlled test bookings; do not wait for a real lesson. Never ask for passwords/OTPs or put secrets in the repo.

## Open decisions

- Initial SMTP decision: dedicated Gmail SMTP for the small free trial; review a domain-based transactional provider if volume or delivery reliability outgrows it.
- Confirm supported student browser/device combinations through real-device testing; iOS Web Push requires a home-screen-installed app.
- Any measurable feature-level criteria that are useful for the real trial; do not turn the old PRD-wide success metrics into gates by default.
