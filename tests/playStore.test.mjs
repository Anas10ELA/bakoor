// Letter Z (2026-12-08): what goes into Google Play matches the app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const doc = read("docs/play-store.md");
const length = (text) => [...text].length;

test("store texts fit Google Play's limits", () => {
  const shorts = doc.split("### الوصف المختصر")[1].split("###")[0];
  const shortTexts = [...shorts.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  assert.equal(shortTexts.length, 2);
  shortTexts.forEach((text) => assert.ok(length(text) <= 80, `${text}: ${length(text)}`));
  const titles = doc.split("- **الاسم**")[1].split("###")[0];
  const titleTexts = [...titles.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
  assert.equal(titleTexts.length, 3);
  titleTexts.forEach((text) => assert.ok(length(text) <= 30, `${text}: ${length(text)}`));
  const full = [...doc.matchAll(/```\n([\s\S]*?)```/g)].map((match) => match[1].trim());
  assert.equal(full.length, 2);
  full.forEach((text) => assert.ok(length(text) <= 4000));
});

test("every permission Bakoor declares is explained, and the blocked ones are named", () => {
  const app = JSON.parse(read("mobile/app.json")).expo.android;
  const declared = new Set(app.permissions.map((name) => `android.permission.${name}`));
  readdirSync(new URL("../mobile/modules", import.meta.url)).forEach((module) => {
    const manifest = `mobile/modules/${module}/android/src/main/AndroidManifest.xml`;
    if (!existsSync(new URL(`../${manifest}`, import.meta.url))) return;
    [...read(manifest).matchAll(/uses-permission android:name="([^"]+)"/g)].forEach((match) => declared.add(match[1]));
  });
  declared.forEach((name) => assert.ok(doc.includes(`\`${name.replace("android.permission.", "")}\``), `${name} is in the table`));
  // Nothing that needs a special declaration in Play Console.
  const all = [...declared].join(" ");
  assert.doesNotMatch(all, /USE_EXACT_ALARM|USE_FULL_SCREEN_INTENT|ACCESS_BACKGROUND_LOCATION|ACCESS_FINE_LOCATION|MANAGE_EXTERNAL_STORAGE|READ_SMS|READ_CALL_LOG|QUERY_ALL_PACKAGES/);
  ["ACCESS_FINE_LOCATION", "ACCESS_BACKGROUND_LOCATION", "SYSTEM_ALERT_WINDOW", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE"]
    .forEach((name) => assert.ok(app.blockedPermissions.includes(`android.permission.${name}`), name));
});

test("Data safety says what the privacy page says", () => {
  const page = read("public/privacy.html");
  // Rounded location, times-only calendar, no voice kept, no analytics.
  assert.match(page, /rounds it to about one kilometre/);
  assert.match(doc, /مقرَّب لنحو كيلومتر/);
  assert.match(page, /reads only the times of the events/);
  assert.match(doc, /الأوقات فقط، باسم عام/);
  assert.match(page, /Bakoor never records your voice, keeps it, or sends it to its servers/);
  assert.match(doc, /\| الصوت \| لا \|/);
  assert.match(page, /No ads and no analytics tools in the app/);
  assert.match(doc, /\| معرّفات الجهاز أو الإعلانات \| لا \|/);
  assert.match(doc, /https:\/\/6b16e555003b8d554288\.appwrite\.network\/privacy\.html/);
  assert.ok(existsSync(new URL("../public/privacy.html", import.meta.url)));
});

test("the reviewer can use the app without signing in", () => {
  assert.match(read("src/lib/i18n.js"), /exploreDemo: "استكشف يومًا تجريبيًا"/);
  assert.match(read("mobile/src/SignIn.js"), /t\(lang\(\), "exploreDemo"\)/);
  assert.match(doc, /«استكشف يومًا تجريبيًا»/);
});

test("store images have the sizes Google Play accepts", () => {
  const size = (path) => {
    const png = readFileSync(new URL(`../${path}`, import.meta.url));
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };
  assert.deepEqual(size("mobile/assets/bakoor-icon.png"), [512, 512]);
  assert.deepEqual(size("docs/play-store/feature-graphic.png"), [1024, 500]);
  const shots = readdirSync(new URL("../docs/play-store/screenshots", import.meta.url)).filter((name) => name.endsWith(".png"));
  assert.ok(shots.length >= 2 && shots.length <= 8);
  shots.forEach((name) => {
    const [width, height] = size(`docs/play-store/screenshots/${name}`);
    assert.ok(Math.min(width, height) >= 320 && Math.max(width, height) <= 3840, name);
    assert.ok(Math.max(width, height) <= 2 * Math.min(width, height), `${name}: at most 2:1`);
    assert.ok(doc.includes("`" + name + "`"), `${name} is listed`);
  });
});
