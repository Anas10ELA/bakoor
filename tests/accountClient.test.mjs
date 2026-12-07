import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The build switch between Base44 and Appwrite (docs/website-move-plan.md,
// W1 and W2): the published site stays on Base44 until the switch day.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const exportsOf = (code) => [...code.matchAll(/^export (?:const|async function|function) (\w+)/gm)].map((match) => match[1]).filter((name) => !name.startsWith("APPWRITE_")).sort();

test("the build uses Base44 unless VITE_BACKEND=appwrite", async () => {
  const { accountClientFile } = await import("../vite.config.js");
  assert.equal(accountClientFile(undefined), "./src/api/accountClient.js");
  assert.equal(accountClientFile("base44"), "./src/api/accountClient.js");
  assert.equal(accountClientFile("appwrite"), "./src/api/accountClient.appwrite.js");
  assert.match(read("src/api/accountClient.js"), /export const BACKEND = "base44";/);
  assert.match(read("src/api/accountClient.appwrite.js"), /export const BACKEND = "appwrite";/);
});

test("both clients give the website the same things", () => {
  const base44 = exportsOf(read("src/api/accountClient.js"));
  assert.deepEqual(base44, ["BACKEND", "client", "forgetSession", "hasSavedSession", "openPinnedClient"]);
  assert.deepEqual(exportsOf(read("src/api/accountClient.appwrite.js")), base44);
});

test("the website reaches its account only through the switch", () => {
  for (const path of ["src/App.jsx", "src/components/AuthScreen.jsx", "src/api/dayPlanRepository.js"]) {
    const code = read(path);
    assert.doesNotMatch(code, /@\/api\/base44Client|@base44\/sdk|base44_access_token/, path);
    assert.match(code, /from "@\/api\/accountClient"/, path);
  }
});

test("the website on Appwrite uses the phone app's project, so both share one account", () => {
  const web = read("src/api/accountClient.appwrite.js");
  const phone = read("mobile/src/backend.js");
  for (const name of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT"]) {
    const value = (code) => code.match(new RegExp(`export const ${name} = ("[^"]+")`))?.[1];
    assert.ok(value(web), name);
    assert.equal(value(web), value(phone), name);
  }
});
