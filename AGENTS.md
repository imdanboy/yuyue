# yuyue — Project Agent Guide

This is a small, iterative side project: build a booking app, try it in the real tutoring service, and improve it from feedback. Work autonomously within the user's requested feature; do not turn every implementation detail into a question.

## Load context

1. Read [STATE.md](STATE.md) for the current snapshot.
2. Read [docs/index.md](docs/index.md), then only the relevant project wiki notes.
3. Read [RESEARCH.md](RESEARCH.md) when scope, product direction, or acceptance criteria need context.
4. The project brief is [docs/wiki/project-brief.md](docs/wiki/project-brief.md).

## Working rules

- Implement the requested feature end-to-end where practical: UI, behavior, tests, and necessary docs.
- Use the project brief and existing decisions as product context. Make reversible implementation choices without asking; call out assumptions in the handoff.
- Default to the smallest feature set that solves the stated need; keep student and tutor flows simple and avoid adding options or screens without a clear user need.
- For multi-step work, use `docs/task/YYYYMMDD.md`; small, clearly scoped changes may proceed directly from the user's request.
- Keep `STATE.md` as a concise current snapshot, not a diary. Record durable product or architecture decisions in `docs/wiki/decision-log.md`; put session details in task notes/reports as appropriate.
- When finished, report what changed, how it was checked, known gaps, and update `STATE.md` if the current state or next action changed.

## Pause and ask first

- The requested behavior conflicts with the brief or changes product scope/policy (especially invitations/auth, booking capacity, approval, cancellation, or personal-data handling).
- A requirement is ambiguous in a way that could materially change user-visible behavior. Prefer a small, reversible assumption for minor ambiguity and state it.
- Before committing, pushing, deploying, deleting project data, or performing another hard-to-reverse external action. No automatic commits or releases.
- Before incurring new paid services or material recurring costs.

## Project wiki

- `docs/index.md` is the project MOC; `docs/wiki/` contains durable reference notes.
- Follow `~/wiki/WIKI-CONVENTIONS.md` when that home wiki is available. The essential local rules are in the MOC: frontmatter on wiki notes, concise descriptions, and leading-slash wikilinks rooted at `docs/`.
- `docs/raw/` holds source material; `docs/task/` holds task specs; `docs/reports/` holds milestone/session reports; `docs/logs/` is temporary and ignored by git.

## Task workflow

- `/llm-wiki:project-new-task` creates a task spec when one is useful.
- `[WIP]` means the user is still writing the task; do not execute it until changed to `[ ]`.
- `/llm-wiki:project-daily-report`, `/llm-wiki:project-weekly-report`, and `/llm-wiki:project-wiki-sync` maintain reports and durable wiki knowledge.
- Never commit or push automatically.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
