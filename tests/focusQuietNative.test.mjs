// Letter Y: the Do Not Disturb module's native files (no Android build on
// this machine, so checked as text; EAS builds them).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = "mobile/modules/bakoor-dnd/android/src/main";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const kotlin = read(`${base}/java/expo/modules/bakoordnd/FocusQuiet.kt`);

test("one permission, a private receiver", () => {
  const manifest = read(`${base}/AndroidManifest.xml`);
  assert.deepEqual([...manifest.matchAll(/uses-permission android:name="([^"]+)"/g)].map((match) => match[1]), ["android.permission.ACCESS_NOTIFICATION_POLICY"]);
  assert.match(manifest, /FocusQuietReceiver" android:exported="false"/);
  assert.match(read("mobile/modules/bakoor-dnd/expo-module.config.json"), /expo\.modules\.bakoordnd\.BakoorDndModule/);
});

test("Bakoor only undoes what it changed", () => {
  // Already quiet by the person: left alone.
  assert.match(kotlin, /if \(!ours && current != NotificationManager\.INTERRUPTION_FILTER_ALL\) return false/);
  // Priority only, never total silence (alarms come through).
  assert.match(kotlin, /setInterruptionFilter\(NotificationManager\.INTERRUPTION_FILTER_PRIORITY\)/);
  assert.doesNotMatch(kotlin, /INTERRUPTION_FILTER_NONE/);
  // Put back only if still as Bakoor set it, to what it was.
  assert.match(kotlin, /if \(notifications\.currentInterruptionFilter != NotificationManager\.INTERRUPTION_FILTER_PRIORITY\) return\n\s*notifications\.setInterruptionFilter\(previous\)/);
  // The phone puts it back at the block's end even if Bakoor is closed.
  assert.match(kotlin, /AlarmManager\.RTC_WAKEUP, at, alarmIntent\(context\)/);
  // And Bakoor puts it back when focus closes, at launch and at sign-out.
  assert.match(read("mobile/src/FocusScreen.js"), /return \(\) => stopQuiet\(\);/);
  assert.match(read("mobile/App.js"), /useEffect\(\(\) => \{ stopQuiet\(\); \}, \[\]\);/);
  assert.match(read("mobile/App.js"), /onSignOut=\{\(\) => Promise\.all\(\[[^\]]*stopQuiet\(\)/);
});

test("the privacy page says so in both languages", () => {
  const page = read("public/privacy.html");
  assert.match(page, /يشغّله بكور حين تفتح التركيز ويعيده كما كان حين تغلقه، ولا يقرأ إشعاراتك/);
  assert.match(page, /puts it back as it was when you close it; it does not read your notifications/);
});
