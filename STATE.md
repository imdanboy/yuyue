# Project state — 2026-12-30

*Research Harness: RESEARCH / AGENTS / STATE.*
*harness: v1 (2026-11-26) — `/research-harness`*

> Current snapshot, not a diary. Replace stale state instead of appending to it.

## Current status

- Repository initialized and first commit pushed to `origin/main`.
- Product brief is available in the repository at [docs/wiki/project-brief.md](docs/wiki/project-brief.md), copied from the home wiki note.
- Product policies and MVP scope are documented. The Next.js app foundation and invite-only auth/RLS implementation are in place; the user has verified invitation email acceptance and `student/active` profile creation.
- PWA installation, student push settings, protected subscription storage, notification queue, Edge Function, VAPID secrets, Vault secret, and one-minute Cron are configured. Edge dispatch and Cron returned HTTP 200. Both provided accounts were read-only verified as active admin/student. Netlify Free production is public, previews are private, and Supabase redirects are configured. Dedicated Gmail SMTP and OTP template are configured; user confirmed successful mobile login. Fixed a PostgreSQL regex validation error in the production push-subscription function; mobile subscription is stored. User confirmed receiving the booking-confirmed push on the iPhone PWA. Cancellation/approval/reminder push delivery and unsubscribe remain unverified and are deferred.
- Legacy Supabase API keys were disabled after migrating the push dispatcher to the existing secret API key; Netlify already uses the publishable key. Server-side source and `.env.example` now use the secret-key variable names instead of `service_role`. The updated dispatcher is deployed; the new secret-key read probe passed. No secret values are stored in the repository.
- The first mobile UI/UX pass remains deployed to Netlify production (latest deploy `6b2127204610b52d907e0c0e`). Student-requested 60-minute lessons, teacher approval/grouping, and weekly/date-specific operating hours are implemented in source; scheduling, student-safe public-schedule RPC, and student-details migrations are applied only in disposable local Supabase, not remotely. Student basic page is calendar-first; full own history is at `/me/reservations/list`. Teacher `/admin` retains request review/calendar; all booked classes are at `/admin/classes`. Student calendar dates open one-time requests, and `/request` offers separate monthly requests. Teacher calendar blocks open participant names; student calendar shows other confirmed times anonymously. New student invites require name/email; optional integer age and non-sensitive notes are stored in an admin-only table. Local review DB has 5 fictional students, 1 fictional teacher, 25 seeded time slots and 31 confirmed booking rows; app `http://127.0.0.1:3211`, OTP inbox `http://127.0.0.1:54324`. Local smoke review verified roster/private fields, calendar/list separation, and student name privacy. UI/schema/fixture changes are uncommitted. No production data was changed. Ten successful `yuyue` production deploys in the 2026-12-14—2027-01-13 cycle account for 150/300 Free credits; other team-level meters remain to be checked. `main`/`origin/main` are at `8468669`.
- The project is intended to be tried in the small tutoring service and improved iteratively from feedback; there is no global numeric success gate or project stop date.
- Current test roles: `imdanboy@gmail.com` is a teacher (`admin`); `wanting2019@gmail.com` is a student (`student`) and is planned to become a second teacher before service launch. See [decision log](docs/wiki/decision-log.md).

## Milestones

| Milestone | Status | Evidence |
|---|---|---|
| M0 — policy and scope definition | Complete | `docs/wiki/project-brief.md` |
| M1 — app foundation, invitation/auth, slot browsing | Complete | Invitation/auth and active-student slot browsing verified; slots RLS enabled and forced. See `docs/task/20261207-m1-slot-browsing.md`. |
| M2 — booking/cancellation and tutor management | Previous slot-based flow verified; request-based implementation complete in source, migration not applied | Prior behavior in `docs/task/20261212-m2-booking-management.md`; new policy and implementation in `docs/task/20261227-student-time-requests.md`. |
| M3 — PWA and push notifications | Implementation/backend setup and booking-confirmation push verified; remaining real-device push checks deferred | `docs/task/20261214-m3-pwa-push.md`; `docs/task/20261214-mobile-hosting.md` |

## Next

User can review the seeded student and teacher screens in the local browser at `http://127.0.0.1:3211`; OTP codes are available only in the local inbox at `http://127.0.0.1:54324`. Re-check mobile/iPhone layout and teacher/student behavior feedback. Review both migration files before any separately approved remote application or deployment; do not use production data for tests. The Netlify environment has no `SUPABASE_SECRET_KEY`; the in-app new-student invite email action needs it and remains unconfigured. Cancellation/approval/reminder push checks and unsubscribe verification remain deferred and can be run later with controlled test bookings; do not wait for a real lesson. Never ask for passwords/OTPs or put secrets in the repo.

## Open decisions

- Initial SMTP decision: dedicated Gmail SMTP for the small free trial; review a domain-based transactional provider if volume or delivery reliability outgrows it.
- Confirm supported student browser/device combinations through real-device testing; iOS Web Push requires a home-screen-installed app.
- Any measurable feature-level criteria that are useful for the real trial; do not turn the old PRD-wide success metrics into gates by default.
