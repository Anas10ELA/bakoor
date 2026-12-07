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

// W3: hosting on Appwrite Sites.
test("the Appwrite build's CSP: no Base44, no inline script but by hash, Appwrite's endpoint only", async () => {
  const { CSP, CSP_DIRECTIVES_APPWRITE, APPWRITE_ORIGIN, cspFor } = await import("../src/lib/csp.js");
  assert.equal(cspFor(), CSP, "the published site's policy does not change");
  assert.equal(cspFor("base44", ["x"]), CSP);
  const policy = cspFor("appwrite", ["abc="]);
  assert.doesNotMatch(policy, /base44|unsafe-eval|\*/);
  assert.match(policy, /script-src 'self' 'sha256-abc='; /);
  assert.doesNotMatch(CSP_DIRECTIVES_APPWRITE["script-src"].join(" "), /unsafe-inline/);
  assert.deepEqual(CSP_DIRECTIVES_APPWRITE["connect-src"], ["'self'", "https://api.aladhan.com", APPWRITE_ORIGIN]);
  const endpoint = read("src/api/accountClient.appwrite.js").match(/APPWRITE_ENDPOINT = "([^"]+)"/)[1];
  assert.equal(new URL(endpoint).origin, APPWRITE_ORIGIN);
});

test("inline scripts are hashed as the browser reads them (line endings as \n)", async () => {
  const { createHash } = await import("node:crypto");
  const { inlineScriptHashes } = await import("../vite.config.js");
  const expected = createHash("sha256").update("\n  a();\n").digest("base64");
  assert.deepEqual(inlineScriptHashes('<script src="/x.js"></script><script>\r\n  a();\r\n</script>'), [expected]);
  assert.deepEqual(inlineScriptHashes('<script type="module" src="/src/main.jsx"></script>'), []);
  // index.html's own script is hashed (it runs before the app).
  assert.equal(inlineScriptHashes(read("index.html")).length, 1);
});

test("deploy --target appwrite builds the Appwrite version and uploads it to the configured site", () => {
  const code = read("scripts/deploy.mjs");
  assert.match(code, /if \(!\["base44", "appwrite"\]\.includes\(target\)\) fail/);
  assert.match(code, /"build", \.\.\.\(target === "appwrite" \? \["--mode", "appwrite"\] : \[\]\)/);
  assert.match(code, /appwrite\(\["push", "sites", "--site-id", "bakoor-web", "--force", "--activate", "true"\]\)/);
  assert.match(code, /const stage = target === "appwrite" \? "appwrite" : "live";/, "not tagged live before the switch");
  const config = JSON.parse(read("appwrite.config.json"));
  assert.equal(`"${config.projectId}"`, read("mobile/src/backend.js").match(/APPWRITE_PROJECT = ("[^"]+")/)[1]);
  const [site] = config.sites;
  assert.equal(site.$id, "bakoor-web");
  assert.equal(site.adapter, "static");
  assert.equal(site.path, "dist");
  assert.equal(site.buildCommand, "", "the tested build is uploaded, nothing is built there");
  assert.equal(site.fallbackFile, "index.html");
  assert.equal(site.logging, false, "no request logs (addresses) kept");
});
