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

export function minuteOptions(step, current) {
  const list = [];
  for (let minute = 0; minute < 60; minute += step) list.push(minute);
  if (!list.includes(current)) list.push(current);
  return list.sort((a, b) => a - b);
}

