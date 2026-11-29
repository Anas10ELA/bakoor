export const fixtureTimings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "12:00", Asr: "15:20", Maghrib: "17:40", Isha: "19:00" };

export function prayerFixture(url, timings = fixtureTimings) {
  const request = new URL(url);
  return { code: 200, data: { timings, date: { gregorian: { date: request.pathname.split("/").at(-1) } }, meta: { timezone: "Africa/Cairo", method: { id: Number(request.searchParams.get("method")) } } } };
}
