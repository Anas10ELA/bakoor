// Letter X: the widget's native files agree with each other (no Android
// build on this machine, so these are checked as text; EAS builds them).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = "mobile/modules/bakoor-widget/android/src/main";
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const kotlin = read(`${base}/java/expo/modules/bakoorwidget/BakoorWidget.kt`);
const layouts = { rtl: read(`${base}/res/layout/bakoor_widget.xml`), ltr: read(`${base}/res/layout/bakoor_widget_ltr.xml`) };
const names = (xml, tag) => [...xml.matchAll(new RegExp(`<${tag} name="([^"]+)"`, "g"))].map((match) => match[1]).sort();

test("every view the widget fills is in both layouts, in its direction", () => {
  const used = [...new Set([...kotlin.matchAll(/R\.id\.(bakoor_widget_\w+)/g)].map((match) => match[1]))];
  assert.ok(used.length >= 10);
  for (const [direction, xml] of Object.entries(layouts)) {
    for (const id of used) assert.match(xml, new RegExp(`android:id="@\\+id/${id}"`), `${direction}: ${id}`);
    assert.match(xml, new RegExp(`android:layoutDirection="${direction}"`));
    // Only views a widget may hold (RemoteViews).
    const tags = [...new Set([...xml.matchAll(/<([A-Z]\w+)/g)].map((match) => match[1]))];
    for (const tag of tags) assert.ok(["LinearLayout", "TextView", "Chronometer", "ImageView"].includes(tag), `${direction}: ${tag}`);
    // Times read left to right in Arabic too (DESIGN.md).
    assert.match(xml, /bakoor_widget_prayer_time"[^>]*android:textDirection="ltr"/);
  }
});

test("colours for day and night, words for Arabic and English", () => {
  assert.deepEqual(names(read(`${base}/res/values/bakoor_widget_colors.xml`), "color"), names(read(`${base}/res/values-night/bakoor_widget_colors.xml`), "color"));
  assert.deepEqual(names(read(`${base}/res/values/bakoor_widget_strings.xml`), "string"), names(read(`${base}/res/values-en/bakoor_widget_strings.xml`), "string"));
  // No colour written into the layouts: all from the theme resources.
  for (const xml of Object.values(layouts)) assert.doesNotMatch(xml, /#[0-9A-Fa-f]{6}/);
});

test("only the launcher reaches the widget; the boundary alarm stays private", () => {
  const manifest = read(`${base}/AndroidManifest.xml`);
  assert.match(manifest, /BakoorWidgetProvider" android:exported="true"/);
  assert.match(manifest, /BakoorWidgetTick" android:exported="false"/);
  assert.doesNotMatch(manifest, /uses-permission/);
  // Not a wakeup alarm: a sleeping phone is not woken for a widget.
  assert.match(kotlin, /AlarmManager\.RTC, at/);
  assert.doesNotMatch(kotlin, /RTC_WAKEUP/);
  assert.match(read("mobile/modules/bakoor-widget/expo-module.config.json"), /expo\.modules\.bakoorwidget\.BakoorWidgetModule/);
});

test("post-beta batch 2: the strip's three looks and the tasks pill have their resources", () => {
  for (const name of ["bakoor_widget_dot_done", "bakoor_widget_dot_next", "bakoor_widget_dot_open", "bakoor_widget_pill"]) {
    assert.match(kotlin + Object.values(layouts).join(""), new RegExp(`R\\.drawable\\.${name}|@drawable/${name}`), name);
    assert.ok(read(`${base}/res/drawable/${name}.xml`).includes("<shape"), name);
  }
  // Gold marks done and next only; an open prayer is a muted outline.
  assert.match(read(`${base}/res/drawable/bakoor_widget_dot_open.xml`), /@color\/bakoor_widget_muted/);
  // One large size: the next prayer (name and time); everything else is small.
  for (const xml of Object.values(layouts)) {
    const sizes = [...xml.matchAll(/android:textSize="(\d+)sp"/g)].map((match) => Number(match[1]));
    assert.equal(sizes.filter((size) => size > 14).length, 2);
  }
  assert.match(kotlin, /"next" -> R\.color\.bakoor_widget_gold_text/);
});
