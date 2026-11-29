# Bakoor: Time, Quietly Visible

## Approved Brand Update

The owner's Dawn Continuum identity now supersedes the earlier sunrise mark
and green primary-action palette described in the historical sections below.
See `BRAND_ASSETS.md` for source, exact raster exports, SVG limitations, and UI
tokens. The time-reservoir behavior and semantic task colors remain unchanged.

## Signature

Keep the existing Bakoor wordmark and sunrise mark. The new time motif is a
vertical reservoir: a task-specific icon sits at its head, the fill drains
downwards, and a slim gold edge marks the time boundary. A small diamond echoes
the existing logo. It is a functional time indicator, not decoration.

The reference image informs the legible vertical timeline and diminishing
colored block. Bakoor retains its own logo, semantic palette, unframed Now
layout, and prayer-centered hierarchy.

## Color System

Colors are assigned by task meaning, not difficulty. Difficulty remains an
independent scheduling input. Tokens live in src/time-identity.css.

| Role | Day | Night |
| --- | --- | --- |
| Prayer / brand | #176448 | #78c3a4 |
| Quran / remembrance | #94651e | #d7af61 |
| Study / reading | #316f94 | #80b8dc |
| Work | #426878 | #8eb6c4 |
| Movement / health | #a1516b | #d491a6 |
| Daily routines | #31796f | #83beb3 |
| Rest / uncategorized | #68716d | #a5b1aa |
| Time boundary | #e6b24f | #edc471 |

## Layout and Motion

- Single current action; no new home dashboard, score, or promotional content.
- Task icon, decreasing reservoir, remaining time, then clear commands.
- Stable timer dimensions, tabular numerals, zero letter spacing, and fixed font
  sizes with mobile breakpoints. No viewport-scaled text.
- The same reservoir appears in Now, focus, and the execution timeline.
- Remaining fill interpolates over 900 ms between one-second clock updates.
  Reduced-motion preferences disable interpolation but retain accurate values.
- Gold is a quiet time marker. Expired slots do not turn into red warnings.

## Time Semantics

- Now and timeline show time remaining in the approved scheduled slot.
- A focus session measures its own active duration from the moment it starts.
  Pause/resume does not alter the saved schedule or prayer reservations.
- Elapsed focus time is derived from timestamps, not the number of interval
  callbacks. Returning from a background tab catches up to actual elapsed time.
- Time passing never saves completion, moves a task, or records worship.
- Finishing early empties the completion indicator; undo restores the current
  scheduled fraction, not the original full duration.
- Closing the focus view pauses and retains the session on this device. Reload
  offers explicit resume or end without task completion. Recovery counts only
  through the last recorded checkpoint, not the unobserved time away.

## Swiss / Contrast Implementation: Now

The November 2026 UX Pilot references on page QB90rUQBzyvHZnpotOOA are:
- Light: j0yotcKBe3mrqs7Re1LI
- Dark: C4Ty2VbhoCBSzRtTlFT5

Both were visually reviewed before implementing `src/now-swiss.css`. This
stylesheet is scoped to `.planner-app.is-now`. Planning now has its own scoped
migration described below; habits, sleep and profile retain their existing
layouts until their migration is verified.

The current-action region is unframed. A 24px decreasing reservoir spans the
task and its commands, with its semantic icon below. Neutral surfaces, crisp
rules, a tabular remaining-time readout, and one green primary action define the
hierarchy. Only the primary command gets a 2px hard edge/shadow. Its label and
the next task's exact time range remain real application data, not design text.
The night variant uses charcoal and mint with the same hierarchy and placement.

Existing five navigation destinations are retained for this first migration;
we did not hide working sleep/profile controls behind an unimplemented More menu.
Saved-state and prayer-source warnings remain visible. Finishing a task, undo,
prayer reservations, focus timing and conflict handling use the unchanged logic.

Browser coverage includes both languages/themes at 320/390/1440px, 44px task
action targets, keyboard focus, long unbroken titles, and at least 4.5:1 contrast
for the task heading, timer caption and primary-action label. This is targeted
coverage, not a claim of a complete accessibility audit.

## Swiss / Contrast Implementation: Planning

Reviewed UX Pilot references on the same page:
- Prepare: nUVcGXoNwc5u2dnw7wOR
- Day proposal: vwuOw9uSk0oOZOS3rjEv

`src/planning-swiss.css` extends the neutral surfaces, crisp rules, compact
headings and green primary action across preparation, review and proposal.
These remain separate steps, not a single crowded dashboard. The current
execution timeline keeps its established countdown behavior.

- Preparation exposes the task name, three energy levels and exact duration.
  The duration stepper changes by five minutes; direct input retains arbitrary
  valid minute values. Fixed reservations still have no energy field.
- Day bounds/prayer previews, optional smaller task versions, and planning
  assistance are disclosed on demand. Today/tomorrow and the evening reminder
  remain available; icon-only commands have accessible names and titles.
- Review groups tasks, reservations and prayer/remembrance commitments into
  unframed sections. Back navigation preserves the entries.
- Proposal begins with its date and explicit draft/approved status. Variants,
  capacity and decision explanations are secondary disclosures. Approval and
  editing remain two visible actions, side by side above the mobile navigation.
- Task icons and accent colors follow meaning, independently of required energy.

### Readable Time Mapping

`createTimelineScale` expands short reservations to at least 84px before the
4px gap, with extra room for long titles. Empty intervals retain the base scale.
The axis uses the same piecewise mapping, and exact start/end labels remain the
source of truth: a block's rendered height is not a uniform duration ruler.
This presentation mapping never changes the saved schedule.

Dragging freezes the inverse mapping at pointer-down, previews without saving
intermediate moves, then validates the drop against bounds and reservations.
Invalid drops and pointer cancellation restore the original slot. Arrow keys
retain five-minute moves (15 with Shift). Prayer blocks stay locked.

### Planning Verification

`tests/planningDesign.browser.mjs` covers Arabic/English at 320/390/1440px in both
themes, duration bounds, fixed entries, long labels in five-minute blocks,
progressive disclosure, keyboard/pointer editing, cancellation, explicit approval
and reloading the saved plan. `tests/timelineScale.test.mjs` covers forward/inverse
mapping, gaps, boundaries, long titles and invalid reservations.

These are local implementation checks. They do not close the account-security,
durable-recovery, notification or international-time release gates documented in
`RELEASE_READINESS.md`; no public deployment is part of this design migration.

## Earlier Verification

Unit tests cover depletion, boundaries, pause/resume, background catch-up, and
semantic colors. Browser tests cover Arabic/English, mobile/desktop, night mode,
reduced motion, focus timing, and persisted completion/undo.
