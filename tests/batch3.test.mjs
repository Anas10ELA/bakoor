import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// AUDIT.md batch 3: A-08 — small gold text is readable (WCAG AA, 4.5:1).
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test("A-08: the gold for small text reaches 4.5:1 on every light background it sits on", () => {
  for (const background of ["#ffffff", "#f9fafc", "#fbf1db"]) {
    assert.ok(ratio("#8a5f14", background) >= 4.5, `#8a5f14 on ${background}: ${ratio("#8a5f14", background).toFixed(2)}`);
  }
  assert.ok(ratio("#b9811f", "#ffffff") < 4.5, "the brand gold alone was not enough for small text");
  assert.ok(ratio("#e4b04e", "#151f1b") >= 4.5, "night gold on the night panel");
});

test("A-08: the small gold texts use the text token, not the brand gold", () => {
  const spacing = readFileSync(new URL("../src/spacing.css", import.meta.url), "utf8");
  const polish = readFileSync(new URL("../src/polish.css", import.meta.url), "utf8");
  for (const selector of [".planner-app .profile-greeting", ".blueprint-eyebrow", ".blueprint-item.is-moved .blueprint-status", ".week-routine-groups h3"]) {
    const rule = spacing.split("\n").find((line) => line.startsWith(`${selector} {`));
    assert.ok(rule, selector);
    assert.match(rule, /color: var\(--bakoor-gold-text/, selector);
  }
  assert.match(polish, /\.auth-blueprint small \{ color: var\(--bakoor-gold-text/);
  assert.match(spacing, /:root \{ --bakoor-gold-text: #8a5f14; \}/);
  assert.match(polish, /:root \{ --bakoor-gold-text: #8a5f14; \}/, "the sign-in screen has the token too");
});
