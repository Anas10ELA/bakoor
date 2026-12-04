import { createMMKV } from "react-native-mmkv";
import { calendarUrl, missingMonths, pruneMonths, readDay, writeMonth } from "@/lib/prayerMonth";

// The phone's store (docs/native-app-plan.md §3.1). Reads are synchronous,
// so the first frame already has today's times; the network is only used in
// the background, for a missing month or next month in the last week.
export const storage = createMMKV({ id: "bakoor" });

export const todayTimes = (request, today) => readDay(storage, request, today);

export async function refreshMonths(request, today, fetchImpl = fetch) {
  let fetched = 0;
  for (const month of missingMonths(storage, request, today)) {
    const response = await fetchImpl(calendarUrl(request, month));
    if (!response.ok) throw new Error("PRAYER_UNAVAILABLE");
    writeMonth(storage, request, month, await response.json());
    fetched += 1;
  }
  pruneMonths(storage, request, today);
  return fetched;
}
