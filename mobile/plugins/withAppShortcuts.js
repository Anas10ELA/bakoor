// The app icon's shortcuts (letter W, docs/native-app-plan.md): a long press
// on Bakoor's icon offers «مهمة جديدة» and «مهمة بالصوت». Each opens
// bakoor://add (with voice=1 for the second), which App.js reads with the
// other links (src/lib/incomingTask.js). Static shortcuts: Android's own
// res/xml file, named from the launcher activity; no package, no permission.
const fs = require("fs");
const path = require("path");
const { AndroidConfig, createRunOncePlugin, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

// Labels: Arabic by default (the phone in any other language), English for
// phones set to English. Short ≤ 10 characters, long ≤ 25 (Android's advice).
const LABELS = {
  values: { addShort: "مهمة جديدة", addLong: "أضف مهمة إلى يومك", voiceShort: "مهمة بالصوت", voiceLong: "أضف مهمة بصوتك" },
  "values-en": { addShort: "New task", addLong: "Add a task to your day", voiceShort: "Voice task", voiceLong: "Add a task by voice" },
};

// The icons: Bakoor's gold disc with the ink sign (plus, microphone).
const DISC = '<path android:fillColor="#FFC857" android:pathData="M24,24m-24,0a24,24 0,1 1,48 0a24,24 0,1 1,-48 0"/>';
const stroke = (data) => `<path android:strokeColor="#0B132B" android:strokeWidth="3" android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="#00000000" android:pathData="${data}"/>`;
const ICONS = {
  bakoor_shortcut_add: [stroke("M24,15L24,33M15,24L33,24")],
  bakoor_shortcut_voice: [stroke("M24,12a4,4 0,0 0,-4 4v8a4,4 0,0 0,8 0v-8a4,4 0,0 0,-4 -4z"), stroke("M31,22v2a7,7 0,0 1,-14 0v-2"), stroke("M24,31v5")],
};
const vector = (paths) => `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  ${[DISC, ...paths].join("\n  ")}
</vector>
`;

const escapeXml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "\\'");
const strings = (labels) => `<?xml version="1.0" encoding="utf-8"?>
<resources>
  <string name="bakoor_shortcut_add_short">${escapeXml(labels.addShort)}</string>
  <string name="bakoor_shortcut_add_long">${escapeXml(labels.addLong)}</string>
  <string name="bakoor_shortcut_voice_short">${escapeXml(labels.voiceShort)}</string>
  <string name="bakoor_shortcut_voice_long">${escapeXml(labels.voiceLong)}</string>
</resources>
`;

function shortcutsXml(packageName) {
  const shortcut = (id, icon, label, data) => `  <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@drawable/${icon}" android:shortcutShortLabel="@string/bakoor_shortcut_${label}_short" android:shortcutLongLabel="@string/bakoor_shortcut_${label}_long">
    <intent android:action="android.intent.action.VIEW" android:targetPackage="${packageName}" android:targetClass="${packageName}.MainActivity" android:data="${data}" />
  </shortcut>`;
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${shortcut("add_task", "bakoor_shortcut_add", "add", "bakoor://add")}
${shortcut("add_task_voice", "bakoor_shortcut_voice", "voice", "bakoor://add?voice=1")}
</shortcuts>
`;
}

const withShortcutsMeta = (config) => withAndroidManifest(config, (mod) => {
  const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
  activity["meta-data"] = (activity["meta-data"] || []).filter((item) => item.$["android:name"] !== "android.app.shortcuts");
  activity["meta-data"].push({ $: { "android:name": "android.app.shortcuts", "android:resource": "@xml/bakoor_shortcuts" } });
  return mod;
});

const withShortcutsFiles = (config) => withDangerousMod(config, ["android", async (mod) => {
  const packageName = mod.android?.package;
  if (!packageName) throw new Error("withAppShortcuts: android.package is required");
  const res = await AndroidConfig.Paths.getResourceFolderAsync(mod.modRequest.projectRoot);
  const write = (folder, name, text) => {
    fs.mkdirSync(path.join(res, folder), { recursive: true });
    fs.writeFileSync(path.join(res, folder, name), text);
  };
  write("xml", "bakoor_shortcuts.xml", shortcutsXml(packageName));
  for (const [name, paths] of Object.entries(ICONS)) write("drawable", `${name}.xml`, vector(paths));
  for (const [folder, labels] of Object.entries(LABELS)) write(folder, "bakoor_shortcuts_strings.xml", strings(labels));
  return mod;
}]);

const withAppShortcuts = (config) => withShortcutsFiles(withShortcutsMeta(config));

module.exports = createRunOncePlugin(withAppShortcuts, "bakoor-app-shortcuts", "1.0.0");
module.exports.LABELS = LABELS;
module.exports.shortcutsXml = shortcutsXml;
