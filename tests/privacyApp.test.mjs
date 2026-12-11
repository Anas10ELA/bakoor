import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// The privacy page says what the Android app does; these tie each claim to
// the code, so a change in the app breaks the test until the page follows.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("public/privacy.html");
const mobile = ["mobile/App.js", ...readdirSync(new URL("../mobile/src/", import.meta.url)).filter((name) => name.endsWith(".js")).map((name) => `mobile/src/${name}`)].map(read).join("\n");
const dependencies = Object.keys(JSON.parse(read("mobile/package.json")).dependencies);

test("the privacy page describes the Android app in both languages", () => {
  assert.match(page, /<h2 id="android">في تطبيق أندرويد<\/h2>/);
  assert.match(page, /<h2 id="android-en">In the Android app<\/h2>/);
  // Accounts in Appwrite, in Frankfurt: the endpoint the app talks to.
  assert.match(read("mobile/src/backend.js"), /APPWRITE_ENDPOINT = "https:\/\/fra\.cloud\.appwrite\.io\/v1"/);
  assert.match(page, /Appwrite، على خوادمها في فرانكفورت/);
  assert.match(page, /Appwrite, on its servers in Frankfurt/);
  // Google sign-in names both platforms.
  assert.match(page, /لمنصة Base44 في الموقع، ولمنصة Appwrite في تطبيق أندرويد/);
  assert.match(page, /to Base44 on the website, and to Appwrite in the Android app/);
});

test("each claim about the app matches its code", () => {
  // Three months of prayer times are kept (prayerMonth.js pruneMonths).
  assert.match(read("src/lib/prayerMonth.js"), /\[previous, month, nextMonth\(month\)\]/);
  assert.match(page, /الشهر الماضي والحالي والقادم فقط/);
  // No push notifications: the app never asks for a push token.
  assert.doesNotMatch(mobile, /PushToken/);
  assert.match(page, /we send no push notifications/);
  // Location (letter V): approximate only, never in the background, rounded
  // to about 1 km, asked for only after a tap.
  assert.ok(dependencies.includes("expo-location"));
  const appConfig = JSON.parse(read("mobile/app.json")).expo;
  // Letter Z: nothing Bakoor does not use goes to Google Play: no drawing over
  // other apps, no storage (the data file goes through Android's own picker).
  assert.deepEqual(appConfig.android.blockedPermissions, ["android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_BACKGROUND_LOCATION", "android.permission.SYSTEM_ALERT_WINDOW", "android.permission.READ_EXTERNAL_STORAGE", "android.permission.WRITE_EXTERNAL_STORAGE"]);
  assert.match(read("mobile/src/exportFile.js"), /Directory\.pickDirectoryAsync\(\)/);
  const locationPlugin = appConfig.plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === "expo-location")[1];
  assert.equal(locationPlugin.isAndroidBackgroundLocationEnabled, false);
  assert.equal(locationPlugin.isAndroidForegroundServiceEnabled, false);
  const location = read("mobile/src/location.js");
  assert.match(location, /accuracy: Location\.Accuracy\.Low/);
  assert.match(location, /latitude: roundCoordinate\(latitude\), longitude: roundCoordinate\(longitude\)/);
  assert.doesNotMatch(mobile, /BackgroundLocation|watchPositionAsync|startLocationUpdatesAsync/);
  // The prompt comes only from askDeviceLocation, called from a button.
  assert.equal((mobile.match(/requestForegroundPermissionsAsync/g) || []).length, 1);
  assert.match(page, /يطلب التطبيق الموقع التقريبي فقط، لا الدقيق ولا في الخلفية، ويقرّبه لنحو كيلومتر/);
  assert.match(page, /approximate location only, never precise and never in the background, and rounds it to about one kilometre/);
  // No analytics or ads packages.
  for (const name of dependencies) assert.doesNotMatch(name, /analytics|firebase|sentry|ads|amplitude|mixpanel|segment/i, name);
  // Sign-out cancels what was scheduled.
  assert.match(read("mobile/src/reminders.js"), /export async function stopReminders\(\) \{\r?\n  try \{ storage\.remove\(INPUTS_KEY\); storage\.remove\(SIGNATURE_KEY\);/);
  assert.match(page, /ويلغي التنبيهات المجدولة ومنبّه الفجر/);
});

test("voice and shared text (letter W): asked for on a tap, text only, nothing kept", () => {
  const appConfig = JSON.parse(read("mobile/app.json")).expo;
  const plugin = (name) => appConfig.plugins.find((item) => Array.isArray(item) && item[0] === name)?.[1];
  // The microphone comes only with the speech plugin, never listed by hand,
  // and no package that records audio.
  assert.ok(dependencies.includes("expo-speech-recognition"));
  assert.ok(!(appConfig.android.permissions || []).some((name) => /RECORD_AUDIO/.test(name)));
  for (const name of dependencies) assert.doesNotMatch(name, /expo-av|expo-audio|react-native-voice|audio-recorder/i, name);
  assert.deepEqual(plugin("expo-speech-recognition").androidSpeechServicePackages, ["com.google.android.googlequicksearchbox"]);
  // One prompt, from the voice button; the audio is never persisted.
  const voice = read("mobile/src/Voice.js");
  assert.equal((mobile.match(/ExpoSpeechRecognitionModule\.requestPermissionsAsync/g) || []).length, 1);
  assert.match(voice, /const start = async \(\) => \{[\s\S]*?requestPermissionsAsync/);
  assert.doesNotMatch(mobile, /recordingOptions|persist:/);
  // Sharing to Bakoor takes text only (no files, images or contacts).
  assert.deepEqual(plugin("expo-share-intent").androidIntentFilters, ["text/*"]);
  assert.match(page, /لا يسجّل بكور صوتك ولا يحفظه ولا يرسله إلى خوادمه/);
  assert.match(page, /Bakoor never records your voice, keeps it, or sends it to its servers/);
  assert.match(page, /\(نص أو رابط فقط\)/);
  assert.match(page, /\(text or a link only\)/);
});

test("the widget (letter X): on the phone only, no permission, gone at sign-out", () => {
  const manifest = read("mobile/modules/bakoor-widget/android/src/main/AndroidManifest.xml");
  assert.doesNotMatch(manifest, /uses-permission/);
  assert.doesNotMatch(read("mobile/modules/bakoor-widget/android/src/main/java/expo/modules/bakoorwidget/BakoorWidget.kt"), /java\.net|HttpURLConnection|okhttp/i);
  assert.match(read("mobile/App.js"), /onSignOut=\{\(\) => Promise\.all\(\[[^\]]*clearWidget\(\)/);
  assert.match(page, /يُحفظ ما يعرضه على الهاتف وحده، ولا يحتاج إذناً، ويُمسح عند تسجيل الخروج/);
  assert.match(page, /kept on the phone only, needs no permission, and is cleared when you sign out/);
});

test("the qibla (letter Y): the location stays on its screen; asked for on a tap", () => {
  const qibla = read("mobile/src/QiblaScreen.js");
  // Read, never written: no save, no request, no storage on that screen.
  assert.doesNotMatch(qibla, /savePreference|fetch\(|storage\.|createRecord|updateRecord/);
  assert.match(qibla, /const allow = async \(\) => \{[\s\S]*?askDeviceLocation\(\)/);
  // Still one place that asks for the location.
  assert.equal((mobile.match(/requestForegroundPermissionsAsync/g) || []).length, 1);
  assert.match(page, /يُقرأ الموقع حين تفتح القبلة ويبقى في تلك الشاشة فقط: لا يُحفظ ولا يُرسل/);
  assert.match(page, /stays on that screen only: it is not saved or sent/);
});

test("the copy of the account on the phone (letter U) is described as the code keeps it", () => {
  const backend = read("mobile/src/backend.js");
  // A copy of the account and the changes not sent yet, in MMKV.
  assert.match(read("src/lib/offlineSync.js"), /`bakoor-account-v1:\$\{scope\}`/);
  assert.match(read("src/lib/offlineSync.js"), /`bakoor-outbox-v1:\$\{scope\}`/);
  assert.match(page, /نسخة من حسابك على الهاتف/);
  assert.match(page, /A copy of your account on the phone/);
  // Day plans: the last three weeks.
  assert.match(backend, /const PLAN_DAYS_KEPT = 21;/);
  assert.match(page, /آخر ثلاثة أسابيع منها/);
  assert.match(page, /the last three weeks of them/);
  // The name and email are remembered so the app opens offline; nothing else of the user.
  assert.match(backend, /storage\.set\(USER_KEY, JSON\.stringify\(\{ \$id: user\.\$id, name: user\.name \|\| "", email: user\.email \|\| "", \$createdAt: user\.\$createdAt \|\| null \}\)\);/);
  assert.match(page, /واسمك وبريدك ليفتح التطبيق دون اتصال/);
  // Signing out deletes the copy and the name, after a warning about unsent changes.
  assert.match(backend, /accountSync\.close\(\{ forget: true \}\);\r?\n  storage\.remove\(USER_KEY\);/);
  assert.match(read("mobile/src/AccountScreen.js"), /signOutPendingBody/);
  assert.match(page, /ويحذف نسخة حسابك من الهاتف/);
  assert.match(page, /deletes the copy of your account from the phone/);
});

test("while the website is on Base44, the page never says its edits reach the app", () => {
  // The website reads and writes Base44 (src/api/base44Client.js); the app,
  // Appwrite. Until the website moves, the two accounts are separate.
  const websiteOnBase44 = /createClient/.test(read("src/api/base44Client.js"));
  if (!websiteOnBase44) return;
  assert.doesNotMatch(page, /تعديلاتك من الموقع|edits made on the website/);
  assert.match(page, /حساب الموقع ما زال في Base44، منفصلاً عن حساب التطبيق/);
  assert.match(page, /The website's account is still in Base44, separate from the app's/);
});

test("the privacy page says where a delete reason goes (post-beta batch 1)", () => {
  assert.match(page, /يُحفظ السبب مع خطة ذلك اليوم في حسابك وحده/);
  assert.match(page, /The reason is saved with that day's plan in your account only/);
  // It goes into the revision's event, and only from the closed list.
  assert.match(mobile, /\{ type: "delete", block_id: block\.id, \.\.\.\(deleteReason\(reason\) \? \{ reason: deleteReason\(reason\) \} : \{\}\) \}/);
});

test("the privacy page says what a habit to break keeps, and that its ideas use no AI (batch 3)", () => {
  // Zayd is not named while his AI chat is off (feedbackNote.test.mjs).
  assert.match(page, /واقتراحات البدائل ثابتة على هاتفك، لا ذكاء اصطناعي فيها ولا تُرسل إلى أي جهة/);
  assert.match(page, /The suggested alternatives are fixed on your phone: no AI, sent nowhere/);
  // The ideas are a fixed list in shared code; no network module is imported.
  const kinds = read("src/lib/habitKinds.js");
  assert.match(kinds, /export const INSTEAD_IDEAS = Object\.freeze\(\[/);
  assert.doesNotMatch(kinds, /fetch\(|InvokeLLM|from "\.\/zaid/);
  assert.doesNotMatch(read("mobile/src/BreakHabits.js"), /fetch\(|InvokeLLM|backend/);
});

test("the privacy page names what the plan of a habit to break keeps (batch 4)", () => {
  assert.match(page, /وخطتك لها \(ما تعطيك إياه، ووقتها، والبديل، والخطوة التي تجعلها أصعب\)، والسبب الذي تكتبه بنفسك/);
  assert.match(page, /متى جاءتك الرغبة، وأين كنت، وبماذا شعرت، والبديل الذي جرّبته/);
  assert.match(page, /your plan for it \(what it gives you, when it comes, the alternative, and the step that makes it harder\)/);
  assert.match(page, /when the urge came, where you were, how you felt, and the alternative you tried/);
  // Exactly these fields: the plan's keys and the day's keys in habitKinds.js.
  const kinds = read("src/lib/habitKinds.js");
  assert.match(kinds, /const PLAN_KEYS = \{ reward: BREAK_REWARDS, when: URGE_TIMES, instead: INSTEAD_IDEAS, friction: FRICTION_STEPS \}/);
  assert.match(kinds, /one\("when", URGE_TIMES\), one\("where", URGE_PLACES\), one\("feel", URGE_FEELINGS\), one\("instead", INSTEAD_IDEAS\), many\("won"\), many\("lost"\)/);
});

test("the privacy page says what a habit to build keeps, and that the target advice uses no AI (batch 5)", () => {
  assert.match(page, /إن كتبت من تريد أن تكون، وما تجهّزه قبلها، وما تربطها به، تُحفظ هذه في حسابك مع العادة/);
  assert.match(page, /ما تجهّزه يُضاف إلى تنبيه الصلاة على هاتفك فقط/);
  assert.match(page, /if you write who you want to be, what you set up before it and what you pair it with/);
  assert.match(page, /worked out on your phone from your log, with no AI/);
  // Exactly these: the setup's keys, and no network in the advice.
  const growth = read("src/lib/habitGrowth.js");
  assert.match(growth, /prep: clean\(prep, max\)\.trim\(\), pair: clean\(pair, max\)\.trim\(\), snooze:/);
  assert.doesNotMatch(growth, /fetch\(|InvokeLLM|from "\.\/zaid/);
});
