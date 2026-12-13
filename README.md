# Bakoor

Bakoor is a prayer-centered time-management expert system. It turns task
duration and energy, prayer times, adhkar, day boundaries, and fixed commitments
into an exact proposal. The user can approve the proposal or freely rearrange
its flexible blocks before adopting the day plan.

## Local development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:5173/?demo=1` to explore the seeded demo day without an
account. Authenticated users store their tasks, blocks, habits, goals, and
reviews in Appwrite (the phone app's project, so the website and the app share one account).

Open `http://localhost:5173/?showcase=1` for the public-facing, no-account
showcase flow. It starts in day preparation, uses clearly labeled sample prayer
times, and keeps showcase edits in session storage so they are discarded when
the tab is closed. Use this route for visual previews, not as a production plan.

## Accounts and hosting (Appwrite)

The record schemas are `schema/*.jsonc`; `src/lib/appwriteRows.js` maps them
to Appwrite tables with owner-only row permissions. The site is deployed to
Appwrite Sites with `pnpm deploy:site -- --label <name> --yes` (owner's
approval only). Base44 was dropped on 2026-12-13 (`docs/website-move-plan.md`).
Verify row permissions with two independent accounts before release; local
configuration is not proof of production isolation. See `RELEASE_READINESS.md` for the current release gate.

## Planning and sleep assistants

Task setup suggestions use the task type or matching past entries. Only
completed tasks with recorded actual minutes contribute to measured estimates.
Suggestions are explicit, editable recommendations, not model-generated advice.

The Sleep view calculates either bedtime or wake-up time from a target duration
and expected sleep latency. It uses local clock arithmetic, including midnight
rollover, not sleep-cycle predictions or daylight-saving transition adjustments.
The optional Fajr shortcut requires confirmed times for tomorrow, from the API
or a matching verified cache, and a device clock matching the city.
Saving stores sleep preferences without changing an approved day schedule.

## Verification

The approved development sequence and release gates are recorded in
`DEVELOPMENT_PLAN.md`.

```bash
pnpm test
pnpm build
```

`tests/assistants.browser.mjs` exercises the demo in Arabic and English at desktop,
390px, and 320px widths. It checks task suggestions, custom durations, planning
steps, sleep calculations, local persistence, and prayer API failure. Run it with
Playwright available (or set `PLAYWRIGHT_MODULE` to its package directory).
`BROWSER_CHANNEL` defaults to `msedge`; `TEST_URL` defaults to the local Vite URL.
Screenshots are written to `test-results/`. These tests use isolated demo storage
and mocked prayer responses; they do not modify authenticated users' records.

`tests/dayMemory.browser.mjs` checks moved-block restoration, completion and undo,
duplicate-time protection, stale-tab conflicts, retry after failed saving, habit
results, and task deferral. Run it with the same browser environment settings.

The DayPlan table (`schema/day-plan.jsonc`) must exist before publishing the day-memory frontend.
The cloud save path intentionally fails visibly if that entity is unavailable.

`tests/reliability.browser.mjs` mocks authenticated API responses to exercise
session recovery, explicit expiry, paginated reads, and retry after a late-page
failure. It also verifies prayer validation, exact-day cache use, timezone
mismatch, and blocked planning until times are confirmed. These are client
contract tests, not real login or production security tests.

`tests/nowView.browser.mjs` checks the current-action screen, decreasing time,
focus pause/resume, midnight rollover, and responsive Arabic/English layouts.

The release-hardening batch also changes `schema/task.jsonc` to allow
cumulative measured minutes across sessions. Deploy and verify that schema
along with DayPlan before releasing the client. No cloud deployment was made
by the local hardening work.
