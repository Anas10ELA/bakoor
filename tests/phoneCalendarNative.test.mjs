// Letter Y: the phone calendar module's native files (no Android build on
// this machine, so checked as text; EAS builds them).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = "mobile/modules/bakoor-calendar/android/src/main";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const kotlin = read(`${base}/java/expo/modules/bakoorcalendar/BakoorCalendarModule.kt`);

test("read only: one permission, never write", () => {
  const manifest = read(`${base}/AndroidManifest.xml`);
  assert.deepEqual([...manifest.matchAll(/uses-permission android:name="([^"]+)"/g)].map((match) => match[1]), ["android.permission.READ_CALENDAR"]);
  assert.doesNotMatch(kotlin, /WRITE_CALENDAR|\.insert\(|\.update\(|\.delete\(/);
  assert.match(read("mobile/modules/bakoor-calendar/expo-module.config.json"), /expo\.modules\.bakoorcalendar\.BakoorCalendarModule/);
  // expo-calendar asks for writing too, so it stays out.
  assert.doesNotMatch(read("mobile/package.json"), /expo-calendar/);
});

test("only times are asked for, never titles, places or guests", () => {
  const projection = kotlin.match(/val projection = arrayOf\(([\s\S]*?)\)/)[1];
  assert.deepEqual([...projection.matchAll(/Instances\.(\w+)/g)].map((match) => match[1]), ["BEGIN", "END", "ALL_DAY", "AVAILABILITY", "STATUS"]);
  assert.doesNotMatch(kotlin, /TITLE|EVENT_LOCATION|DESCRIPTION|ATTENDEE|ORGANIZER/);
  // Nothing read before the person allows it.
  assert.match(kotlin, /checkSelfPermission\(context, Manifest\.permission\.READ_CALENDAR\) != PackageManager\.PERMISSION_GRANTED/);
});

test("asked for only after a tap, and the planner keeps prayers", () => {
  const account = read("mobile/src/AccountScreen.js");
  assert.match(account, /const toggleCalendar = async \(\) => \{[\s\S]*?const allowed = await askCalendarAccess\(\);/);
  assert.equal([...read("mobile/src/phoneCalendar.js").matchAll(/Calendar\.requestAccess\(/g)].length, 1);
  assert.match(read("mobile/src/useDay.js"), /blocks: \[\.\.\.data\.blocks, \.\.\.profileBlocks, \.\.\.calendarDay\]/);
});

test("the privacy page says so in both languages", () => {
  const page = read("public/privacy.html");
  assert.match(page, /أوقات مواعيد اليوم الذي يرتّبه فقط، لا عناوينها ولا أماكنها ولا المدعوّين، ولا يغيّر تقويمك/);
  assert.match(page, /reads only the times of the events on the day it plans, not their titles, places or guests, and it never changes your calendar/);
});
