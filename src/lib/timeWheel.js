// Time arithmetic for the wheel picker (TimeField). Values are "HH:MM" in
// 24-hour form, like <input type="time">; the wheels show 12-hour + ص/م.
export const pad = (value) => String(value).padStart(2, "0");

export function parseTime(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value || ""));
  if (!match) return { hours: 7, minutes: 0 };
  return { hours: Math.min(23, Number(match[1])), minutes: Math.min(59, Number(match[2])) };
}

export function formatTime(hours, minutes) {
  return `${pad(hours)}:${pad(minutes)}`;
}

// 12-hour parts for the wheels: 0 → 12 ص, 13 → 1 م.
export function to12(hours) {
  return { hour12: hours % 12 === 0 ? 12 : hours % 12, pm: hours >= 12 };
}
export function from12(hour12, pm) {
  return (hour12 % 12) + (pm ? 12 : 0);
}

// "6:12 م" from minute 1092, as the time fields show it (minutes past
// midnight wrap: 1500 reads 1:00 ص).
export function clock12(minute, am = "ص", pm = "م") {
  const total = ((Math.round(minute) % 1440) + 1440) % 1440;
  const { hour12, pm: isPm } = to12(Math.floor(total / 60));
  return `${hour12}:${pad(total % 60)} ${isPm ? pm : am}`;
}

// The same clock in the reader's language: "5:05 ص" or "5:05 AM".
export function clockIn(minute, language = "ar") {
  return language === "en" ? clock12(minute, "AM", "PM") : clock12(minute);
}

export function minuteOptions(step, current) {
  const list = [];
  for (let minute = 0; minute < 60; minute += step) list.push(minute);
  if (!list.includes(current)) list.push(current);
  return list.sort((a, b) => a - b);
}


// The row a wheel settles on after a scroll of `offset` pixels (rows of
// `item` pixels), kept inside the list.
export function snapIndex(offset, item, length) {
  if (!length) return 0;
  return Math.min(length - 1, Math.max(0, Math.round(Number(offset || 0) / item)));
}
