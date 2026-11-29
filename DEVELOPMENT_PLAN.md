# Bakoor adaptive experience roadmap

Agreed direction: a prayer-centered Now screen, low-effort input, and explainable
adaptation. Preserve user control, fixed prayer blocks, sleep, and explicit
commitments. Do not infer fatigue or failed worship from missing app activity.

## P0: Reliable day memory

Release review: see `RELEASE_READINESS.md` for the verified local hardening batch
and outstanding release gates. The owner confirmed an international-first launch
on 2026-11-11, so location/method/timezone support is P0, alongside durable state
recovery and deployed account isolation. Do not treat the current Egypt defaults
or device-clock mismatch guard as finished international support.

Local implementation:
- Immutable DayPlan revisions store exact block positions, day bounds, variant,
  completion IDs, measured minutes, habit results, and deferred-task changes.
- A stable operation ID makes retries idempotent. Task totals are projections of
  saved session results, not repeated increments.
- Multiple heads mean a conflict. Both saved branches remain available; the user
  explicitly chooses a version, creating a resolution revision with all parents.
- Task and HabitLog projections retry independently. The saved plan is the source
  of truth; a failed projection is shown rather than reported as fully synced.
- Demo plans use separate versioned browser storage. Authenticated plans use the
  owner-only DayPlan entity. No cloud credentials or production records are used
  by the automated tests.

Release gates still open:
- Reauthenticate Base44 and deploy the new DayPlan schema before the frontend.
- Verify authenticated save/restore, owner isolation, and multi-device conflicts
  against the deployed service. Local tests do not prove backend behavior.
- Plan archival/compaction before large-scale usage: immutable revisions currently
  grow with every change. No automatic deletion has been introduced.
- A failed request can be retried while the page is open; there is no durable
  offline outbox yet. Only confirmed saves survive closing the page.
- Cross-device entity projections are eventually consistent, not a database-wide
  transaction. Concurrent revisions are detected on reads/writes; a real-time
  subscription and server-side projection worker remain possible improvements.

## P1: Now screen

Local implementation:
- NowView is the default entry. PrayerWindowHeader follows the approved prayer
  reservations; CurrentAction shows one current block and one next-block row.
- Completion, actual minutes, undo, focus, and recovery reuse day-memory flows.
- Completing a prayer early does not release its reserved block for deep work.
- Empty periods do not resurface earlier unfinished tasks as current work. A
  calm rest state appears near the configured end of day, without inferring mood.
- The full timeline, editing, planning wizard, habits, sleep, and profile remain
  separate destinations. Returning to Now restores the approved revision rather
  than executing an unapproved draft.
- The clock refreshes on focus/visibility and every 30 seconds. Midnight selects
  the new local date without changing or completing yesterday's records.
- Arabic/English, day/night, and 320/390/1440px layouts have browser coverage.
  Sleep/profile screens load on demand. No new backend schema is needed for Now.
- UX Pilot generated three mobile references on page QB90rUQBzyvHZnpotOOA:
  dawn IFjrx4gGhkvttj9QXdb1, Asr o1BCfoX1WZ2KJ1z2rqc7, and bedtime
  aRy7wRMThsKlztRdGqeH. All three were visually inspected. The local interface
  follows the single-action hierarchy and mobile bottom navigation, while
  retaining Bakoor's brand, unframed layout, and computed prayer durations.
  Reference-only times and unverified quotations are not copied into the app.
  Design workspace: https://uxpilot.ai/a/ui-design?page=QB90rUQBzyvHZnpotOOA

Next review: test the working Now view through a complete real day. Cloud release
still depends on the P0 gates above.

## P1: Visual identity and decreasing time

Local implementation:
- Shared TimeReservoir renders a decreasing time fill with task-specific icons,
  semantic color, and Bakoor's gold boundary mark in Now, timeline, and focus.
- Scheduled-slot time and active focus-session time have distinct labels.
- Focus now derives elapsed time from timestamps, excluding pauses, so browser
  throttling does not lose elapsed time. Completion remains explicit.
- Reduced-motion, Arabic/English, day/night, and mobile/desktop are covered.
- VISUAL_IDENTITY.md records the palette, layout, motion, and timer semantics.
- No backend schema changes, external design uploads, or public deployment were
  needed for this iteration. In-progress focus timers are not persisted on close.

## P1: Low-effort input

One-tap suggestions, saved routine templates, and prayer-relative placement with
an accessible alternative to dragging. Add voice only after these paths work well.

## P1: Templates (قوالب) as Bakoor's growth loop

Shipped 2026-11-28: a routine (one weekday's or every day's) shared as a link,
«صمّمه …», the friend edits it and applies it today, tomorrow, another day or
weekly; items land after their prayers in the friend's own city. What makes it
Bakoor's own is the prayer anchor: a template never breaks across cities or
seasons. Next, in this order:

1. **Curated starter templates (before any library UI).** A new person has no
   friend on Bakoor to receive a template from. Write 5–8 templates ourselves
   (e.g. «روتين الطالب أيام الامتحانات», «ورد يومي خفيف», «روتين الموظف بعد
   العمل») as links first; a quiet «ابدأ بقالب» list in Habits later (no feed,
   likes or counters; curated only, so nothing needs moderating).
   *Done 2026-11-28 as links:* seven templates in `src/lib/starterTemplates.js`
   (exams, light wird, after work, bukoor, reading, health, Friday), with ready
   share text and live links in `docs/starter-templates.md`; tested to fit a
   typical day. The in-app «ابدأ بقالب» list is still to do.
2. **Ramadan templates — ready by 2027-01-25.** Ramadan 1448 starts about
   2027-02-08; templates are what people pass around in WhatsApp groups then
   («روتين رمضان للموظف», «العشر الأواخر»). Same again for the first ten days of
   Dhul Hijjah. Seasonal, so it returns every year.
3. **Know whether it spreads.** Analytics are off, so today nobody can tell if a
   link was opened or added. Add two counts with no personal data — «a template
   link was opened», «a template was added» — and state them on the privacy page
   before turning them on (owner's approval needed).

Prerequisite: hide the «Made with Base44» badge (owner, Base44 settings). It
covers the bottom tabs and the sheets' main buttons on phones until closed.

## P2: Adaptive engine

Unify duration learning and introduce explicit high-energy, busy-day, and minimum
modes. Use completed measurements and confidence thresholds. Generate suggestions
first; moving approved flexible tasks requires a prior opt-in and visible undo.

## P3: Voice and device integrations

Arabic/English voice capture with permission and review, reliable notifications,
and platform-specific alarm/focus integrations. Never claim an OS alarm was set
until the integration confirms it.

## Measurement

Time to first useful action, interactions needed to plan, suggestion acceptance,
undo rate, duration error, and save/restore failures. Do not optimize for time
spent inside the application. For templates: links opened, templates added, and
how many of those were edited first (anonymous counts only, see P1 Templates).
