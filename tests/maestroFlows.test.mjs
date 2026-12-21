// The Maestro screen tests (mobile/.maestro) find the app's controls by
// testID and by the words on screen. No emulator runs here, so this keeps
// them honest in Node: every id a flow taps exists in the app's code, and
// every exact word a flow looks for is still the app's own text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { t } = await import("../src/lib/i18n.js");

const root = new URL("../mobile/", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const flowFiles = [
  ...readdirSync(new URL(".maestro/", root)).filter((name) => name.endsWith(".yaml") && name !== "config.yaml").map((name) => `.maestro/${name}`),
  ...readdirSync(new URL(".maestro/subflows/", root)).map((name) => `.maestro/subflows/${name}`),
];
const flows = Object.fromEntries(flowFiles.map((path) => [path, read(path)]));

function appSources(folder = "src/") {
  const out = [];
  for (const entry of readdirSync(new URL(folder, root), { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...appSources(`${folder}${entry.name}/`));
    else if (entry.name.endsWith(".js")) out.push(read(`${folder}${entry.name}`));
  }
  return out;
}
const code = [read("App.js"), ...appSources()].join("\n");

// The words the flows use, and the text each must be.
const WORDS = {
  "إعداد يومي": ["ar", "nowPlan"],
  "هذه اللحظة": ["ar", "nowMoment"],
  "مواعيد نومي": ["ar", "settingsSleepOpen"],
  "أقل بربع ساعة": ["ar", "appSleepLess"],
  "ليلي": ["ar", "settingsTheme_night"],
  "English": ["ar", "languageEnglish"],
  "العربية": ["en", "languageArabic"],
  "Account": ["en", "navAccount"],
  "Now": ["en", "navNow"],
  "حسابي": ["ar", "navAccount"],
};

test("five screen flows and the demo start, all on the app's package", () => {
  assert.deepEqual(Object.keys(flows).filter((path) => !path.includes("subflows")).length, 5);
  for (const [path, flow] of Object.entries(flows)) assert.match(flow, /^appId: app\.bakoor$/m, path);
  const app = JSON.parse(read("app.json"));
  assert.equal(app.expo.android.package, "app.bakoor");
  for (const [path, flow] of Object.entries(flows)) if (!path.includes("subflows")) assert.match(flow, /runFlow: subflows\/start-demo\.yaml/, `${path} starts in the demo, never an account`);
});

test("every id a flow uses is a testID in the app", () => {
  const ids = new Set(Object.values(flows).flatMap((flow) => [...flow.matchAll(/id: "([^"]+)"/g)].map((match) => match[1])));
  assert.ok(ids.size >= 8, [...ids].join(", "));
  for (const id of ids) {
    const tab = id.match(/^tab-(\w+)$/);
    if (tab) { assert.match(code, /testID=\{`tab-\$\{key\}`\}/); assert.match(read("App.js"), new RegExp(`key: "${tab[1]}"`), id); continue; }
    assert.ok(code.includes(`testID="${id}"`), `testID="${id}" is missing in mobile/`);
  }
});

test("every exact word a flow looks for is the app's own text", () => {
  for (const [word, [language, key]] of Object.entries(WORDS)) assert.equal(t(language, key), word, key);
  // The theme picker reads «label: value» (AccountScreen's Select).
  const themeNow = `${t("ar", "settingsTheme")}: ${t("ar", "settingsTheme_night")}`;
  assert.match(read("src/AccountScreen.js"), /accessibilityLabel=\{`\$\{label\}: \$\{value\}`\}/);
  const used = new Set(Object.values(flows).flatMap((flow) => [...flow.matchAll(/(?:tapOn|assertVisible|visible|text): "([^"]+)"/g)].map((match) => match[1])));
  for (const word of used) {
    if (/[.*]/.test(word)) continue; // a pattern (a typed title, or a label with its value)
    assert.ok(word in WORDS || word === themeNow, `«${word}» is not checked against the app's text`);
  }
});
