# Bakoor Release Readiness

Review date: 2026-11-11.

Local recovery update: 2026-11-16. Account-scoped DayPlan outbox and focus
checkpoints are implemented. This does not change the public-launch decision.

Launch scope confirmed by the owner: **international from the first release**,
with Arabic and English. Egypt-only behavior is not an acceptable release scope.

## Decision

**Not approved for public launch yet.** The local release-hardening batch is
implemented and tested. Real account security, durable recovery, and operational
release gates below remain open. No production deployment was performed.

The release should be judged by a reliable complete day, not the number of
features. Current strengths include prayer-centered planning, explicit proposal
approval, movable blocks, measurable habits, Arabic/English, a focused Now view,
and a time reservoir that decreases without auto-completing tasks.

## Findings and Local Fixes

| Priority | Finding | Resolution in this batch | Evidence |
| --- | --- | --- | --- |
| P0 | Unverified fallback prayer times could be used to approve a real day | Verify API status, requested date/method, timezone, valid ordered times; block proposal progression and approval until verified | `src/lib/prayerData.js`, `src/hooks/usePrayerTimes.js`, `src/components/Dashboard.jsx` |
| P0 | A previous date/location could remain visible during a new request | Request-key isolation; exact city/country/date/method cache; stale responses ignored | `src/hooks/usePrayerTimes.js` |
| P0 | Network failures during session restoration discarded credentials | Only explicit HTTP 401 expires the local session; network/403 errors retain it and offer retry or explicit sign-out | `src/App.jsx`, `src/lib/reliability.js` |
| P0 | Lists were silently capped, omitting older records | Paginated reads with duplicate handling and explicit malformed/stalled/limit errors; no partial collection set committed | `src/lib/reliability.js`, `src/App.jsx`, `src/hooks/useDayMemory.js` |
| P0 | Real-account loading started from demo data | Empty initial account state; edits blocked until complete data load; retry remains accessible | `src/App.jsx`, `src/components/Dashboard.jsx` |
| P1 | Cumulative actual minutes exceeded the Task schema maximum of 720 | Removed cumulative cap; per-session validation remains bounded to 1440 minutes | `base44/entities/task.jsonc`, `src/lib/dayMemory.js` |
| P1 | Google sign-in was displayed while disabled in auth configuration | Removed the unavailable option; trimmed email input and added autocomplete | `src/components/AuthScreen.jsx`, `base44/auth/config.jsonc` |
| P1 | A render exception could leave a blank app | Bilingual error boundary with reload; generic auth errors do not display raw backend messages | `src/components/AppErrorBoundary.jsx` |
| P1 | Initial account loading could trigger onboarding before preferences arrived | Onboarding waits for complete account data | `src/components/Dashboard.jsx` |
| P2 | Extra auth UI pushed the initial bundle above Vite's warning threshold | Auth form now loads on demand | `src/App.jsx` |

Prayer cache entries are revalidated, expire after seven days, and are capped at
20 request keys. A cached result is only usable for its exact requested date,
not an approximation for tomorrow. There is a ten-second request timeout and
an explicit retry. The cache is not an offline data store for tasks.

Update 2026-11-18 (city clock, travel, DST, high latitudes): the old guard that
blocked planning when the device clock differed from the city's clock is
replaced by real support, described under "International Prayer and Time
Foundations" below. Prayer times still have to be verified for the exact date,
city and method before a plan can be approved, and a prayer that cannot be
calculated is never invented.

## Gates Still Open

### P0: Cloud Integrity and Account Security

- Reauthenticate Base44. The CLI authentication attempt in this review timed
  out; no authenticated cloud verification was completed.
- Deploy the DayPlan and revised Task schemas before the client, with a rollback
  plan. Verify persisted snapshots and measured totals against the real API.
- Test two independent users: A must not list, fetch by ID, update, or delete B's
  Task, TimeBlock, Habit, HabitLog, Goal, DailyReview, UserPreference, or DayPlan.
  Verify authenticated ownership on create and denial for anonymous callers.
- Test simultaneous writes from two physical devices. Confirm both branches
  survive, conflict resolution is explicit, and Task/HabitLog projections
  converge. Client-side mocks do not prove server consistency or security.
- Re-test actual signup, email verification, login, expiry, sign-out, password
  reset delivery and completion. Complete resend/recovery UX where the live
  auth provider requires it. Do not enable providers without working setup.

### P0: Durable Recovery Verification

Implemented locally:
- DayPlan requests are written and read back before network submission. Each
  operation has its own account/app-scoped key and retains its original ID.
- Reopening offers an explicit retry; reload does not discard pending changes.
  Pending dates other than today remain reachable. Conflict resolution retains
  local branches until the selected resolution is confirmed.
- Each remote DayPlan operation verifies the user through `auth.me()` using a
  token-pinned SDK client. Account/token changes stop further requests. This is
  client isolation, not proof of server ownership rules.
- Focus state checkpoints every five seconds and on visibility/pagehide events.
  Recovery excludes time after the last checkpoint and requires explicit resume.
  Closing focus pauses it; ending a saved session never completes its task.
- Storage errors are explicit. Local data remains in this browser profile,
  unencrypted, until confirmed or explicitly ended; clearing browser storage
  removes it. Private browsing and browser eviction are not durable guarantees.

Remaining verification and scope limits:

- Verify the implemented account-scoped outbox against real accounts, preserving
  the same operation ID after reload, reauthenticating before replay and comparing
  heads without replaying another account's operation.
- Keep pending data until the server confirms the exact operation. Handle quota
  errors, committed writes with lost responses, repeated retries, logout, and
  conflicts without silently dropping the local version.
- Verify persisted focus identity, timestamps, paused duration and task relation
  on real mobile browsers, including suspended and terminated processes.
- Only DayPlan operations use this outbox. General task-entry forms and other
  entity mutations are not an offline editor. Real-account replay, two-device
  security, projection recovery and browser/device lifecycle testing remain
  release gates. An abrupt process kill can lose focus time since the most
  recent checkpoint, normally up to five seconds in a visible page.

### P0: International Prayer and Time Foundations

- Current profile defaults are Cairo/Egypt, Africa/Cairo and calculation method
  5, with no method selector in the profile. A user changing country does not
  change the method. This is a confirmed international launch blocker, not
  proof that method 5 is correct for every city.
- Add verified city/location selection and explicit prayer-method selection.
  Do not silently choose an Egyptian method for all users. Include appropriate
  Asr calculation and high-latitude settings, with accessible advanced controls.
  Provider method IDs and parameters are documented by
  [AlAdhan's methods API](https://api.aladhan.com/v1/methods) and its
  [calculation-method guide](https://aladhan.com/calculation-methods).
Implemented locally on 2026-11-18 (not yet verified on physical devices):

- **City clock, not device clock.** `src/lib/zonedTime.js` reads "now" on the
  selected city's IANA zone (as the prayer provider reports it, remembered per
  city on the device in `bakoor-city-zone-v1`). Today/tomorrow, the active
  minute, late-day prompts, recovery suggestions, the Now screen, countdowns,
  habits' "today" and the sleep calculator all use it. A device on London time
  can plan Makkah's day; a notice shows both clocks instead of blocking.
- **Instants for durations and alarms.** Countdowns measure real seconds
  between instants; adhan/evening reminders fire at the city's instant and show
  the city's clock time. Focus sessions were already timestamp based.
- **DST.** Clock changes inside the plan's day are detected per date and zone
  (`clockChanges`). Nothing is scheduled in a skipped hour (capacity drops by
  that hour) and a notice explains the change. During a repeated hour the plan
  minute waits instead of running backwards, so finished blocks do not return.
  Covers Cairo's midnight changes (Thursday 24:00, Friday 00:00).
- **Sleep across DST.** Bedtime/wake-up and "wake before Fajr" are computed
  between real instants: 8 hours from 23:00 on the night clocks go back reads
  06:00, and the calculator says the clocks change that night.
- **Travel / city change.** An approved plan keeps the zone it was made in
  (`snapshot.timezone`, now always the plan's city zone) and runs on that clock,
  so its reservations stay at the same instants; a notice offers to edit the
  plan for the new city. A zone with the same clock all day counts as the same.
- **High latitudes.** A high-latitude rule (provider default angle based,
  middle of the night, one seventh, or none) is sent to AlAdhan and checked
  against the response. It is stored on the account
  (`UserPreference.latitude_adjustment_method`, added to the schema file on
  2026-11-18) so all devices request the same times; each device keeps a copy
  (`bakoor-latitude-rule-v1`) used when the account has no value, offline, or
  when saving to the account fails (the person is told). Polar day/night responses (sunrise = sunset,
  or Fajr = Isha with no rule) mark those prayers unavailable instead of
  rejecting the day or inventing a time; Dhuhr/Asr stay mandatory. The planner,
  conflict checks, Now header and energy model work with the prayers that exist,
  and the person is told which prayers have no time and where to change the rule.

- **Device location (2026-11-18).** In the profile step the person can press
  "Use my location"; only then does the browser ask for permission. The
  position is rounded to 0.01° (about 1 km) before it is stored
  (`UserPreference.location_source/latitude/longitude`) or sent to AlAdhan's
  coordinate endpoint, whose answer must echo those coordinates. Coordinates
  also fix the time zone, so a misspelled city no longer matters for these
  users. A refusal, timeout, unsupported browser or failure shows a message and
  keeps the city/country fields. When location was chosen and the browser
  already has permission, the app re-reads it on opening (never a new prompt)
  and, beyond 25 km, updates the saved location with a notice; approved plans
  keep their zone. `src/lib/geolocation.js`, `tests/location.browser.mjs`.

- **Each date has its own times (2026-11-18).** The next morning's Fajr
  (planner and after-Isha reminder) now comes only from the next date's own
  verified times, fetched alongside today's; previously today's Fajr was
  reused for tomorrow. Days that run past midnight wait for the next date's
  times before approval. While times load or fail, no fixed fallback set is
  returned any more. The demo/showcase sample is computed per date for Cairo
  (within 2 minutes of AlAdhan) instead of one fixed set. The sleep screen
  re-reads the clock when the app returns to the foreground.
- **Login screen (2026-11-18).** The phone logo was absolutely positioned over
  a vertically centred form, so it covered the heading on short screens and
  the language button in English. It is now in the page flow with the
  wordmark; colours follow the Dawn identity (`src/auth-dawn.css`).
  `tests/authLayout.browser.mjs` checks overlaps at 320/390/1440, both
  languages and themes.

Still open:

- Entity schemas (all eight, including `DayPlan` and the `UserPreference`
  high-latitude and location fields) were pushed to Base44 on 2026-11-18 with
  the owner's approval. Still to verify: a real account saves and reads
  `latitude_adjustment_method` and the location fields from the app.
- Privacy text: say that the rounded location is stored on the account and
  sent to AlAdhan. Needs the owner's privacy page (see Data Control).
- Physical-device checks: real phones crossing a DST change and a flight with
  an approved plan, with the app suspended and resumed.
- Asr school (Shafi/Hanafi) is still not selectable.
- City verification: AlAdhan answers an unknown city with HTTP 200 and fallback
  times in an unrelated zone (seen: `America/Chicago` for a nonsense city).
  The new zone notice makes this visible, but a geocoded city picker is needed.
- Plans approved before 2026-11-19 stored the profile/device zone. The old
  guard required that clock to match the city's at approval, so they run
  correctly unless the profile zone itself was stale; this only affects test
  data from before launch.
- Persist full prayer provenance (request key, method, rule, fetched time) with
  approved plans; this needs a DayPlan schema change, so it was not added.
- Repeated-hour (fall back) days give one extra real hour that the wall-clock
  planner does not offer for tasks; acceptable, documented.

Launch phase 1 (2026-11-19, local only, nothing deployed):

- **Asr school.** Profile select "Asr time": standard (Shafi'i/Maliki/Hanbali,
  provider default) or Hanafi. Sent to AlAdhan as `school=1` only for Hanafi
  (standard requests and cache keys unchanged) and checked against
  `meta.school`; a Hanafi request whose answer does not confirm HANAFI is
  rejected. Stored like the high-latitude rule: account field
  `UserPreference.asr_school` (added to the schema file, **not yet pushed to
  Base44**, needs the owner's written approval) wins, device copy
  `bakoor-asr-school-v1` is the fallback; a failed account save says so.
- **Data export.** Profile panel "Your data" → "Download my data": a JSON file
  (`bakoor-data-YYYY-MM-DD.json`, format `bakoor-account-export` v1) with every
  page of all eight collections including the full DayPlan history, read fresh
  from the server; any failed collection produces no file. Needs a connection
  (says so when offline). `src/lib/accountExport.js`.
- **Email verification.** The code screen has "Send a new code" (`resendOtp`,
  then a 60-second wait, also after sign-up and after HTTP 429). Signing in to
  an unverified account (HTTP 403) now opens the code screen instead of a dead
  end; verifying without a remembered password returns to sign-in.
- Tests: `tests/launchPhase1.test.mjs` (7) and `tests/launchPhase1.browser.mjs`
  (both languages). Live email delivery and real-account export still untested.
- Still open from this area: completing a password reset from the emailed link
  inside the app, and account deletion (the SDK has no self-delete for users).

Launch phase 2 (2026-11-19, local only, nothing deployed): product completion.

- **First-run welcome.** After the first profile save, a one-time screen asks
  only by taps: a sleep goal (7/7.5/8/8.5 h, saved as
  `sleep_duration_minutes`, with tomorrow's Fajr shown when verified) and the
  awrad/habits to start with (one wird and one habit preselected). "Start my
  day" adds them and opens today's proposed path (step 3) with them already
  placed between prayers; "Later" goes to the planner. `WelcomeSetup.jsx`.
- **One-tap library.** `src/lib/habitLibrary.js`: 5 awrad (Quran, Duha, Istighfar,
  memorization review, Witr) and 3 habits (walk, reading, family), each a
  complete Habit record with its prayer period. Shown in the habits empty
  state and below the habit list; added items disappear. Morning/evening
  adhkar are not presets (the day path already reserves them). New unit
  `rakahs`.
- **Settings screen** (gear in the header): language, appearance (auto/day/
  night/system), location and method (opens the profile), Asr school,
  high-latitude rule, evening and adhan reminders with an honest note that they
  work only while the app is open, data export (moved here from the profile),
  account and sign-out.
- **Completion feedback.** A habit that reaches its minimum or full target gets
  a short glow and a "Well done" badge (2.6 s); none with reduced motion.
- Fix: habit blocks in the day path now show the title in the person's
  language (they showed the stored Arabic title in English).
- Tests: `tests/launchPhase2.test.mjs` (presets valid against the Habit schema)
  and `tests/launchPhase2.browser.mjs` (welcome in both languages, library and
  celebration, settings at 320/390/1440 in day and night).

### P1: Honest Device Behavior

- Ship either a tested background notification integration or explicitly scope
  reminders to an open app. Current `Notification` usage does not provide a
  closed-app alarm. A service worker alone is not proof of scheduled delivery.
- Verify supported Android/iOS/browser combinations, installability if promised,
  offline loading, denied permissions, suspended tabs and low connectivity.

### P1: Data Control and Operations

- Add export of account data and a verified deletion workflow, including DayPlan
  history and associated records. Define retention and confirm deletion scope.
- Provide privacy information, operator identity, support contact, and accurate
  disclosure of Base44/prayer-provider data flows. These need owner input and
  appropriate review; do not publish invented operator or legal information.
- Add privacy-conscious error monitoring and failed-sync diagnostics without
  collecting task titles, worship logs, tokens, or personal content by default.
- Establish version-controlled release artifacts, backup/restore verification,
  schema compatibility checks, a staged deployment, and a tested rollback.
- Plan history pagination/archival for scale. Reading every revision is bounded
  and fails explicitly at the configured limit; it is not a long-term archival
  strategy. No automatic history deletion was added.

### P2: Competitive Polish After Safety Gates

- Finish direct edit/delete/undo flows for tasks and fixed commitments without
  breaking an approved day's history. Avoid making users re-enter a task.
- Prioritize saved routines and one-tap suggestions before voice or a chatbot.
- Refine adaptive suggestions using measured completions and explicit confidence;
  do not infer low motivation from inactivity or silently move approved tasks.
- Conduct accessibility checks with keyboard and screen readers, focus management
  in dialogs, touch targets, contrast and long Arabic/English content.
- Run a real full-day beta including fatigue, missed tasks, rescheduling and
  bedtime. Measure planning effort, duration error and recovery, not app usage.

## Verification Performed

- 55 unit tests: scheduling-related assistants, day-memory invariants, Now-view
  timing, countdown math, session expiry, pagination, prayer validation/cache,
  device clock compatibility and the cumulative-minutes schema contract.
- `tests/assistants.browser.mjs`: Arabic/English, task estimates, exact durations,
  planning steps, both sleep calculations, saved preferences and prayer failure.
- `tests/dayMemory.browser.mjs`: exact layout reload, completion/undo, idempotent
  minutes, stale-tab conflicts, failed-save retry, habit consistency and deferral.
- `tests/nowView.browser.mjs`: shrinking rendered fill, pause/resume/overtime,
  no automatic completion, day rollover and isolation from unapproved drafts.
- `tests/reliability.browser.mjs`: simulated 500/403/401 restoration; 201-task
  pagination; late-page failure and retry; blocked edits before full loading;
  invalid prayer method/timezone; same-day cached recovery and tomorrow isolation.
- Mobile/desktop widths 320, 390 and 1440 pixels, both languages. Screenshots
  were captured and recovery/prayer-failure screens were visually reviewed.
- Production build succeeds. Auth, sleep and profile are separate lazy chunks.
- All four browser suites were also rerun successfully against the built
  production files served locally on port 4173, not only the Vite dev server.

2026-11-18 international time round: `tests/timezones.test.mjs` (15 tests:
city vs device clock, international matrix Cairo/Makkah/London/New York/
Jakarta/Sydney/Kathmandu/Oslo in both DST directions, skipped/repeated hours,
countdowns and reminders across DST, sleep across DST, polar day/night and
no-rule Oslo responses, cache keys, travel with an approved plan) and
`tests/timezones.browser.mjs` (device on London time planning Makkah; Oslo
midsummer without a rule, then choosing one) in Arabic and English. All 177 unit
tests and all eight browser suites pass, against the dev server and the
production build. `assistants.browser.mjs`, `planningDesign.browser.mjs` and
`dayMemory.browser.mjs` now pin the page clock to a morning; before, they failed
when run in the evening. A later round moved the high-latitude rule to the
account: 178 unit tests, and the browser suite checks that the account's rule
wins over an older device copy.

All automated browser tests use isolated local storage and mocked external API
responses. No customer records were written. They do not establish live email
delivery, deployed RLS, background notification delivery, or physical-device UX.

## Implementation Order

1. International location/method/timezone foundations and the cross-region test
   matrix. This is required by the confirmed international-first launch scope.
2. Durable outbox and focus-session recovery, with reload/lost-response/account
   switching tests, plus cloud authentication/schema/isolation acceptance tests.
3. Full account recovery, data export/deletion and owner-approved privacy/support.
4. International prayer/sleep/travel acceptance and an explicit notification scope.
5. Physical-device full-day beta, accessibility/performance pass, staged release
   with a version tag and rollback, then a public launch decision.

## Release Acceptance Scenario

A new user signs up, verifies email, selects location and day bounds, adds tasks
without repeated forms, receives a verified proposal, approves it, starts focus,
pauses, goes offline, completes a task, closes and reopens the app, reconnects,
and sees exactly one saved completion on another device. Another user's account
cannot see those records. The user can undo, reschedule tomorrow, export data,
recover access and request deletion. Run this in Arabic and English on the
supported phones before calling the version final.
