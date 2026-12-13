import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The website's account platform is Appwrite only (Base44 dropped on
// 2026-12-13, docs/website-move-plan.md).
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const exportsOf = (code) => [...code.matchAll(/^export (?:const|async function|function) (\w+)/gm)].map((match) => match[1]).filter((name) => !name.startsWith("APPWRITE_")).sort();

test("one account client, Appwrite, and no Base44 left in the website", () => {
  const client = read("src/api/accountClient.js");
  assert.match(client, /export const BACKEND = "appwrite";/);
  assert.deepEqual(exportsOf(client), ["BACKEND", "client", "forgetSession", "hasSavedSession", "openPinnedClient"]);
  const pkg = JSON.parse(read("package.json"));
  assert.ok(!("@base44/sdk" in pkg.dependencies) && !("base44" in pkg.devDependencies));
  assert.doesNotMatch(read("vite.config.js"), /accountClient\.appwrite|VITE_BACKEND/);
  for (const path of ["src/App.jsx", "src/components/AuthScreen.jsx", "src/api/dayPlanRepository.js"]) {
    const code = read(path);
    assert.doesNotMatch(code, /@\/api\/base44Client|@base44\/sdk|base44_access_token|\bbase44\./, path);
    assert.match(code, /from "@\/api\/accountClient"/, path);
  }
});

test("the website uses the phone app's project, so both share one account", () => {
  const web = read("src/api/accountClient.js");
  const phone = read("mobile/src/backend.js");
  for (const name of ["APPWRITE_ENDPOINT", "APPWRITE_PROJECT"]) {
    const value = (code) => code.match(new RegExp(`export const ${name} = ("[^"]+")`))?.[1];
    assert.ok(value(web), name);
    assert.equal(value(web), value(phone), name);
  }
});

test("the CSP: no Base44, no inline script but by hash, Appwrite's endpoint only", async () => {
  const { CSP_DIRECTIVES, APPWRITE_ORIGIN, cspFor } = await import("../src/lib/csp.js");
  const policy = cspFor(["abc="]);
  assert.doesNotMatch(policy, /base44|unsafe-eval|\*/);
  assert.match(policy, /script-src 'self' 'sha256-abc='; /);
  assert.doesNotMatch(CSP_DIRECTIVES["script-src"].join(" "), /unsafe-inline/);
  assert.deepEqual(CSP_DIRECTIVES["connect-src"], ["'self'", "https://api.aladhan.com", APPWRITE_ORIGIN]);
  const endpoint = read("src/api/accountClient.js").match(/APPWRITE_ENDPOINT = "([^"]+)"/)[1];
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

test("deploy builds the site and uploads it to the configured Appwrite site", () => {
  const code = read("scripts/deploy.mjs");
  assert.doesNotMatch(code, /base44|--target/);
  assert.match(code, /appwrite\(\["push", "sites", "--site-id", "bakoor-web", "--force", "--activate", "true"\]\)/);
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
