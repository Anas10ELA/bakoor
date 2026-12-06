import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { THEMES, resolveTheme, themePreference } = await import("../src/lib/themeChoice.js");
const { applyTheme, colors, palettes, shadow, toneColors } = await import("../mobile/src/theme.js");

const root = new URL("../mobile/", import.meta.url);
const files = ["App.js", ...readdirSync(new URL("src/", root)).filter((name) => name.endsWith(".js")).map((name) => `src/${name}`), ...readdirSync(new URL("src/day/", root)).filter((name) => name.endsWith(".js")).map((name) => `src/day/${name}`)];
const sources = Object.fromEntries(files.map((file) => [file, readFileSync(new URL(file, root), "utf8")]));

test("the theme is chosen like on the website", () => {
  assert.deepEqual(THEMES, ["auto", "day", "night", "system"]);
  assert.equal(themePreference("sepia"), "auto");
  assert.equal(resolveTheme("auto", { hour: 18 }), "night");
  assert.equal(resolveTheme("auto", { hour: 4 }), "night");
  assert.equal(resolveTheme("auto", { hour: 5 }), "day");
  assert.equal(resolveTheme("auto", { hour: 17 }), "day");
  assert.equal(resolveTheme("system", { hour: 12, systemDark: true }), "night");
  assert.equal(resolveTheme("system", { hour: 23, systemDark: false }), "day");
  assert.equal(resolveTheme("night", { hour: 12 }), "night");
  assert.equal(resolveTheme("day", { hour: 23 }), "day");
});

// WCAG relative luminance and contrast of two #rrggbb colours.
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

test("night has every colour day has, and its text stays readable", () => {
  assert.deepEqual(Object.keys(palettes.night).sort(), Object.keys(palettes.day).sort());
  for (const name of ["day", "night"]) {
    const p = palettes[name];
    for (const [text, ground, least] of [
      ["ink", "canvas", 7], ["ink", "surface", 7], ["muted", "surface", 4.5], ["muted", "canvas", 4.5],
      ["indigo", "surface", 4.5], ["goldText", "surface", 4.5], ["coral", "surface", 4.5],
      ["dawnInk", "dawnAction", 7], ["onGreen", "green", 4.5],
      ["toastText", "toast", 7], ["toastError", "toast", 4.5], ["dawnAction", "toast", 4.5],
    ]) assert.ok(contrast(p[text], p[ground]) >= least, `${name}: ${text} on ${ground} is ${contrast(p[text], p[ground]).toFixed(2)}`);
  }
});

test("colours, shadows and tones follow the theme when read", () => {
  applyTheme("night");
  assert.equal(colors.canvas, "#181a1e");
  assert.equal(colors.indigo, "#ffcf6a", "indigo becomes sunrise gold at night");
  assert.equal({ ...shadow }.shadowOpacity, 0.3);
  assert.deepEqual(toneColors("learning"), ["#80b8dc", "#23333e"]);
  applyTheme("day");
  assert.equal(colors.canvas, "#f9fafc");
  assert.equal({ ...shadow }.shadowOpacity, 0.06);
});

test("no screen hard-codes a day colour or builds its styles only once", () => {
  const dayHexes = Object.values(palettes.day).filter((value) => value.startsWith("#") && value !== "#0b132b");
  // The same in both themes on purpose: avatar gradients, and Google's white button.
  const allowed = new Set(["src/Profile.js #1c2541", "src/SignIn.js #ffffff"]);
  for (const [file, source] of Object.entries(sources)) {
    if (file === "src/theme.js") continue;
    assert.doesNotMatch(source, /styleSheet\(\{/, `${file}: a style sheet must be a function, so night can rebuild it`);
    for (const hex of dayHexes) {
      if (allowed.has(`${file} ${hex}`)) continue;
      assert.ok(!source.toLowerCase().includes(`"${hex}"`), `${file} hard-codes ${hex}; use colors.*`);
    }
  }
});
