# yuyue — Product direction

> Project direction and the reason for doing the work. Current progress is in [STATE.md](STATE.md), agent behavior in [AGENTS.md](AGENTS.md), and product details in [docs/wiki/project-brief.md](docs/wiki/project-brief.md).
> **Update when the product goal or working approach changes**, not after every feature.

## Goal

Build a booking PWA for a small, one-person Chinese tutoring service, use it in that service, gather real feedback, and keep improving it. This is an iterative side project, not a one-time prototype or a commitment to a fixed release endpoint.

The initial product scope and policies are in the [project brief](docs/wiki/project-brief.md). Keep the first version focused on the tutor and invited students; do not expand into excluded v2 features without direction from the user.

## What success means

There is no single project-wide numeric KPI or finish line. Progress is feature-based:

- A requested feature meets its agreed, observable acceptance criteria.
- The feature is checked at an appropriate level and is usable in the small service workflow.
- Feedback and discovered problems inform the next iteration.

The older PRD section “Success metrics” lists inquiry volume, app handling rate, and no-show rate. These are not current project-wide acceptance gates: they do not fit the user's intended iterative, small-scale trial. Do not invent replacement thresholds. Define measurable criteria only when they help evaluate a specific feature, and agree them with the user when they affect product direction.

## Stop condition

There is no global project stop condition. The project continues through user-directed iterations.

For each task, stop and report when its agreed acceptance criteria are met and relevant checks pass. Do not broaden the task or move to the next feature automatically. Pause and ask if work requires a product-policy decision, a material scope change, paid recurring services, or an external/irreversible action.

## Constraints

- Use the project brief as the initial product-policy source; record later durable decisions in `docs/wiki/decision-log.md`.
- Provide only the minimum features users need. Prefer a simple, direct booking flow over extra options, menus, or speculative generalization.
- Keep user-facing behavior and data-access rules consistent. UI hiding alone is not authorization; follow the brief's database/RLS requirement.
- No automatic commit, push, or deployment. Each requires explicit user approval.
