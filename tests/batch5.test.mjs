import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";

// AUDIT.md batch 5 (2026-11-29), A-09/A-25: what is not on screen when the app
// opens loads on first use, and the screens show images at the size they draw.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("A-09: the secondary sheets are loaded on first use, never imported up front", () => {
  const files = { "src/components/Dashboard.jsx": ["RoutinePlayer", "ShareDaySheet", "BlueprintShareSheet", "BlueprintForkSheet"], "src/components/HabitsView.jsx": ["ZaidSheet", "WeeklyRoutine"] };
  for (const [file, sheets] of Object.entries(files)) {
    const code = read(file);
    for (const sheet of sheets) {
      assert.doesNotMatch(code, new RegExp(`^import [^;]*from "@/components/${sheet}"`, "m"), `${file} imports ${sheet} up front`);
      assert.match(code, new RegExp(`lazy\\(\\(\\) => import\\("@/components/${sheet}"\\)`), `${file}: ${sheet} is lazy`);
    }
    assert.match(code, /<Suspense fallback=\{<SheetFallback language=\{language\} \/>\}>/, `${file}: a tap on a sheet is answered at once`);
  }
  for (const file of ["src/components/NowView.jsx", "src/components/Dashboard.jsx"]) assert.doesNotMatch(read(file), /from "@\/components\/RoutinePlayer"/, file);
  assert.match(read("src/components/RoutineStart.jsx"), /export function RoutineStartButton/);
});

test("A-25: the screens draw small images; the large PNGs stay only for the manifest and notifications", () => {
  for (const [file, max] of [["public/brand/bakoor-mark-192.webp", 12_000], ["public/brand/bakoor-icon-192.webp", 12_000], ["public/brand/favicon-64.png", 12_000]]) {
    const size = statSync(new URL(`../${file}`, import.meta.url)).size;
    assert.ok(size > 500 && size <= max, `${file}: ${size} bytes`);
  }
  assert.match(read("src/components/BakoorLogo.jsx"), /src="\/brand\/bakoor-mark-192\.webp"/);
  assert.match(read("src/App.jsx"), /className="boot-icon" src="\/brand\/bakoor-icon-192\.webp"/);
  const index = read("index.html");
  assert.match(index, /rel="icon"[^>]*href="\/brand\/favicon-64\.png"/);
  assert.doesNotMatch(index, /bakoor-dawn\.png|bakoor-icon-192\.png/, "the first screen fetches no large PNG");
  const sw = read("public/sw.js");
  assert.match(sw, /const VERSION = "bakoor-shell-v6"/);
  assert.match(sw, /"\/brand\/bakoor-mark-192\.webp", "\/brand\/bakoor-icon-192\.webp", "\/brand\/favicon-64\.png"/);
  const manifest = JSON.parse(read("public/manifest.webmanifest"));
  assert.ok(manifest.icons.some((icon) => icon.src === "/brand/bakoor-dawn.png" && icon.sizes === "512x512"), "install icons unchanged");
});
