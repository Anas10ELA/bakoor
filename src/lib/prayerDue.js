// A prayer can be marked prayed only once its time has come (AUDIT.md A-22):
// at 01:00 Fajr (05:01) is not yet due, so «تم» explains instead of counting
// it. Past days and prayers already started are fine. `nowMinute` is on the
// plan date's own axis (minuteOnPlanDate), so a Fajr after midnight on an
// overnight day (start ≥ 1440) is compared on the same scale.
export function prayerNotDue(block, { planDate, today, nowMinute }) {
  if (block?.kind !== "prayer" || !Number.isFinite(block?.start)) return false;
  if (planDate && today && planDate > today) return true;
  if (planDate && today && planDate < today) return false;
  return Number.isFinite(nowMinute) && nowMinute < block.start;
}
